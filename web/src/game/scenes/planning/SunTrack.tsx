// The Sun's eleven years as a thing on the table: a comb of 144 months along the front of the glass, as tall as the Sun is
// strong in the 2019 forecast. A brass rider is the launch month. A band of light runs from it as long as the promise lasts.
// Months this crew has flown through stand in the real Sun's colour, and no others (livedMonths).
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { BoxGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, InstancedMesh, MathUtils, MeshBasicMaterial, Object3D, Plane, RingGeometry, SRGBColorSpace, Vector3, type Group } from 'three';
import { sunMonths } from '../../../engineAdapter';
import { camera } from '../../core/camera';
import type { ISODate } from '../../core/contracts';
import { livedMonths, useGame } from '../../core/mission';
import { reducedMotion } from '../../core/settings';
import { ROOM } from '../../places/ControlRoom';
import { useDispose } from '../../places/build';

/** Which way the seat is from the middle of the table; the track lies in front of it, the past to the left. */
export const SEAT = Math.atan2(1.65, 2.2);
const SPAN = 2.0;
const RT = 0.83;
export const trackAngle = (i: number, n: number): number => SEAT + SPAN / 2 - (SPAN * i) / (n - 1);
export const trackIndex = (angle: number, n: number): number => {
  let d = SEAT + SPAN / 2 - angle;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return MathUtils.clamp((d / SPAN) * (n - 1), 0, n - 1);
};
/** Where a day falls among the months, as a fraction; past the end it stops at the end. */
export const monthOf = (d: ISODate, months: readonly { month: string }[]): number => {
  if (!months.length) return 0;
  const [y0, m0] = months[0]!.month.split('-').map(Number);
  const [y, m, day] = d.split('-').map(Number);
  return MathUtils.clamp((y! - y0!) * 12 + (m! - m0!) + ((day || 1) - 1) / 31, 0, months.length - 1);
};
const tall = (f107: number): number => 0.006 + Math.max(0, (f107 - 60) / 190) * 0.105;
const at = (a: number, r: number, y = 0): [number, number, number] => [Math.cos(a) * r, y, Math.sin(a) * r];

const bar = new BoxGeometry(1, 1, 1);
bar.translate(0, 0.5, 0);
// Lit from inside like glass: deep at the foot, bright at the lip.
bar.setAttribute('color', new Float32BufferAttribute(Array.from({ length: bar.attributes.position!.count }, (_, i) => { const top = bar.attributes.position!.getY(i) > 0.5; const lid = bar.attributes.normal!.getY(i) > 0.5; const k = lid ? 2.1 : top ? 1.05 : 0.2; return [k, k, k]; }).flat(), 3));
const BARS = new MeshBasicMaterial({ toneMapped: true, vertexColors: true });
function Bars({ months, r, w, color, lit }: { months: { i: number; f107: number }[]; r: number; w: number; color: string; lit: (i: number) => number }): React.JSX.Element | null {
  const ref = useRef<InstancedMesh>(null);
  const { invalidate } = useThree();
  const n = 144;
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const o = new Object3D();
    const c = new Color();
    months.forEach((m, k) => {
      const a = trackAngle(m.i, n);
      o.position.set(...at(a, r));
      o.rotation.set(0, -a, 0);
      o.scale.set(w, tall(m.f107), 0.0066);
      o.updateMatrix();
      mesh.setMatrixAt(k, o.matrix);
      mesh.setColorAt(k, c.set(color).multiplyScalar(lit(m.i)));
    });
    mesh.count = months.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    invalidate();
  }, [months, r, w, color, lit, invalidate]);
  return months.length ? <instancedMesh key={months.length} ref={ref} args={[bar, BARS, months.length]} frustumCulled={false} raycast={() => null} /> : null;
}

/** A flat band on the glass between two months. */
function Band({ from, to, n, r0, r1, color, k }: { from: number; to: number; n: number; r0: number; r1: number; color: string; k: number }): React.JSX.Element {
  const a = trackAngle(to, n);
  const len = Math.max(0.004, trackAngle(from, n) - a);
  const geo = useMemo(() => new RingGeometry(r0, r1, Math.max(8, Math.ceil(len * 50)), 1, a, len), [a, len, r0, r1]);
  useDispose(geo);
  // RingGeometry lies in xy; turned so that its angle runs as ours does, from x towards z.
  return <mesh geometry={geo} rotation-x={Math.PI / 2} position-y={0.004} raycast={() => null}><meshBasicMaterial color={color} transparent opacity={k} side={DoubleSide} depthWrite={false} /></mesh>;
}

