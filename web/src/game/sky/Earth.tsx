// The Earth in space, one ray for each dot of the screen (earthShader.ts), so it is right from 100 km up to 100,000.
// In 'near' it stands round a satellite that lives in metres at the origin; in 'outside' at the origin itself, where it
// also writes depth, so that orbits and markers go behind it. NASA's maps when they are bundled.
// Also `Globe`, the small one on the control room table.
import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferGeometry, Float32BufferAttribute, Matrix3, Matrix4, Quaternion, ShaderMaterial, SphereGeometry, Vector3, type Group, type PerspectiveCamera, type Texture } from 'three';
import { SKY } from '../../skyData';
import { useQualitySettings } from '../core/settings';
import { useDispose } from '../places/build';
import { BLACK, EARTH_DETAIL, GREY, SEA, earthMaterial } from './earthShader';
import { useEarthLight } from './earthLight';
import { EARTH_R_KM, OUT_R, orbitView } from './orbitView';
import { Lightning } from './storms';
import { usePicture } from './textures';

export { EARTH_R_KM };
const RAD = Math.PI / 180;
const SPHERE = new SphereGeometry(1, 192, 96);

/** Surface direction of a place, in the Earth's own axes (y = north pole). */
export function placeDir(lat: number, lon: number, out = new Vector3()): Vector3 {
  const c = Math.cos(lat * RAD);
  return out.set(c * Math.cos(lon * RAD), Math.sin(lat * RAD), -c * Math.sin(lon * RAD));
}
/** Turns the Earth so that (lat, lon) is straight up (+y) and `heading` (degrees from north) runs along -z. */
export function overPlace(lat: number, lon: number, heading: number, out = new Quaternion()): Quaternion {
  const up = placeDir(lat, lon);
  const east = new Vector3(0, 1, 0).cross(up).normalize();
  const north = up.clone().cross(east);
  const ahead = north.multiplyScalar(Math.cos(heading * RAD)).add(east.multiplyScalar(Math.sin(heading * RAD))).normalize();
  const right = ahead.clone().cross(up).normalize();
  // columns: Earth-fixed directions of world x, y, z; the inverse takes them to the world axes
  return out.setFromRotationMatrix(new Matrix4().makeBasis(right, up, ahead.negate())).invert();
}

export function monthMap(month: number, small = false): string | null {
  let best: string | null = null;
  let gap = 99;
  for (const m of SKY.earthDay) {
    const d = Math.min(Math.abs(m.month - month), 12 - Math.abs(m.month - month));
    if (d < gap) { gap = d; best = small ? m.small ?? m.src : m.src; }
  }
  return best;
}
export interface EarthView {
  altitudeKm: number;
  lat: number;
  lon: number;
  heading: number;
  /** Direction to the Sun in scene axes. */
  sun: Vector3;
  kp: number;
}
/** One triangle that covers the screen. */
export const SCREEN = new BufferGeometry().setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
/** North magnetic pole of the dipole, in the Earth's own axes: 80.7 N, 72.7 W (IGRF, 2020). */
export const MAG_POLE = placeDir(80.7, -72.7);
/** Magnetic latitude where the aurora stands overhead at midnight, by Kp (NOAA SWPC's table, 66.5 degrees at Kp 0 to 48.1 at Kp 9). */
export const auroraEdge = (kp: number): number => 66.5 - 2.044 * kp;

