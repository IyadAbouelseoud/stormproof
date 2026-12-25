// The Earth on the control room table with the planned orbit round it. The ring can be taken in the hand and pulled;
// the air is one soft glow whose strength at every height is the engine's density on the 2019 forecast.
// Heights are drawn larger than life so that a few hundred kilometres can be seen and held.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { AdditiveBlending, BoxGeometry, Color, CustomBlending, DoubleSide, Euler, MathUtils, LatheGeometry, Matrix3, Matrix4, OneFactor, OneMinusSrcAlphaFactor, Plane, Quaternion, RingGeometry, ShaderMaterial, SphereGeometry, TorusGeometry, Vector2, Vector3, type Camera, type Group } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { camera } from '../core/camera';
import type { ISODate } from '../core/contracts';
import { reducedMotion } from '../core/settings';
import { planDensityAt } from '../core/sky';
import { SKY } from '../../skyData';
import { monthMap, placeDir } from '../sky/Earth';
import { BLACK, SEA } from '../sky/earthShader';
import { usePicture } from '../sky/textures';
import { ROOM } from './ControlRoom';
import { useDispose } from './build';
import { G, globeMaterial, sunOver } from './room/globe';
import { sharedMaterial } from '../look';
import { RoomLamp } from '../core/RoomLamps';
import { useSettings } from '../state/settingsStore';

type OrbitKind = 'SSO' | 'ISS51.6';
export const HEIGHT_DRAWN = 5;
const R = ROOM.globeR;
/** The globe hangs a hand above its brass foot, so that the widest orbit clears the glass. */
const LIFT = 0.13;
export const GLOBE_AT = new Vector3(ROOM.globe[0], ROOM.globe[1] + LIFT, ROOM.globe[2]);
export const ringR = (km: number): number => R * (1 + (km * HEIGHT_DRAWN) / 6371);
const RAD = Math.PI / 180;
export const inclination = (type: OrbitKind): number => (type === 'SSO' ? 97.5 : 51.6);
/** The plane of the orbit: its axis leans from the pole by the inclination. */
export const tilt = (type: OrbitKind): Euler => new Euler(Math.PI / 2 - inclination(type) * RAD, 0.5, 0);

/** 0 where the air is next to nothing (700 km, quiet Sun), 1 where it stops an orbit in weeks. Seven powers of ten do not fit on a screen, so this is a logarithm. */
export function airFeel(type: OrbitKind, km: number, date: ISODate): number {
  const rho = planDensityAt(type, km, date);
  return rho ? MathUtils.clamp((Math.log10(rho) + 13.4) / 3.2, 0, 1) : 0;
}

// ---- the ring ---------------------------------------------------------------------------------
const ringMaterial = (): ShaderMaterial => new ShaderMaterial({
  transparent: true, // it writes depth, or the lens would blur it like the wall behind
  uniforms: { uC: { value: new Color() }, uSat: { value: 0 }, uDrag: { value: 0 }, uHold: { value: 0 }, uFade: { value: 1 }, uTrail: { value: 0 }, uFat: { value: 0 } },
  vertexShader: 'uniform float uFat; varying float vA; void main(){ vA = uv.x; vec3 c = normalize(vec3(position.xy, 0.0)); vec3 p = c + (position - c) * (1.0 + uFat); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
  // Behind the satellite the air it runs into glows: longer and hotter where the air is thicker.
  fragmentShader: `uniform vec3 uC; uniform float uSat, uDrag, uHold, uFade, uTrail; varying float vA;
    void main(){
      float back = fract(uSat - vA);
      float t = uTrail * exp(-back * mix(26.0, 7.0, uDrag)) * (0.25 + 1.5 * uDrag);
      vec3 hot = mix(vec3(1.0, 0.86, 0.62), vec3(1.0, 0.40, 0.10), smoothstep(0.0, 0.05, back));
      vec3 c = uC * (0.55 + 0.35 * uHold) * (1.0 - 0.6 * min(1.0, t)) + hot * t * 0.8;
      gl_FragColor = vec4(c, uFade * min(1.0, 0.55 + 0.4 * uHold + t));
      #include <colorspace_fragment>
    }`,
});

