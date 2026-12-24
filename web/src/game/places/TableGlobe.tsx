// The Earth on the control room table with the planned orbit round it. The ring can be taken in the hand and pulled;
// the air is one soft glow whose strength at every height is the engine's density on the 2019 forecast.
// Heights are drawn larger than life so that a few hundred kilometres can be seen and held.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { AdditiveBlending, Color, CustomBlending, DoubleSide, Euler, MathUtils, Matrix4, OneFactor, OneMinusSrcAlphaFactor, Plane, Quaternion, RingGeometry, ShaderMaterial, SphereGeometry, TorusGeometry, Vector3, type Camera, type Group } from 'three';
import { camera } from '../core/camera';
import type { ISODate } from '../core/contracts';
import { reducedMotion } from '../core/settings';
import { planDensityAt } from '../core/sky';
import { SKY } from '../../skyData';
import { Globe, monthMap, placeDir } from '../sky/Earth';
import { BLACK, SEA } from '../sky/earthShader';
import { usePicture } from '../sky/textures';
import { ROOM } from './ControlRoom';
import { useDispose } from './build';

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
const tilt = (type: OrbitKind): Euler => new Euler(Math.PI / 2 - inclination(type) * RAD, 0.5, 0);

/** 0 where the air is next to nothing (700 km, quiet Sun), 1 where it stops an orbit in weeks. Seven powers of ten do not fit on a screen, so this is a logarithm. */
export function airFeel(type: OrbitKind, km: number, date: ISODate): number {
  const rho = planDensityAt(type, km, date);
  return rho ? MathUtils.clamp((Math.log10(rho) + 13.4) / 3.2, 0, 1) : 0;
}

// ---- the ring ---------------------------------------------------------------------------------
const ringMaterial = (): ShaderMaterial => new ShaderMaterial({
  transparent: true, depthWrite: false,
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
  const plane = useMemo(() => { const q = new Quaternion().setFromEuler(lean); return { x: new Vector3(1, 0, 0).applyQuaternion(q), y: new Vector3(0, 1, 0).applyQuaternion(q) }; }, [lean]);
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
          <mesh renderOrder={6}><sphereGeometry args={[0.018, 28, 18]} /><meshStandardMaterial transparent color="#E9BE72" metalness={0.75} roughness={0.3} emissive="#C98A34" emissiveIntensity={0.85} /></mesh>
          {[1, -1].map((s) => <mesh key={s} position-y={s * 0.032} rotation-z={s > 0 ? 0 : Math.PI} renderOrder={6}><coneGeometry args={[0.011, 0.019, 16]} /><meshBasicMaterial transparent color="#FFE0A3" toneMapped={false} /></mesh>)}
        </group>
      )}
      {sat && <group ref={dot}><mesh renderOrder={6}><sphereGeometry args={[0.0088, 16, 12]} /><meshBasicMaterial transparent color="#FFF3DC" toneMapped={false} /></mesh></group>}
    </group>
  );
}

