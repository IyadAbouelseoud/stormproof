// Rebuild Phase 2B: the hangar controller keeps MissionDesign the single source of truth.
// The engine sees only part IDs and the form factor: rotation, flip and empty sockets never reach it.
import { beforeAll, describe, expect, it } from 'vitest';
import type { PartSlot } from '@stormproof/engine';

type Ctl = typeof import('../src/game/assembly/hangarController');
let ctl: Ctl;
let mission: typeof import('../src/store').useMission;
let assembly: typeof import('../src/game/state/assemblyStore').useAssembly;

beforeAll(async () => {
  ctl = await import('../src/game/assembly/hangarController');
  mission = (await import('../src/store')).useMission;
  assembly = (await import('../src/game/state/assemblyStore')).useAssembly;
  ctl.startHangar();
});

const design = () => structuredClone(mission.getState().design);
const installedIds = () => Object.fromEntries(Object.entries(assembly.getState().doc.installed).map(([s, i]) => [s, i?.partId ?? null]));
const toastKey = () => ctl.useHangarFeed.getState().toast?.key;
const otherTier = (slot: PartSlot, current: string) => {
  const tiers: Record<string, string[]> = {
    camera: ['camera-budget', 'camera-standard', 'camera-sharp'],
  };
  return tiers[slot]!.find((x) => x !== current)!;
};

describe('hangar controller ↔ MissionDesign', () => {
  it('starts fully installed with exactly the design IDs and frame', () => {
    const d = design();
    expect(installedIds()).toEqual(d.parts);
    expect(assembly.getState().doc.formFactor).toBe(d.formFactor);
    expect(assembly.getState().missingSlots()).toEqual([]);
  });

  it('a wrong socket and an occupied socket are refused without mutating the design or the build', () => {
    const d = design();
    const doc = structuredClone(assembly.getState().doc);
    ctl.pickFromRack('camera-sharp', 'tap');
    expect(ctl.dropHeld('socket_radio_1')).toBe(false);
    expect(toastKey()).toBe('hangar.socket_wrong');
    ctl.pickFromRack('camera-sharp', 'tap');
    expect(ctl.dropHeld('socket_camera_1')).toBe(false);
    expect(toastKey()).toBe('hangar.socket_blocked');
    expect(ctl.useHangarFeed.getState().toast?.action).toEqual({ kind: 'remove', slot: 'camera', then: 'camera-sharp' });
    expect(design()).toEqual(d);
    expect(assembly.getState().doc).toEqual(doc);
    expect(assembly.getState().ui.held).toBeNull(); // the part went back: nothing is lost
  });

  it('remove leaves an empty socket; the design keeps its ID (engine needs one per slot)', () => {
    const d = design();
    ctl.removeSlot('camera');
    expect(assembly.getState().doc.installed.camera).toBeNull();
    expect(design().parts.camera).toBe(d.parts.camera);
    expect(assembly.getState().missingSlots()).toEqual(['camera']);
  });

  it('install of another tier changes exactly that design slot (engine re-runs)', () => {
    const before = design();
    const next = otherTier('camera', before.parts.camera);
    ctl.pickFromRack(next, 'drag');
    expect(ctl.dropHeld('socket_camera_1')).toBe(true);
    expect(design()).toEqual({ ...before, parts: { ...before.parts, camera: next } });
    expect(installedIds()).toEqual(design().parts);
  });

  it('blocked socket recovery: Remove empties the mount and shows the wanted part, ready to install', () => {
    const current = assembly.getState().doc.installed.camera!.partId;
    const wanted = otherTier('camera', current);
    ctl.pickFromRack(wanted, 'tap');
    expect(ctl.dropHeld('socket_camera_1')).toBe(false);
    const action = ctl.useHangarFeed.getState().toast!.action!;
    ctl.removeSlot(action.slot, action.then);
    expect(assembly.getState().doc.installed.camera).toBeNull();
    expect(assembly.getState().ui.inspectPart).toBe(wanted);
    ctl.installPart(wanted);
    expect(assembly.getState().doc.installed.camera?.partId).toBe(wanted);
    expect(design().parts.camera).toBe(wanted);
  });

  it('rotate and flip are visual only: design and engine result unchanged', () => {
    const d = design();
    const result = mission.getState().result;
    ctl.selectInstalled('battery');
    ctl.rotate(1);
    ctl.flip();
    expect(assembly.getState().doc.installed.battery).toMatchObject({ step: 1, flip: true });
    expect(design()).toEqual(d);
    expect(mission.getState().result).toBe(result);
  });

  it('frame change reaches the design; undo and redo walk it back and forth', () => {
    const d = design();
    const to = d.formFactor === '6U' ? '3U' : '6U';
    ctl.setFrame(to);
    expect(design().formFactor).toBe(to);
    ctl.undo();
    expect(design().formFactor).toBe(d.formFactor);
    ctl.redo();
    expect(design().formFactor).toBe(to);
    ctl.undo();
  });

  it('reset empties every socket but never changes design IDs; undo restores the build', () => {
    const d = design();
    const doc = structuredClone(assembly.getState().doc);
    ctl.resetBuild();
    expect(assembly.getState().missingSlots().length).toBe(7);
    expect(design()).toEqual(d);
    ctl.undo();
    expect(assembly.getState().doc).toEqual(doc);
  });

  it('every one of the 21 catalogue IDs installs through the controller and lands in the design', async () => {
    const catalogue = (await import('../../content/parts.json')).default as unknown as { parts: { id: string; slot: PartSlot }[] };
    for (const p of catalogue.parts) {
      if (assembly.getState().doc.installed[p.slot]) ctl.removeSlot(p.slot);
      ctl.pickFromRack(p.id, 'key');
      const socket = p.slot === 'panels' ? 'socket_panels_2' : `socket_${p.slot}_1`;
      expect(ctl.dropHeld(socket), p.id).toBe(true);
      expect(design().parts[p.slot]).toBe(p.id);
      expect(assembly.getState().doc.installed[p.slot]?.partId).toBe(p.id);
    }
  });

  it('a part changed in the 2D bay while its 3D mount was empty is installed on return', async () => {
    const { useHangarStatus, stampOf } = await import('../src/game/state/hangarStatus');
    ctl.startHangar();
    const cur = assembly.getState().doc.installed.camera?.partId ?? design().parts.camera;
    if (!assembly.getState().doc.installed.camera) ctl.installPart(cur);
    ctl.removeSlot('camera');
    useHangarStatus.setState({ missing: ['camera'], stamp: stampOf(mission.getState().design) });
    const next = otherTier('camera', design().parts.camera);
    mission.getState().setPart('camera', next); // the 2D bay
    expect(ctl.docOutOfSync()).toBe(true);
    ctl.startHangar();
    expect(assembly.getState().doc.installed.camera?.partId).toBe(next);
    expect(installedIds()).toEqual(design().parts);
  });
});

