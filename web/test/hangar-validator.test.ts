// Rebuild Phase 2B: the assembly validator (pure). Socket compatibility, occupied sockets, deployment
// clearance (swept wing/antenna envelopes vs installed parts' bounds), frame-change planning, and the
// owner rule that geometry never makes a catalogue design unbuildable (some orientation always clears).
import { describe, expect, it } from 'vitest';
import catalogue from '../../content/parts.json';
import type { FormFactor, PartSlot } from '@stormproof/engine';
import { CATALOG, SLOTS, type Catalog, type PartVisual } from '../src/game/assembly/catalog';
import {
  clearSteps,
  deployClashes,
  initialDoc,
  planFrameChange,
  validateInstall,
  validateOrientation,
} from '../src/game/assembly/AssemblyValidator';
import type { AssemblyDoc } from '../src/game/state/assemblyStore';

const FRAMES: FormFactor[] = ['1U', '3U', '6U'];
const ids = (slot: string): string[] =>
  (catalogue as unknown as { parts: { id: string; slot: string }[] }).parts.filter((p) => p.slot === slot).map((p) => p.id);

const defaultParts: Record<PartSlot, string> = {
  camera: 'camera-standard',
  panels: 'panels-medium',
  battery: 'battery-medium',
  radio: 'radio-standard',
  computer: 'computer-standard',
  pointing: 'pointing-standard',
  fuel: 'fuel-small',
};

describe('socket compatibility and occupancy', () => {
  const doc = initialDoc(defaultParts, '3U');

  it('rejects a part dropped on a socket of another family (hangar.socket_wrong)', () => {
    const r = validateInstall({ ...doc, installed: { ...doc.installed, radio: null } }, { partId: 'camera-sharp', socketId: 'socket_radio_1', step: 0, flip: false });
    expect(r).toEqual({ ok: false, code: 'socket_wrong' });
  });

  it('rejects an unknown socket as wrong, never throws', () => {
    expect(validateInstall(doc, { partId: 'camera-sharp', socketId: 'nope', step: 0, flip: false })).toEqual({ ok: false, code: 'socket_wrong' });
  });

  it('rejects an occupied socket and names the occupant (hangar.socket_blocked)', () => {
    const r = validateInstall(doc, { partId: 'camera-sharp', socketId: 'socket_camera_1', step: 0, flip: false });
    expect(r).toEqual({ ok: false, code: 'socket_blocked', occupant: 'camera-standard' });
  });

  it('accepts a compatible part in an empty socket and reports its slot', () => {
    const empty: AssemblyDoc = { ...doc, installed: { ...doc.installed, camera: null } };
    expect(validateInstall(empty, { partId: 'camera-sharp', socketId: 'socket_camera_1', step: 0, flip: false })).toEqual({ ok: true, slot: 'camera' });
  });

  it('panels go to either wing socket and fill the panels slot', () => {
    const empty: AssemblyDoc = { ...doc, installed: { ...doc.installed, panels: null } };
    expect(validateInstall(empty, { partId: 'panels-large', socketId: 'socket_panels_2', step: 0, flip: false })).toEqual({ ok: true, slot: 'panels' });
  });
});

