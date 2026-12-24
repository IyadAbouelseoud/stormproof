// The satellite on its turntable and the loose part beside it: how they move, weigh, seat and wake up.
// corner.ts says what may happen; this file plays it out. Title and hangar both show it.
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { create } from 'zustand';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import {
  AdditiveBlending, Color, CylinderGeometry, MathUtils, Mesh, MeshBasicMaterial, PlaneGeometry, Quaternion, Raycaster, ShaderMaterial, Vector2, Vector3, type Group, type Object3D,
} from 'three';
import { audio } from '../../audio';
import { camera } from '../../core/camera';
import { SITE, type PartSlot } from '../../core/contracts';
import { crew, samePlayer, stationOf, useCrew } from '../../core/crew';
import { reducedMotion } from '../../core/settings';
import { useMission } from '../../../store';
import { Dust } from '../../look/Dust';
import { look } from '../../look';
import { hallNodes } from '../../places/Hall';
import { FINISHED_PARTS, PartObject, Satellite } from '../../satellite/Satellite';
import { nextStep, start, type Corner } from './corner';
import { LOOSE, SLOTS, act, useCorner } from './store';

const FIX = new Vector3(...SITE.fixture.center);
/** Where the loose part lies if the hall has no tray for it. */
const TRAY = new Vector3(-1.62, 0.985, 0.16);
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

const play = (cue: string, gain = 1, at: Vector3 = FIX): void => audio.play(cue, { gain, at: at.toArray() });
export const mayUse = (control: string): boolean => {
  if (!useMission.getState().teamMode) return true;
  const h = useCrew.getState().holder;
  return h === 'table' || samePlayer(h, stationOf(control));
};
export const askFor = (control: string): void => { void crew.handTo(stationOf(control), { key: 'handover.control', params: {}, en: '' }); };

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
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

// ---- brass glow round a mount or a tray ---------------------------------------------------------
const BRASS = new Color().setRGB(0.58, 0.352, 0.103);
const GO = new Color().setRGB(0.1, 0.62, 0.3);
function glowMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    uniforms: { uOn: { value: 0 }, uNear: { value: 0 }, uT: { value: 0 }, uHalf: { value: 0.0425 }, uColor: { value: BRASS.clone() } },
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `uniform float uOn, uNear, uT, uHalf; uniform vec3 uColor; varying vec2 vP;
      void main() {
        vec2 q = abs( vP ) - uHalf + 0.008; float d = length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 ) - 0.008;
        float w = mix( 0.0011, 0.0016, uNear );
        float line = exp( - ( d / w ) * ( d / w ) );
        float halo = exp( - max( d, 0.0 ) / mix( 0.006, 0.011, uNear ) ) * step( -0.0006, d ) * 0.32;
        float breath = mix( 0.82 + 0.18 * sin( uT * 2.4 ), 1.0, uNear );
        gl_FragColor = vec4( uColor * ( line + halo ) * uOn * breath * mix( 1.1, 2.3, uNear ), 1.0 );
      }`,
  });
}

/** While we travel, the scene we leave and the one we enter both hold a bench: only the newest that is ready shows. */
const useBenches = create<{ ids: string[] }>(() => ({ ids: [] }));

interface Hold {
  p: Vector3; v: Vector3;
  /** Lean, as rotation about world x and z, on its own loose spring. */
  lean: Vector2; dLean: Vector2;
  since: number;
  resting: boolean;
}

/** The title shows the satellite whole and asleep, whatever is still lying in the trays of the build. */
const FINISHED: Corner = start([], SLOTS);

