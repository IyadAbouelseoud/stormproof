// The two rockets as desk models on the glass. The small one is made at twice the big one's scale, or it would be a needle. Pick one up and the globe
// shows what it can reach.
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, LatheGeometry, MathUtils, Vector2, type Group, type MeshBasicMaterial } from 'three';
import { ROOM } from '../../places/ControlRoom';
import { Rocket, rocketSpec } from '../../places/Rocket';
import { G } from '../../places/room/globe';
import { sharedMaterial } from '../../look';
import { useSettings } from '../../state/settingsStore';
import { useDispose } from '../../places/build';
import { RoomLamp } from '../../core/RoomLamps';
import { reducedMotion } from '../../core/settings';
import { Etched, SEAT, useSmall } from './SunTrack';

/** One metre of rocket on the table. */
const scaleOf = (id: string): number => (0.41 / 70) * (id === 'electron' ? 2 : 1);
const PLACES: Record<string, { a: number; r: number }> = { electron: { a: SEAT + 0.92, r: 0.63 }, 'spacex-rideshare': { a: SEAT + 1.5, r: 0.71 } };
const POOL_V = 'varying vec2 vP; void main(){ vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const POOL_F = 'uniform float uK; varying vec2 vP; void main(){ float r = length(vP); gl_FragColor = vec4(vec3(1.0, 0.72, 0.38) * uK * 0.30 * smoothstep(1.0, 0.0, r), 1.0); }';
const LOOKS: Record<string, { body: string; band: string; nose: string }> = {
  electron: { body: '#4A4F59', band: '#C9CCD2', nose: '#3A3F48' },
  'spacex-rideshare': { body: '#E9E6DF', band: '#1A1C20', nose: '#F1EEE8' },
};

/** The real rocket, engines, fairing and all, at the size of a hand. A phone gets the turned one below. */
function Model({ id }: { id: string }): React.JSX.Element {
  const small = useSmall();
  const fine = useSettings((s) => s.quality) !== 'low' && !small;
  if (!fine) return <Turned id={id} />;
  return <group scale={scaleOf(id)} position-y={0.044}><Rocket rocketId={id} space /></group>;
}
function Turned({ id }: { id: string }): React.JSX.Element {
  const s = rocketSpec(id);
  const c = LOOKS[id] ?? LOOKS['spacex-rideshare']!;
  const parts = useMemo(() => {
    const lathe = (pts: [number, number][]): LatheGeometry => new LatheGeometry(pts.map(([r, y]) => new Vector2(r, y)), 36);
    const nose: [number, number][] = [[s.r, s.fairing - 0.6 * s.r], [s.rf, s.fairing + 0.3 * s.r]];
    const from = s.fairing + (s.height - s.fairing) * 0.42;
    nose.push([s.rf, from]);
    for (let i = 1; i <= 14; i++) { const u = i / 14; nose.push([s.rf * Math.sqrt(Math.max(0, 1 - u ** 1.7)), from + (s.height - from) * u]); }
    return {
      body: lathe([[0, 0], [s.r, 0], [s.r, s.split - s.r]]),
      band: lathe([[s.r * 1.004, s.split - s.r], [s.r * 1.004, s.split + s.r * 1.6]]),
      upper: lathe([[s.r, s.split + s.r * 1.6], [s.r, s.fairing - 0.6 * s.r]]),
      nose: lathe(nose),
      skirt: lathe([[s.r * 0.55, -s.r * 0.5], [s.r * 0.95, -s.r * 0.1], [s.r * 1.02, s.r * 1.4]]),
    };
  }, [s]);
  useDispose(useMemo(() => ({ dispose: () => Object.values(parts).forEach((g) => g.dispose()) }), [parts]));
  const paint = (color: string): React.JSX.Element => <meshPhysicalMaterial color={color} roughness={0.34} metalness={0.02} clearcoat={0.7} clearcoatRoughness={0.2} />;
  return (
    <group scale={scaleOf(id)} position-y={0.036}>
      <mesh geometry={parts.body} castShadow>{paint(c.body)}</mesh>
      <mesh geometry={parts.band}>{paint(c.band)}</mesh>
      <mesh geometry={parts.upper}>{paint(c.body)}</mesh>
      <mesh geometry={parts.nose}>{paint(c.nose)}</mesh>
      <mesh geometry={parts.skirt}>{paint('#121316')}</mesh>
    </group>
  );
}

