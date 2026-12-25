// The satellite on its turntable, the tray beside it and the part in the hand: how they move, weigh, seat and wake up.
// corner.ts says what may happen; this file plays it out. Title and hangar both show it.
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { create } from 'zustand';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import {
  AdditiveBlending, BoxGeometry, Color, CylinderGeometry, MathUtils, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, Raycaster, ShaderMaterial, Vector2, Vector3, type Group, type Object3D,
} from 'three';
import { audio } from '../../audio';
import { camera } from '../../core/camera';
import { SITE, type FormFactor, type PartSlot } from '../../core/contracts';
import { reducedMotion, useGameSettings } from '../../core/settings';
import { useMission } from '../../../store';
import { partById, partsFor } from '../../../engineAdapter';
import { Dust } from '../../look/Dust';
import { look, sharedMaterial } from '../../look';
import { loadModel, useLoaded } from '../../look/models';
import { hallNodes } from '../../places/Hall';
import { fileOf, type Mount } from '../../satellite/manifest';
import { FINISHED_PARTS, PartObject, Satellite, loadSatManifest, mountOf, preloadSatellite, proud } from '../../satellite/Satellite';
import { ORDER, busy, emptyDoc, missing, start, type Corner } from './corner';
import { bendLead, leadGeometry } from './lead';
import { act, hand as playerAct, useCorner } from './store';
import { TRAY_AT, Tray, TrayCase, layCells, type Cell } from './Tray';

const FIX = new Vector3(...SITE.fixture.center);
/** How far over its mount a part waits; a part that reaches deeper says so itself (`travelM` in sat.json). */
const HOVER = 0.098;
const LIFT = 0.1;
const OPEN_SECONDS = 3.1;
/** How far the captive screws stand out until they are driven. */
const PROUD = 0.0075;
/** Seconds into part.latch at which it hits: it starts early so the hit lands as the part goes home. */
const LATCH_HIT = 0.09;
/** The jaws grip a 3U or 6U near its far end; a 1U sits this much lower so that they hold it too. */
const SHORT = 0.1135;
/** How deep the old frame sinks: below the turntable, out of sight. */
const SINK = 0.46;
/** Half the width of a wing: two of them lie on each other in the tray. */
const WING = 0.0425;

const play = (cue: string, gain = 1, at: Vector3 = FIX): void => audio.play(cue, { gain, at: at.toArray() });

/** The turntable: the player's drag with a heavy top's inertia. Shared so the HUD's buttons can turn it too. */
export const table = {
  angle: -0.42,
  speed: 0,
  push: 0,
  pushUntil: 0,
  /** Where it should come to rest by itself, or null. */
  goal: null as number | null,
  nudge(dir: number, hold = 160): void { this.push = dir; this.pushUntil = performance.now() + hold; this.goal = null; },
};
/** The title's bench is for looking, but its white button still works: the satellite wakes for a moment and goes back to sleep. */
export const poke = { press: (): void => undefined };
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

// ---- glow round a mount or a part in the tray ---------------------------------------------------
const BRASS = new Color().setRGB(0.58, 0.352, 0.103);
const GO = new Color().setRGB(0.1, 0.62, 0.3);
const NO = new Color().setRGB(0.85, 0.075, 0.03);
function glowMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    // It writes its depth, or the lens would take it for the wall behind it and blur it.
    transparent: true, depthWrite: true, blending: AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    uniforms: { uOn: { value: 0 }, uNear: { value: 0 }, uT: { value: 0 }, uHalf: { value: new Vector2(0.0425, 0.0425) }, uColor: { value: BRASS.clone() } },
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `uniform float uOn, uNear, uT; uniform vec2 uHalf; uniform vec3 uColor; varying vec2 vP;
      void main() {
        vec2 q = abs( vP ) - uHalf + 0.008; float d = length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 ) - 0.008;
        float w = mix( 0.0011, 0.0016, uNear );
        float line = exp( - ( d / w ) * ( d / w ) );
        float halo = exp( - max( d, 0.0 ) / mix( 0.006, 0.011, uNear ) ) * step( -0.0006, d ) * 0.32;
        float breath = mix( 0.82 + 0.18 * sin( uT * 2.4 ), 1.0, uNear );
        if ( ( line + halo ) * uOn < 0.06 ) discard;
        gl_FragColor = vec4( uColor * ( line + halo ) * uOn * breath * mix( 1.9, 2.6, uNear ), 1.0 );
      }`,
  });
}

/** While we travel, the scene we leave and the one we enter both hold a bench: only the newest that is ready shows. */
const useBenches = create<{ ids: string[] }>(() => ({ ids: [] }));

/** One part of the tray, wherever it is: on its foam, in the hand, on the way in or on the way back. */
interface Loose {
  id: string; slot: PartSlot; cell: Cell; kg: number;
  p: Vector3; v: Vector3;
  /** Lean, as rotation about world x and z, on its own loose spring. */
  lean: Vector2; dLean: Vector2;
  since: number; resting: boolean; fitted: boolean;
  /** Just taken off: straight out along its mount before it may go anywhere. */
  removing: boolean;
  /** Quarter turns, running after the hand's. Panels: how far the pair has parted. */
  turn: number; split: number;
  groups: (Group | null)[];
}
/** Seconds of each stage of seating. Heavy parts take longer; practised hands take less. */
function pace(kg: number, made: number, calm: boolean): { align: number; mid: number; again: number; slide: number; resist: number; snap: number; two: boolean; screw: number } {
  if (calm) return { align: 0.01, mid: 0.05, again: 0.05, slide: 0.12, resist: 0.14, snap: 0.16, two: false, screw: 0 };
  const q = made >= 2 ? 0.6 : 1;
  if (kg > 2.5) return { align: 0.45 * q, mid: 1.15 * q, again: 1.5 * q, slide: 2.25 * q, resist: 2.95 * q, snap: 3.02 * q, two: true, screw: 0.2 * q };
  const h = q * (0.92 + Math.min(1, kg) * 0.16);
  return { align: 0.24 * h, mid: 0, again: 0, slide: 0.86 * h, resist: 1.2 * h, snap: 1.25 * h, two: false, screw: 0.27 * q };
}
/** Opposite corners in turn, as anybody who has bolted down a flange does. */
const cross = (n: number): number[] => (n === 8 ? [0, 4, 2, 6, 1, 5, 3, 7] : n === 4 ? [0, 3, 1, 2] : Array.from({ length: n }, (_, i) => i));

/** The title shows the satellite whole and asleep, whatever is still lying in the trays of the build. */
const FINISHED: Corner = start(emptyDoc('3U'));
interface Flyer { id: string; slot: PartSlot; n: 1 | 2 }