export function BenchSet({ live, finished = false }: { live: boolean; finished?: boolean }): React.JSX.Element {
  const chosen = useMission((s) => s.design.parts);
  const parts = finished ? FINISHED_PARTS : chosen;
  const design = useMission((s) => s.design.formFactor);
  const ff = finished ? '3U' : design;
  const s = useCorner((c) => (finished ? FINISHED : c.s));
  // The part this bench is about: in the hand, on its way in, in the tray, or the last one fitted.
  const loose: PartSlot = s.seating ?? s.hand?.slot ?? s.tray[0] ?? s.fitted.at(-1) ?? 'camera';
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

  const sat = useRef<Group>(null);
  const hand = useRef<Group>(null);
  const ring = useRef<Mesh>(null);
  const pad = useRef<Mesh>(null);
  const names = useRef<Map<string, Object3D>>(new Map());
  const hover = useRef(HOVER);
  const deploy = useRef(s.power === 'on' ? 1 : 0);
  const settle = useRef({ y: 0, v: 0, tilt: 0, vt: 0 });
  const hold = useRef<Hold>({ p: TRAY.clone(), v: new Vector3(), lean: new Vector2(), dLean: new Vector2(), since: 0, resting: true }).current;
  /** Pointer in normalised device coordinates, and how the part is being carried. */
  const point = useRef({ x: 0, y: 0, mode: 'none' as 'none' | 'press' | 'follow' | 'float', t0: 0, x0: 0, y0: 0, id: -1 }).current;
  const seat = useRef({ t: -1, from: new Vector3(), latched: false, slid: false }).current;
  const screws = useRef({ t: -1, n: 0 }).current;
  const wake = useRef({ t: -1, n: 0 }).current;
  const button = useRef(0);
  /** The light on the mounting plate: amber while a part goes in, green once its screws are home. */
  const lamp = useRef<Mesh>(null);
  const lampAt = useRef(new Vector3(0.039, 0.0072, 0)).current;
  const flash = useRef(0);
  const removing = useRef(false);
  const glow = useMemo(() => ({ ring: glowMaterial(), pad: glowMaterial(), geo: new PlaneGeometry(0.16, 0.16), lamp: new MeshBasicMaterial(), bulb: new CylinderGeometry(0.0034, 0.0034, 0.0026, 18) }), []);
  useEffect(() => () => { glow.ring.dispose(); glow.pad.dispose(); glow.geo.dispose(); glow.lamp.dispose(); glow.bulb.dispose(); }, [glow]);

  // ---- geometry of the moment ----
  const w = useRef({ mount: new Vector3(), out: new Vector3(0, 1, 0), q: new Quaternion(), tray: TRAY.clone(), goal: new Vector3(), a: new Vector3(), b: new Vector3(), ray: new Raycaster(), q2: new Quaternion() }).current;
  const readMount = (): boolean => {
    const n = names.current.get(`socket_${loose}_1`);
    if (!n) return false;
    n.updateWorldMatrix(true, false);
    n.matrixWorld.decompose(w.mount, w.q, w.a);
    w.out.set(0, 1, 0).applyQuaternion(w.q);
    return true;
  };
  const readTray = (): void => {
    const n = hallNodes.get(`tray_${loose}`);
    if (n) n.getWorldPosition(w.tray);
    else w.tray.copy(TRAY);
  };
  /** Distance of the pointer from the mount, 1 = edge of the catch. Generous, and more so on a small screen. */
  const mountDistance = (): number => {
    const { camera: cam, size } = get();
    if (!readMount()) return 9;
    w.a.copy(w.mount).addScaledVector(w.out, hover.current * 0.45).project(cam);
    const m = Math.min(size.width, size.height);
    return Math.hypot(((w.a.x - point.x) * size.width) / 2, ((w.a.y - point.y) * size.height) / 2) / (m * (size.width < 700 ? 0.17 : 0.13));
  };

  // ---- hands on the canvas ----
  useEffect(() => {
    if (!live) return undefined;
    const el = gl.domElement;
    const unlock = camera.lockLook();
    let turn: { id: number; x: number; t: number } | null = null;
    let from = { x: 0, y: 0 };
    const ndc = (e: PointerEvent): void => {
      const r = el.getBoundingClientRect();
      point.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      point.y = -(((e.clientY - r.top) / r.height) * 2 - 1);
    };
    const down = (e: PointerEvent): void => {
      ndc(e);
      from = { x: e.clientX, y: e.clientY };
      if (e.isPrimary && e.button === 0) turn = { id: e.pointerId, x: e.clientX, t: performance.now() };
    };
    const move = (e: PointerEvent): void => {
      if (e.isPrimary) ndc(e);
      if (!turn || turn.id !== e.pointerId || point.mode === 'press') return;
      const now = performance.now();
      const da = ((e.clientX - turn.x) / Math.max(320, Math.min(el.clientWidth, el.clientHeight))) * 4.4;
      const dt = Math.max(4, now - turn.t) / 1000;
      table.goal = null;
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
    /** With a part already in the hand, a tap places it (on the mount) or puts it back (anywhere else). */
    const click = (e: MouseEvent): void => {
      if ((point.mode !== 'follow' && point.mode !== 'float') || performance.now() - point.t0 < 340) return;
      if (Math.hypot(e.clientX - from.x, e.clientY - from.y) > 9) return;
      const h = useCorner.getState().s.hand;
      point.mode = 'none';
      if (!h) return;
      act(mountDistance() < 1 ? { do: 'place', mount: h.slot } : { do: 'drop' });
    };
    const key = (e: KeyboardEvent): void => {
      const at = e.target as HTMLElement | null;
      if (at?.closest?.('input, textarea, select, [role=dialog]') || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { table.nudge(e.key === 'ArrowLeft' ? -1 : 1, e.repeat ? 130 : 320); e.preventDefault(); }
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
      if (useCorner.getState().s.hand) act({ do: 'drop' });
      point.mode = 'none';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, gl]);

  const grab = (e: ThreeEvent<PointerEvent>): void => {
    const now = useCorner.getState().s;
    if (!live || e.button !== 0 || now.hand || now.power !== 'off' || !now.tray.includes(loose)) return;
    e.stopPropagation();
    if (!mayUse(`part.${loose}`)) { askFor(`part.${loose}`); return; }
    Object.assign(point, { mode: 'press', id: e.pointerId, t0: performance.now(), x0: e.clientX, y0: e.clientY });
    act({ do: 'pick', slot: loose, by: 'drag' });
  };

  // ---- what each event sounds and feels like ----
  useEffect(() => {
    const { kind, n } = s.note;
    if (n === 0) return;
    if (kind === 'lifted') { play('part.lift', 1, w.tray); hold.since = 0; hold.resting = false; removing.current = false; if (point.mode === 'none') point.mode = 'float'; }
    if (kind === 'near') play('part.near', 0.6);
    if (kind === 'returned' || kind === 'wrong') { hold.since = 0; point.mode = 'none'; }
    if (kind === 'seating') { seat.t = 0; seat.from.copy(hold.p); seat.latched = seat.slid = false; point.mode = 'none'; }
    if (kind === 'latched') {
      // The light sits on the side of the plate that the player sees.
      const eye = get().camera.position;
      let best = -9;
      for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const d = w.a.set(x, 0, y).applyQuaternion(w.q).dot(w.b.copy(eye).sub(w.mount));
        if (d > best) { best = d; lampAt.set(x * 0.039, 0.0072, y * 0.039); }
      }
      if (reducedMotion()) { flash.current = 1; act({ do: 'home' }); }
      screws.t = reducedMotion() ? -1 : 0;
      screws.n = 0;
      settle.current.v = -0.085;
      settle.current.vt = 0.05;
      camera.shake(0.12);
      setTimeout(() => play('fixture.answer', 0.8), 60);
    }
    if (kind === 'removed') { play('part.lift'); readMount(); hold.p.copy(w.mount); hold.v.set(0, 0, 0); hold.lean.set(0, 0); hold.since = 0; hold.resting = false; removing.current = true; screws.t = -1; }
    if (kind === 'power') { wake.t = 0; wake.n = 0; }
    if (kind === 'power' || kind === 'power-early') { play('switch.press', 1, w.tray); button.current = 1; }
    if (kind === 'power-off') { play('relay.click'); wake.t = -1; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.note.n]);
  const hum = useRef<(() => void) | null>(null);
  const roll = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (s.power === 'off') { hum.current?.(); hum.current = null; } else if (!hum.current) {
      if (live && audio.has('wheel.spinup')) play('wheel.spinup', 0.5);
      hum.current = audio.loop('wheel.hum', { at: [...SITE.fixture.center], gain: 0.22, fade: 4 });
    }
  }, [s.power, live]);
  useEffect(() => () => { hum.current?.(); hum.current = null; roll.current?.(); roll.current = null; }, []);

  const lastDetent = useRef(0);
  const last = useRef({ turn: 9, open: 0, quiet: 0 });
  useEffect(() => () => { look.still = false; }, []);
  useFrame((st, raw) => {
    if (!mine) return;
    const dt = Math.min(raw, 1 / 20);
    const now = finished ? FINISHED : useCorner.getState().s;
    const calm = reducedMotion();
    const time = st.clock.elapsedTime;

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
      if (spinning && !roll.current) roll.current = audio.loop('turn.roll', { at: [...SITE.fixture.center], gain: 0.5, fade: 0.25 });
      if (!spinning && roll.current) { roll.current(); roll.current = null; }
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
    if (sat.current) {
      sat.current.position.set(FIX.x, FIX.y + MathUtils.clamp(z.y, -0.0022, 0.0022), FIX.z);
      sat.current.rotation.set(z.tilt * 0.9, table.angle, z.tilt * 0.7);
      sat.current.updateMatrixWorld();
    }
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

    // ---- the part ----
    readTray();
    const known = readMount();
    const carrying = now.hand !== null;
    const fittedHere = now.fitted.includes(loose);
    if (hand.current) hand.current.visible = !fittedHere && known;
    // Shown only once it is in, so nothing is rebuilt at the moment it latches.
    for (const slot of LOOSE) {
      const o = names.current.get(`shown_${slot}`);
      if (o) o.visible = now.fitted.includes(slot);
    }
    hold.since += dt;

    if (now.seating && known) {
      seat.t += dt;
      const t = seat.t;
      const T = calm ? { align: 0.01, slide: 0.12, resist: 0.14, snap: 0.16 } : { align: 0.24, slide: 0.86, resist: 1.2, snap: 1.25 };
      let up = hover.current;
      if (t > T.align) up = MathUtils.lerp(hover.current, 0.0042, MathUtils.smootherstep(t, T.align, T.slide));
      if (t > T.slide) {
        const k = Math.min(1, (t - T.slide) / (T.resist - T.slide));
        up = MathUtils.lerp(0.0042, 0.0014, k * k) + (calm ? 0 : 0.00012 * Math.sin(t * 95) * Math.min(1, k * 2)); // the last millimetres push back
      }
      if (t > T.resist) up = MathUtils.lerp(0.0014, 0, Math.min(1, (t - T.resist) / (T.snap - T.resist)));
      if (!seat.slid && t > T.align) { seat.slid = true; play('part.slide', 0.8); }
      if (!seat.latched && t > T.snap - LATCH_HIT) { seat.latched = true; play('part.latch', 1); }
      w.goal.copy(w.mount).addScaledVector(w.out, up);
      const blend = calm ? 1 : MathUtils.smoothstep(t, 0, T.align + 0.1);
      hold.p.lerpVectors(seat.from, w.goal, blend);
      hold.p.y += Math.sin(blend * Math.PI) * 0.012;
      hold.lean.multiplyScalar(Math.exp(-14 * dt));
      hold.dLean.set(0, 0);
      hold.v.set(0, 0, 0);
      if (t >= T.snap) act({ do: 'seated' });
    } else if (!fittedHere) {
      let k = 170;
      if (carrying) {
        const free = point.mode === 'press' || point.mode === 'follow';
        const over = free ? mountDistance() < 1 : now.hand?.by === 'key';
        if ((now.hand!.over === loose) !== over) act({ do: 'aim', mount: over ? loose : null });
        if (over) w.goal.copy(w.mount).addScaledVector(w.out, hover.current);
        else if (free) {
          // The hand moves in the view plane; its depth slides from the tray's to the mount's on the way over.
          const cam = st.camera;
          w.ray.setFromCamera(new Vector2(point.x, point.y), cam);
          w.a.copy(w.tray).project(cam);
          w.b.copy(w.mount).addScaledVector(w.out, hover.current).project(cam);
          const span = Math.max(1e-3, (w.b.x - w.a.x) ** 2 + (w.b.y - w.a.y) ** 2);
          const along = MathUtils.clamp(((point.x - w.a.x) * (w.b.x - w.a.x) + (point.y - w.a.y) * (w.b.y - w.a.y)) / span, 0, 1);
          const dTray = w.a.copy(w.tray).sub(cam.position).length();
          const dMount = w.a.copy(w.mount).addScaledVector(w.out, hover.current).sub(cam.position).length();
          w.goal.copy(w.ray.ray.direction).multiplyScalar(MathUtils.lerp(dTray, dMount, along) - 0.01).add(cam.position);
          w.goal.y = Math.max(w.goal.y, w.tray.y + 0.03);
        } else w.goal.copy(w.tray).add(w.a.set(0, LIFT + 0.012 * Math.sin(time * 1.6), 0));
        k = MathUtils.lerp(22, over ? 230 : 170, MathUtils.smoothstep(hold.since, 0, 0.42)); // it takes a moment to take the weight
      } else {
        w.goal.copy(w.tray);
        k = MathUtils.lerp(40, 130, MathUtils.smoothstep(hold.since, 0, 0.3));
      }
      const flat = Math.hypot(hold.p.x - w.tray.x, hold.p.z - w.tray.z);
      const clear = w.tray.y + 0.084;
      if (removing.current && known) {
        // Straight out along the mount before it may go anywhere.
        if (w.a.copy(hold.p).sub(w.mount).dot(w.out) < hover.current) w.goal.copy(w.mount).addScaledVector(w.out, hover.current + 0.03);
        else removing.current = false;
      } else if (carrying) {
        if (hold.p.y < clear && flat < 0.05) { w.goal.x = w.tray.x; w.goal.z = w.tray.z; w.goal.y = Math.max(w.goal.y, clear + 0.03); } // up out of the foam first
      } else if (flat > 0.0035) w.goal.y = w.tray.y + 0.1 * MathUtils.smoothstep(flat, 0.002, 0.03) + 0.004;
      if (calm) { hold.p.copy(w.goal); hold.v.set(0, 0, 0); } else if (!hold.resting) {
        const c = 2 * 0.82 * Math.sqrt(k);
        for (let i = 0; i < 2; i++) {
          hold.v.addScaledVector(w.a.copy(w.goal).sub(hold.p), (k * dt) / 2).multiplyScalar(Math.exp((-c * dt) / 2));
          hold.p.addScaledVector(hold.v, dt / 2);
        }
        // It hangs from the fingers: speed drags the bottom behind, and it swings a little when it stops.
        const inHand = carrying && !now.hand?.over ? 1 : 0;
        const lx = MathUtils.clamp(hold.v.z * 0.34, -0.3, 0.3) * inHand;
        const lz = MathUtils.clamp(-hold.v.x * 0.34, -0.3, 0.3) * inHand;
        hold.dLean.x += ((lx - hold.lean.x) * 130 - hold.dLean.x * 9) * dt;
        hold.dLean.y += ((lz - hold.lean.y) * 130 - hold.dLean.y * 9) * dt;
        hold.lean.addScaledVector(hold.dLean, dt);
      }
      if (!carrying && !hold.resting && !removing.current && hold.p.distanceTo(w.tray) < 0.0025) {
        hold.resting = true;
        hold.v.set(0, 0, 0); hold.lean.set(0, 0); hold.dLean.set(0, 0);
        play('part.set', 0.9, w.tray);
      }
      if (hold.resting) hold.p.copy(w.tray);
    }
    if (hand.current && known) {
      hand.current.position.copy(hold.p);
      // Upright in the tray and in the hand; it takes the mount's own bearing as it comes over it.
      const near = now.seating || removing.current ? 1 : MathUtils.smoothstep(1 - (hold.p.distanceTo(w.a.copy(w.mount).addScaledVector(w.out, hover.current)) - 0.02) / 0.12, 0, 1);
      w.q2.copy(REST).slerp(w.q, near);
      hand.current.quaternion.setFromAxisAngle(X, hold.lean.x).multiply(LEAN_Z.setFromAxisAngle(Z, hold.lean.y)).multiply(w.q2);
    }

    // ---- four screws, a turn and a click each ----
    if (screws.t >= 0) {
      screws.t += dt;
      for (let i = 0; i < 4; i++) {
        const n = names.current.get(`screw_${i + 1}`);
        if (!n) continue;
        n.userData.q ??= n.quaternion.clone();
        const k = MathUtils.clamp((screws.t - (0.22 + i * 0.27)) / 0.25, 0, 1);
        n.quaternion.copy(n.userData.q as Quaternion).multiply(SPIN.setFromAxisAngle(Y, -k * k * 9.4));
        n.userData.y ??= n.position.y;
        n.position.y = (n.userData.y as number) + PROUD * (1 - k * k * (3 - 2 * k));
      }
      if (screws.t > 0.46 + screws.n * 0.27) { screws.n++; play('torque.click', 0.7); z.vt += screws.n % 2 ? 0.012 : -0.012; }
      if (screws.n >= 4) { screws.t = -1; flash.current = 1; act({ do: 'home' }); }
    }

    // ---- the light on the plate ----
    flash.current = Math.max(0, flash.current - dt / 1.6);
    if (lamp.current && known) {
      const busy = now.seating !== null || now.securing !== null;
      lamp.current.visible = fittedHere || busy;
      lamp.current.position.copy(w.mount).add(w.a.copy(lampAt).applyQuaternion(w.q));
      lamp.current.quaternion.copy(w.q);
      const on = (busy ? (calm || time % 0.3 < 0.17 ? 3.2 : 0.3) : 2.6 + flash.current * 5) / look.now.exposure;
      if (busy) glow.lamp.color.setRGB(on, on * 0.42, on * 0.05); else glow.lamp.color.setRGB(on * 0.08, on, on * 0.36);
    }

    // ---- power-on ----
    if (now.power === 'starting') {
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
    const moving = l.turn !== table.angle || l.open !== deploy.current || (!hold.resting && !fittedHere) || now.seating !== null || screws.t >= 0 || flash.current > 0 || Math.abs(z.v) + Math.abs(z.vt) > 1e-4;
    l.turn = table.angle; l.open = deploy.current;
    l.quiet = moving ? 0 : l.quiet + dt;
    look.still = l.quiet > 0.4;

    // ---- glow ----
    const u = glow.ring.uniforms;
    (u.uColor!.value as Color).lerpColors(BRASS, GO, MathUtils.smoothstep(flash.current, 0, 0.25));
    u.uOn!.value = Math.max(MathUtils.damp(u.uOn!.value as number, live && known && carrying ? 1 : 0, 8, dt), live ? flash.current ** 2 : 0);
    u.uNear!.value = MathUtils.damp(u.uNear!.value as number, now.hand?.over || flash.current > 0 ? 1 : 0, 12, dt);
    u.uT!.value = calm ? 0.65 : time;
    if (ring.current && known) {
      ring.current.visible = (u.uOn!.value as number) > 0.01;
      ring.current.position.copy(w.mount).addScaledVector(w.out, 0.0035);
      ring.current.quaternion.copy(w.q).multiply(FLAT);
    }
    const v = glow.pad.uniforms;
    v.uOn!.value = MathUtils.damp(v.uOn!.value as number, live && nextStep(now) === 'pick' && hold.resting ? 0.7 : 0, 6, dt);
    v.uT!.value = u.uT!.value;
    if (pad.current) { pad.current.visible = (v.uOn!.value as number) > 0.01; pad.current.position.set(w.tray.x, w.tray.y - 0.0185, w.tray.z); }
  });

  return (
    <group visible={mine}>
      <group ref={sat} position={FIX}>
        {/* Camera end up: gravity helps, and the lens is what you see. */}
        <group rotation-z={Math.PI} position-y={ff === '1U' ? -SHORT : 0}>
          <Satellite
            formFactor={ff} parts={parts} drive={deploy} apart={finished ? undefined : LOOSE} closed={finished} tapes={false} power={s.power === 'off' ? 'off' : 'on'}
            onNodes={(n, m) => {
              names.current = n;
              hover.current = Math.max(HOVER, m.parts[parts[loose] ?? '']?.travelM ?? 0);
              setReady(true);
            }}
          />
        </group>
      </group>
      <group ref={hand} visible={false}>
        {parts[loose] && <PartObject id={parts[loose]} onReady={(o) => { o.traverse((x) => { if (/^screw_\d$/.test(x.name)) x.position.y = (x.userData.y ??= x.position.y) as number + PROUD; }); }} />}
        {live && (
          <mesh
            position={[0, -0.02, 0]} onPointerDown={grab}
            onPointerOver={() => { if (s.tray.includes(loose) && s.power === 'off') gl.domElement.style.cursor = 'grab'; }}
            onPointerOut={() => { gl.domElement.style.cursor = ''; }}
          >
            <sphereGeometry args={[0.062, 12, 8]} />
            <meshBasicMaterial colorWrite={false} depthWrite={false} />
          </mesh>
        )}
      </group>
      <mesh ref={lamp} geometry={glow.bulb} material={glow.lamp} visible={false} />
      <mesh ref={ring} geometry={glow.geo} material={glow.ring} visible={false} renderOrder={7} />
      <mesh ref={pad} geometry={glow.geo} material={glow.pad} visible={false} rotation-x={-Math.PI / 2} renderOrder={7} />
      <Dust />
    </group>
  );
}
/** Share of the opening, cue, gain. */
const MARKS: [number, string, number][] = [[0, 'hinge.swing', 0.8], [0.44, 'hinge.swing', 0.6], [0.62, 'hinge.lock', 0.9], [0.97, 'hinge.lock', 1]];
const X = new Vector3(1, 0, 0);
const Y = new Vector3(0, 1, 0);
const Z = new Vector3(0, 0, 1);
const REST = new Quaternion();
const FLAT = new Quaternion().setFromAxisAngle(X, -Math.PI / 2);
const LEAN_Z = new Quaternion();
const SPIN = new Quaternion();