// A tiny synthetic bench: a radio on the top face whose antenna sweeps toward +x, and a pointing
// unit sitting in that sweep. Rotating the radio 90/180/270 degrees clears it.
const box = (min: number[], max: number[]) => ({ min, max, size: max.map((v, i) => v - min[i]!) });
const synth = (): Catalog => {
  const part = (p: Partial<PartVisual> & Pick<PartVisual, 'partId' | 'slot'>): PartVisual =>
    ({
      glb: '',
      node: p.partId,
      nodes: [],
      pivot: { node: p.partId, originM: [0, 0, 0], kind: 'mount-point', hinges: [] },
      defaultTransform: { position: [0, 0, 0], quaternion: [0, 0, 0, 1], scale: 1 },
      sockets: [p.slot],
      mount: 'one-socket',
      orientationSteps: [0, 90, 180, 270],
      flip: false,
      deployClip: null,
      deployDurationS: null,
      clearanceEnvelope: null,
      fallbackMeshId: 'fallback-radio',
      boundsM: { stowed: box([-0.01, 0, -0.01], [0.01, 0.01, 0.01]) },
      ...p,
    }) as PartVisual;
  const sock = (id: string, slot: string, position: number[]) => ({ id, slot, accepts: [slot], face: '+y', transform: { position, quaternion: [0, 0, 0, 1] } });
  const frame = { glb: '', node: 'f', shellNode: 'shell', envelopeM: [0.1, 0.1, 0.1], boundsM: box([-0.05, -0.05, -0.05], [0.05, 0.05, 0.05]), triangles: 0 };
  return {
    parts: [
      part({ partId: 'radio-x', slot: 'radio', deployClip: 'deploy_radio-x', clearanceEnvelope: { kind: 'swept-aabb', ...box([-0.01, 0, -0.01], [0.08, 0.05, 0.01]) } }),
      part({ partId: 'pointing-x', slot: 'pointing', boundsM: { stowed: box([-0.01, 0, -0.01], [0.01, 0.02, 0.01]) } }),
    ],
    frames: {
      '1U': { ...frame, sockets: [sock('socket_radio_1', 'radio', [0, 0.05, 0]), sock('socket_pointing_1', 'pointing', [0.05, 0.06, 0])] },
      '3U': { ...frame, sockets: [sock('socket_radio_1', 'radio', [0, 0.05, 0]), sock('socket_pointing_1', 'pointing', [0.05, 0.06, 0])] },
      // 6U: the pointing unit sits on all four sides, so no radio step clears it
      '6U': {
        ...frame,
        sockets: [sock('socket_radio_1', 'radio', [0, 0.05, 0]), sock('socket_pointing_1', 'pointing', [0, 0.06, 0])],
      },
    },
  } as unknown as Catalog;
};

const emptyDoc = (ff: FormFactor): AssemblyDoc => ({
  formFactor: ff,
  installed: Object.fromEntries(SLOTS.map((s) => [s, null])) as AssemblyDoc['installed'],
});

describe('deployment clearance (game-balanced rule)', () => {
  const cat = synth();
  const withRadio = (step: number): AssemblyDoc => ({ ...emptyDoc('1U'), installed: { ...emptyDoc('1U').installed, radio: { partId: 'radio-x', step, flip: false } } });

  it('blocks a part placed in an antenna sweep and names both parts', () => {
    const r = validateInstall(withRadio(0), { partId: 'pointing-x', socketId: 'socket_pointing_1', step: 0, flip: false }, cat);
    expect(r).toEqual({ ok: false, code: 'deploy_blocked', deployer: 'radio-x', blocker: 'pointing-x' });
  });

  it('allows the same part once the antenna is rotated clear', () => {
    expect(validateInstall(withRadio(2), { partId: 'pointing-x', socketId: 'socket_pointing_1', step: 0, flip: false }, cat)).toEqual({ ok: true, slot: 'pointing' });
  });

  it('blocks a rotation that swings the antenna into a part, and lists the clear steps', () => {
    const doc: AssemblyDoc = { ...withRadio(2), installed: { ...withRadio(2).installed, pointing: { partId: 'pointing-x', step: 0, flip: false } } };
    expect(deployClashes(doc, cat)).toEqual([]);
    expect(validateOrientation(doc, 'radio', 0, false, cat)).toEqual({ ok: false, code: 'deploy_blocked', deployer: 'radio-x', blocker: 'pointing-x' });
    expect(clearSteps(doc, 'radio', cat)).toEqual([1, 2, 3]);
  });

  it('frame change auto-rotates a clashing part to a clear step', () => {
    const doc: AssemblyDoc = { formFactor: '3U', installed: { ...emptyDoc('3U').installed, radio: { partId: 'radio-x', step: 0, flip: false }, pointing: null } };
    // pointing is installed only in the target frame check below
    const withPointing: AssemblyDoc = { ...doc, installed: { ...doc.installed, pointing: { partId: 'pointing-x', step: 0, flip: false } } };
    // in 3U the clash exists at step 0 too, so build the doc with a clear radio first
    const ok: AssemblyDoc = { ...withPointing, installed: { ...withPointing.installed, radio: { partId: 'radio-x', step: 1, flip: false } } };
    const plan = planFrameChange({ ...ok, installed: { ...ok.installed, radio: { partId: 'radio-x', step: 0, flip: false } } }, '1U', cat);
    expect(plan.doc.formFactor).toBe('1U');
    expect(plan.returned).toEqual([]);
    expect(plan.rotated).toEqual(['radio']);
    expect(deployClashes(plan.doc, cat)).toEqual([]);
  });

  it('frame change returns a part to the rack when no orientation clears it', () => {
    const doc: AssemblyDoc = {
      formFactor: '1U',
      installed: { ...emptyDoc('1U').installed, radio: { partId: 'radio-x', step: 2, flip: false }, pointing: { partId: 'pointing-x', step: 0, flip: false } },
    };
    const plan = planFrameChange(doc, '6U', cat);
    expect(plan.returned.length).toBe(1);
    expect(deployClashes(plan.doc, cat)).toEqual([]);
  });
});