/** What the camera, the aurora and the reflections need to agree on, worked out once a frame by <Earth>. */
export const frame = {
  /** Camera from the Earth's centre, Earth radii, scene axes; and |eye|^2 - 1 without the rounding. */
  eye: new Vector3(0, 1.08, 0), eye2: 0.16,
  /** Scene direction to the Earth's own axes. */
  fix: new Matrix3(),
  sun: new Vector3(1, 0, 0),
  /** Scene units to an Earth radius. */
  unit: EARTH_R_KM,
};
/** Light of a full Moon, on the scale of SUN_E: far more than life, as a long exposure would gather. */
const MOON_E = 0.12;
const eyeFix = new Vector3(), sunFix = new Vector3();
const m4 = new Matrix4();
const spin = new Quaternion();
const NORTH = new Vector3(0, 1, 0);
function setFrame(view: EarthView, cam: PerspectiveCamera): void {
  const c = cam.position;
  if (orbitView.from === 'outside') {
    frame.eye.copy(c).divideScalar(OUT_R);
    frame.eye2 = frame.eye.lengthSq() - 1;
    frame.unit = OUT_R;
    frame.sun.copy(orbitView.sunOut);
    spin.setFromAxisAngle(NORTH, -orbitView.node);
  } else {
    const [x, y, z] = [c.x / 1000 / EARTH_R_KM, (c.y / 1000 + view.altitudeKm) / EARTH_R_KM, c.z / 1000 / EARTH_R_KM];
    frame.eye.set(x, 1 + y, z);
    frame.eye2 = x * x + z * z + y * (2 + y);
    frame.unit = EARTH_R_KM;
    frame.sun.copy(view.sun);
    overPlace(view.lat, view.lon, view.heading, spin);
  }
  frame.fix.setFromMatrix4(m4.makeRotationFromQuaternion(spin)).transpose();
}

export interface EarthProps {
  /** Read every frame: move the satellite by changing it, not by re-rendering. */
  view: React.RefObject<EarthView>;
  month: number;
  /** Scenario id: brings the finer map of the land round that mission's target. */
  region?: string;
  /** How strongly the lamps of the cities burn; the exposure at night makes most of it. */
  lamps?: number;
  /** False while nothing of it is on screen yet. */
  live?: boolean;
}
export function Earth({ view, month, region, lamps = 1, live = true }: EarthProps): React.JSX.Element {
  const quality = useQualitySettings((s) => s.quality);
  const mat = useMemo(() => earthMaterial(EARTH_DETAIL[quality]), [quality]);
  useDispose(mat);
  const d = SKY.earthDetail;
  const big = quality === 'high';
  const pick = (p: { src: string; small?: string } | null | undefined): string | null => (p ? (big ? p.src : p.small ?? p.src) : null);
  const box = region ? d.regions[region] : undefined;
  const maps: Record<string, [Texture | null, Texture]> = {
    uDay: [usePicture(monthMap(month, !big), true), SEA],
    uRelief: [usePicture(pick(SKY.earthRelief), true, true), GREY],
    uCloud: [usePicture(pick(d.clouds), true, true), BLACK],
    uLights: [usePicture(pick(d.lights), true, true), BLACK],
    uWater: [usePicture(d.water.src, true, true), BLACK],
    uRegion: [usePicture(box?.src, false, true), GREY],
  };
  for (const [k, [t, alt]] of Object.entries(maps)) mat.uniforms[k]!.value = t ?? alt;
  mat.uniforms.uHasDay!.value = maps.uDay![0] ? 1 : 0;
  const b = box && maps.uRegion![0] ? box.bbox : null;
  mat.uniforms.uBox!.value.set(b ? (b[1] + 180) / 360 : 0, b ? (b[0] + 90) / 180 : 0, b ? (b[3] - b[1]) / 360 : 0, b ? (b[2] - b[0]) / 180 : 0);
  const solid = useRef<Group>(null);
  const storm = useMemo(() => new Lightning(), []);
  mat.uniforms.uBolt!.value = storm.slots;
  useFrame(({ camera, size, clock }, dt) => {
    const v = view.current;
    const cam = camera as PerspectiveCamera;
    setFrame(v, cam);
    const u = mat.uniforms;
    u.uEye!.value.copy(frame.eye);
    u.uEye2!.value = frame.eye2;
    u.uSun!.value.copy(frame.sun).normalize();
    u.uFix!.value.copy(frame.fix);
    u.uPix!.value = (2 * Math.tan((cam.fov * RAD) / 2)) / size.height;
    const out = orbitView.from === 'outside'; // there the eye is set for the day side: the night is lifted to it
    u.uLamps!.value = lamps * (out ? 5 : 1);
    u.uKp!.value = v.kp;
    u.uAurora!.value.set(MAG_POLE.x, MAG_POLE.y, MAG_POLE.z, auroraEdge(v.kp) + 1.5 + v.kp * 0.1);
    u.uMoon!.value.copy(orbitView.moon);
    u.uMoonE!.value.setRGB(0.74, 0.92, 1.20).multiplyScalar(MOON_E * orbitView.moonLight);
    u.uDrift!.value = clock.elapsedTime;
    u.uStar!.value = out ? 14 : 3.5 + 11 * (1 - orbitView.moonLight); // a night without the Moon: the eye opens further, so land and cloud are never lost in black
    if (live) storm.step(Math.min(dt, 0.1), eyeFix.copy(frame.eye).normalize().applyMatrix3(frame.fix), sunFix.copy(frame.sun).normalize().applyMatrix3(frame.fix));
    if (solid.current) solid.current.visible = orbitView.from === 'outside';
  });
  useEarthLight(mat, live);
  return (
    <group name="earth">
      <mesh geometry={SCREEN} material={mat} frustumCulled={false} renderOrder={-95} />
      <group ref={solid}><mesh geometry={SPHERE} scale={OUT_R} renderOrder={-94}><meshBasicMaterial colorWrite={false} /></mesh></group>
    </group>
  );
}