/** What the hand holds, and where the ring's label stands (outside every orbit, on the grip's side): read by the scene's label, and by nobody else. */
export interface RingHold { km: number; held: boolean; at: Vector3 }
interface Ring { km: number; type: OrbitKind; color?: string; dim?: boolean; sat?: boolean }
export interface PullProps {
  onDrag: (km: number) => void;
  canDrag?: () => boolean;
  /** What the rocket can reach. The ring gives a little past it and springs back. */
  limits: [number, number];
  onHold?: (on: boolean) => void;
  onStop?: () => void;
}
const TRUE_SPEED = 0.35;
export function OrbitRing({ km, type, color = '#C9D3FF', dim, sat, date, pull, hold }: Ring & { date?: ISODate; pull?: PullProps; hold?: RingHold }): React.JSX.Element {
  const scaled = useRef<Group>(null);
  const dot = useRef<Group>(null);
  const grip = useRef<Group>(null);
  const grab = useRef<{ r0: number; d0: number; free: () => void; want: number; sent: number; stopped: boolean } | null>(null);
  const over = useRef(false);
  const shown = useRef(km);
  const cam = useThree((s) => s.camera);
  const line = useMemo(() => new TorusGeometry(1, 0.0048, 10, 256), []);
  const fat = useMemo(() => new TorusGeometry(1, 0.095, 6, 64), []);
  const mat = useMemo(ringMaterial, []);
  useDispose(line);
  useDispose(fat);
  useDispose(mat);
  const lean = useMemo(() => tilt(type), [type]);
  const plane = useMemo(() => { const q = new Quaternion().setFromEuler(lean); return { x: new Vector3(1, 0, 0).applyQuaternion(q), y: new Vector3(0, 1, 0).applyQuaternion(q), n: new Vector3(0, 0, 1).applyQuaternion(q) }; }, [lean]);
  useEffect(() => () => { if (sat) G.uPathC.value.set(0, 0, 0); }, [sat]); // its mirror image goes with it
  mat.uniforms.uC!.value.set(color);
  mat.uniforms.uFade!.value = dim ? 0.55 : 1;
  // The grip, the bead and the ring are all in the transparent pass, after the air that would veil them.
  mat.uniforms.uTrail!.value = sat && date ? 1 : 0;
  useFrame(({ clock }, raw) => {
    const dt = Math.min(raw, 0.05);
    const g = grab.current;
    if (g && pull) {
      const [lo, hi] = pull.limits;
      const inside = MathUtils.clamp(g.want, lo, hi);
      const past = g.want - inside;
      const goal = inside + Math.sign(past) * 22 * (1 - Math.exp(-Math.abs(past) / 90)); // rubber
      // Thick air holds the ring back: near the ground it follows the hand slowly, and going up it is let go.
      const drag = date ? airFeel(type, shown.current, date) : 0;
      const rate = goal < shown.current ? MathUtils.lerp(17, 4.2, drag) : MathUtils.lerp(17, 8, drag);
      shown.current += (goal - shown.current) * (1 - Math.exp(-dt * rate));
      if (Math.abs(past) > 12 && !g.stopped) { g.stopped = true; pull.onStop?.(); } else if (past === 0) g.stopped = false;
      const step = Math.round(MathUtils.clamp(shown.current, lo, hi) / 10) * 10;
      if (step !== g.sent) { g.sent = step; pull.onDrag(step); }
    } else shown.current = reducedMotion() ? km : MathUtils.damp(shown.current, km, 9, dt);
    const r = ringR(shown.current);
    scaled.current?.scale.setScalar(r);
    const a = reducedMotion() ? 2.4 : clock.elapsedTime * TRUE_SPEED;
    dot.current?.position.set(Math.cos(a) * r, Math.sin(a) * r, 0);
    const u = mat.uniforms;
    u.uSat!.value = (a / (Math.PI * 2)) % 1;
    u.uDrag!.value = MathUtils.damp(u.uDrag!.value as number, date ? airFeel(type, shown.current, date) : 0, 8, dt);
    const lit = g ? 1 : over.current ? 0.6 : 0;
    u.uHold!.value = MathUtils.damp(u.uHold!.value as number, lit, 12, dt);
    u.uFat!.value = 0.9 * (u.uHold!.value as number);
    if (sat) { G.uPath.value.set(plane.n.x, plane.n.y, plane.n.z, r); G.uPathC.value.set((u.uC!.value as Color).r, (u.uC!.value as Color).g, (u.uC!.value as Color).b); }
    if (pull && grip.current) {
      // The grip sits on the near side of the ring, up and to the left as the viewer sees it, clear of the panel.
      const right = new Vector3().setFromMatrixColumn(cam.matrixWorld, 0);
      const up = new Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
      const toward = right.multiplyScalar(-0.75).addScaledVector(up, 0.66);
      const at = Math.atan2(toward.dot(plane.y), toward.dot(plane.x));
      grip.current.position.set(Math.cos(at) * r, Math.sin(at) * r, 0);
      grip.current.rotation.z = at - Math.PI / 2;
      grip.current.scale.setScalar(1 + 0.35 * (u.uHold!.value as number));
      if (hold) { hold.km = shown.current; hold.held = Boolean(g); const far = ringR(725); hold.at.copy(plane.x).multiplyScalar(Math.cos(at) * far).addScaledVector(plane.y, Math.sin(at) * far).add(GLOBE_AT); }
    }
  });
  // Leaving in the middle of a pull gives the view back.
  useEffect(() => () => { grab.current?.free(); if (over.current) document.body.style.cursor = ''; }, []);
  // Distance of the pointer from the globe's centre, on a plane through it that faces the viewer.
  const reach = (e: ThreeEvent<PointerEvent>): number => {
    const p = new Plane().setFromNormalAndCoplanarPoint(cam.getWorldDirection(new Vector3()), GLOBE_AT);
    return e.ray.intersectPlane(p, new Vector3())?.distanceTo(GLOBE_AT) ?? 0;
  };
  const down = (e: ThreeEvent<PointerEvent>): void => {
    if (!pull) return;
    e.stopPropagation();
    if (pull.canDrag && !pull.canDrag()) return;
    const d0 = reach(e);
    if (d0 <= 0) return;
    (e.target as Element).setPointerCapture(e.pointerId);
    grab.current = { r0: ringR(shown.current), d0, free: camera.lockLook(), want: shown.current, sent: km, stopped: false };
    pull.onHold?.(true);
  };
  const move = (e: ThreeEvent<PointerEvent>): void => {
    const g = grab.current;
    if (g) g.want = (((g.r0 * reach(e)) / g.d0 / R - 1) * 6371) / HEIGHT_DRAWN;
  };
  const up = (e: ThreeEvent<PointerEvent>): void => {
    if (!grab.current) return;
    grab.current.free();
    grab.current = null;
    (e.target as Element).releasePointerCapture(e.pointerId);
    pull?.onHold?.(false);
  };
  return (
    <group rotation={lean}>
      <group ref={scaled}>
        <mesh geometry={line} material={mat} renderOrder={5} />
        {pull && (
          <mesh
            name="orbit_ring" geometry={fat} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
            onPointerOver={() => { over.current = true; document.body.style.cursor = 'grab'; }} onPointerOut={() => { over.current = false; document.body.style.cursor = ''; }}
          ><meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} /></mesh>
        )}
      </group>
      {pull && (
        <group ref={grip}>
          <mesh renderOrder={6}><sphereGeometry args={[0.018, 28, 18]} /><meshStandardMaterial transparent color="#E9BE72" metalness={0.85} roughness={0.24} emissive="#C98A34" emissiveIntensity={0.5} /></mesh>
          {[1, -1].map((s) => <mesh key={s} position-y={s * 0.032} rotation-z={s > 0 ? 0 : Math.PI} renderOrder={6}><coneGeometry args={[0.011, 0.019, 16]} /><meshBasicMaterial transparent color="#FFE0A3" toneMapped={false} /></mesh>)}
        </group>
      )}
      {sat && <group ref={dot}><mesh renderOrder={6}><sphereGeometry args={[0.0088, 16, 12]} /><meshBasicMaterial transparent color="#FFF3DC" toneMapped={false} /></mesh></group>}
    </group>
  );
}

