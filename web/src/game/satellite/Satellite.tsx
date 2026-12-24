// The hero object, the same in every scene. Origin = body centre, long axis = y, camera end = -y, wings on +x and -x,
// access side +z, cells face -z when the wings are out. What each model offers (mounts, travel, screws, covers): manifest.ts.
//   <Satellite>    the whole one; `parts` with a slot missing shows the empty mount
//   <PartObject>   one loose part by catalogue id, for a tray, a rack or the hand
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { MathUtils, Quaternion, Vector3, type Group, type IUniform, type MeshStandardMaterial, type Object3D, type PerspectiveCamera } from 'three';
import type { FormFactor, PartSlot, SatelliteProps } from '../core/contracts';
import { releaseMaterial } from '../look';
import { loadModel, useLoaded } from '../look/models';
import { buildFar, buildLoose, buildNear, ghostTime, type Built, type Fitted } from './build';
import { INSIDE, fileOf, loadSatManifest, type SatManifest } from './manifest';
import { hingeAt } from './motion';
import { useQa } from './qa';

export { FINISHED_PARTS, loadSatManifest, mountOf, proud, type Mount, type PartFacts, type SatManifest } from './manifest';
export const BODY_M = { '1U': [0.1, 0.1135, 0.1], '3U': [0.1, 0.3405, 0.1], '6U': [0.2263, 0.3405, 0.1] } as const;

const wantedOf = (parts: SatelliteProps['parts'], closed: boolean): [PartSlot, string][] =>
  Object.entries(parts).filter((e): e is [PartSlot, string] => Boolean(e[1]) && !(closed && INSIDE.has(e[0] as PartSlot))).sort();
const loadNear = (m: SatManifest, ff: FormFactor, wanted: [PartSlot, string][]): Promise<{ frame: Group; fitted: Fitted[] }> =>
  Promise.all([
    loadModel(m.frames[ff].file),
    Promise.all(wanted.filter(([, id]) => m.parts[id]).map(([slot, id]) => loadModel(fileOf(m, id, ff)!).then((scene) => ({ slot, id, scene })))),
  ]).then(([frame, fitted]) => ({ frame, fitted }));
/** Everything the first frame needs. `closed` leaves out what sits behind the walls. */
export const preloadSatellite = (parts: SatelliteProps['parts'], { ff = '3U', closed = false }: { ff?: FormFactor; closed?: boolean } = {}): Promise<void> =>
  loadSatManifest().then((m) => loadNear(m, ff, wantedOf(parts, closed))).then(() => undefined);
const drop = (b: Pick<Built, 'own' | 'geos'>): void => { for (const x of b.own) releaseMaterial(x); for (const g of b.geos) g.dispose(); };

/** One part on its own, origin on its mounting face, +y out of the mount. Panels: one wing, `side` says which. */
export function PartObject({ id, side = 'px', ff = '6U', onReady }: { id: string; side?: 'px' | 'nx'; ff?: FormFactor; onReady?: (o: Object3D) => void }): React.JSX.Element | null {
  const m = useLoaded(loadSatManifest, 'sat');
  const file = m && fileOf(m, id, ff);
  const scene = useLoaded(() => (file ? loadModel(file) : new Promise<Group>(() => undefined)), file ?? '');
  const made = useMemo(() => (m && scene ? buildLoose(m, id, scene, side) : null), [m, scene, id, side]);
  useEffect(() => (made ? () => drop(made) : undefined), [made]);
  useEffect(() => { if (made) onReady?.(made.object); }, [made, onReady]);
  return made && <primitive object={made.object} dispose={null} />;
}

/** Metres at which the light model takes over, for a 40 degree lens; it gives back a little closer so it never flickers. */
const FAR_AT = 4;
/** Metres beyond which a screw on a hinge is less than a pixel. */
const FINE_AT = 1.3;
/** Rate-independent approach; three time constants reach 95 %. */
const near = (a: number, b: number, rate: number, dt: number): number => a + (b - a) * (1 - Math.exp(-rate * dt));

