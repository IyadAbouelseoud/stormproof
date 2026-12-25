// What lives in the control room when nobody touches it, and what answers when somebody does: the screens, the clock's
// second hand, steam over a mug, lamps with switches, and what earlier flights left behind.
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BoxGeometry, DoubleSide, LatheGeometry, MathUtils, ShaderMaterial, TorusGeometry, Vector2, type BufferGeometry, type Group, type Mesh } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { planSunMonths } from '../../../engineAdapter';
import { useMission } from '../../../store';
import { audio } from '../../audio';
import { useDirector } from '../../core/director';
import { useGame } from '../../core/mission';
import { reducedMotion } from '../../core/settings';
import { sharedMaterial } from '../../look';
import { U } from '../../look/state';
import { usePicture } from '../../sky/textures';
import { SKY } from '../../../skyData';
import { useDispose } from '../build';
import { BoardPapers } from './board';
import { G, sunOver } from './globe';
import { LAMP_AT, R, lampStep, toggleLamp } from './seen';
import { noSun, screens, sunData } from './screens';

type V3 = [number, number, number];
const TOP = 3.5525;
const INCL: Record<string, number> = { SSO: 97.5, 'ISS51.6': 51.6 };
function Screens({ target }: { target: { lat: number; lon: number } }): null {
  const design = useMission((s) => s.design);
  const past = useGame((s) => s.past);
  const ready = (planSunMonths()?.length ?? 0) > 0;
  const data = useMemo(() => (ready ? sunData(past) : null), [ready, past]);
  useDispose(data);
  const water = usePicture(SKY.earthDetail.water.src, true, true);
  const u = screens.uniforms;
  useEffect(() => { u.uSunData!.value = data ?? noSun; return () => { u.uSunData!.value = noSun; }; }, [data, u]);
  useEffect(() => { if (water) G.uWater.value = water; if (!G.uBurn.value) sunOver(design.launchDate, target.lon, G.uSun.value); }, [water, design.launchDate, target.lon]);
  const [y, m] = design.launchDate.split('-').map(Number);
  u.uInc!.value = ((INCL[design.orbit.type] ?? 97.5) * Math.PI) / 180;
  u.uMonth!.value = (y! - 2015) * 12 + m! - 1;
  u.uLon!.value = (target.lon * Math.PI) / 180;
  u.uLat!.value = (target.lat * Math.PI) / 180;
  return null;
}

const CLOCK: V3 = [10.08, 5.25, -14.955];
function SecondHand(): React.JSX.Element {
  const hand = useRef<Group>(null);
  const geo = useMemo(() => mergeGeometries([new BoxGeometry(0.0022, 0.150, 0.0012).translate(0, 0.045, 0), new BoxGeometry(0.006, 0.034, 0.0012).translate(0, -0.026, 0)])!, []);
  useDispose(geo);
  const at = useRef({ a: 0, v: 0 });
  useFrame((_, raw) => {
    if (!hand.current) return;
    // it jumps, overshoots and settles, as a cheap wall clock does
    const o = at.current;
    const dt = Math.min(raw, 0.03);
    let goal = ((Math.floor(Date.now() / 1000) % 60) * Math.PI) / 30;
    while (goal < o.a - Math.PI) goal += Math.PI * 2;
    if (reducedMotion() || Math.abs(goal - o.a) > 1) { o.a = goal; o.v = 0; } else { o.v += ((goal - o.a) * 900 - o.v * 26) * dt; o.a += o.v * dt; }
    hand.current.rotation.z = -o.a;
  });
  return <group ref={hand} position={CLOCK}><mesh geometry={geo} material={sharedMaterial('steel_dark')} /></group>;
}
const STEAM = new ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { uT: R.uClock, uK: { value: 1 }, uBurn: G.uBurn },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; vec4 c = modelViewMatrix * vec4(0.0, position.y, 0.0, 1.0); c.x += position.x; gl_Position = projectionMatrix * c; }',
  fragmentShader: `uniform float uT, uK, uBurn; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
    float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
    void main(){
      float y = vUv.y, x = (vUv.x - 0.5) * 2.0, t = uT * 0.42;
      x += (n(vec2(y * 2.2 - t, 1.0)) - 0.5) * 1.5 * y + (n(vec2(y * 5.0 - t * 1.6, 7.0)) - 0.5) * 0.5 * y;
      float wide = 0.13 + 0.42 * y;
      float a = exp(-pow((x - 0.15 * sin(y * 5.0 - t * 2.0)) / wide, 2.0) * 3.0) * n(vec2(x * 5.0, y * 4.0 - t * 2.2));
      a += exp(-pow((x + 0.18 * sin(y * 4.0 - t * 1.7 + 1.0)) / (wide * 0.5), 2.0) * 3.0) * n(vec2(x * 9.0 + 4.0, y * 6.0 - t * 2.8)) * 0.8;
      a *= smoothstep(0.0, 0.10, y) * pow(1.0 - y, 1.4) * smoothstep(1.0, 0.6, abs(vUv.x - 0.5) * 2.0);
      gl_FragColor = vec4(mix(vec3(0.085, 0.075, 0.066), vec3(0.070, 0.095, 0.105), 0.5 * uBurn), a * 0.30 * uK);
    }`,
});
function Steam({ at, size = 0.2 }: { at: V3; size?: number }): React.JSX.Element {
  const ref = useRef<Mesh>(null);
  useFrame(() => { if (ref.current) ref.current.visible = !reducedMotion(); });
  return <mesh ref={ref} position={at} material={STEAM} renderOrder={4} raycast={() => null}><planeGeometry args={[size * 0.62, size]} ref={(g) => { if (g && !g.userData.up) { g.translate(0, size / 2, 0); g.userData.up = true; } }} /></mesh>;
}