// ---- what a rocket can reach: a band in the plane of its orbit -----------------------------------
const bandMaterial = (edge: boolean): ShaderMaterial => new ShaderMaterial({
  side: DoubleSide, transparent: true, depthWrite: edge, blending: AdditiveBlending, defines: edge ? { EDGE: 1 } : {},
  uniforms: { uC: { value: new Color() }, uK: { value: 0 }, uOwn: { value: 1 }, uA: { value: 0 }, uB: { value: 1 } },
  vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform vec3 uC; uniform float uK, uOwn, uA, uB; varying vec2 vP;
    void main(){
      float r = length(vP), a = atan(vP.y, vP.x), px = fwidth(r) * 1.3;
      float edge = max(smoothstep(px, 0.0, abs(r - uA)), smoothstep(px, 0.0, abs(r - uB)));
      edge *= mix(step(0.72, fract(a * 28.6479)), 1.0, uOwn); // the other rocket's edges are short strokes, as on a dial
      #ifdef EDGE
        if (edge < 0.3) discard; // only the line itself is a thing in the room
        gl_FragColor = vec4(uC * uK * edge * mix(0.42, 0.62, uOwn), 1.0);
      #else
        // the band itself: engraved with a stroke for every degree and a half, stronger at every tenth
        float deg = a * 38.1972, h = abs(fract(deg) - 0.5), px2 = fwidth(deg);
        float fill = step(uA, r) * step(r, uB), hatch = (1.0 - smoothstep(0.05, 0.05 + px2, 0.5 - h)) * smoothstep(0.7, 0.2, px2);
        gl_FragColor = vec4(uC * uK * fill * (mix(0.012, 0.026, uOwn) + hatch * mix(0.02, 0.055, uOwn)), 1.0);
      #endif
    }`,
});
export function Reach({ from, to, type, own, strong }: { from: number; to: number; type: OrbitKind; own: boolean; strong?: boolean }): React.JSX.Element {
  const [mat, fill] = useMemo(() => [bandMaterial(true), bandMaterial(false)], []);
  const geo = useMemo(() => new RingGeometry(ringR(from) - 0.004, ringR(to) + 0.004, 160, 1), [from, to]);
  useDispose(mat);
  useDispose(fill);
  useDispose(geo);
  const u = mat.uniforms;
  fill.uniforms = u;
  u.uC!.value.set(own ? '#E8C07A' : '#A9B6CC');
  u.uOwn!.value = own ? 1 : 0;
  u.uA!.value = ringR(from);
  u.uB!.value = ringR(to);
  useFrame((_, dt) => { u.uK!.value = MathUtils.damp(u.uK!.value as number, strong ? 1.5 : own ? 1 : 0.55, 7, Math.min(dt, 0.1)); });
  return <group rotation={tilt(type)}><mesh geometry={geo} material={fill} renderOrder={4} raycast={() => null} /><mesh geometry={geo} material={mat} renderOrder={5} raycast={() => null} /></group>;
}

// ---- the air ------------------------------------------------------------------------------------
const KNOTS = [150, 210, 270, 330, 390, 450, 510, 570, 630, 690, 750];
const TOP = KNOTS.at(-1)!;
const airMaterial = (): ShaderMaterial => new ShaderMaterial({
  transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, // it veils the bright room behind it instead of adding to it
  uniforms: { uRho: { value: KNOTS.map(() => 0) }, uEye: { value: new Vector3() }, uR: { value: R }, uHold: { value: 0 }, uKm: { value: 500 } },
  vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  // A short walk along each line of sight, adding up how thick the air is there.
  fragmentShader: `uniform float uRho[${KNOTS.length}]; uniform vec3 uEye; uniform float uR, uHold, uKm; varying vec3 vP;
    float airAt(float km){ float x = clamp((km - ${KNOTS[0]}.0) / ${KNOTS[1]! - KNOTS[0]!}.0, 0.0, ${KNOTS.length - 1}.0 - 0.001); int i = int(x); return mix(uRho[i], uRho[i + 1], fract(x)); }
    void main(){
      float big = ${ringR(TOP).toFixed(5)};
      vec3 d = normalize(vP * big - uEye);
      float b = dot(uEye, d), c = dot(uEye, uEye);
      float h = b * b - c + big * big; if (h < 0.0) discard;
      float t0 = max(0.0, -b - sqrt(h)), t1 = -b + sqrt(h);
      float g = b * b - c + uR * uR; if (g > 0.0) t1 = min(t1, -b - sqrt(g));
      float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
      vec3 sum = vec3(0.0); float step1 = (t1 - t0) / 18.0;
      for (int i = 0; i < 18; i++) {
        float r = length(uEye + d * (t0 + (float(i) + jit) * step1));
        float km = (r / uR - 1.0) * ${(6371 / HEIGHT_DRAWN).toFixed(3)};
        float k = airAt(km) * smoothstep(${TOP}.0, ${TOP - 90}.0, km);
        vec3 col = mix(vec3(0.05, 0.14, 0.34), vec3(0.24, 0.46, 0.74), k * k);
        sum += col * k * k * k * (0.25 + 2.6 * k * k);
        sum += vec3(0.55, 0.62, 0.9) * uHold * (0.5 + 1.5 * k) * exp(-pow((km - uKm) / 16.0, 2.0)); // the height in the hand
      }
      // Over the Earth itself only a breath of it: the glow stands round the rim, where the line of sight is longest.
      float disc = smoothstep(-0.004, 0.02, g);
      float inside = g > 0.0 ? sqrt(g) / uR : 0.0; // 0 at the rim, 1 in the middle of the disc
      // Thickest against the rim and gone well before the ring: a skin, not a balloon.
      float skin = mix(0.10, 0.80, exp(-max(0.0, sqrt(max(0.0, c - b * b)) / uR - 1.0) * 17.0));
      vec3 air = skin * (1.0 - exp(-sum * step1 * 1.4)) * mix(0.17, 0.14 * pow(1.0 - min(1.0, inside), 3.0), disc);
      gl_FragColor = vec4(air, clamp(max(air.r, max(air.g, air.b)) * mix(1.3, 0.6, disc), 0.0, 0.86));
      #include <colorspace_fragment>
    }`,
});
function Air({ type, date, hold }: { type: OrbitKind; date: ISODate; hold?: RingHold }): React.JSX.Element {
  const m = useMemo(airMaterial, []);
  const geo = useMemo(() => new SphereGeometry(1, 64, 40), []);
  useDispose(m);
  useDispose(geo);
  const goal = useMemo(() => KNOTS.map((km) => airFeel(type, km, date)), [type, date]);
  const ready = useRef(false);
  const inv = useMemo(() => new Matrix4(), []);
  useFrame(({ camera: cam }: { camera: Camera }, raw) => {
    const dt = Math.min(raw, 0.1);
    const now = m.uniforms.uRho!.value as number[];
    goal.forEach((g, i) => { now[i] = ready.current ? MathUtils.damp(now[i]!, g, 6, dt) : g; });
    ready.current = goal.some((g) => g > 0);
    (m.uniforms.uEye!.value as Vector3).setFromMatrixPosition(cam.matrixWorld).applyMatrix4(inv.makeTranslation(-GLOBE_AT.x, -GLOBE_AT.y, -GLOBE_AT.z));
    m.uniforms.uHold!.value = MathUtils.damp(m.uniforms.uHold!.value as number, hold?.held ? 1 : 0, 9, dt);
    if (hold) m.uniforms.uKm!.value = hold.km;
  });
  return <mesh material={m} geometry={geo} scale={ringR(TOP)} renderOrder={3} raycast={() => null} />;
}

/** The month whose picture the globe wears: each is a big one, so only when the launch month has come to rest or is let go. */
function useRested(month: number): number {
  const [worn, wear] = useState(month);
  useEffect(() => {
    if (worn === month) return undefined;
    const now = (): void => wear(month);
    const wait = setTimeout(now, 400);
    window.addEventListener('pointerup', now);
    return () => { clearTimeout(wait); window.removeEventListener('pointerup', now); };
  }, [month, worn]);
  return worn;
}

// ---- the globe itself: glass, lit from inside, turned by hand on a brass half-ring ------------------------------------
const BALL = new SphereGeometry(R, 160, 96);
/** Half a ring of flat brass from pole to pole, graduated, with a turned screw at each end. */
function Meridian(): React.JSX.Element {
  const made = useMemo(() => {
    const q = [[-0.0045, -0.010], [0.0045, -0.010], [0.0058, -0.0085], [0.0058, 0.0085], [0.0045, 0.010], [-0.0045, 0.010], [-0.0058, 0.0085], [-0.0058, -0.0085], [-0.0045, -0.010]].map(([x, y]) => new Vector2(R * 1.052 + x!, y!));
    const arc = new LatheGeometry(q, 72, 0, Math.PI); // round y; stood up so that it runs from pole to pole
    arc.rotateX(Math.PI / 2);
    arc.rotateZ(-Math.PI / 2);
    const knob = new LatheGeometry([[0.004, -0.02], [0.004, -0.006], [0.013, -0.002], [0.013, 0.009], [0.005, 0.012], [0.005, 0.019], [0.0095, 0.022], [0.0095, 0.031], [0.007, 0.034], [0, 0.034]].map(([x, y]) => new Vector2(x!, y!)), 28);
    const marks = mergeGeometries(Array.from({ length: 35 }, (_, i) => { const a = ((i + 1) * 5 - 90) * RAD, long = (i + 1) % 6 === 0; return new BoxGeometry(0.0006, long ? 0.0016 : 0.001, long ? 0.015 : 0.007).translate(R * 1.052 + 0.0059, 0, 0).applyMatrix4(new Matrix4().makeRotationZ(a)); }))!;
    return { arc, knob, marks };
  }, []);
  useEffect(() => () => { for (const g of Object.values(made)) g.dispose(); }, [made]);
  const brass = sharedMaterial('brass');
  return (
    <>
      <mesh geometry={made.arc} material={brass} castShadow />
      <mesh geometry={made.marks} material={sharedMaterial('steel_dark')} />
      {[1, -1].map((s) => <mesh key={s} geometry={made.knob} material={brass} position-y={s * R * 1.052} rotation-x={s > 0 ? 0 : Math.PI} />)}
    </>
  );
}
export interface Pin { lat: number; lon: number }
/** A brass pin where an earlier flight went to look. */
function Pinned({ at }: { at: Pin }): React.JSX.Element {
  const out = useMemo(() => placeDir(at.lat, at.lon), [at]);
  const turn = useMemo(() => new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), out), [out]);
  return (
    <group position={out.clone().multiplyScalar(R)} quaternion={turn}>
      <mesh position-y={0.007} material={sharedMaterial('steel_screw')}><cylinderGeometry args={[0.0008, 0.0008, 0.016, 6]} /></mesh>
      <mesh position-y={0.017} material={sharedMaterial('brass')}><sphereGeometry args={[0.0048, 18, 12]} /></mesh>
    </group>
  );
}
const m3 = new Matrix3();
function GlassGlobe({ lat, lon, date, pins, burn }: { lat: number; lon: number; date: ISODate; pins?: readonly Pin[]; burn?: { current: number } }): React.JSX.Element {
  const quality = useSettings((s) => s.quality);
  const fine = quality === 'high';
  const month = useRested(Number(date.slice(5, 7)));
  const m = useMemo(() => globeMaterial(fine), [fine]);
  useDispose(m);
  G.uDay.value = usePicture(monthMap(month, !fine), true) ?? SEA;
  G.uWater.value = usePicture(SKY.earthDetail.water.src, true, true) ?? BLACK;
  G.uCity.value = usePicture(SKY.earthDetail.lights.small ?? SKY.earthDetail.lights.src, true, true) ?? BLACK;
  G.uCloud.value = usePicture(fine ? SKY.earthDetail.clouds.small ?? SKY.earthDetail.clouds.src : null, true, true) ?? BLACK;
  const spin = useRef<Group>(null);
  const goal = useMemo(() => new Quaternion().setFromUnitVectors(placeDir(0, lon), new Vector3(0, 0, 1)).premultiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), lat * 0.5 * RAD)), [lat, lon]);
  const sun = useMemo(() => sunOver(date, lon, new Vector3()), [date, lon]);
  const first = useRef(true);
  useEffect(() => () => { G.uBurn.value = 0; }, []);
  useFrame(({ clock }, raw) => {
    const g = spin.current;
    if (!g) return;
    const dt = Math.min(raw, 0.1);
    const calm = reducedMotion() || first.current;
    if (calm) { g.quaternion.copy(goal); G.uSun.value.copy(sun); } else { g.quaternion.slerp(goal, 1 - Math.exp(-2.5 * dt)); G.uSun.value.lerp(sun, 1 - Math.exp(-6 * dt)).normalize(); }
    first.current = false;
    g.updateWorldMatrix(true, false);
    G.uTurn.value.copy(m3.setFromMatrix4(g.matrixWorld)).transpose();
    G.uBall.value.set(GLOBE_AT.x, GLOBE_AT.y, GLOBE_AT.z, R);
    G.uBurn.value = MathUtils.damp(G.uBurn.value, burn?.current ?? 1, 3.2, dt);
    if (!reducedMotion()) G.uDrift.value = (clock.elapsedTime * 0.00035) % 1;
  });
  const out = useMemo(() => placeDir(lat, lon), [lat, lon]);
  const pin = useMemo(() => new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), out), [out]);
  return (
    <group name="globe">
      <group ref={spin}>
        <mesh geometry={BALL} material={m} />
        {/* its brass half-ring stands behind the evening side */}
        <group rotation-y={(lon + 112) * RAD}><Meridian /></group>
        <group position={out.clone().multiplyScalar(R * 1.004)} quaternion={pin}>
          <mesh><circleGeometry args={[R * 0.013, 24]} /><meshBasicMaterial color="#FFE6B4" toneMapped={false} /></mesh>
          <mesh><ringGeometry args={[R * 0.030, R * 0.038, 48]} /><meshBasicMaterial color="#FFE0A3" toneMapped={false} /></mesh>
          {[0, 1, 2, 3].map((k) => <mesh key={k} rotation-z={(k * Math.PI) / 2} position={[Math.cos((k * Math.PI) / 2) * R * 0.049, Math.sin((k * Math.PI) / 2) * R * 0.049, 0]}><planeGeometry args={[R * 0.016, R * 0.0045]} /><meshBasicMaterial color="#FFE0A3" toneMapped={false} /></mesh>)}
        </group>
        {pins?.map((p) => <Pinned key={`${p.lat},${p.lon}`} at={p} />)}
      </group>
    </group>
  );
}
const STEM: [number, number][] = [[0.0165, -0.02], [0.0165, 0.004], [0.0125, 0.010], [0.0085, 0.022], [0.0075, 0.040], [0.0105, 0.048], [0.0105, 0.056], [0.0075, 0.062], [0.0070, 0.086], [0.0115, 0.094], [0.0150, 0.104], [0.0150, 0.110], [0.0095, 0.114]];
export function TableGlobe({ target, date, type, air = true, seat = -0.165, hold, pins, burn, children }: { /** Which way the viewer sits, from x towards z: the target turns to them. */ seat?: number; target: { lat: number; lon: number }; date: ISODate; type: OrbitKind; air?: boolean; hold?: RingHold; /** Places of earlier flights. */ pins?: readonly Pin[]; /** How strongly its lamp burns, read every frame. */ burn?: { current: number }; children?: React.ReactNode }): React.JSX.Element {
  const stem = useMemo(() => new LatheGeometry(STEM.map(([x, y]) => new Vector2(x, y)), 32), []);
  useDispose(stem);
  return (
    <group position={GLOBE_AT} name="table_globe">
      <group rotation-y={Math.PI / 2 - seat}><GlassGlobe lat={target.lat} lon={target.lon} date={date} pins={pins} burn={burn} /></group>
      <mesh geometry={stem} material={sharedMaterial('brass')} position-y={-R - LIFT} />
      {/* its light on the papers and the brass round it */}
      <RoomLamp position={[0.10, -0.02, 0.08]} color="#CFE9F2" intensity={0.42} distance={1.9} gain={burn} />
      {air && <Air type={type} date={date} hold={hold} />}
      {children}
    </group>
  );
}
