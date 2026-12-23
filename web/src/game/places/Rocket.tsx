// The two rockets, by id from content/rockets.json: a slim light launcher about 18 m tall and a rideshare
// rocket about 70 m tall. Original and unbranded. Origin = centre of the first stage's base, y up.
// Stages and fairing halves are separate, driven every frame through `drive` without re-rendering.
import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, Color, CylinderGeometry, DoubleSide, ShaderMaterial, type Group, type Mesh } from 'three';
import { Solids, once, useDispose, type Builder, type Built } from './build';

export interface RocketSpec {
  height: number;
  /** Radii of the body and the fairing. */
  r: number;
  rf: number;
  /** Heights where the first stage ends and the fairing begins. */
  split: number;
  fairing: number;
  engines: number;
}
export const ROCKETS: Record<string, RocketSpec> = {
  electron: { height: 18, r: 0.6, rf: 0.62, split: 12.1, fairing: 15.5, engines: 9 },
  'spacex-rideshare': { height: 70, r: 1.83, rf: 2.6, split: 42.5, fairing: 56.8, engines: 9 },
};
export const rocketSpec = (id: string): RocketSpec => ROCKETS[id] ?? ROCKETS['spacex-rideshare']!;

export interface RocketDrive {
  /** Metres the first stage has fallen behind; the second stage's engine shows once it is off. */
  stage: number;
  /** 0 closed .. 1 gone. */
  fairing: number;
  /** Flame of whichever engine is running, 0..1. */
  burn: number;
  /** 0 at sea level .. 1 in vacuum: the plume widens as the air thins. */
  thin: number;
}
export const stillRocket = (): RocketDrive => ({ stage: 0, fairing: 0, burn: 0, thin: 0 });

const bell = (b: Builder, x: number, y: number, z: number, r: number): void => { b.lathe('steel_dark', [[r * 0.42, 0], [r * 0.5, -r * 0.5], [r * 0.8, -r * 1.3], [r, -r * 2.1], [r * 0.96, -r * 2.1], [r * 0.45, -r * 0.4]], [x, y, z], 24); };
function parts(s: RocketSpec): { first: () => Built; second: () => Built; half: () => Built } {
  const { r, rf, split, fairing, height } = s;
  const light = r < 1;
  const skin = light ? 'anodised_black' : 'rocket_white';
  return {
    first: once((b) => {
      b.cyl(skin, r, r, split * 0.9, [0, split * 0.45 + split * 0.02, 0], undefined, 48);
      b.cyl(light ? 'steel_paint_grey' : 'anodised_black', r, r, split * 0.08, [0, split * 0.96, 0], undefined, 48);
      b.cyl('steel_dark', r * 1.01, r * 1.03, split * 0.035, [0, split * 0.018, 0], undefined, 48);
      for (const y of [0.3, 0.55, 0.78]) b.cyl('alu_machined', r * 1.006, r * 1.006, 0.05, [0, split * y, 0], undefined, 48);
      // raceway up the side, and legs or fins at the base
      b.box(skin, [r * 0.18, split * 0.86, r * 0.12], [0, split * 0.46, r * 1.02]);
      for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4; if (!light) { b.box('anodised_black', [0.7, 9, 0.28], [Math.cos(a) * r * 1.05, 5.4, Math.sin(a) * r * 1.05], [0, -a + Math.PI / 2, 0]); b.box('steel_paint_grey', [0.12, 1.1, 1.3], [Math.cos(a) * (r + 0.55), split - 2.2, Math.sin(a) * (r + 0.55)], [0, -a + Math.PI / 2, 0]); } }
      bell(b, 0, 0, 0, r * 0.25);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; bell(b, Math.cos(a) * r * 0.66, 0, Math.sin(a) * r * 0.66, r * 0.24); }
    }),
    second: once((b) => {
      b.cyl(skin, r, r, fairing - split - r * 0.6, [0, (split + fairing) / 2 - r * 0.3, 0], undefined, 48);
      b.cyl('alu_machined', r * 1.006, r * 1.006, 0.06, [0, split + 0.1, 0], undefined, 48);
      b.cyl('steel_paint_grey', rf * 0.98, r, r * 0.6, [0, fairing - r * 0.3, 0], undefined, 48);
      bell(b, 0, split - 0.05, 0, r * 0.62);
      // payload deck and the dispenser the satellite rides in
      b.cyl('alu_brushed', rf * 0.55, rf * 0.7, 0.18, [0, fairing + 0.09, 0], undefined, 32).box('anodised_black', [0.3, 0.42, 0.3], [0, fairing + 0.39, 0]);
    }),
    half: once((b) => {
      const h = height - fairing;
      const prof: [number, number][] = [[rf, 0], [rf, h * 0.55]];
      for (let i = 1; i <= 12; i++) { const k = i / 12; prof.push([Math.max(0.01, rf * Math.sqrt(1 - k ** 1.9)), h * (0.55 + 0.45 * k)]); }
      b.lathe('rocket_white', prof, [0, 0, 0], 32, 0, Math.PI);
      b.lathe('mli_silver', prof.map(([q, y]) => [Math.max(0.005, q * 0.985), y] as [number, number]).reverse(), [0, 0, 0], 32, 0, Math.PI);
    }),
  };
}
const BUILT = Object.fromEntries(Object.entries(ROCKETS).map(([id, s]) => [id, parts(s)]));