describe('real assets: the 21 catalogue IDs and every frame', () => {
  it('internal bay parts never block a deployment: they sit inside the structure (volume is the engine check)', () => {
    // 1U + the large computer: the board stack is taller than the 1U bay (a game-balanced layout limit),
    // and the engine already fails every 1U design on volume. The antenna must not be blamed on it.
    const doc = initialDoc({ ...defaultParts, computer: 'computer-large', radio: 'radio-slow' }, '1U');
    expect(deployClashes(doc)).toEqual([]);
  });

  it('every catalogue part has a visual entry and a compatible socket in every frame', () => {
    for (const slot of SLOTS) {
      for (const id of ids(slot)) {
        const v = CATALOG.parts.find((p) => p.partId === id);
        expect(v, id).toBeDefined();
        for (const ff of FRAMES) expect(CATALOG.frames[ff].sockets.some((s) => s.accepts.includes(v!.slot)), `${id} ${ff}`).toBe(true);
      }
    }
  });

  it('no catalogue design is made unbuildable by geometry: every combination has a clash-free orientation in every frame', () => {
    let designs = 0;
    for (const ff of FRAMES)
      for (const camera of ids('camera'))
        for (const panels of ids('panels'))
          for (const battery of ids('battery'))
            for (const radio of ids('radio'))
              for (const computer of ids('computer'))
                for (const pointing of ids('pointing'))
                  for (const fuel of ids('fuel')) {
                    const doc = initialDoc({ camera, panels, battery, radio, computer, pointing, fuel }, ff);
                    designs++;
                    expect(SLOTS.every((s) => doc.installed[s]?.partId)).toBe(true);
                    const clashes = deployClashes(doc);
                    if (clashes.length) throw new Error(`${ff} ${JSON.stringify(doc.installed)} clashes ${JSON.stringify(clashes)}`);
                  }
    expect(designs).toBe(3 * 4 * 3 * 3 * 3 * 3 * 3 * 2);
  });

  it('a frame change on real assets never returns a part to the rack', () => {
    for (const from of FRAMES)
      for (const to of FRAMES) {
        if (from === to) continue;
        for (const radio of ids('radio'))
          for (const panels of ids('panels'))
            for (const pointing of ids('pointing')) {
              const doc = initialDoc({ ...defaultParts, radio, panels, pointing }, from);
              const plan = planFrameChange(doc, to);
              expect(plan.returned, `${from}->${to} ${radio} ${panels} ${pointing}`).toEqual([]);
              expect(deployClashes(plan.doc)).toEqual([]);
            }
      }
  });
});