const cursor = (on: boolean): void => { document.body.style.cursor = on ? 'pointer' : ''; };
function Touch({ at, size, name, onTouch }: { at: V3; size: V3; name: string; onTouch: () => void }): React.JSX.Element {
  useEffect(() => () => cursor(false), []);
  return (
    <mesh name={`touch_${name}`} position={at} onClick={(e) => { if (e.delta > 6) return; e.stopPropagation(); onTouch(); }} onPointerOver={(e) => { e.stopPropagation(); cursor(true); }} onPointerOut={() => cursor(false)}>
      <boxGeometry args={size} /><meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
    </mesh>
  );
}
const MUG = [[0, 0], [0.030, 0], [0.0325, 0.002], [0.0375, 0.012], [0.04, 0.03], [0.041, 0.092], [0.04, 0.0945], [0.0385, 0.093], [0.037, 0.07], [0, 0.07]] as const;
let mug: BufferGeometry | null = null;
const mugGeometry = (): BufferGeometry => (mug ??= mergeGeometries([new LatheGeometry(MUG.map(([x, y]) => new Vector2(x, y)), 36), new TorusGeometry(0.0255, 0.0052, 8, 18, 2.75).rotateZ(-1.375).translate(0.036, 0.048, 0)])!);
/** One more for every flight, up to four. */
const MUGS: { at: V3; turn: number; color: string }[] = [
  { at: [5.76, TOP, -11.24], turn: 1.1, color: '#27384F' }, { at: [7.28, 3.432, -14.74], turn: 2.4, color: '#7D8C84' }, { at: [5.80, 3.432, -14.70], turn: 0.4, color: '#D8D2C6' }, { at: [8.02, 3.432, -14.72], turn: 4.2, color: '#C9BDA6' },
];

export function RoomLife({ target }: { target: { lat: number; lon: number } }): React.JSX.Element {
  const past = useGame((s) => s.past);
  const scene = useDirector((s) => s.scene);
  const stir = useRef(0);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1);
    lampStep(dt);
    if (!reducedMotion()) R.uClock.value += dt;
    stir.current = MathUtils.damp(stir.current, 0, 1.2, dt);
    STEAM.uniforms.uK!.value = 1 + stir.current;
    // on the way to the window the evening goes
    R.uDusk.value = MathUtils.damp(R.uDusk.value, scene === 'launch' ? 0.55 : scene === 'debrief' || scene === 'archive' ? 0.65 : 1, 0.5, dt);
  });
  return (
    <>
      <Screens target={target} />
      <SecondHand />
      {scene !== 'launch' && (
        <>
          <Steam at={[5.808, TOP + 0.078, -11.8375]} />
          <Steam at={[2.61, 3.578, -8.77]} size={0.17} />
          {LAMP_AT.slice(0, 4).map((p, i) => <Touch key={i} name={`lamp_${i}`} at={[p[0], p[1] + 0.02, p[2]]} size={[0.24, 0.24, 0.24]} onTouch={() => toggleLamp(i)} />)}
          {LAMP_AT.slice(4).map((p, i) => <Touch key={i} name={`picture_${i}`} at={[p[0], p[1], p[2]]} size={[0.86, 0.16, 0.16]} onTouch={() => toggleLamp(i + 4)} />)}
          <Touch name="mug" at={[5.808, TOP + 0.05, -11.8375]} size={[0.12, 0.12, 0.12]} onTouch={() => { stir.current = 1.6; audio.play('part.set', { gain: 0.4 }); }} />
          <Touch name="radio" at={[3.79, 3.62, -14.71]} size={[0.32, 0.22, 0.26]} onTouch={() => audio.play('radio.static', { gain: 0.5 })} />
          <Touch name="clock" at={[CLOCK[0], CLOCK[1], CLOCK[2] + 0.02]} size={[0.32, 0.32, 0.08]} onTouch={() => audio.play('ui.tick', { gain: 0.8 })} />
          <Touch name="book" at={[8.15, 3.88, -12.98]} size={[0.5, 0.12, 0.4]} onTouch={() => audio.play('ui.page', { gain: 0.7 })} />
          {past.slice(0, MUGS.length).map((p, i) => { const g = MUGS[i]!; return <mesh key={p.id} geometry={mugGeometry()} position={g.at} rotation-y={g.turn} castShadow><meshStandardMaterial color={g.color} roughness={0.28} side={DoubleSide} /></mesh>; })}
          {scene !== 'debrief' && scene !== 'archive' && <BoardPapers past={past} />}
        </>
      )}
    </>
  );
}

/** The bulbs of this room, each with its own switch. */
export const bulbs = new ShaderMaterial({
  name: 'bulb_desk', uniforms: { uOn: R.uOn, uLampAt: R.uLampAt, uGlow: U.uGlow },
  vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: 'uniform float uOn[6]; uniform vec3 uLampAt[6], uGlow; varying vec3 vW; void main(){ float d = 1e3, on = 0.0; for (int i = 0; i < 6; i++) { float x = distance(vW, uLampAt[i]); if (x < d) { d = x; on = uOn[i]; } } gl_FragColor = vec4(mix(vec3(0.05, 0.045, 0.04), vec3(5.2, 2.9, 1.25), clamp(on, 0.0, 1.0)) * max(uGlow.y, 0.0), 1.0); }',
});