const FLAME = new CylinderGeometry(0.98, 0.5, 1, 40, 24, true).translate(0, -0.5, 0);
function plume(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
    uniforms: { uT: { value: 0 }, uBurn: { value: 0 }, uThin: { value: 0 }, uHot: { value: new Color('#FFF2DC') }, uSol: { value: new Color('#FF5A1F') } },
    vertexShader: `uniform float uThin; varying float vY; varying vec3 vN, vV;
      void main(){ vY = clamp(1.0 - uv.y, 0.0, 1.0); vec3 p = position; float w = 1.0 + pow(vY, 0.75) * uThin * 6.0; p.xz *= w; vec4 m = modelViewMatrix * vec4(p, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-m.xyz); gl_Position = projectionMatrix * m; }`,
    fragmentShader: `uniform float uT, uBurn, uThin; uniform vec3 uHot, uSol; varying float vY; varying vec3 vN, vV;
      void main(){ float y = clamp(vY, 0.0, 1.0); // edge samples reach past the ends, and pow of a negative is not a number
        float core = pow(abs(dot(normalize(vN), normalize(vV))) + 1e-4, 1.0 + 1.5 * y + 1.6 * uThin);
        float diamonds = 0.82 + 0.18 * sin(vY * 58.0 - uT * 3.0) * (1.0 - uThin) * (1.0 - y);
        float flick = 0.95 + 0.05 * sin(uT * 37.0 + vY * 9.0);
        float fall = pow(1.0 - y, mix(1.3, 2.6, uThin));
        // In vacuum the gas spreads at once: a pale veil, and only a small bright core at the bell.
        vec3 c = mix(mix(uSol, vec3(0.66, 0.64, 0.72), uThin), uHot, clamp(fall * core * 1.25, 0.0, 1.0));
        gl_FragColor = vec4(c * core * fall * diamonds * flick * uBurn * (mix(9.0, 0.3, uThin) + uThin * 7.0 * exp(-y * 34.0)), 1.0); }`,
  });
}

export function Rocket({ rocketId, drive }: { rocketId: string; drive?: React.RefObject<RocketDrive> }): React.JSX.Element {
  const s = rocketSpec(rocketId);
  const built = BUILT[rocketId] ?? BUILT['spacex-rideshare']!;
  const first = useRef<Group>(null);
  const left = useRef<Group>(null);
  const right = useRef<Group>(null);
  const flame = useRef<Mesh>(null);
  const mat = useMemo(plume, []);
  useDispose(mat);
  useFrame((st) => {
    const d = drive?.current;
    if (!d) return;
    if (first.current) { first.current.position.y = -d.stage; first.current.rotation.x = Math.min(0.5, d.stage * 0.0016); first.current.visible = d.stage < 900; }
    for (const [g, k] of [[left.current, 1], [right.current, -1]] as const) {
      if (!g) continue;
      const f = d.fairing;
      g.position.set(k * f * f * 26, s.fairing - f * f * 34, 0);
      g.rotation.z = -k * f * 1.5;
      g.visible = f < 1;
    }
    if (flame.current) {
      const upper = d.stage > 0;
      const r = upper ? s.r * 0.6 : s.r * 0.92;
      flame.current.visible = d.burn > 0.01;
      flame.current.position.y = upper ? s.split - s.r * 1.35 : -s.r * 0.5;
      flame.current.scale.set(r, s.r * (upper ? 16 : 19) * (0.6 + 0.4 * d.burn), r);
    }
    mat.uniforms.uT!.value = st.clock.elapsedTime;
    mat.uniforms.uBurn!.value = d.burn;
    mat.uniforms.uThin!.value = d.thin;
  });
  return (
    <group name="rocket">
      <group ref={first}><Solids of={built.first()} /></group>
      <Solids of={built.second()} />
      <group ref={left} position={[0, s.fairing, 0]}><Solids of={built.half()} /></group>
      <group ref={right} position={[0, s.fairing, 0]}><group rotation-y={Math.PI}><Solids of={built.half()} /></group></group>
      <mesh ref={flame} geometry={FLAME} material={mat} visible={false} frustumCulled={false} />
    </group>
  );
}