const FACE = '600 44px "IBM Plex Sans", "IBM Plex Sans Arabic", sans-serif';
let faces = false;
/** A canvas does not wait for a font as a page does: true once both faces are here (or cannot be had). */
function useFaces(): boolean {
  const [ok, set] = useState(faces);
  useEffect(() => {
    if (ok) return undefined;
    let on = true;
    const done = (): void => { faces = true; if (on) set(true); };
    if (document.fonts) void Promise.all([document.fonts.load(FACE, 'A1'), document.fonts.load(FACE, 'سيل')]).then(done, done); else done();
    return () => { on = false; };
  }, [ok]);
  return ok;
}
/** A phone shows the table at a third of the size: fewer words there, and larger. */
export const useSmall = (): boolean => useThree((s) => s.size.width < 600);

/** Words lying on the glass, readable from the seat. */
export function Etched({ text, a, r, size = 0.036, color = '#B9B3A6', stand, lean = stand ? 0.3 : Math.PI / 2, y = 0.003, turn = stand ? SEAT : a, front, side }: { /** 1 begins at its place and -1 ends there; without it the middle stands there. */ side?: 1 | -1; /** Always in front, for words that must be read. */ front?: boolean; text: string; a: number; r: number; size?: number; color?: string; stand?: boolean; /** How far it lies back; half a turn is flat. */ lean?: number; y?: number; turn?: number }): React.JSX.Element {
  const ready = useFaces();
  const { map, w } = useMemo(() => {
    const c = document.createElement('canvas');
    const g = c.getContext('2d')!;
    g.font = FACE;
    c.width = Math.ceil(g.measureText(text).width) + 12;
    c.height = 64;
    g.font = FACE;
    g.direction = /[\u0600-\u06FF]/.test(text) ? 'rtl' : 'ltr';
    g.fillStyle = '#fff';
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    g.fillText(text, c.width / 2, 34);
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 8;
    return { map: t, w: c.width / c.height };
  }, [text, ready]);
  useDispose(map);
  return (
    <group position={at(a, r, y)} rotation-y={Math.PI / 2 - turn}>
      <mesh visible={ready} position-x={side ? (side * size * w) / 2 : 0} rotation-x={-lean} raycast={() => null} renderOrder={front ? 8 : 0}><planeGeometry args={[size * w, size]} /><meshBasicMaterial map={map} color={color} transparent depthWrite={false} depthTest={!front} toneMapped={false} /></mesh>
    </group>
  );
}

function Flag({ i, n, color, text, h = 0.17 }: { i: number; n: number; color: string; text: string; h?: number }): React.JSX.Element {
  const a = trackAngle(i, n);
  const small = useSmall();
  const k = small ? 2 : 1;
  return (
    <group>
      <mesh position={at(a, RT - 0.035, h / 2)} raycast={() => null}><cylinderGeometry args={[0.0022, 0.0022, h, 8]} /><meshBasicMaterial color={color} toneMapped={false} /></mesh>
      <mesh position={at(a, RT - 0.035, h)} raycast={() => null}><sphereGeometry args={[0.0075, 14, 10]} /><meshBasicMaterial color={color} toneMapped={false} /></mesh>
      <Etched text={text} a={a} r={RT - 0.035} y={h + 0.034 * k} size={0.046 * k} color={color} stand side={small && i > n * 0.75 ? -1 : undefined} />
    </group>
  );
}

