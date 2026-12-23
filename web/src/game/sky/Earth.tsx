// The Earth at true scale, one unit to a kilometre, drawn round a satellite that lives in metres at the
// origin. It follows the camera (so nothing near the satellite loses precision) and is drawn first without
// depth. Day map of the month, night lights, clouds and a thin atmosphere; NASA's maps when they are bundled.
// Also `Globe`, the small one on the control room table.
import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, BackSide, Color, DataTexture, Matrix4, Quaternion, ShaderMaterial, SphereGeometry, Vector3, type Group, type Texture } from 'three';
import { SKY } from '../../skyData';
import { useDispose } from '../places/build';
import { EARTH_R_KM, OUT_R, orbitView } from './orbitView';
import { usePicture } from './textures';

export { EARTH_R_KM };
const RAD = Math.PI / 180;
const blank = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
blank.needsUpdate = true;
const sea = new DataTexture(new Uint8Array([24, 44, 74, 255]), 1, 1);
sea.needsUpdate = true;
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

export function monthMap(month: number): string | null {
  let best: string | null = null;
  let gap = 99;
  for (const m of SKY.earthDay) {
    const d = Math.min(Math.abs(m.month - month), 12 - Math.abs(m.month - month));
    if (d < gap) { gap = d; best = m.src; }
  }
  return best;
}
function surface(depth: boolean): ShaderMaterial {
  return new ShaderMaterial({
    depthTest: depth, depthWrite: depth,
    uniforms: {
      uDay: { value: sea }, uNight: { value: blank }, uCloud: { value: blank }, uHasDay: { value: 0 },
      uSun: { value: new Vector3(1, 0, 0) }, uKp: { value: 0 }, uT: { value: 0 }, uFlat: { value: 0 }, uGain: { value: 1 },
    },
    vertexShader: `varying vec2 vUv; varying vec3 vN, vW, vO; void main(){ vUv = uv; vO = position; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform sampler2D uDay, uNight, uCloud; uniform vec3 uSun; uniform float uHasDay, uKp, uT, uFlat, uGain; varying vec2 vUv; varying vec3 vN, vW, vO;
      float grid(vec2 u){ vec2 g = abs(fract(u * vec2(24.0, 12.0) - 0.5) - 0.5) / fwidth(u * vec2(24.0, 12.0)); return 1.0 - min(min(g.x, g.y), 1.0); }
      void main(){
        vec3 n = normalize(vN), s = normalize(uSun), v = normalize(cameraPosition - vW);
        float mu = dot(n, s);
        float day = mix(smoothstep(-0.08, 0.25, mu), 1.0, uFlat);
        vec3 base = texture2D(uDay, vUv).rgb;
        if (uHasDay < 0.5) base += vec3(0.10, 0.14, 0.2) * grid(vUv);
        float cloud = texture2D(uCloud, vUv).r;
        float sea = uHasDay * smoothstep(0.02, 0.10, base.b - base.r * 1.05);
        vec3 h = normalize(v + s);
        vec3 lit = mix(base * 1.15, vec3(0.92, 0.95, 1.0), cloud * 0.92) * mix(max(mu, 0.0) * 1.55 + 0.02, 1.0, uFlat);
        lit += vec3(1.0, 0.86, 0.68) * pow(max(dot(n, h), 0.0), 140.0) * sea * (1.0 - cloud) * 1.3 * (1.0 - uFlat);
        lit *= mix(vec3(1.0), vec3(1.12, 0.86, 0.7), smoothstep(0.1, 0.0, mu) * (1.0 - uFlat));
        vec3 lamps = texture2D(uNight, vUv).rgb; // the map has dim blue land under the lamps: take it away
        vec3 dark = vec3(pow(max(lamps.r - lamps.b, 0.0), 0.9)) * vec3(2.6, 1.9, 1.15) * (1.0 - cloud * 0.75) + base * 0.006;
        vec3 c = mix(dark, lit, day);
        // The aurora oval comes towards the equator as the magnetic storm index rises (docs/ART.md). Tilted dipole, drawn, not measured.
        vec3 pole = normalize(vec3(0.0455, 0.9872, 0.1522));
        float mlat = asin(abs(dot(normalize(vO), pole))) * 57.2958;
        float edge = 67.0 - 2.1 * uKp;
        float band = exp(-pow((mlat - edge) / (1.6 + uKp * 0.35), 2.0));
        float rag = 0.55 + 0.45 * sin(vUv.x * 180.0 + sin(uT * 0.35 + vUv.x * 40.0) * 2.0);
        c += vec3(0.12, 0.95, 0.48) * band * rag * (1.0 - day) * smoothstep(3.0, 8.0, uKp) * 0.9 * (1.0 - uFlat);
        // thin air over the limb
        float rim = 1.0 - max(dot(n, v), 0.0);
        c = mix(c, vec3(0.32, 0.55, 1.0) * (0.03 + 0.95 * day), pow(rim, 3.5) * 0.75 * (1.0 - uFlat));
        gl_FragColor = vec4(c * uGain, 1.0);
      }`,
  });
}
function shell(depthTest: boolean): ShaderMaterial {
  return new ShaderMaterial({
    // The big one is drawn before anything opaque, so that the satellite covers it.
    side: BackSide, transparent: depthTest, depthWrite: false, depthTest, blending: AdditiveBlending,
    uniforms: { uSun: { value: new Vector3(1, 0, 0) }, uAir: { value: new Color('#5b96ff') }, uThick: { value: 1 }, uFlat: { value: 0 }, uGain: { value: depthTest ? 1 : 0.5 } },
    vertexShader: 'varying vec3 vN, vW; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform vec3 uSun, uAir; uniform float uThick, uFlat, uGain; varying vec3 vN, vW;
      void main(){ vec3 n = normalize(vN), v = normalize(cameraPosition - vW); float k = -dot(n, v); // 0 at the outer edge
        float mu = dot(n, normalize(uSun)); float day = mix(smoothstep(-0.28, 0.2, mu), 0.8, uFlat);
        float blue = smoothstep(-0.12, 0.0, mu + uFlat); // warm only right at the line between day and night, and lower down
        vec3 c = mix(vec3(0.75, 0.38, 0.22), uAir, blue);
        gl_FragColor = vec4(c * pow(clamp(k * uThick, 0.0, 1.0), mix(6.0, 2.6, blue)) * day * 1.5 * uGain, 1.0); }`,
  });
}
function useMaps(m: ShaderMaterial, month: number, full: boolean): void {
  const day = usePicture(monthMap(month), true);
  const night = usePicture(full ? SKY.earthNight?.src : null, true);
  const cloud = usePicture(full ? SKY.earthClouds?.src : null, true);
  const set = (k: string, t: Texture | null, alt: Texture): void => { m.uniforms[k]!.value = t ?? alt; };
  set('uDay', day, sea);
  set('uNight', night, blank);
  set('uCloud', cloud, blank);
  m.uniforms.uHasDay!.value = day ? 1 : 0;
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
/** `view` is read every frame: move the satellite by changing it, not by re-rendering. */
export function Earth({ view, month }: { view: React.RefObject<EarthView>; month: number }): React.JSX.Element {
  const group = useRef<Group>(null);
  const ground = useMemo(() => { const m = surface(false); m.uniforms.uGain!.value = 0.5; return m; }, []);
  const air = useMemo(() => shell(false), []);
  useDispose(ground);
  useDispose(air);
  useMaps(ground, month, true);
  const q = useMemo(() => new Quaternion(), []);
  useFrame(({ camera, clock }) => {
    const g = group.current;
    const s = view.current;
    if (!g) return;
    const out = orbitView.from === 'outside';
    if (out) {
      g.position.set(0, 0, 0);
      g.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), -orbitView.node);
    } else {
      // Kilometres from the camera to the Earth's centre, placed round the camera.
      g.position.set(camera.position.x * 0.999, camera.position.y * 0.999 - (EARTH_R_KM + s.altitudeKm), camera.position.z * 0.999);
      g.quaternion.copy(overPlace(s.lat, s.lon, s.heading, q));
    }
    g.scale.setScalar(out ? OUT_R / EARTH_R_KM : 1);
    ground.depthWrite = ground.depthTest = out;
    (ground.uniforms.uSun!.value as Vector3).copy(out ? orbitView.sunOut : s.sun);
    (air.uniforms.uSun!.value as Vector3).copy(out ? orbitView.sunOut : s.sun);
    ground.uniforms.uKp!.value = s.kp;
    ground.uniforms.uT!.value = clock.elapsedTime;
  });
  const top = 1 + 62 / EARTH_R_KM;
  air.uniforms.uThick!.value = 1 / Math.sqrt(1 - 1 / (top * top));
  return (
    <group ref={group} name="earth">
      <mesh geometry={SPHERE} material={air} scale={EARTH_R_KM * top} frustumCulled={false} renderOrder={-90} />
      <mesh geometry={SPHERE} material={ground} scale={EARTH_R_KM} frustumCulled={false} renderOrder={-95} />
    </group>
  );
}

/** The Earth on the control room table: a lit globe, turned to show a place. */
export function Globe({ radius, lat, lon, month = 6 }: { radius: number; lat: number; lon: number; month?: number }): React.JSX.Element {
  const ground = useMemo(() => { const m = surface(true); m.uniforms.uFlat!.value = 1; m.uniforms.uGain!.value = 0.5; return m; }, []);
  const air = useMemo(() => { const m = shell(true); m.uniforms.uFlat!.value = 1; m.uniforms.uThick!.value = 2.4; return m; }, []);
  useDispose(ground);
  useDispose(air);
  useMaps(ground, month, false);
  const spin = useRef<Group>(null);
  const goal = useMemo(() => new Quaternion(), []);
  goal.copy(new Quaternion().setFromUnitVectors(placeDir(0, lon), new Vector3(0, 0, 1))).premultiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), lat * 0.5 * RAD));
  useFrame((_, dt) => { spin.current?.quaternion.slerp(goal, 1 - Math.exp(-2.5 * Math.min(dt, 0.1))); });
  return (
    <group name="globe">
      <group ref={spin}><mesh geometry={SPHERE} material={ground} scale={radius} /></group>
      <mesh geometry={SPHERE} material={air} scale={radius * 1.05} renderOrder={2} />
    </group>
  );
}
