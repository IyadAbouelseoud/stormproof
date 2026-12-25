// What moves in the hall when nobody is there: a big slow fan in the north wall with the yard light behind it, the
// curtains' breath (look/materials, vinyl_clear), clouds and far lightning (night.ts), and at times a moth at the lamp.
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  AdditiveBlending, BoxGeometry, BufferGeometry, CylinderGeometry, DoubleSide, Float32BufferAttribute, LatheGeometry, MathUtils, MeshBasicMaterial, ShaderMaterial, TorusGeometry, Vector2, Vector3,
  type Group, type Mesh,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { reducedMotion } from '../../core/settings';
import { useDirector } from '../../core/director';
import { FAN, look, sharedMaterial } from '../../look';
import { nightStep } from './night';

/** One blade: a paddle wide at the tip, twisted from root to tip, with a little thickness. */
function blade(): BufferGeometry {
  const n = 10, R = FAN.radius * 0.93, r0 = 0.1;
  const p: number[] = [], idx: number[] = [], uv: number[] = [];
  for (let i = 0; i <= n; i++) {
    const k = i / n, r = MathUtils.lerp(r0, R, k), w = MathUtils.lerp(0.09, 0.2, Math.sqrt(k)), a = MathUtils.lerp(0.75, 0.38, k);
    for (const [s, h] of [[-1, 0.004], [0, 0.022], [1, 0.004], [0, 0.012]] as const) { p.push(Math.cos(a) * s * w - 0.05 * k, r, Math.sin(a) * s * w + h); uv.push(s * w, r); }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { const a = i * 4 + j, b = i * 4 + ((j + 1) % 4); idx.push(a, b, a + 4, b, b + 4, a + 4); }
  const g = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(p, 3)).setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const DISC = /* glsl */ `varying vec2 vP; uniform float uLight; void main() {
  // the yard lamp stands a little to one side, behind dirty louvres
  float r = length( vP ); float slat = smoothstep( 0.30, 0.42, abs( fract( vP.y * 9.0 ) - 0.5 ) );
  vec3 c = mix( vec3( 0.55, 0.72, 1.0 ), vec3( 0.86, 0.95, 1.0 ), exp( - dot( vP - vec2( 0.18, 0.22 ), vP - vec2( 0.18, 0.22 ) ) * 5.0 ) );
  gl_FragColor = vec4( c * uLight * ( 0.35 + 1.5 * exp( - dot( vP - vec2( 0.18, 0.22 ), vP - vec2( 0.18, 0.22 ) ) * 4.0 ) ) * ( 1.0 - 0.62 * slat ), 1.0 ); }`;
/** Where the light through the fan meets the floor. */
const POOL = /* glsl */ `varying vec3 vW; uniform vec3 uAt, uDir; uniform vec2 uFan; uniform float uLight;
  void main() {
    float t = ( vW.z - uAt.z ) / uDir.z; vec2 q = ( vW - uDir * t - uAt ).xy; float r = length( q ) / uFan.x;
    float a = atan( q.y, q.x ) - uFan.y; float b = abs( fract( a * 0.7957747 ) - 0.5 );
    float l = smoothstep( 1.12, 0.86, r ) * smoothstep( 0.08, 0.24, r ) * mix( 0.35, 1.0, smoothstep( 0.10, 0.30, b ) );
    gl_FragColor = vec4( vec3( 0.55, 0.74, 1.0 ) * l * uLight, 1.0 ); }`;

function Fan(): React.JSX.Element {
  const turn = useRef<Group>(null);
  const made = useMemo(() => {
    const R = FAN.radius;
    const one = blade();
    const blades = mergeGeometries(Array.from({ length: 5 }, (_, i) => one.clone().rotateZ((i * Math.PI * 2) / 5)))!;
    const hub = new LatheGeometry([[0, 0.09], [0.05, 0.085], [0.09, 0.06], [0.105, 0.02], [0.105, -0.05], [0, -0.05]].map(([x, y]) => new Vector2(x, y)), 28).rotateX(Math.PI / 2);
    const cowl = new LatheGeometry([[R + 0.16, 0.0], [R + 0.16, 0.05], [R + 0.07, 0.08], [R + 0.02, 0.05], [R, -0.02], [R + 0.01, -0.12]].map(([x, y]) => new Vector2(x, y)), 56).rotateX(Math.PI / 2);
    const bar = (a: number): BufferGeometry => new BoxGeometry(R * 2.02, 0.03, 0.02).rotateZ(a);
    const guard = mergeGeometries([bar(0.12), bar(0.12 + Math.PI / 2), ...[0.36, 0.7, 1.0].map((k) => new TorusGeometry(R * k, 0.006, 5, 48))].map((g) => { const x = g.index ? g.toNonIndexed() : g; return x; }))!.translate(0, 0, 0.13);
    const bolts = mergeGeometries(Array.from({ length: 12 }, (_, i) => new CylinderGeometry(0.012, 0.012, 0.02, 6).rotateX(Math.PI / 2).translate(Math.cos((i * Math.PI) / 6) * (R + 0.12), Math.sin((i * Math.PI) / 6) * (R + 0.12), 0.06)))!;
    const disc = new ShaderMaterial({ uniforms: { uLight: { value: 0 } }, vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }', fragmentShader: DISC });
    const pool = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      uniforms: { uLight: { value: 0 }, uAt: { value: new Vector3(...FAN.at) }, uDir: { value: new Vector3(...FAN.dir) }, uFan: FAN.turn },
      vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: POOL,
    });
    return { blades, hub, cowl, guard, bolts, disc, pool };
  }, []);
  useEffect(() => () => { for (const x of Object.values(made)) x.dispose(); }, [made]);
  useFrame((_, dt) => {
    if (!reducedMotion()) FAN.turn.value.y = (FAN.turn.value.y + Math.min(dt, 0.1) * 0.9) % (Math.PI * 2);
    if (turn.current) turn.current.rotation.z = FAN.turn.value.y;
    // As bright as the windows, whatever the exposure: it hangs on the same night.
    const n = look.now.groups.x * look.night;
    made.disc.uniforms.uLight!.value = 0.075 * n;
    made.pool.uniforms.uLight!.value = 0.0045 * n;
  });
  const [x, y, z] = FAN.at;
  const land = -y / FAN.dir[1];
  return (
    <>
      <group position={[x, y, z]}>
        <mesh position-z={-0.11} material={made.disc}><circleGeometry args={[FAN.radius, 40]} /></mesh>
        <mesh geometry={made.cowl} material={sharedMaterial('steel_paint_grey')} />
        <mesh geometry={made.bolts} material={sharedMaterial('steel_dark')} />
        <group ref={turn} position-z={0.0}>
          <mesh geometry={made.blades} material={sharedMaterial('steel_dark')} />
          <mesh geometry={made.hub} material={sharedMaterial('steel_dark')} />
        </group>
        <mesh geometry={made.guard} material={sharedMaterial('steel_dark')} />
      </group>
      <mesh position={[x + FAN.dir[0] * land, 0.004, z + FAN.dir[2] * land]} rotation-x={-Math.PI / 2} material={made.pool} renderOrder={1}><planeGeometry args={[2, 3.4]} /></mesh>
    </>
  );
}