export interface SunTrackProps {
  months: { month: string; f107: number }[];
  date: ISODate;
  /** The launch month in words, over the rider. */
  name: string;
  /** The last day of the promise. */
  end: ISODate;
  /** The day the plan has to reach: the flood itself, or the launch day plus what the mission asks for. */
  goal: { date: ISODate; met: boolean; text: string } | null;
  onPick: (index: number) => void;
  canPick: () => boolean;
  onHold: (on: boolean) => void;
}
export function SunTrack({ months, date, name, end, goal, onPick, canPick, onHold }: SunTrackProps): React.JSX.Element | null {
  const n = months.length;
  const small = useSmall();
  const past = useGame((s) => s.past);
  const plan = useMemo(() => months.map((m, i) => ({ i, f107: m.f107 })), [months]);
  const real = useMemo(() => {
    const lived = livedMonths(past);
    const all = lived.size ? sunMonths() ?? [] : [];
    return all.filter((m) => !m.forecast && lived.has(m.month)).map((m) => ({ i: months.findIndex((x) => x.month === m.month), f107: m.f107 })).filter((m) => m.i >= 0);
  }, [past, months]);
  const now = Math.floor(monthOf(date, months));
  const last = monthOf(end, months);
  const lit = useMemo(() => (i: number): number => (i >= now && i <= last ? 1.0 : 0.3), [now, last]);
  const rider = useRef<Group>(null);
  const shown = useRef(now);
  const hot = useRef(0);
  const held = useRef<(() => void) | null>(null);
  const over = useRef(false);
  const off = useRef(0);
  const geo = useMemo(() => new RingGeometry(RT - 0.12, RT + 0.115, 64, 1, SEAT - SPAN / 2 - 0.04, SPAN + 0.08), []);
  useDispose(geo);
  useEffect(() => () => { held.current?.(); document.body.style.cursor = ''; }, []);
  useFrame((_, raw) => {
    shown.current = reducedMotion() ? now : MathUtils.damp(shown.current, now, held.current ? 26 : 10, Math.min(raw, 0.1));
    hot.current = MathUtils.damp(hot.current, held.current ? 1 : over.current ? 0.5 : 0, 12, Math.min(raw, 0.1));
    const a = trackAngle(shown.current, n || 2);
    if (rider.current) { rider.current.position.set(...at(a, RT, 0.004 * hot.current)); rider.current.rotation.y = -a; rider.current.scale.setScalar(1 + 0.12 * hot.current); }
  });
  if (!n) return null;
  const month = (e: ThreeEvent<PointerEvent>): number | null => {
    const hit = e.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), -(ROOM.table[1] + 0.03)), new Vector3());
    return hit && trackIndex(Math.atan2(hit.z - ROOM.table[2], hit.x - ROOM.table[0]), n);
  };
  const point = (e: ThreeEvent<PointerEvent>): void => { const i = month(e); if (i !== null) onPick(Math.round(i + off.current)); };
  const down = (e: ThreeEvent<PointerEvent>): void => {
    e.stopPropagation();
    if (!canPick()) return;
    (e.target as Element).setPointerCapture(e.pointerId);
    held.current = camera.lockLook();
    onHold(true);
    // Taken by the rider it stays under the hand; taken elsewhere on the comb it comes to the hand.
    const i = month(e);
    off.current = i !== null && Math.abs(i - now) < 4 ? now - i : 0;
    point(e);
  };
  const up = (e: ThreeEvent<PointerEvent>): void => {
    if (!held.current) return;
    held.current();
    held.current = null;
    (e.target as Element).releasePointerCapture(e.pointerId);
    onHold(false);
  };
  return (
    <group position={[ROOM.table[0], ROOM.table[1] + 0.016, ROOM.table[2]]} name="sun_track">
      <Bars months={plan} r={RT} w={0.024} color="#6A80E8" lit={lit} />
      <Bars months={real} r={RT + 0.02} w={0.012} color="#FF7A3C" lit={lit} />
      <Band from={now} to={last} n={n} r0={RT + 0.034} r1={RT + 0.046} color="#A9B8FF" k={0.95} />
      <Band from={0} to={n - 1} n={n} r0={RT + 0.039} r1={RT + 0.041} color="#6F5A34" k={0.9} />
      {months.map((m, i) => (m.month.endsWith('-01') && (!small || Number(m.month.slice(0, 4)) % 3 === 0) ? <Etched key={m.month} text={m.month.slice(0, 4)} a={trackAngle(i + 5.5, n)} r={RT + 0.1} size={small ? 0.066 : 0.036} /> : null))}
      {months.map((m, i) => (m.month.endsWith('-01') ? <Band key={m.month} from={i - 0.06} to={i + 0.06} n={n} r0={RT + 0.034} r1={RT + 0.06} color="#C9A15A" k={0.9} /> : null))}
      {goal && <Flag i={monthOf(goal.date, months)} n={n} color={goal.met ? '#8FE0B4' : '#F0B64A'} text={goal.text} h={Math.abs(monthOf(goal.date, months) - now) < (small ? 60 : 26) ? (small ? 0.31 : 0.25) : 0.17} />}
      <group ref={rider}>
        <mesh position-y={0.004}><boxGeometry args={[0.13, 0.008, 0.017]} /><meshStandardMaterial color="#D9B36C" metalness={0.92} roughness={0.26} emissive="#4A3212" /></mesh>
        <mesh position={[0.062, 0.012, 0]}><cylinderGeometry args={[0.02, 0.024, 0.03, 32]} /><meshStandardMaterial color="#E3BE78" metalness={0.92} roughness={0.22} emissive="#5A3D16" /></mesh>
        <mesh position={[-0.052, 0.07, 0]}><boxGeometry args={[0.003, 0.14, 0.0035]} /><meshBasicMaterial color="#FFE0A3" toneMapped={false} /></mesh>
      </group>
      <Etched text={name} a={trackAngle(now, n)} r={RT - 0.052} y={small ? 0.19 : 0.165} size={small ? 0.092 : 0.046} color="#FFE0A3" stand />
      <mesh
        name="date_track" geometry={geo} rotation-x={Math.PI / 2} position-y={0.03}
        onPointerDown={down} onPointerMove={(e) => { if (held.current) point(e); }} onPointerUp={up} onPointerCancel={up}
        onPointerOver={() => { over.current = true; document.body.style.cursor = 'grab'; }} onPointerOut={() => { over.current = false; document.body.style.cursor = ''; }}
      ><meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} side={DoubleSide} /></mesh>
    </group>
  );
}