export function BenchSet({ live, finished = false }: { live: boolean; finished?: boolean }): React.JSX.Element {
  const scenarioId = useMission((s) => s.design.scenarioId);
  const s = useCorner((c) => (finished ? FINISHED : c.s));
  const man = useLoaded(loadSatManifest, 'sat');
  const me = useId();
  const [ready, setReady] = useState(false);
  const mine = useBenches((b) => b.ids.at(-1) === me);
  useEffect(() => {
    if (!ready) return undefined;
    useBenches.setState((b) => ({ ids: [...b.ids, me] }));
    return () => useBenches.setState((b) => ({ ids: b.ids.filter((x) => x !== me) }));
  }, [ready, me]);
  const gl = useThree((st) => st.gl);
  const get = useThree((st) => st.get);

  // ---- what is where ----
  /** Changing the frame: which body stands there, and whether its parts are up in the air. */
  const [fr, setFr] = useState<{ bare: boolean; ff: FormFactor } | null>(null);
  const [flyers, setFlyers] = useState<Flyer[]>([]);
  const ff: FormFactor = finished ? '3U' : fr?.ff ?? s.framing?.from ?? s.doc.formFactor;
  const coming = s.hand ?? s.seating;
  const partsKey = finished ? 'finished' : fr?.bare ? '' : ORDER.map((x) => (coming?.slot === x ? coming.id : s.doc.installed[x]?.partId ?? '')).join();
  const parts = useMemo(() => (finished ? FINISHED_PARTS : Object.fromEntries(partsKey.split(',').map((id, i) => [ORDER[i]!, id]).filter(([, id]) => id)) as Partial<Record<PartSlot, string>>), [finished, partsKey]);
  /** The open slot can be seen into: its covers are off, and for the radio the satellite stands on its other end. */
  const lookIn = !finished && s.power === 'off' && !s.framing && (!s.doc.installed[s.slot] || busy(s) || s.note.kind === 'opened' || s.note.kind === 'power-refused' || (s.note.kind === 'home' && missing(s.doc).length > 0));
  const coverKey = man && lookIn ? mountOf(man, ff, s.slot).covers.join() : '';
  const off = useMemo(() => (coverKey ? coverKey.split(',') : []), [coverKey]);
  const hadCover = useRef('');
  useEffect(() => { if (live && coverKey !== hadCover.current) { hadCover.current = coverKey; play('cover.on', 0.6); } }, [coverKey, live]);
  const [trayed, setTrayed] = useState<PartSlot>(s.slot);
  const options = useMemo(() => partsFor(trayed, scenarioId), [trayed, scenarioId]);
  const cells = useMemo(() => (man && live ? layCells(man, options) : []), [man, options, live]);
  const loose = useRef(new Map<string, Loose>()).current;
  useMemo(() => {
    loose.clear();
    for (const cell of cells) {
      const now = useCorner.getState().s;
      loose.set(cell.id, {
        id: cell.id, slot: trayed, cell, kg: partById(cell.id)!.massKg, p: cell.at.clone().add(TRAY_AT), v: new Vector3(), lean: new Vector2(), dLean: new Vector2(), since: 9, resting: true,
        fitted: now.doc.installed[trayed]?.partId === cell.id, removing: false, turn: now.doc.installed[trayed]?.partId === cell.id ? now.doc.installed[trayed]!.step : 0, split: 0, groups: [null, null],
      });
    }
  }, [cells]); // eslint-disable-line react-hooks/exhaustive-deps
  // Everything the tray and the frame change can ask for is fetched while the player looks around.
  useEffect(() => {
    if (!man || !live || !mine) return undefined;
    let on = true;
    void (async () => {
      for (const slot of ORDER) for (const p of partsFor(slot, scenarioId)) { if (!on) return; await loadModel(fileOf(man, p.id, '6U')!).catch(() => undefined); }
      for (const f of ['6U', '3U', '1U'] as const) if (on) await preloadSatellite({}, { ff: f }).catch(() => undefined);
    })();
    return () => { on = false; };
  }, [man, live, mine, scenarioId]);

  const sat = useRef<Group>(null);
  /** The satellite's own axes: camera end up, or down while the radio goes in. */
  const body = useRef<Group>(null);
  const trayRef = useRef<Group>(null);
  const ring = useRef<Mesh>(null);
  const pad = useRef<Mesh>(null);
  const leadRef = useRef<Mesh>(null);
  const plugRef = useRef<Mesh>(null);
  const names = useRef<Map<string, Object3D>>(new Map());
  const deploy = useRef(s.power === 'on' ? 1 : 0);
  const settle = useRef({ y: 0, v: 0, tilt: 0, vt: 0 });
  const slide = useRef({ x: 1, v: 0 }).current;
  const roll = useRef(0);
  const rollWait = useRef(0);
  const frame = useRef({ stage: 0, t: 0, skip: false, sink: 0, done: 0, wait: 0, from: [] as { p: Vector3; q: Quaternion }[], groups: [] as (Group | null)[] }).current;
  /** Pointer in normalised device coordinates, and how the part is being carried. */
  const point = useRef({ x: 0, y: 0, mode: 'none' as 'none' | 'press' | 'follow' | 'float', t0: 0, x0: 0, y0: 0, id: -1 }).current;
  const seat = useRef({ t: -1, from: new Vector3(), latched: false, slid: false, stop: false }).current;
  const screws = useRef({ t: -1, n: 0, slot: 'camera' as PartSlot, ids: [] as string[], each: 0.27 }).current;
  const lead = useRef({ k: 0, clicked: true, sig: '' }).current;
  const wake = useRef({ t: -1, n: 0 }).current;
  const button = useRef(0);
  /** The light on the mounting plate: amber while a part goes in, green once its screws are home. */
  const lamp = useRef<Mesh>(null);
  const lampAt = useRef(new Vector3(0.039, 0.0072, 0)).current;
  const flash = useRef(0);
  /** For a second after the right part goes in, what has power shows it. */
  const [pulse, setPulse] = useState(false);
  useEffect(() => {
    if (!finished) return undefined;
    let wait = 0;
    poke.press = () => {
      play('switch.press', 1, TRAY_AT); button.current = 1;
      clearTimeout(wait);
      setTimeout(() => { play('relay.click', 0.7); play('fixture.answer', 0.6); if (audio.has('wheel.spinup')) play('wheel.spinup', 0.4); setPulse(true); }, 140);
      wait = window.setTimeout(() => { setPulse(false); play('relay.click', 0.5); }, 6500);
    };
    return () => { clearTimeout(wait); poke.press = () => undefined; };
  }, [finished]);
  const glow = useMemo(() => ({ ring: glowMaterial(), pad: glowMaterial(), geo: new PlaneGeometry(0.4, 0.4), lamp: new MeshBasicMaterial(), bulb: new CylinderGeometry(0.0034, 0.0034, 0.0026, 18), lead: leadGeometry(), plug: new BoxGeometry(0.0076, 0.0092, 0.0052) }), []);
  useEffect(() => () => { for (const x of Object.values(glow)) x.dispose(); }, [glow]);

  // ---- geometry of the moment ----
  const w = useRef({
    mount: new Vector3(), up: new Vector3(), ins: new Vector3(), q: new Quaternion(), bq: new Quaternion(), goal: new Vector3(), home: new Vector3(), a: new Vector3(), b: new Vector3(), c: new Vector3(), d: new Vector3(),
    ray: new Raycaster(), q2: new Quaternion(), ndc: new Vector2(), hover: HOVER,
  }).current;
  /** Where a part sits when it is home: `mount`, `up` out of the mount, `ins` the side it comes in from, `q`, `hover`. */
  const readMount = (frameOf: FormFactor, slot: PartSlot, n: 1 | 2 = 1, id?: string): Mount | null => {
    if (!man || !body.current) return null;
    const m = mountOf(man, frameOf, slot, n);
    body.current.updateWorldMatrix(true, false);
    w.bq.setFromRotationMatrix(body.current.matrixWorld);
    w.q.set(...m.quaternion);
    w.up.set(0, 1, 0).applyQuaternion(w.q);
    w.mount.set(...m.position);
    if (id && slot !== 'panels') w.mount.addScaledVector(w.up, proud(man, frameOf, id));
    w.mount.applyMatrix4(body.current.matrixWorld);
    w.up.applyQuaternion(w.bq);
    w.ins.set(...m.insert).applyQuaternion(w.bq);
    w.q.premultiply(w.bq);
    w.hover = Math.max(HOVER, id ? man.parts[id]?.travelM ?? 0 : 0) + 0.008;
    return m;
  };
  /** Distance of the pointer from a mount, 1 = edge of the catch. Generous for the right one, and more so on a small screen. */
  const mountDistance = (slot: PartSlot, id: string | undefined, right: boolean): number => {
    const { camera: cam, size } = get();
    if (!readMount(ff, slot, 1, id)) return 9;
    if (slot === 'panels') w.a.copy(FIX);
    else {
      if (!right && w.b.copy(cam.position).sub(w.mount).dot(w.ins) < 0) return 9; // on the far side: nobody aims at it
      w.a.copy(w.mount).addScaledVector(w.ins, right ? w.hover * 0.45 : 0.02);
    }
    w.a.project(cam);
    const m = Math.min(size.width, size.height);
    const reach = (size.width < 700 ? 0.17 : 0.13) * (slot === 'panels' ? 1.5 : 1) * (right ? 1 : 0.42);
    return Math.hypot(((w.a.x - point.x) * size.width) / 2, ((w.a.y - point.y) * size.height) / 2) / (m * reach);
  };
  /** The mount under the pointer: the right one if it is anywhere near, otherwise the nearest wrong one. */
  const mountUnder = (slot: PartSlot, id: string, was: PartSlot | null): PartSlot | null => {
    if (mountDistance(slot, id, true) < (was === slot ? 1.15 : 1)) return slot;
    let best: PartSlot | null = null;
    let near = 1;
    for (const x of ORDER) if (x !== slot && x !== 'panels') { const d = mountDistance(x, undefined, false) * (was === x ? 0.75 : 1); if (d < near) { near = d; best = x; } }
    return best;
  };

  // The table turns the open mount towards the player.
  const aimTable = (slot: PartSlot): void => {
    if (!man || !live) return;
    const m = mountOf(man, ff, slot);
    const eye = get().camera.position;
    const az = Math.atan2(eye.x - FIX.x, eye.z - FIX.z);
    if (slot === 'panels') table.goal = az - 0.35;
    else if (Math.abs(m.insert[1]) > 0.5) table.goal = -0.42;
    else table.goal = az - 0.5 + (m.insert[2] < 0 ? Math.PI : 0);
    if (table.goal !== null) table.goal = table.angle + wrap(table.goal - table.angle);
  };
  useEffect(() => { if (lookIn && mine) aimTable(s.slot); }, [s.slot, lookIn, ff, mine, man]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- hands on the canvas ----
  useEffect(() => {
    if (!live) return undefined;
    const el = gl.domElement;
    const unlock = camera.lockLook();
    let turn: { id: number; x: number; t: number } | null = null;
    let from = { x: 0, y: 0 };
    let hadHand = false;
    const ndc = (e: PointerEvent): void => {
      const r = el.getBoundingClientRect();
      point.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      point.y = -(((e.clientY - r.top) / r.height) * 2 - 1);
    };
    const down = (e: PointerEvent): void => {
      frame.skip = true;
      // A second finger while one holds a part turns it.
      if (!e.isPrimary && point.mode === 'press') { playerAct({ do: 'turn' }); return; }
      ndc(e);
      from = { x: e.clientX, y: e.clientY };
      hadHand = useCorner.getState().s.hand !== null;
      if (e.isPrimary && e.button === 0) turn = { id: e.pointerId, x: e.clientX, t: performance.now() };
    };
    const move = (e: PointerEvent): void => {
      if (e.isPrimary) ndc(e);
      if (!turn || turn.id !== e.pointerId || point.mode === 'press') return;
      const now = performance.now();
      const da = ((e.clientX - turn.x) / Math.max(320, Math.min(el.clientWidth, el.clientHeight))) * 4.4;
      const dt = Math.max(4, now - turn.t) / 1000;
      if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > 4) table.goal = null;
      table.angle += da;
      table.speed = MathUtils.lerp(table.speed, MathUtils.clamp(da / dt, -9, 9), 0.45);
      turn.x = e.clientX;
      turn.t = now;
    };
    const up = (e: PointerEvent): void => {
      if (turn?.id === e.pointerId) { if (performance.now() - turn.t > 90) table.speed *= 0.15; turn = null; }
      if (point.mode !== 'press' || e.pointerId !== point.id) return;
      const still = e.type === 'pointerup' && Math.hypot(e.clientX - point.x0, e.clientY - point.y0) < 9 && performance.now() - point.t0 < 320;
      if (still) point.mode = e.pointerType === 'mouse' ? 'follow' : 'float'; // a tap: it stays in the hand until the next one
      else { point.mode = 'none'; act({ do: 'drop' }); }
    };
    /** With a part in the hand, a tap places it (on the mount) or puts it back (anywhere else). With none, a tap on a mount opens its slot. */
    const click = (e: MouseEvent): void => {
      if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > 9) return;
      const b = useCorner.getState().s;
      if (!b.hand) {
        if (hadHand || point.mode !== 'none' || busy(b) || b.power !== 'off') return;
        let best: PartSlot | null = null;
        let near = 1;
        for (const x of ORDER) if (x !== 'panels') { const d = mountDistance(x, undefined, false) * (b.doc.installed[x] ? 1.6 : 1); if (d < near) { near = d; best = x; } }
        if (best && best !== b.slot) act({ do: 'open', slot: best });
        return;
      }
      if ((point.mode !== 'follow' && point.mode !== 'float') || performance.now() - point.t0 < 340) return;
      const over = mountUnder(b.hand.slot, b.hand.id, b.hand.over);
      point.mode = 'none';
      act(over ? { do: 'place', mount: over } : { do: 'drop' });
    };
    const key = (e: KeyboardEvent): void => {
      frame.skip = true;
      const at = e.target as HTMLElement | null;
      if (at?.closest?.('input, textarea, select, [role=dialog]') || e.altKey) return;
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y')) { playerAct({ do: k === 'y' || e.shiftKey ? 'redo' : 'undo' }); e.preventDefault(); return; }
      if (e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { table.nudge(e.key === 'ArrowLeft' ? -1 : 1, e.repeat ? 130 : 320); e.preventDefault(); }
      if (k === 'r' && useCorner.getState().s.hand) playerAct({ do: 'turn' });
      if (e.key === 'Escape' && useCorner.getState().s.hand) { act({ do: 'drop' }); e.preventDefault(); }
    };
    el.addEventListener('pointerdown', down);
    el.addEventListener('click', click);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('keydown', key);
    return () => {
      unlock();
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('click', click);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      window.removeEventListener('keydown', key);
      el.style.cursor = '';
      if (useCorner.getState().s.hand) { act({ do: 'aim', mount: null }); act({ do: 'drop' }); }
      point.mode = 'none';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, gl, man, ff]);

  const grab = (e: ThreeEvent<PointerEvent>, id: string): void => {
    const now = useCorner.getState().s;
    if (!live || e.button !== 0 || now.hand || busy(now) || now.power !== 'off' || now.doc.installed[now.slot]?.partId === id) return;
    e.stopPropagation();
    Object.assign(point, { mode: 'press', id: e.pointerId, t0: performance.now(), x0: e.clientX, y0: e.clientY });
    if (!playerAct({ do: 'pick', id, by: 'drag' })) point.mode = 'none';
  };

  // For the play-through scripts only (qa/play/bench.mjs): where a part or a mount is on the page. Compiled out of the shipped game.
  useEffect(() => {
    if (!live || !(import.meta.env?.DEV || import.meta.env?.VITE_QA)) return;
    Object.assign(window, { __bench: {
      s: () => useCorner.getState().s, said: () => useCorner.getState().said, calls: () => gl.info.render.calls, still: () => slide.x < 0.02 && !frame.stage,
      at: (what: string): [number, number] => {
        const { camera: cam, size } = get();
        const l = loose.get(what);
        if (l) w.a.copy(l.p).setY(l.p.y + 0.01);
        else { readMount(ff, what as PartSlot, 1); w.a.copy(what === 'panels' ? FIX : w.mount); if (what !== 'panels') w.a.addScaledVector(w.ins, w.hover * 0.45); }
        w.a.project(cam);
        const r = gl.domElement.getBoundingClientRect();
        return [r.left + ((w.a.x + 1) / 2) * size.width, r.top + ((1 - w.a.y) / 2) * size.height];
      },
    } });
  });

  // ---- what each event sounds and feels like ----
  useEffect(() => {
    const { kind, n, slot, id } = s.note;
    if (n === 0 || finished) return undefined;
    const l = id ? loose.get(id) : undefined;
    if (kind === 'lifted') { play('part.lift', 1, TRAY_AT); if (l) { l.since = 0; l.resting = false; } if (point.mode === 'none') point.mode = 'float'; }
    if (kind === 'turned') play('part.near', 0.5);
    if (kind === 'near') play('part.near', 0.6);
    if (kind === 'against') play('part.refuse', 0.55);
    if (kind === 'returned' || kind === 'wrong') { if (l) l.since = 0; point.mode = 'none'; }
    if (kind === 'seating') { seat.t = 0; seat.from.copy(l?.p ?? TRAY_AT); seat.latched = seat.slid = seat.stop = false; lead.k = 0; lead.clicked = false; point.mode = 'none'; }
    if (kind === 'latched') {
      settle.current.v = -0.06 - Math.min(0.05, (l?.kg ?? 0.5) * 0.03);
      settle.current.vt = 0.05;
      camera.shake(0.08 + Math.min(0.12, (l?.kg ?? 0.5) * 0.05));
      const wait = setTimeout(() => play('fixture.answer', 0.8), 60);
      return () => clearTimeout(wait);
    }
    if (kind === 'home' && slot) {
      // It answers with what it has: lights and wheels need a battery.
      if (slot === 'panels') { settle.current.vt = 0.11; play('hinge.swing', 0.3); } // the wings pull at their hold-downs
      const doc = useCorner.getState().s.doc;
      if (doc.installed.battery && slot !== 'panels' && slot !== 'fuel') {
        setPulse(true);
        play('relay.click', 0.6);
        if (slot === 'pointing' && audio.has('wheel.spinup')) play('wheel.spinup', 0.3);
        const wait = setTimeout(() => setPulse(false), slot === 'pointing' ? 1500 : 850);
        return () => { clearTimeout(wait); setPulse(false); };
      }
    }
    if (kind === 'removed') play('part.lift');
    if (kind === 'undone' || kind === 'redone') play('part.set', 0.8);
    if (kind === 'power') { wake.t = 0; wake.n = 0; }
    if (kind === 'power' || kind === 'power-early' || kind === 'power-refused') { play('switch.press', 1, TRAY_AT); button.current = 1; }
    if (kind === 'power-refused') play('part.refuse', 0.5);
    if (kind === 'power-off') { play('relay.click'); wake.t = -1; }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.note.n]);
  const hum = useRef<(() => void) | null>(null);
  const rolling = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (s.power === 'off') { hum.current?.(); hum.current = null; } else if (!hum.current) {
      if (live && audio.has('wheel.spinup')) play('wheel.spinup', 0.5);
      hum.current = audio.loop('wheel.hum', { at: [...SITE.fixture.center], gain: 0.22, fade: 4 });
    }
  }, [s.power, live]);
  useEffect(() => () => { hum.current?.(); hum.current = null; rolling.current?.(); rolling.current = null; }, []);

  const lastDetent = useRef(0);
  const last = useRef({ turn: 9, open: 0, quiet: 0 });
  useEffect(() => () => { look.still = false; }, []);
  useFrame((st, raw) => {
    if (!mine) return;
    const dt = Math.min(raw, 1 / 20);
    const now = finished ? FINISHED : useCorner.getState().s;
    const calm = reducedMotion();
    const time = st.clock.elapsedTime;
    let moving = false;

    // ---- turntable ----
    if (table.push && performance.now() < table.pushUntil) table.speed = MathUtils.damp(table.speed, table.push * 1.5, 7, dt);
    else table.push = 0;
    if (table.goal !== null) {
      const d = wrap(table.goal - table.angle);
      if (calm) { table.angle = table.goal; table.speed = 0; } else {
        table.speed += (d * 9 - table.speed * 5.2) * dt; // slow, a little under critical
        if (Math.abs(d) < 0.002 && Math.abs(table.speed) < 0.01) { table.goal = null; table.speed = 0; }
      }
    } else if (!table.push) {
      table.speed *= Math.exp(-1.5 * dt);
      table.speed -= Math.sign(table.speed) * Math.min(Math.abs(table.speed), 0.22 * dt); // bearing friction: it does stop
    }
    table.angle += table.speed * dt;
    if (live) {
      const spinning = Math.abs(table.speed) > 0.12;
      if (spinning && !rolling.current) rolling.current = audio.loop('turn.roll', { at: [...SITE.fixture.center], gain: 0.5, fade: 0.25 });
      if (!spinning && rolling.current) { rolling.current(); rolling.current = null; }
      const det = Math.floor(table.angle / (Math.PI / 12));
      if (det !== lastDetent.current) { lastDetent.current = det; if (spinning) play('turn.detent', Math.min(0.5, 0.15 + Math.abs(table.speed) * 0.1)); }
    }

    // ---- the whole satellite gives a millimetre when something latches, and comes back ----
    const z = settle.current;
    for (let i = 0; i < 3; i++) {
      const q = dt / 3;
      z.v += (-z.y * 2600 - z.v * 34) * q; z.y += z.v * q;
      z.vt += (-z.tilt * 2100 - z.vt * 26) * q; z.tilt += z.vt * q;
    }
    if (calm) z.y = z.tilt = 0;
    const turn = hallNodes.get('turntable');
    if (turn) turn.rotation.y = table.angle;

    // ---- the satellite turns over for its radio, which sits on the far end ----
    let over = !finished && lookIn && now.slot === 'radio' ? 1 : 0;
    // The last part is in: let the light turn green and the camera step back before it turns over again.
    if (over) rollWait.current = calm ? 0 : 1.3;
    else if (rollWait.current > 0 && roll.current === 1 && now.note.kind === 'home') { rollWait.current -= dt; over = 1; moving = true; }
    if (roll.current !== over) {
      const was = roll.current;
      roll.current = calm ? over : MathUtils.clamp(was + Math.sign(over - was) * (dt / 1.05), 0, 1);
      if (Math.abs(was - over) === 1) play('part.slide', 0.5);
      if (roll.current === over && !calm) { play('part.set', 1); z.v = -0.07; }
      moving = true;
    }
    const r = roll.current;
    const rise = MathUtils.smootherstep(r, 0, 0.32) * (1 - MathUtils.smootherstep(r, 0.68, 1)) * 0.17;

    // ---- another frame ----
    if (now.framing && frame.stage === 0 && man) {
      const list: Flyer[] = ORDER.flatMap((slot): Flyer[] => { const id = now.doc.installed[slot]?.partId; return !id ? [] : slot === 'panels' ? [{ id, slot, n: 1 }, { id, slot, n: 2 }] : [{ id, slot, n: 1 }]; });
      frame.from = list.map((f) => { readMount(now.framing!.from, f.slot, f.n, f.id); return { p: w.mount.clone(), q: w.q.clone() }; });
      Object.assign(frame, { stage: 1, t: 0, skip: calm, done: 0, wait: 0, groups: [] });
      setFlyers(list);
      setFr({ bare: true, ff: now.framing.from });
      play('holddown.release', 0.7);
    } else if (now.framing && man) {
      const quick = frame.skip ? 14 : 1;
      const f = frame;
      moving = true;
      f.wait += dt;
      const here = names.current.get('satellite_body');
      if (f.stage === 1) {
        if (f.wait > 0.5 || flyers.every((_, i) => f.groups[i]?.children[0]?.children.length)) f.t += dt * quick;
        if (f.t > 0.55) { f.stage = 2; f.t = 0; play('part.slide', 0.8); }
      } else if (f.stage === 2) {
        f.t += dt * quick;
        f.sink = MathUtils.smootherstep(f.t, 0, 0.5);
        if (f.t > 0.5) { f.stage = 3; f.t = 0; setFr({ bare: true, ff: now.framing.to }); }
      } else if (f.stage === 3) {
        if (here?.userData.ff === now.framing.to) { f.stage = 4; f.t = 0; play('part.slide', 0.6); }
      } else if (f.stage === 4) {
        f.t += dt * quick;
        f.sink = 1 - MathUtils.smootherstep(f.t, 0, 0.55);
        if (f.t > 0.55) { f.sink = 0; f.stage = 5; f.t = 0; play('part.latch', 1); play('fixture.answer', 0.8); z.v = -0.11; if (!calm) camera.shake(0.12); }
      } else if (f.stage === 5) {
        f.t += dt * quick;
        const n = Math.min(flyers.length, Math.floor((f.t - 0.42) / 0.11) + 1);
        while (f.done < n) { f.done++; if (!frame.skip) play('part.near', 0.7); z.v -= 0.02; }
        if (f.t > 0.45 + flyers.length * 0.11) { f.stage = 6; f.t = 0; setFr({ bare: false, ff: now.framing.to }); }
      } else if (f.stage === 6) {
        if (ORDER.every((x) => !now.doc.installed[x] || names.current.get(`shown_${x}`)?.userData.part === now.doc.installed[x]!.partId)) { f.stage = 0; setFlyers([]); setFr(null); act({ do: 'framed' }); }
      }
    }
    if (sat.current && body.current) {
      sat.current.position.set(FIX.x, FIX.y + MathUtils.clamp(z.y, -0.0022, 0.0022) - frame.sink * SINK + rise, FIX.z);
      sat.current.rotation.set(z.tilt * 0.9, table.angle, z.tilt * 0.7);
      sat.current.visible = frame.sink < 0.995;
      body.current.rotation.z = Math.PI * (1 - MathUtils.smootherstep(r, 0.2, 0.8));
      sat.current.updateMatrixWorld();
    }
    if (frame.stage > 0) flyers.forEach((fl, i) => {
      const g = frame.groups[i];
      const a = frame.from[i];
      if (!g || !a) return;
      const angle = (i / Math.max(1, flyers.length)) * Math.PI * 2 + 0.6 + frame.t * 0.12;
      w.goal.set(FIX.x + Math.cos(angle) * 0.29, FIX.y + 0.16 + 0.05 * Math.sin(i * 2.1), FIX.z + Math.sin(angle) * 0.29);
      if (frame.stage === 1) {
        const k = MathUtils.smootherstep(frame.t, 0, 0.55);
        g.position.lerpVectors(a.p, w.goal, k); g.quaternion.copy(a.q);
      } else if (frame.stage < 5) g.position.copy(w.goal);
      else {
        readMount(now.framing!.to, fl.slot, fl.n, fl.id);
        const k = frame.stage > 5 ? 1 : MathUtils.smootherstep(frame.t, i * 0.11, i * 0.11 + 0.42);
        // Round to the side it goes in from, then in.
        w.a.copy(w.mount).addScaledVector(w.ins, 0.15 * (1 - k));
        g.position.lerpVectors(w.goal, w.a, Math.min(1, k * 1.6)); g.quaternion.copy(a.q).slerp(w.q, k);
      }
    });
    for (const [id, dir] of [['l', -1], ['r', 1]] as const) {
      // Two pairs lie on the turntable: the one that fits this body holds it.
      const wide = hallNodes.get(`fixture_clamp_${id}_6u`);
      const slim = hallNodes.get(`fixture_clamp_${id}`);
      if (wide) { wide.visible = ff === '6U'; if (slim) slim.visible = ff !== '6U'; }
      const c = wide && ff === '6U' ? wide : slim;
      if (c) { c.userData.x ??= c.position.x; c.position.x = (c.userData.x as number) + dir * Math.min(0.0012, Math.abs(z.y) * 0.5); }
    }
    button.current = Math.max(0, button.current - dt * 5);
    const knob = hallNodes.get('button_power');
    if (knob) { knob.userData.y ??= knob.position.y; knob.position.y = (knob.userData.y as number) - 0.0035 * Math.sin(Math.min(1, button.current * 1.4) * Math.PI * 0.5); }

    // ---- the tray: out to the side, and back with the next slot's parts ----
    const away = finished || now.power !== 'off';
    const change = now.slot !== trayed && !finished;
    if (change && (now.hand || calm || slide.x > 0.98)) { slide.x = calm || now.hand ? 0 : 1; setTrayed(now.slot); }
    const laid = cells.length > 0 && cells.every((c) => loose.get(c.id)?.groups[0]?.children[0]?.children.length);
    const goal = away || change ? 1.12 : laid ? 0 : slide.x;
    if (calm) slide.x = goal > 0 ? 1 : 0;
    else if (Math.abs(slide.x - goal) > 1e-4 || Math.abs(slide.v) > 1e-3) {
      const k = goal > 0 ? 95 : 150;
      const wasFar = slide.x > 0.05;
      slide.v += ((goal - slide.x) * k - slide.v * 2 * 0.86 * Math.sqrt(k)) * dt;
      slide.x = MathUtils.clamp(slide.x + slide.v * dt, -0.02, 1);
      if (wasFar && slide.x <= 0.05 && goal === 0) play('part.set', 0.8, TRAY_AT);
      moving = true;
    }
    if (trayRef.current) { trayRef.current.position.copy(TRAY_AT); trayRef.current.position.x += slide.x * 0.95; trayRef.current.position.y += over_(slide.x); trayRef.current.visible = slide.x < 0.985; }

    // ---- every part of this slot ----
    for (const x of ORDER) { const o = names.current.get(`shown_${x}`); if (o && !finished) o.visible = now.doc.installed[x]?.partId === o.userData.part; }
    const T = pace(now.seating ? partById(now.seating.id)!.massKg : 0, now.made, calm);
    const settled = r === over && (table.goal === null || Math.abs(wrap(table.goal - table.angle)) < 0.35);
    for (const l of loose.values()) {
      const installed = now.doc.installed[l.slot]?.partId === l.id;
      const inHand = now.hand?.id === l.id;
      const seating = now.seating?.id === l.id;
      const known = readMount(ff, l.slot, 1, l.id) !== null;
      w.home.copy(TRAY_AT).add(l.cell.at); w.home.x += slide.x * 0.95; w.home.y += over_(slide.x);
      if (l.fitted && !installed && known && !now.framing) { // taken off: it starts where it sat
        l.p.copy(w.mount); l.v.set(0, 0, 0); l.lean.set(0, 0); l.dLean.set(0, 0); l.since = 0; l.resting = false; l.removing = l.slot !== 'panels'; l.split = 1;
        if (l.slot === 'panels') l.p.copy(FIX).addScaledVector(w.a.copy(st.camera.position).sub(FIX).setY(0).normalize(), 0.2);
      }
      l.fitted = installed;
      l.since += dt;
      const swap = names.current.get(`shown_${l.slot}`);
      const show = !(installed && (now.framing !== null || swap?.userData.part === l.id)) && (slide.x < 0.985 || !l.resting);
      for (const g of l.groups) if (g) g.visible = show;
      if (!show) continue;
      if (!l.resting) moving = true;
      const heavy = 1 + l.kg * 0.75;
      let up = w.hover;
      if (seating && known) {
        if (settled) seat.t += dt;
        const t = seat.t;
        if (t > T.align) {
          const half = w.hover * 0.5;
          if (T.two && t < T.again) up = MathUtils.lerp(w.hover, half, MathUtils.smootherstep(t, T.align, T.mid)); // the heavy one: half way, a stop on the guide, then on
          else up = MathUtils.lerp(T.two ? half : w.hover, 0.0042, MathUtils.smootherstep(t, T.two ? T.again : T.align, T.slide));
          if (T.two && !seat.stop && t > T.mid) { seat.stop = true; play('part.refuse', 0.8); z.vt += 0.04; }
        }
        if (t > T.slide) {
          const k = Math.min(1, (t - T.slide) / (T.resist - T.slide));
          up = MathUtils.lerp(0.0042, 0.0014, k * k) + (calm ? 0 : 0.00012 * Math.sin(t * 95) * Math.min(1, k * 2)); // the last millimetres push back
        }
        if (t > T.resist) up = MathUtils.lerp(0.0014, 0, Math.min(1, (t - T.resist) / (T.snap - T.resist)));
        if (!seat.slid && t > T.align) { seat.slid = true; play('part.slide', 0.8); }
        if (T.two && seat.slid && t > T.again && t - dt <= T.again) play('part.slide', 0.9);
        if (!seat.latched && t > T.snap - LATCH_HIT) { seat.latched = true; play('part.latch', 1); if (l.slot === 'panels') setTimeout(() => play('part.latch', 0.8), 110); }
        w.goal.copy(w.mount).addScaledVector(w.ins, up);
        const blend = calm ? 1 : MathUtils.smoothstep(t, 0, T.align + 0.1);
        if (l.slot !== 'panels') { l.p.lerpVectors(seat.from, w.goal, blend); l.p.y += Math.sin(blend * Math.PI) * 0.012; }
        l.split = Math.max(l.split, blend);
        l.lean.multiplyScalar(Math.exp(-14 * dt));
        l.dLean.set(0, 0);
        l.v.set(0, 0, 0);
        if (t >= T.snap) {
          Object.assign(screws, { t: 0, n: 0, slot: l.slot, ids: man!.parts[l.id]!.screws, each: T.screw });
          // The light sits on the side of the plate that the player sees.
          let best = -9;
          const half = mountOf(man!, ff, l.slot).padM;
          for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
            const d = w.a.set(x, 0, y).applyQuaternion(w.q).dot(w.b.copy(st.camera.position).sub(w.mount));
            if (d > best) { best = d; lampAt.set(x * (half[0]! / 2 - 0.0025), 0.0072, y * (half[1]! / 2 - 0.0025)); }
          }
          act({ do: 'seated' });
          up = 0;
        }
      } else if (!installed) {
        let k = 170 / heavy;
        const where = inHand ? now.hand!.over : null;
        if (inHand) {
          const free = point.mode === 'press' || point.mode === 'follow';
          const under = free ? mountUnder(l.slot, l.id, where) : now.hand!.by === 'key' ? l.slot : null;
          readMount(ff, l.slot, 1, l.id);
          if (under !== where && live) act({ do: 'aim', mount: under });
          const right = under === l.slot;
          if (right && l.slot !== 'panels') w.goal.copy(w.mount).addScaledVector(w.ins, w.hover);
          else if (right) w.goal.copy(FIX).addScaledVector(w.a.copy(st.camera.position).sub(FIX).setY(0).normalize(), 0.2);
          else if (free) {
            // The hand moves in the view plane; its depth slides from the tray's to the mount's on the way over.
            const cam = st.camera;
            w.ray.setFromCamera(w.ndc.set(point.x, point.y), cam);
            w.a.copy(w.home).project(cam);
            w.b.copy(w.mount).addScaledVector(w.ins, w.hover).project(cam);
            const span = Math.max(1e-3, (w.b.x - w.a.x) ** 2 + (w.b.y - w.a.y) ** 2);
            const along = MathUtils.clamp(((point.x - w.a.x) * (w.b.x - w.a.x) + (point.y - w.a.y) * (w.b.y - w.a.y)) / span, 0, 1);
            const dTray = w.a.copy(w.home).sub(cam.position).length();
            const dMount = w.a.copy(w.mount).addScaledVector(w.ins, w.hover).sub(cam.position).length();
            w.goal.copy(w.ray.ray.direction).multiplyScalar(MathUtils.lerp(dTray, dMount, along) - 0.01).add(cam.position);
            w.goal.y = Math.max(w.goal.y, w.home.y + 0.03);
            if (under) { // the wrong mount pushes it off, and it quivers
              readMount(ff, under);
              w.a.copy(w.mount).addScaledVector(w.ins, 0.085);
              w.goal.lerp(w.a, 0.7);
              if (!calm) w.goal.x += 0.0016 * Math.sin(time * 58);
              readMount(ff, l.slot, 1, l.id);
            }
          } else w.goal.copy(w.home).add(w.a.set(0, LIFT + 0.012 * Math.sin(time * 1.6), 0));
          k = MathUtils.lerp(22 / heavy, (right ? 230 : 170) / heavy, MathUtils.smoothstep(l.since, 0, 0.3 + l.kg * 0.14)); // it takes a moment to take the weight
        } else {
          w.goal.copy(w.home);
          k = MathUtils.lerp(40, 130 / Math.sqrt(heavy), MathUtils.smoothstep(l.since, 0, 0.3));
        }
        const flat = Math.hypot(l.p.x - w.home.x, l.p.z - w.home.z);
        const clear = w.home.y + l.cell.clear;
        if (l.removing && known) {
          if (w.a.copy(l.p).sub(w.mount).dot(w.ins) < w.hover) w.goal.copy(w.mount).addScaledVector(w.ins, w.hover + 0.03);
          else l.removing = false;
        } else if (inHand) {
          if (l.p.y < clear && flat < 0.05) { w.goal.x = w.home.x; w.goal.z = w.home.z; w.goal.y = Math.max(w.goal.y, clear + 0.03); } // up out of the foam first
        } else if (flat > 0.0035) w.goal.y = w.home.y + (l.cell.clear + 0.02) * MathUtils.smoothstep(flat, 0.002, 0.03) + 0.004;
        const parted = inHand && where === l.slot ? 1 : 0;
        l.split = calm ? parted : MathUtils.damp(l.split, parted, 7, dt);
        const wants = inHand ? now.hand!.step : 0;
        l.turn = calm ? wants : MathUtils.damp(l.turn, wants < l.turn - 1.5 ? wants + 4 : wants, 13, dt);
        if (l.turn > 3.98) l.turn -= 4;
        if (calm && !l.resting) { l.p.copy(w.goal); l.v.set(0, 0, 0); } else if (!l.resting) {
          const c = 2 * (inHand ? 0.82 : 0.9) * Math.sqrt(k);
          for (let i = 0; i < 2; i++) {
            l.v.addScaledVector(w.a.copy(w.goal).sub(l.p), (k * dt) / 2).multiplyScalar(Math.exp((-c * dt) / 2));
            l.p.addScaledVector(l.v, dt / 2);
          }
          // It hangs from the fingers: speed drags the bottom behind, and it swings a little when it stops. Weight hangs still.
          const hang = inHand && !where ? 0.42 / heavy : 0;
          const lx = MathUtils.clamp(l.v.z * hang, -0.3, 0.3);
          const lz = MathUtils.clamp(-l.v.x * hang, -0.3, 0.3);
          l.dLean.x += ((lx - l.lean.x) * 130 / Math.sqrt(heavy) - l.dLean.x * 9) * dt;
          l.dLean.y += ((lz - l.lean.y) * 130 / Math.sqrt(heavy) - l.dLean.y * 9) * dt;
          l.lean.addScaledVector(l.dLean, dt);
        }
        if (!inHand && !l.resting && !l.removing && l.p.distanceTo(w.home) < 0.0025) {
          l.resting = true;
          l.v.set(0, 0, 0); l.lean.set(0, 0); l.dLean.set(0, 0); l.split = 0;
          play('part.set', 0.7 + Math.min(0.3, l.kg * 0.15), w.home);
        }
        if (l.resting) { l.p.copy(w.home); l.lean.set(0, slide.v * 0.02); }
      } else { up = 0; l.p.copy(w.mount); l.split = 1; }
      // Upright in the tray and in the hand; it takes the mount's own bearing as it comes up to it.
      const held = seating || l.removing || installed || (inHand && now.hand!.over === l.slot);
      const near = seating || l.removing || installed ? 1 : held ? MathUtils.smoothstep(1 - (l.p.distanceTo(w.a.copy(w.mount).addScaledVector(w.ins, w.hover)) - 0.02) / 0.16, 0, 1) : 0;
      LEAN.setFromAxisAngle(X, l.lean.x).multiply(LEAN_Z.setFromAxisAngle(Z, l.lean.y));
      if (l.slot === 'panels') {
        for (const n of [1, 2] as const) {
          const g = l.groups[n - 1];
          if (!g || !readMount(ff, 'panels', n)) continue;
          w.a.set(n === 1 ? WING : -WING, n === 1 ? 0 : 0.0095, 0).applyQuaternion(LEAN).add(l.p);
          w.b.copy(w.mount).addScaledVector(w.ins, up);
          const k = MathUtils.smootherstep(l.split, 0, 1);
          g.position.lerpVectors(w.a, w.b, k);
          g.position.addScaledVector(w.ins, 0.12 * Math.sin(k * Math.PI)); // round the corners, not through them
          g.quaternion.copy(LEAN).slerp(w.q, k);
        }
      } else if (l.groups[0]) {
        l.groups[0].position.copy(l.p);
        l.groups[0].quaternion.copy(LEAN).multiply(w.q2.identity().slerp(w.q, near)).multiply(SPIN.setFromAxisAngle(Y, (l.turn * Math.PI) / 2));
      }
    }
    // A part fitted with a quarter turn keeps it.
    for (const x of ['camera', 'radio'] as const) { const o = names.current.get(`shown_${x}`); if (o && !finished) o.rotation.y = ((now.doc.installed[x]?.step ?? 0) * Math.PI) / 2; }

    // ---- the lead: from the bay to the part, plugged in with a click ----
    const wired = now.seating?.id ?? (now.framing || !lookIn ? undefined : now.doc.installed[now.slot]?.partId);
    const socket = wired ? man?.parts[wired]?.connectors?.[0] : undefined;
    if (leadRef.current && plugRef.current) {
      const shown = Boolean(socket) && !finished && now.slot !== 'panels';
      leadRef.current.visible = plugRef.current.visible = shown;
      const m = shown ? readMount(ff, now.slot, 1, wired) : null;
      if (m && socket) {
        const g = now.seating ? loose.get(wired!)?.groups[0] : null;
        const pos = g ? g.position : w.mount;
        w.q2.copy(g ? g.quaternion : w.q);
        if (!g) w.q2.multiply(SPIN.setFromAxisAngle(Y, ((now.doc.installed[now.slot]?.step ?? 0) * Math.PI) / 2));
        w.c.set(...socket.at).applyQuaternion(w.q2).add(pos);
        w.d.set(...socket.out).applyQuaternion(w.q2);
        const front = Math.abs(m.insert[2]) > 0.5;
        const facing = front && w.d.dot(w.ins) > 0.5;
        // Leads that end up behind the part go in first; the ones that face the player go in last, where they can be seen.
        const ask = now.seating ? (facing ? 0 : MathUtils.clamp((seat.t - 0.02) / Math.max(0.05, T.align), 0, 1)) : now.securing ? (screws.t < 0 ? 1 : facing ? MathUtils.clamp((screws.t - 0.05) / 0.3, 0, 1) : 1) : 1;
        lead.k = ask;
        if (!lead.clicked && ask >= 1) { lead.clicked = true; play('relay.click', 0.45); }
        const side = m.position[0] > 0 ? -1 : 1;
        if (front) w.a.set(m.position[0] + side * (m.padM[0]! / 2 + 0.004), m.position[1] + 0.012, 0.03);
        else w.a.set(0.028, m.position[1] - Math.sign(m.position[1]) * 0.075, 0.02);
        w.a.applyMatrix4(body.current!.matrixWorld);
        w.goal.copy(w.a).addScaledVector(w.ins, 0.05); // hanging out of the bay until it is taken
        const k = MathUtils.smootherstep(lead.k, 0, 1);
        w.b.lerpVectors(w.goal, w.c.addScaledVector(w.d, 0.0035), k);
        w.home.copy(w.ins).lerp(w.d, k).normalize();
        const sig = `${w.b.x.toFixed(4)}${w.b.y.toFixed(4)}${w.b.z.toFixed(4)}${w.a.x.toFixed(4)}`;
        if (sig !== lead.sig) {
          lead.sig = sig;
          bendLead(glow.lead, w.a, w.goal.copy(w.ins).multiplyScalar(0.028), w.c.copy(w.b).addScaledVector(w.home, 0.004), w.d.copy(w.home).multiplyScalar(0.022));
          glow.lead.computeBoundingSphere();
        }
        plugRef.current.position.copy(w.b);
        plugRef.current.quaternion.setFromUnitVectors(Y, w.home);
      }
    }

    // ---- screws, a turn and a click each ----
    const known = readMount(ff, now.slot, 1, now.doc.installed[now.slot]?.partId) !== null;
    const fittedHere = Boolean(now.doc.installed[now.slot]);
    if (now.securing && screws.t >= 0) {
      moving = true;
      screws.t += dt;
      const count = calm ? 0 : screws.ids.length;
      cross(count).forEach((which, i) => {
        const n = names.current.get(screws.ids[which]!);
        if (!n) return;
        const k = MathUtils.clamp((screws.t - (0.12 + i * screws.each)) / (screws.each * 0.92), 0, 1);
        proudScrew(n, PROUD * (1 - k * k * (3 - 2 * k)), -k * k * 9.4);
      });
      if (screws.n < count && screws.t > 0.12 + screws.each * (screws.n + 0.9)) { screws.n++; play('torque.click', 0.7); z.vt += screws.n % 2 ? 0.012 : -0.012; }
      if (screws.n >= count && (count > 0 || calm || screws.t > 0.3) && (lead.clicked || !socket)) {
        for (const id of screws.ids) { const n = names.current.get(id); if (n) proudScrew(n, 0, 0); }
        screws.t = -1; flash.current = 1; act({ do: 'home' });
      }
    }

    // ---- the light on the plate ----
    flash.current = Math.max(0, flash.current - dt / 1.6);
    if (lamp.current && known) {
      const busyNow = now.seating !== null || now.securing !== null;
      lamp.current.visible = !finished && now.slot !== 'panels' && now.power === 'off' && lookIn && (fittedHere || busyNow);
      lamp.current.position.copy(w.mount).add(w.a.copy(lampAt).applyQuaternion(w.q));
      lamp.current.quaternion.copy(w.q);
      const on = (busyNow ? (calm || time % 0.4 < 0.22 ? 3.2 : 0.3) : 2.6 + flash.current * 5) / look.now.exposure;
      if (busyNow) glow.lamp.color.setRGB(on, on * 0.42, on * 0.05); else glow.lamp.color.setRGB(on * 0.08, on, on * 0.36);
    }

    // ---- power-on ----
    if (now.power === 'starting' && r === 0) {
      wake.t += dt;
      if (wake.n === 0 && wake.t > 0.14) { wake.n = 1; play('relay.click'); }
      if (wake.t > (calm ? 0.5 : 1.7)) { wake.t = 0; wake.n = 0; play('holddown.release'); z.v = -0.05; z.vt = 0.09; act({ do: 'powered' }); }
    } else if (now.power === 'opening') {
      wake.t += dt;
      const k = calm ? 1 : wake.t / OPEN_SECONDS;
      while (wake.n < MARKS.length && parts.panels !== 'panels-small' && k >= MARKS[wake.n]![0]) {
        const [, cue, g] = MARKS[wake.n++]!;
        play(cue, g);
        if (cue === 'hinge.lock') { z.vt += 0.05; camera.shake(0.06); }
      }
      deploy.current = Math.min(1, k);
      if (k >= 1) act({ do: 'locked' });
    } else if (now.power === 'on') deploy.current = 1;
    else deploy.current = calm ? 0 : Math.max(0, deploy.current - dt / 1.5);

    // ---- nothing moves: the shadows may rest ----
    const l = last.current;
    if (l.turn !== table.angle || l.open !== deploy.current || flash.current > 0 || Math.abs(z.v) + Math.abs(z.vt) > 1e-4) moving = true;
    l.turn = table.angle; l.open = deploy.current;
    l.quiet = moving ? 0 : l.quiet + dt;
    look.still = l.quiet > 0.4;

    // ---- glow ----
    const u = glow.ring.uniforms;
    const held = now.hand;
    const wrong = held?.over && held.over !== held.slot ? held.over : null;
    const ringSlot = wrong ?? now.slot;
    const idle = live && !held && !busy(now) && now.power === 'off' && !fittedHere && !finished;
    const cadet = useGameSettings.getState().presentation === 'cadet';
    (u.uColor!.value as Color).lerpColors(BRASS, wrong ? NO : GO, wrong ? 1 : MathUtils.smoothstep(flash.current, 0, 0.25));
    u.uOn!.value = Math.max(MathUtils.damp(u.uOn!.value as number, live && held ? 1 : idle && !now.framing ? (cadet ? 0.75 : 0.4) : 0, 8, dt), live ? flash.current ** 2 : 0);
    u.uNear!.value = MathUtils.damp(u.uNear!.value as number, held?.over || flash.current > 0 ? 1 : 0, 12, dt);
    u.uT!.value = calm ? 0.65 : time;
    if (ring.current && !finished) {
      let m = readMount(ff, ringSlot);
      if (m && ringSlot === 'panels' && w.a.copy(st.camera.position).sub(w.mount).dot(w.ins) < 0) m = readMount(ff, 'panels', 2);
      if (m) (u.uHalf!.value as Vector2).set(m.padM[0]! / 2, m.padM[1]! / 2);
      ring.current.visible = (u.uOn!.value as number) > 0.01 && frame.stage === 0;
      ring.current.position.copy(w.mount).addScaledVector(w.up, 0.0035);
      ring.current.quaternion.copy(w.q).multiply(FLAT);
    }
    const v = glow.pad.uniforms;
    const seen = useCorner.getState().look;
    const eyed = !finished && seen && !held ? loose.get(seen) : undefined;
    v.uOn!.value = MathUtils.damp(v.uOn!.value as number, eyed?.resting ? 0.9 : 0, 10, dt);
    v.uT!.value = u.uT!.value;
    if (pad.current) {
      pad.current.visible = (v.uOn!.value as number) > 0.01 && slide.x < 0.05;
      if (eyed) { pad.current.position.set(TRAY_AT.x + eyed.cell.x, TRAY_AT.y + 0.0735, TRAY_AT.z + eyed.cell.z); (v.uHalf!.value as Vector2).set(eyed.cell.w / 2 + 0.002, eyed.cell.d / 2 + 0.002); }
    }
  });

  return (
    <group visible={mine}>
      <group ref={sat} position={FIX}>
        {/* Camera end up: gravity helps, and the lens is what you see. */}
        <group position-y={ff === '1U' ? -SHORT : 0}>
          <group ref={body} rotation-z={Math.PI}>
            <Satellite
              formFactor={ff} parts={parts} drive={deploy} apart={finished ? undefined : ORDER} closed={finished} tapes={false} off={finished ? undefined : off} power={s.power !== 'off' || pulse ? 'on' : 'off'}
              onNodes={(n) => { names.current = n; setReady(true); }}
            />
          </group>
        </group>
      </group>
      {live && <TrayCase />}
      {live && man && cells.length > 0 && <group ref={trayRef} visible={false}><Tray cells={cells} /></group>}
      {live && man && cells.map((c) => <LoosePart key={c.id} cell={c} panels={trayed === 'panels'} screws={man.parts[c.id]!.screws} tall={man.parts[c.id]!.bounds} loose={loose} grab={grab} />)}
      {flyers.map((f, i) => <group key={`${f.id}${f.n}`} ref={(g) => { frame.groups[i] = g; }}><PartObject id={f.id} side={f.n === 1 ? 'px' : 'nx'} ff={s.framing?.to ?? ff} /></group>)}
      {!finished && <mesh ref={leadRef} geometry={glow.lead} material={sharedMaterial('wire_white')} visible={false} frustumCulled={false} />}
      {!finished && <mesh ref={plugRef} geometry={glow.plug} material={sharedMaterial('chip_black')} visible={false} />}
      <mesh ref={lamp} geometry={glow.bulb} material={glow.lamp} visible={false} />
      <mesh ref={ring} geometry={glow.geo} material={glow.ring} visible={false} renderOrder={7} />
      <mesh ref={pad} geometry={glow.geo} material={glow.pad} visible={false} rotation-x={-Math.PI / 2} renderOrder={7} />
      <Dust />
    </group>
  );
}