/** Comes to the light for a while, and leaves. Its shadow on the bench is the lamp's own. */
function Moth(): React.JSX.Element {
  const at = useRef<Group>(null);
  const left = useRef<Mesh>(null);
  const right = useRef<Mesh>(null);
  const s = useRef({ t: 0, next: 16 + Math.random() * 14, on: false });
  const wing = useMemo(() => {
    const g = new BufferGeometry().setAttribute('position', new Float32BufferAttribute([0, 0, 0.006, 0.02, 0, 0.012, 0.023, 0, 0.001, 0.014, 0, -0.008, 0, 0, -0.005], 3));
    g.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4]);
    g.computeVertexNormals();
    return { g, m: new MeshBasicMaterial({ color: '#B79F80', side: DoubleSide }), b: new CylinderGeometry(0.0015, 0.0026, 0.016, 6).rotateX(Math.PI / 2) };
  }, []);
  useEffect(() => () => { wing.g.dispose(); wing.m.dispose(); wing.b.dispose(); }, [wing]);
  useFrame(({ clock }, dt) => {
    const o = s.current;
    const g = at.current;
    if (!g) return;
    const quiet = reducedMotion() || look.now.groups.y < 0.3 || !['title', 'hangar'].includes(useDirector.getState().scene ?? '');
    o.t += dt;
    if (!o.on) { if (!quiet && o.t > o.next) { o.on = true; o.t = 0; o.next = 40 + Math.random() * 50; } g.visible = false; return; }
    const life = 19;
    if (o.t > life || quiet) { o.on = false; o.t = 0; g.visible = false; return; }
    const t = o.t;
    // rounds of uneven size round the mouth of the shade, with sudden turns; from the dark and back into it
    const away = 1.6 * (1 - MathUtils.smoothstep(t, 0, 1.8)) + 1.8 * MathUtils.smoothstep(t, life - 2, life);
    const a = t * 3.1 + 1.3 * Math.sin(t * 1.7) + 0.5 * Math.sin(t * 5.3);
    const r = 0.14 + 0.05 * Math.sin(t * 2.3) + 0.02 * Math.sin(t * 9.1) + away * 0.5;
    const [bx, by, bz] = look.bulb;
    P.set(bx + Math.cos(a) * r, by - 0.09 + 0.05 * Math.sin(t * 2.9 + 1) + 0.015 * Math.sin(t * 13) + away * 0.35, bz + Math.sin(a) * r + away * 0.2);
    g.lookAt(P);
    g.position.copy(P);
    g.visible = true;
    const beat = Math.sin(clock.elapsedTime * 62) * 1.05 + 0.25;
    if (left.current) left.current.rotation.z = -beat;
    if (right.current) right.current.rotation.z = Math.PI + beat;
    const l = look.now.groups.y;
    wing.m.color.setRGB(0.72, 0.6, 0.46).multiplyScalar((0.028 * l) / Math.max(P.distanceToSquared(B.set(bx, by, bz)), 0.012));
    look.still = false; // the lamp's shadow follows it
  });
  return (
    <group ref={at} visible={false}>
      <mesh geometry={wing.b} material={wing.m} />
      <mesh ref={left} geometry={wing.g} material={wing.m} castShadow />
      <mesh ref={right} geometry={wing.g} material={wing.m} castShadow scale={[1, -1, 1]} />
    </group>
  );
}
const P = new Vector3();
const B = new Vector3();

export function HallLife(): React.JSX.Element {
  useFrame(({ clock }, dt) => nightStep(clock.elapsedTime, Math.min(dt, 0.1)), -1);
  return <><Fan /><Moth /></>;
}