export function RocketModels({ ids, picked, over, onOver, onPick, words }: { ids: string[]; words: (id: string) => [string, string]; picked: string; over: string | null; onOver: (id: string | null) => void; onPick: (id: string) => void }): React.JSX.Element {
  return (
    <group position={[ROOM.table[0], ROOM.table[1] + 0.014, ROOM.table[2]]} name="rocket_models">
      {ids.map((id) => <Stand key={id} id={id} on={id === picked} over={id === over} onOver={onOver} onPick={onPick} words={words(id)} />)}
      <RoomLamp position={[Math.cos(SEAT + 0.75) * 1.25, 0.75, Math.sin(SEAT + 0.75) * 1.25]} color="#FFE2BD" intensity={2.4} distance={2.6} />
    </group>
  );
}
function Stand({ id, on, over, onOver, onPick, words }: { id: string; words: [string, string]; on: boolean; over: boolean; onOver: (id: string | null) => void; onPick: (id: string) => void }): React.JSX.Element {
  const p = PLACES[id] ?? { a: SEAT + 1.4, r: 0.7 };
  const small = useSmall();
  const model = useRef<Group>(null);
  const ring = useRef<MeshBasicMaterial>(null);
  const h = rocketSpec(id).height * scaleOf(id);
  const lit = useMemo(() => ({ uK: { value: 0 } }), []);
  const foot = useMemo(() => new LatheGeometry([[0, 0], [0.056, 0], [0.056, 0.004], [0.054, 0.008], [0.0495, 0.012], [0.048, 0.019], [0.0465, 0.0225], [0.043, 0.024], [0, 0.024]].map(([x, y]) => new Vector2(x!, y!)), 56), []);
  const post = useMemo(() => new LatheGeometry([[0.011, 0.0245], [0.009, 0.028], [0.0032, 0.031], [0.0032, 0.052], [0, 0.052]].map(([x, y]) => new Vector2(x!, y!)), 24), []);
  useDispose(foot);
  useDispose(post);
  // its image in the glass
  const mirror = id === 'electron' ? G.uRockB : G.uRockA;
  useEffect(() => { mirror.value.set(ROOM.table[0] + Math.cos(p.a) * p.r, ROOM.table[2] + Math.sin(p.a) * p.r, h + 0.05, Math.max(rocketSpec(id).r, rocketSpec(id).rf) * scaleOf(id)); return () => { mirror.value.z = 0; }; }, [mirror, p, h, id]);
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1);
    if (model.current) model.current.position.y = MathUtils.damp(model.current.position.y, on ? 0.030 : over ? 0.009 : 0, 6, dt);
    if (model.current && !reducedMotion()) model.current.rotation.y += dt * (over ? 0.5 : on ? 0.16 : 0);
    lit.uK.value = MathUtils.damp(lit.uK.value, on ? 1 : over ? 0.4 : 0, 6, dt);
    if (ring.current) ring.current.opacity = MathUtils.damp(ring.current.opacity, on ? 1 : over ? 0.55 : 0.12, 10, dt);
  });
  return (
    <group position={[Math.cos(p.a) * p.r, 0, Math.sin(p.a) * p.r]}>
      {(!small || on) && <Etched text={words[0]} a={SEAT} r={0.088} side={small ? 1 : undefined} size={small ? 0.088 : 0.046} front lean={0.9} y={0.026} color={on ? '#FFE0A3' : '#D6D0C3'} />}
      {(!small || on) && <Etched text={words[1]} a={SEAT} r={small ? 0.17 : 0.112} side={small ? 1 : undefined} size={small ? 0.07 : 0.035} front lean={0.9} y={0.006} color={on ? '#EAD9B6' : '#B4AFA4'} />}
      <mesh geometry={foot} material={sharedMaterial('wood_dark')} receiveShadow castShadow />
      <mesh position-y={0.0246} rotation-x={-Math.PI / 2}><ringGeometry args={[0.0385, 0.0405, 64]} /><meshBasicMaterial ref={ring} color="#FFD58A" transparent opacity={0.12} depthWrite={false} toneMapped={false} /></mesh>
      <mesh geometry={post} material={sharedMaterial('brass')} />
      <mesh position-y={0.0252} rotation-x={-Math.PI / 2} renderOrder={2} raycast={() => null}><circleGeometry args={[0.0385, 40]} /><shaderMaterial transparent depthWrite={false} blending={AdditiveBlending} uniforms={lit} vertexShader={POOL_V} fragmentShader={POOL_F} /></mesh>
      <group ref={model}><Model id={id} /></group>
      <mesh
        name={`rocket_${id}`} position-y={(h + 0.06) / 2} onClick={(e) => { e.stopPropagation(); onPick(id); }}
        onPointerOver={(e) => { e.stopPropagation(); onOver(id); document.body.style.cursor = 'pointer'; }} onPointerOut={() => { onOver(null); document.body.style.cursor = ''; }}
      ><cylinderGeometry args={[0.062, 0.062, h + 0.08, 12]} /><meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} /></mesh>
    </group>
  );
}