/** Puts a screw so far out along its own axis, turned by so much. Its seat is remembered the first time. */
function proudScrew(n: Object3D, out: number, turn: number): void {
  const at = (n.userData.seat ??= { p: n.position.clone(), q: n.quaternion.clone() }) as { p: Vector3; q: Quaternion };
  n.quaternion.copy(at.q).multiply(SCREW.setFromAxisAngle(Y, turn));
  n.position.copy(ALONG.set(0, out, 0).applyQuaternion(at.q)).add(at.p);
}

/** A part of the tray with a generous invisible handle. Its place is written every frame by the bench. */
function LoosePart({ cell, panels, screws, tall, loose, grab }: {
  cell: Cell; panels: boolean; screws: readonly string[]; tall: { min: number[]; max: number[] }; loose: Map<string, Loose>; grab: (e: ThreeEvent<PointerEvent>, id: string) => void;
}): React.JSX.Element {
  const gl = useThree((st) => st.gl);
  const set = (n: number) => (g: Group | null): void => { const l = loose.get(cell.id); if (l) l.groups[n] = g; };
  const free = (): boolean => { const s = useCorner.getState().s; return !busy(s) && !s.hand && s.power === 'off'; };
  const ready = useMemo(() => (o: Object3D): void => { o.traverse((x) => { if (screws.includes(x.name)) proudScrew(x, PROUD, 0); }); }, [screws]);
  const h = panels ? 0.05 : tall.max[1]! - tall.min[1]! + 0.02;
  return (
    <>
      <group ref={set(0)} visible={false}>
        <group><PartObject id={cell.id} onReady={ready} /></group>
        <mesh
          position={[panels ? -WING : 0, panels ? 0.01 : (tall.max[1]! + tall.min[1]!) / 2, 0]} onPointerDown={(e) => grab(e, cell.id)}
          onPointerOver={() => { if (free()) { gl.domElement.style.cursor = 'grab'; useCorner.setState({ look: cell.id }); } }}
          onPointerOut={() => { gl.domElement.style.cursor = ''; if (useCorner.getState().look === cell.id) useCorner.setState({ look: null }); }}
        >
          <boxGeometry args={[cell.w + 0.012, h, cell.d + 0.012]} />
          <meshBasicMaterial colorWrite={false} depthWrite={false} />
        </mesh>
      </group>
      {panels && <group ref={set(1)} visible={false}><PartObject id={cell.id} side="nx" /></group>}
    </>
  );
}
/** Share of the opening, cue, gain. */
const MARKS: [number, string, number][] = [[0, 'hinge.swing', 0.8], [0.44, 'hinge.swing', 0.6], [0.62, 'hinge.lock', 0.9], [0.97, 'hinge.lock', 1]];
/** The foam comes up out of its case before it goes over the rim. */
const over_ = (x: number): number => MathUtils.smoothstep(x, 0, 0.09) * 0.085;
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
const FLAT = new Quaternion().setFromAxisAngle(X, -Math.PI / 2);
const LEAN = new Quaternion();
const LEAN_Z = new Quaternion();
const SPIN = new Quaternion();
const SCREW = new Quaternion();
const ALONG = new Vector3();