// ---- the globe on the table ----
function globeMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    uniforms: { uDay: { value: SEA }, uGain: { value: 0.5 } },
    vertexShader: 'varying vec2 vUv; varying vec3 vN, vW; void main(){ vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform sampler2D uDay; uniform float uGain; varying vec2 vUv; varying vec3 vN, vW;
      void main(){ vec3 c = texture2D(uDay, vUv).rgb; float rim = 1.0 - max(dot(normalize(vN), normalize(cameraPosition - vW)), 0.0);
        c = mix(c * 1.15, vec3(0.32, 0.55, 1.0), pow(rim, 3.5) * 0.5); gl_FragColor = vec4(c * uGain, 1.0); }`,
  });
}
/** The Earth on the control room table: a lit globe, turned to show a place. */
export function Globe({ radius, lat, lon, month = 6, mark }: { radius: number; lat: number; lon: number; month?: number; /** A pin at the place itself. */ mark?: boolean }): React.JSX.Element {
  const ground = useMemo(globeMaterial, []);
  useDispose(ground);
  const day = usePicture(monthMap(month), true);
  ground.uniforms.uDay!.value = day ?? SEA;
  const spin = useRef<Group>(null);
  const goal = useMemo(() => new Quaternion(), []);
  goal.copy(new Quaternion().setFromUnitVectors(placeDir(0, lon), new Vector3(0, 0, 1))).premultiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), lat * 0.5 * RAD));
  useFrame((_, dt) => { spin.current?.quaternion.slerp(goal, 1 - Math.exp(-2.5 * Math.min(dt, 0.1))); });
  return <group name="globe"><group ref={spin}><mesh geometry={SPHERE} material={ground} scale={radius} />
    {mark && <group position={placeDir(lat, lon).multiplyScalar(radius * 1.003)} quaternion={new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), placeDir(lat, lon))}>
      <mesh><circleGeometry args={[radius * 0.012, 24]} /><meshBasicMaterial color="#FFE0A3" toneMapped={false} /></mesh>
      <mesh><ringGeometry args={[radius * 0.028, radius * 0.035, 40]} /><meshBasicMaterial color="#FFE0A3" toneMapped={false} /></mesh>
    </group>}
  </group></group>;
}