// ---- what a rocket can reach: a band in the plane of its orbit -----------------------------------
const bandMaterial = (): ShaderMaterial => new ShaderMaterial({
  side: DoubleSide, transparent: true, depthWrite: false, blending: AdditiveBlending,
  uniforms: { uC: { value: new Color() }, uK: { value: 0 }, uOwn: { value: 1 }, uA: { value: 0 }, uB: { value: 1 } },
  vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform vec3 uC; uniform float uK, uOwn, uA, uB; varying vec2 vP;
    void main(){
      float r = length(vP), a = atan(vP.y, vP.x), px = fwidth(r) * 1.3;
      float edge = max(smoothstep(px, 0.0, abs(r - uA)), smoothstep(px, 0.0, abs(r - uB)));
      edge *= mix(step(0.5, fract(a * 14.3239)), 1.0, uOwn); // the other rocket's edges are dashed
      float fill = step(uA, r) * step(r, uB);
      gl_FragColor = vec4(uC * uK * (edge * mix(0.55, 0.9, uOwn) + fill * mix(0.02, 0.045, uOwn)), 1.0);
    }`,
});
export function Reach({ from, to, type, own, strong }: { from: number; to: number; type: OrbitKind; own: boolean; strong?: boolean }): React.JSX.Element {
  const mat = useMemo(bandMaterial, []);
  const geo = useMemo(() => new RingGeometry(ringR(from) - 0.004, ringR(to) + 0.004, 160, 1), [from, to]);
  useDispose(mat);
  useDispose(geo);
  const u = mat.uniforms;
  u.uC!.value.set(own ? '#E8C07A' : '#A9B6CC');
  u.uOwn!.value = own ? 1 : 0;
  u.uA!.value = ringR(from);
  u.uB!.value = ringR(to);
  useFrame((_, dt) => { u.uK!.value = MathUtils.damp(u.uK!.value as number, strong ? 1.5 : own ? 1 : 0.55, 7, Math.min(dt, 0.1)); });
  return <mesh geometry={geo} material={mat} rotation={tilt(type)} renderOrder={4} raycast={() => null} />;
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
        vec3 col = mix(vec3(0.06, 0.16, 0.62), vec3(0.26, 0.50, 1.0), k * k);
        sum += col * k * k * k * (0.25 + 2.6 * k * k);
        sum += vec3(0.55, 0.62, 0.9) * uHold * (0.5 + 1.5 * k) * exp(-pow((km - uKm) / 16.0, 2.0)); // the height in the hand
      }
      // Over the Earth itself only a breath of it: the glow stands round the rim, where the line of sight is longest.
      float disc = smoothstep(-0.004, 0.02, g);
      float inside = g > 0.0 ? sqrt(g) / uR : 0.0; // 0 at the rim, 1 in the middle of the disc
      // Thickest against the rim and gone well before the ring: a skin, not a balloon.
      float skin = mix(0.3, 1.15, exp(-max(0.0, sqrt(max(0.0, c - b * b)) / uR - 1.0) * 11.0));
      vec3 air = skin * (1.0 - exp(-sum * step1 * 1.4)) * mix(0.17, 0.14 * pow(1.0 - min(1.0, inside), 3.0), disc);
      gl_FragColor = vec4(air, clamp(max(air.r, max(air.g, air.b)) * mix(1.9, 0.6, disc), 0.0, 0.86));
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

// ---- the globe under a lamp: the same map as a painted ball, with a light side, a dark side and varnished seas -------
const lampMaterial = (): ShaderMaterial => new ShaderMaterial({
  uniforms: { uDay: { value: SEA }, uWater: { value: BLACK } },
  vertexShader: 'varying vec2 vUv; varying vec3 vN, vW; void main(){ vUv = uv; vN = mat3(modelMatrix) * normal; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `uniform sampler2D uDay, uWater; varying vec2 vUv; varying vec3 vN, vW;
    void main(){
      vec3 n = normalize(vN), e = normalize(cameraPosition - vW), l = normalize(vec3(0.42, 0.58, 0.72)); // over the viewer's left shoulder
      vec3 c = texture2D(uDay, vUv).rgb;
      float sea = texture2D(uWater, vUv).r;
      vec3 land = max(mix(vec3(dot(c, vec3(0.21, 0.72, 0.07))), c, 1.3), 0.0);
      c = mix(land, mix(c * 0.6, vec3(0.006, 0.026, 0.060), 0.35), sea);
      float lit = smoothstep(-0.22, 0.95, dot(n, l)), rim = 1.0 - max(dot(n, e), 0.0);
      vec3 col = c * (vec3(0.055, 0.070, 0.100) + vec3(1.0, 0.87, 0.70) * lit * 1.0);
      col += c * vec3(0.10, 0.14, 0.24) * smoothstep(0.2, 1.0, -n.y); // the ring of light in the table
      col *= 1.0 - 0.6 * rim * rim * rim;
      col += vec3(0.10, 0.27, 0.70) * pow(rim, 6.0) * (0.12 + 0.6 * lit);
      float h = max(dot(n, normalize(l + e)), 0.0);
      col += vec3(1.0, 0.84, 0.62) * sea * (0.11 * pow(h, 18.0) + 0.18 * pow(h, 220.0));
      gl_FragColor = vec4(col, 1.0);
    }`,
});
const BALL = new SphereGeometry(R, 160, 96);
function LampGlobe({ lat, lon, month }: { lat: number; lon: number; month: number }): React.JSX.Element {
  const m = useMemo(lampMaterial, []);
  useDispose(m);
  m.uniforms.uDay!.value = usePicture(monthMap(month), true) ?? SEA;
  m.uniforms.uWater!.value = usePicture(SKY.earthDetail.water.src, true, true) ?? BLACK;
  const turn = useMemo(() => new Quaternion().setFromUnitVectors(placeDir(0, lon), new Vector3(0, 0, 1)).premultiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), lat * 0.5 * RAD)), [lat, lon]);
  const out = useMemo(() => placeDir(lat, lon), [lat, lon]);
  const pin = useMemo(() => new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), out), [out]);
  return (
    <group quaternion={turn}>
      <mesh geometry={BALL} material={m} />
      <group position={out.clone().multiplyScalar(R * 1.003)} quaternion={pin}>
        <mesh><circleGeometry args={[R * 0.012, 24]} /><meshBasicMaterial color="#FFE0A3" toneMapped={false} /></mesh>
        <mesh><ringGeometry args={[R * 0.028, R * 0.036, 40]} /><meshBasicMaterial color="#FFE0A3" toneMapped={false} /></mesh>
      </group>
    </group>
  );
}
export function TableGlobe({ target, date, type, air = true, lamp, seat = -0.165, hold, children }: { /** Which way the viewer sits, from x towards z: the target turns to them. */ seat?: number; target: { lat: number; lon: number }; date: ISODate; type: OrbitKind; air?: boolean; /** Lit by the room's lamp, for a close look. */ lamp?: boolean; hold?: RingHold; children?: React.ReactNode }): React.JSX.Element {
  const month = useRested(Number(date.slice(5, 7)));
  return (
    <group position={GLOBE_AT} name="table_globe">
      <group rotation-y={Math.PI / 2 - seat}>{lamp ? <LampGlobe lat={target.lat} lon={target.lon} month={month} /> : <Globe radius={R} lat={target.lat} lon={target.lon} month={month} mark />}</group>
      <mesh position-y={-R - LIFT / 2}><cylinderGeometry args={[0.007, 0.011, LIFT + 0.03, 16]} /><meshStandardMaterial color="#B98F4B" metalness={0.92} roughness={0.32} /></mesh>
      {air && <Air type={type} date={date} hold={hold} />}
      {children}
    </group>
  );
}