export interface SatelliteExtra {
  /** Called when a different model set is in place, with every named node. */
  onNodes?: (n: Map<string, Object3D>, m: SatManifest) => void;
  /** Moves the hinges every frame without a render; wins over `deploy`. */
  drive?: { current: number };
  /** Slots whose part is shown, hidden or handled on its own (`shown_<slot>` in the nodes). The rest is gathered into few draws. */
  apart?: readonly PartSlot[];
  /** Whether the tape antennas unroll with the wings. On a bench they would go into the fixture under them. */
  tapes?: boolean;
  /** Nobody will open or unfold it: what sits behind the walls is neither loaded nor drawn. */
  closed?: boolean;
  /** Covers that are off, one by one (names in the frame's `covers`). `open` takes all of them off. */
  off?: readonly string[];
}
const NONE: readonly PartSlot[] = [];

export function Satellite(props: SatelliteProps & SatelliteExtra): React.JSX.Element {
  const qa = useQa();
  const { formFactor, parts, deploy = 0, power = 'off', heat = 0, open, ghost = false, onNodes, drive, apart = NONE, tapes = true, closed = false, off } = qa && !props.ghost ? { ...props, drive: undefined, apart: undefined, closed: false, tapes: true, onNodes: undefined, ...qa } : props;
  const m = useLoaded(loadSatManifest, 'sat');
  const opens = open !== undefined || off !== undefined;
  const wanted = wantedOf(parts, closed);
  const key = `${formFactor}|${wanted.map((e) => e[1]).join()}|${m && !ghost ? 1 : 0}`;
  const fresh = useLoaded(() => (m && !ghost ? loadNear(m, formFactor, wanted).then((s) => ({ ...s, ff: formFactor })) : new Promise<null>(() => undefined)), key);
  // Changing a part keeps the old satellite on the bench until the new one is ready.
  const held = useRef(fresh);
  if (fresh) held.current = fresh;
  const set = held.current;
  // The light model is fetched the first time it is needed.
  const [away, setAway] = useState(ghost);
  const far = useLoaded(() => (m && away ? loadModel(m.far.file) : new Promise<null>(() => undefined)), `far|${m && away ? 1 : 0}`);

  const heatU = useRef<IUniform<number>>({ value: 0 }).current;
  const hot = heat > 0.001;
  const apartKey = apart.join();
  const big = useMemo(() => (m && set ? buildNear(m, set.ff, set.frame, set.fitted, { apart, opens, heat: heatU, hot }) : null), [m, set, hot, opens, apartKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const farKey = wanted.map((e) => e[1]).join();
  const small = useMemo(() => (m && far ? buildFar(m, formFactor, far, wanted, { ghost, heat: heatU, hot }) : null), [m, far, formFactor, farKey, ghost, hot]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => (big ? () => drop(big) : undefined), [big]);
  useEffect(() => (small ? () => drop(small) : undefined), [small]);
  const shown = ghost ? small : big;
  useEffect(() => { if (shown && m) onNodes?.(shown.all, m); }, [shown]); // eslint-disable-line react-hooks/exhaustive-deps

  const lit = useRef(0);
  const wheel = useRef(0);
  const root = useRef<Group>(null);
  const covers = useRef<Record<string, number>>({}).current;
  // The closed pose of every moving node, kept for as long as the node lives. Never clear it: on a slow page an effect runs
  // after the first frame has moved the hinges, and the open pose would be taken for the closed one.
  const base = useRef(new WeakMap<Object3D, { p: Vector3; q: Quaternion }>());
  useFrame((state, raw) => {
    if (!m || !root.current) return;
    const dt = Math.min(raw, 0.1);
    heatU.value = heat;
    if (ghost) ghostTime.value = state.clock.elapsedTime;
    const rest = (n: Object3D): { p: Vector3; q: Quaternion } => {
      let r = base.current.get(n);
      if (!r) { r = { p: n.position.clone(), q: n.quaternion.clone() }; base.current.set(n, r); }
      return r;
    };
    const out = drive ? drive.current : deploy;
    const cam = state.camera as PerspectiveCamera;
    const d = root.current.getWorldPosition(axis).distanceTo(axis2.setFromMatrixPosition(cam.matrixWorld)) * (cam.isPerspectiveCamera ? Math.tan(MathUtils.degToRad(cam.fov / 2)) / 0.364 : 1);
    if (!away && d > FAR_AT * 0.75) setAway(true);
    if (small && big) { small.body.visible = d > (small.body.visible ? FAR_AT * 0.92 : FAR_AT); big.body.visible = !small.body.visible; }
    // LEDs: steady when on, a slow single blink in safe mode.
    const t = state.clock.elapsedTime;
    const want = power === 'on' ? 1 : power === 'safe' ? (t % 1.6 < 0.16 ? 1 : 0.06) : 0;
    lit.current = near(lit.current, want, 26, dt);
    wheel.current = near(wheel.current, power === 'on' ? 48 : power === 'safe' ? 8 : 0, power === 'off' ? 0.5 : 0.9, dt);
    for (const b of [big, small]) {
      if (!b?.body.visible) continue;
      for (const [id, n] of b.all) {
        if (id.startsWith('holddown_')) n.visible = out < 0.004; // the cords that hold the wings are cut as they open
        else if (id.startsWith('tapes_')) n.visible = tapes && out > 0.5;
      }
      for (const h of m.hinges) {
        const n = b.all.get(h.node);
        if (!n) continue;
        const late = h.node.includes('_nx_') || /^antenna_[24]/.test(h.node) ? 1 : 0;
        const a = MathUtils.degToRad(h.stowed + (h.deployed - h.stowed) * hingeAt(tapes || !h.node.startsWith('antenna') ? out : 0, h.from, h.to, late));
        n.quaternion.copy(rest(n).q).multiply(turn.setFromAxisAngle(axis.set(...h.axis), a));
      }
    }
    if (!big?.body.visible) return;
    for (const n of big.fine) n.visible = d < FINE_AT;
    for (const h of big.hidden) h.node.visible = !big.all.get(`shown_${h.slot}`)?.visible;
    for (const x of big.own) if (x.name.startsWith('led_')) {
      const beat = x.name === 'led_blue' && power === 'on' ? 0.35 + 0.65 * Number(t % 2.2 < 0.12 || (t % 2.2 > 0.24 && t % 2.2 < 0.36)) : 1;
      (x as MeshStandardMaterial).emissiveIntensity = (x.userData.full as number) * lit.current * beat;
    }
    if (wheel.current > 0.01) for (const id of m.wheels.nodes) big.all.get(id)?.rotateY(wheel.current * dt);
    let ajar = false;
    if (opens) for (const id of m.frames[set!.ff].covers) {
      const c = big.all.get(id);
      if (!c) continue;
      const goal = open || off?.includes(id) ? 1 : 0;
      const k = covers[id] = near(covers[id] ?? goal, goal, 6, dt);
      c.visible = k < 0.985;
      c.position.copy(rest(c).p);
      c.position.z += 0.16 * k * k + 0.02 * Math.min(1, k * 3);
      c.position.y -= 0.1 * k * k;
      ajar ||= k > 0.01;
    }
    if (big.inside) big.inside.visible = big.bare || ajar || (out > 0.001 && !wanted.some((e) => e[1] === 'panels-small'));
  });

  return (
    <group name="satellite" ref={root} rotation={qa?.turn} position={qa?.lift}>
      {big && !ghost && !qa?.alone && <primitive object={big.body} dispose={null} />}
      {small && <primitive object={small.body} dispose={null} />}
      {!ghost && qa?.loose?.map((p, i) => <group key={i} position={p.at} rotation={p.turn ?? [0, 0, 0]}><PartObject id={p.id} side={p.side} /></group>)}
    </group>
  );
}
const turn = new Quaternion();
const axis = new Vector3();
const axis2 = new Vector3();
