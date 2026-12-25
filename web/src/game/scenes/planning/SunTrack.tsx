// The Sun's eleven years as a thing on the table: a comb of 144 months along the front of the glass, as tall as the Sun is
// strong in the 2019 forecast. A brass rider is the launch month. A band of light runs from it as long as the promise lasts.
// Months this crew has flown through stand in the real Sun's colour, and no others (livedMonths).
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { AlwaysDepth, BoxGeometry, BufferGeometry, CanvasTexture, CylinderGeometry, DoubleSide, InstancedBufferAttribute, InstancedMesh, LatheGeometry, LessEqualDepth, MathUtils, Object3D, Plane, RingGeometry, SRGBColorSpace, ShaderMaterial, Vector2, Vector3, type Group } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sunMonths } from '../../../engineAdapter';
import { camera } from '../../core/camera';
import type { ISODate } from '../../core/contracts';
import { livedMonths, useGame } from '../../core/mission';
import { reducedMotion } from '../../core/settings';
import { ROOM } from '../../places/ControlRoom';
import { useDispose } from '../../places/build';
import { G } from '../../places/room/globe';
import { R as ROOM_U, SEEN } from '../../places/room/seen';
import { sharedMaterial } from '../../look';
import { audio } from '../../audio';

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

// ---- the months: thin blades of glass in a slot, each lit from its foot. What is only forecast is clear and blue and its light
// is faint; what a crew has lived through stands in front as a solid stroke of the real Sun. Blades near the hand light up and lean open.
const blade = ((): BoxGeometry => { const g = new BoxGeometry(1, 1, 1, 1, 6, 1); g.translate(0, 0.5, 0); return g; })();
const BLADES = { uNow: { value: 0 }, uLast: { value: 0 }, uHot: { value: 0 }, uWave: { value: 9 } };
const bladeMaterial = (real: boolean): ShaderMaterial => new ShaderMaterial({
  defines: real ? { REAL: 1 } : {}, uniforms: BLADES,
  vertexShader: `attribute vec2 aMonth; uniform float uNow, uHot; varying vec3 vP, vN, vE; varying float vI, vH;
    void main(){
      vP = position; vI = aMonth.x; vH = aMonth.y;
      float near = exp(-pow((aMonth.x - uNow) / 3.2, 2.0)) * uHot;
      vec3 p = position; p.z *= 1.0 + 0.55 * near;
      vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.0); w.y += 0.004 * near * position.y;
      vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * (normal / vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz))));
      vE = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: `uniform float uNow, uLast, uHot, uWave; varying vec3 vP, vN, vE; varying float vI, vH;
    void main(){
      vec3 n = normalize(vN), e = normalize(vE); float f = abs(dot(n, e)), y = vP.y;
      float in1 = smoothstep(uNow - 0.9, uNow - 0.1, vI) * smoothstep(uLast + 0.9, uLast + 0.1, vI); // inside the promise
      float near = exp(-pow((vI - uNow) / 3.2, 2.0)), wave = exp(-pow((vI - uNow - uWave * 12.0) / 5.0, 2.0)) * in1;
      float lid = step(0.5, n.y), edge = smoothstep(0.36, 0.5, abs(vP.x)) * (1.0 - lid);
      #ifdef REAL
        vec3 c = mix(vec3(0.24, 0.040, 0.008), vec3(1.10, 0.27, 0.055), y) * (0.55 + 0.45 * f) + vec3(1.0, 0.42, 0.14) * lid * 0.9;
        c *= mix(0.45, 0.85, in1);
      #else
        // light comes in at the foot, runs up inside, and leaves at the lip and the two edges
        float glow = 0.18 + 0.30 * exp(-y * vH * 26.0) + 0.55 * pow(y, 5.0);
        vec3 c = mix(vec3(0.055, 0.080, 0.190), vec3(0.200, 0.265, 0.560), y) * glow;
        c += vec3(0.42, 0.50, 0.90) * (lid * 0.62 + edge * 0.20 * (0.4 + 0.6 * y)) + vec3(0.10, 0.15, 0.24) * pow(1.0 - f, 4.0) * (1.0 - lid);
        c *= mix(0.17, 1.0, in1) + 0.85 * near * (0.35 + uHot) + 0.8 * wave;
        c += vec3(0.75, 0.55, 0.28) * near * uHot * (0.10 + 0.5 * lid);
      #endif
      gl_FragColor = vec4(c, 1.0);
    }`,
});
const FORECAST = bladeMaterial(false);
const RECORDED = bladeMaterial(true);
function Bars({ months, r, w, thick, real }: { months: { i: number; f107: number }[]; r: number; w: number; thick: number; real?: boolean }): React.JSX.Element | null {
  const ref = useRef<InstancedMesh>(null);
  const n = 144;
  const geo = useMemo(() => { const g = blade.clone(); g.setAttribute('aMonth', new InstancedBufferAttribute(new Float32Array(months.flatMap((m) => [m.i, tall(m.f107)])), 2)); return g; }, [months]);
  useDispose(geo);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const o = new Object3D();
    months.forEach((m, k) => {
      const a = trackAngle(m.i, n);
      o.position.set(...at(a, r, 0.003));
      o.rotation.set(0, -a, 0);
      o.scale.set(w, tall(m.f107), thick);
      o.updateMatrix();
      mesh.setMatrixAt(k, o.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }, [months, r, w, thick]);
  return months.length ? <instancedMesh key={months.length} ref={ref} args={[geo, real ? RECORDED : FORECAST, months.length]} frustumCulled={false} raycast={() => null} /> : null;
}

/** The scale itself: a curved bar of brass let into the glass, brushed along its length, a cut for every month and a deeper one for every year. */
const PLATE = new ShaderMaterial({
  side: DoubleSide, uniforms: { ...BLADES, ...ROOM_U, uBall: G.uBall, uBurn: G.uBurn, uSpan: { value: 1 } },
  vertexShader: 'varying vec3 vW; varying vec2 vP; void main(){ vP = position.xy; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `${SEEN}
    uniform float uNow, uLast, uHot; uniform vec4 uBall; uniform float uBurn; varying vec3 vW; varying vec2 vP;
    float h1(float x){ return fract(sin(x * 127.1) * 43758.5); }
    float n1(float x){ float i = floor(x), f = fract(x); return mix(h1(i), h1(i + 1.0), f * f * (3.0 - 2.0 * f)); }
    float cut(float d, float w, float px){ float r = max(w, px); return w / r * (1.0 - smoothstep(r * 0.5, r * 0.5 + px, abs(d))); }
    void main(){
      float r = length(vP), a = atan(vP.y, vP.x); float m = (${(SEAT + SPAN / 2).toFixed(5)} - a) * ${(143 / SPAN).toFixed(4)}; // month, 0 to 143
      vec3 e = normalize(cameraPosition - vW), tan1 = vec3(-sin(a), 0.0, cos(a)), out1 = vec3(cos(a), 0.0, sin(a));
      float k = (r - ${(RT - 0.028).toFixed(4)}) / 0.110, px = fwidth(m), pr = fwidth(r);
      // brushed round the curve: the reflection is drawn out across the strokes
      float grain = n1(r * 5200.0) * 0.6 + n1(r * 1900.0) * 0.4;
      vec3 rr = vec3(-e.x, e.y, -e.z); vec3 seen = vec3(0.0);
      for (int i = -1; i <= 1; i++) seen += roomSeen(vW, normalize(rr + out1 * (float(i) * 0.22 + (grain - 0.5) * 0.12)), 0.05) * (i == 0 ? 0.5 : 0.25);
      vec3 q = uBall.xyz - vW; float d2 = dot(q, q); vec3 h = normalize(q / sqrt(d2) + e); float gl = pow(max(1.0 - abs(dot(h, out1)), 0.0), 7.0) * uBurn * 0.075 / d2;
      vec3 c = vec3(0.84, 0.62, 0.32) * (seen * 1.05 + vec3(0.75, 0.90, 0.95) * gl * 0.55 + vec3(0.018, 0.016, 0.014)) * (0.74 + 0.52 * grain);
      c *= 0.86 + 0.2 * n1(a * 40.0 + r * 30.0);
      // the slot the blades stand in, and the light that spills from it
      float slot = smoothstep(${(RT + 0.0215).toFixed(4)}, ${(RT + 0.0205).toFixed(4)}, r) * smoothstep(${(RT - 0.0215).toFixed(4)}, ${(RT - 0.0205).toFixed(4)}, r);
      c = mix(c, vec3(0.004, 0.005, 0.009), slot * 0.93);
      float in1 = smoothstep(uNow - 0.6, uNow, m) * smoothstep(uLast + 0.6, uLast, m), near = exp(-pow((m - uNow) / 3.2, 2.0));
      float spill = exp(-max(abs(r - ${RT.toFixed(3)}) - 0.021, 0.0) * 55.0);
      c += vec3(0.085, 0.115, 0.26) * spill * (0.12 + in1 * 0.9 + near * uHot) * (0.45 + 0.55 * slot);
      c += vec3(0.30, 0.20, 0.08) * spill * near * uHot * 0.5;
      // the cuts, filled with black wax
      float year = abs(fract(m / 12.0 + 0.5) - 0.5) * 12.0, third = abs(fract(m / 3.0 + 0.5) - 0.5) * 3.0, each = abs(fract(m + 0.5) - 0.5);
      float rim = r - ${(RT + 0.026).toFixed(4)};
      float wax = max(max(cut(year, 0.20, px) * step(rim, 0.030), cut(third, 0.13, px) * step(rim, 0.013)), cut(each, 0.12, px) * step(rim, 0.0075) * smoothstep(0.55, 0.25, px)) * step(0.0, rim);
      float line = cut(rim, 0.0009, pr);
      c *= 1.0 - 0.88 * max(wax, line);
      // the promise, inlaid: a thread of light along the outer edge
      float lane = abs(r - ${(RT + 0.0715).toFixed(4)});
      c = mix(c, vec3(0.004, 0.005, 0.010), smoothstep(0.0062, 0.0050, lane) * 0.8);
      c += vec3(0.40, 0.49, 1.0) * in1 * (smoothstep(0.0042, 0.0030, lane) * 0.62 + 0.05 * exp(-lane * 130.0));
      // a chamfer catches the light at both rims
      float ch = max(smoothstep(0.022, 0.0, k), smoothstep(0.978, 1.0, k)); c += vec3(0.84, 0.62, 0.32) * ch * (0.05 + 0.4 * gl);
      gl_FragColor = vec4(c, 1.0);
    }`,
});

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
      <mesh visible={ready} position-x={side ? (side * size * w) / 2 : 0} rotation-x={-lean} raycast={() => null} renderOrder={front ? 8 : 0}><planeGeometry args={[size * w, size]} /><meshBasicMaterial map={map} color={color} transparent alphaTest={0.16} depthFunc={front ? AlwaysDepth : LessEqualDepth} toneMapped={false} /></mesh>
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

/** The rider: a bridge over the blades, and a turned knob in front of the scale with a milled edge for the fingers. */
function knobGeometry(): BufferGeometry {
  const lathe = new LatheGeometry([[0.019, -0.002], [0.019, 0.001], [0.0135, 0.002], [0.0135, 0.008], [0.0180, 0.010], [0.0180, 0.012], [0.0172, 0.013], [0.0172, 0.029], [0.0180, 0.030], [0.0180, 0.032], [0.0172, 0.0345], [0.0150, 0.036], [0, 0.036]].map(([x, y]) => new Vector2(x!, y!)), 48).translate(0.0875, 0.002, 0);
  const mill = Array.from({ length: 44 }, (_, i) => new CylinderGeometry(0.0009, 0.0009, 0.0155, 5).translate(0.0174, 0.023, 0).rotateY((i * Math.PI * 2) / 44).translate(0.0875, 0, 0));
  const parts: BufferGeometry[] = [lathe, ...mill, new BoxGeometry(0.118, 0.0055, 0.011).translate(0.027, 0.0045, 0.0), new BoxGeometry(0.007, 0.012, 0.016).translate(-0.0335, 0.006, 0)];
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)))!;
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
  const rider = useRef<Group>(null);
  const shown = useRef(now);
  const hot = useRef(0);
  const held = useRef<(() => void) | null>(null);
  const over = useRef(false);
  const off = useRef(0);
  const fling = useRef<{ i: number; v: number; sent: number } | null>(null);
  const way = useRef<{ t: number; i: number }[]>([]);
  const geo = useMemo(() => new RingGeometry(RT - 0.12, RT + 0.115, 64, 1, SEAT - SPAN / 2 - 0.04, SPAN + 0.08), []);
  useDispose(geo);
  const plate = useMemo(() => new RingGeometry(RT - 0.028, RT + 0.082, 160, 1, SEAT - SPAN / 2 - 0.022, SPAN + 0.044), []);
  useDispose(plate);
  const knob = useMemo(knobGeometry, []);
  useDispose(knob);
  const wave = useRef(9);
  useEffect(() => { wave.current = 0; }, [Math.round(last)]); // the promise moved: a light runs along it
  useEffect(() => () => { held.current?.(); document.body.style.cursor = ''; }, []);
  useFrame((_, raw) => {
    shown.current = reducedMotion() ? now : MathUtils.damp(shown.current, now, held.current ? 26 : 10, Math.min(raw, 0.1));
    const dt = Math.min(raw, 0.1);
    const f = fling.current;
    if (f && !held.current) {
      // let go while it was moving: it runs on a little against its own friction, month by month
      f.i += f.v * dt;
      f.v *= Math.exp(-dt * 5.5);
      const to = Math.round(MathUtils.clamp(f.i, 0, n - 1));
      if (to !== f.sent) { f.sent = to; onPick(to); }
      if (Math.abs(f.v) < 3 || to === 0 || to === n - 1) { fling.current = null; audio.play('plan.leave', { gain: 0.5 }); }
    }
    BLADES.uNow.value = shown.current;
    BLADES.uLast.value = MathUtils.damp(BLADES.uLast.value, last, reducedMotion() ? 99 : 9, dt);
    BLADES.uHot.value = hot.current;
    wave.current += dt * 9;
    BLADES.uWave.value = reducedMotion() || wave.current > 12 ? 99 : wave.current;
    hot.current = MathUtils.damp(hot.current, held.current ? 1 : over.current ? 0.5 : 0, 12, Math.min(raw, 0.1));
    const a = trackAngle(shown.current, n || 2);
    if (rider.current) { rider.current.position.set(...at(a, RT, 0.004 * hot.current)); rider.current.rotation.y = -a; rider.current.scale.setScalar(1 + 0.12 * hot.current); }
  });
  if (!n) return null;
  const month = (e: ThreeEvent<PointerEvent>): number | null => {
    const hit = e.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), -(ROOM.table[1] + 0.03)), new Vector3());
    return hit && trackIndex(Math.atan2(hit.z - ROOM.table[2], hit.x - ROOM.table[0]), n);
  };
  const point = (e: ThreeEvent<PointerEvent>): void => { const i = month(e); if (i === null) return; const t = performance.now(); way.current = [...way.current.filter((x) => t - x.t < 90), { t, i: i + off.current }]; onPick(Math.round(i + off.current)); };
  const down = (e: ThreeEvent<PointerEvent>): void => {
    e.stopPropagation();
    if (!canPick()) return;
    (e.target as Element).setPointerCapture(e.pointerId);
    fling.current = null;
    way.current = [];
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
    const now1 = performance.now();
    const seen = way.current.filter((x) => now1 - x.t < 90);
    const [a, b] = [seen[0], seen.at(-1)];
    const v = a && b && b.t - a.t > 20 ? ((b.i - a.i) / (b.t - a.t)) * 1000 : 0;
    if (Math.abs(v) > 30 && !reducedMotion()) fling.current = { i: b!.i, v: MathUtils.clamp(v, -70, 70) * 0.7, sent: now }; // a flick, not a careful stop
    onHold(false);
  };
  return (
    <group position={[ROOM.table[0], ROOM.table[1] + 0.016, ROOM.table[2]]} name="sun_track">
      <mesh geometry={plate} material={PLATE} rotation-x={Math.PI / 2} raycast={() => null} />
      <Bars months={plan} r={RT} w={0.030} thick={0.0052} />
      <Bars months={real} r={RT + 0.0235} w={0.007} thick={0.0085} real />
      {/* The years stand on the dark glass outside the brass, inked light. On a small screen those between two full ones are cut to two figures. */}
      {months.map((m, i) => (m.month.endsWith('-01') ? <Etched key={m.month} text={small && Number(m.month.slice(0, 4)) % 3 ? `’${m.month.slice(2, 4)}` : m.month.slice(0, 4)} a={trackAngle(i + 5.5, n)} r={RT + (small ? 0.103 : 0.0925)} size={small ? 0.066 : 0.038} color="#F3E9D4" /> : null))}
      {goal && <Flag i={monthOf(goal.date, months)} n={n} color={goal.met ? '#8FE0B4' : '#F0B64A'} text={goal.text} h={Math.abs(monthOf(goal.date, months) - now) < (small ? 60 : 26) ? (small ? 0.39 : 0.25) : 0.17} />}
      <group ref={rider}>
        <mesh geometry={knob} material={sharedMaterial('brass')} castShadow />
        <mesh position={[-0.034, 0.078, 0]}><boxGeometry args={[0.0022, 0.150, 0.0022]} /><meshBasicMaterial color="#FFE0A3" toneMapped={false} /></mesh>
        <mesh position={[0.0875, 0.0385, 0]} rotation-x={-Math.PI / 2}><ringGeometry args={[0.0085, 0.0108, 32]} /><meshBasicMaterial color="#FFE0A3" toneMapped={false} /></mesh>
      </group>
      <Etched text={name} a={trackAngle(now, n)} r={RT - 0.034} y={small ? 0.275 : 0.178} size={small ? 0.092 : 0.046} color="#FFE0A3" stand />
      <mesh
        name="date_track" geometry={geo} rotation-x={Math.PI / 2} position-y={0.03}
        onPointerDown={down} onPointerMove={(e) => { if (held.current) point(e); }} onPointerUp={up} onPointerCancel={up}
        onPointerOver={() => { over.current = true; document.body.style.cursor = 'grab'; }} onPointerOut={() => { over.current = false; document.body.style.cursor = ''; }}
      ><meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} side={DoubleSide} /></mesh>
    </group>
  );
}
