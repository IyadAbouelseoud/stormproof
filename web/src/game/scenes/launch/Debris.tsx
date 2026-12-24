// What a liftoff shakes loose: sheets of frost falling off the cold hull, and the water that is thrown under the engines
// just before they light. Every piece is a function of time in the vertex shader; nothing is simulated or allocated.
import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, PlaneGeometry, ShaderMaterial, Vector3, type Group } from 'three';
import { useDispose } from '../../places/build';
import { DELUGE, TRENCH } from '../../places/pad/site';
import type { RocketSpec } from '../../places/Rocket';
import { BEATS, CLIMB, ascent } from './ascent';
import { light } from './light';

function seeds(n: number, width: number, height: number, fill: (i: number, out: number[]) => void, per = 4): InstancedBufferGeometry {
  const g = new InstancedBufferGeometry();
  const p = new PlaneGeometry(width, height, 1, 1);
  g.index = p.index;
  g.setAttribute('position', p.getAttribute('position'));
  g.setAttribute('uv', p.getAttribute('uv'));
  const a: number[] = [];
  for (let i = 0; i < n; i++) fill(i, a);
  g.setAttribute('aSeed', new InstancedBufferAttribute(new Float32Array(a), per));
  g.instanceCount = n;
  return g;
}
/** The same pieces every time: the game never calls Math.random for a picture. */
const rand = (i: number, k: number): number => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };

const iceVert = /* glsl */ `
attribute vec4 aSeed; uniform float uAge, uR, uLow, uHigh, uSize; uniform vec3 uFireAt, uFire; varying float vLit, vId; varying vec2 vP; varying vec3 vFire;
mat3 spin(vec3 a, float t){ float c = cos(t), s = sin(t), o = 1.0 - c; return mat3(o*a.x*a.x+c, o*a.x*a.y+a.z*s, o*a.x*a.z-a.y*s, o*a.x*a.y-a.z*s, o*a.y*a.y+c, o*a.y*a.z+a.x*s, o*a.x*a.z+a.y*s, o*a.y*a.z-a.x*s, o*a.z*a.z+c); }
float up(float s){ s = max(s, 0.0); return ${CLIMB[0].toFixed(4)} * s * s + ${CLIMB[1].toFixed(4)} * s * s * s; }
void main(){
  float when = 0.15 + pow(aSeed.x, 1.4) * 7.0, t = uAge - when; // most of it goes in the first seconds
  float ang = aSeed.y * 6.2832, off = ${(BEATS.liftoff - BEATS.ignition).toFixed(2)};
  float y0 = mix(uLow, uHigh, aSeed.z) + up(when - off), v0 = max(0.0, (up(when - off + 0.1) - up(when - off)) * 10.0);
  float vt = 17.0 + 12.0 * aSeed.w, k = 9.8 / vt; // falls to its own speed in air
  float y = y0 + (v0 + vt) / k * (1.0 - exp(-k * max(t, 0.0))) - vt * max(t, 0.0);
  float out_ = uR * 1.02 + (1.2 + 2.6 * aSeed.w) * (1.0 - exp(-max(t, 0.0) * 0.9)) * (0.4 + uSize);
  vec3 c = vec3(cos(ang) * out_, y, sin(ang) * out_) + vec3(-0.5, 0.0, 0.9) * max(t, 0.0);
  vec3 ax = normalize(vec3(aSeed.x - 0.5, aSeed.w - 0.4, aSeed.z - 0.5) + 0.01); mat3 m = spin(ax, aSeed.y * 40.0 + t * (3.0 + 7.0 * aSeed.w));
  vP = position.xy * 2.0; vId = aSeed.y * 40.0;
  float s = uSize * (0.10 + 0.72 * pow(aSeed.w, 5.0)) * step(0.0, t) * step(-2.6, y);
  vec3 p = c + m * vec3(position.xy * s * vec2(1.0, 0.6 + 0.8 * aSeed.x), 0.0);
  vec3 n = m * vec3(0.0, 0.0, 1.0); vec3 d = uFireAt - p; float l2 = dot(d, d);
  vFire = uFire * (0.35 + 0.65 * abs(dot(n, d) / sqrt(l2 + 0.01))) / (l2 + 60.0); vLit = 0.6 + 0.4 * n.y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const iceFrag = 'uniform vec3 uSky; varying float vLit, vId; varying vec2 vP; varying vec3 vFire; void main(){ float a = atan(vP.y, vP.x); float e = 0.62 + 0.16 * sin(a * 2.0 + vId) + 0.13 * sin(a * 5.0 + vId * 2.3) + 0.08 * sin(a * 9.0 + vId * 4.1); if (length(vP) > e) discard; gl_FragColor = vec4(min(uSky * vLit * 1.5 + vFire * 0.55, vec3(9.0)), 1.0); }';

const waterVert = /* glsl */ `
attribute vec3 aAt, aDir; attribute vec4 aSeed; uniform float uTime, uOn; varying vec2 vUv; varying float vA; varying vec3 vP;
void main(){
  float life = 0.55 + 0.5 * aSeed.x, t = fract(uTime / life + aSeed.y) * life, sp = 9.0 + 7.0 * aSeed.z;
  vec3 dir = normalize(aDir + (vec3(aSeed.w, aSeed.z, aSeed.x) - 0.5) * 0.34);
  vec3 v = dir * sp + vec3(0.0, -9.8 * t, 0.0), c = aAt + dir * sp * t + vec3(0.0, -4.9 * t * t, 0.0);
  vec3 vv = normalize((modelViewMatrix * vec4(v, 0.0)).xyz), mv = (modelViewMatrix * vec4(c, 1.0)).xyz;
  vec3 side = normalize(cross(vv, normalize(mv)));
  float w = 0.07 + 0.80 * t; vP = c;
  mv += side * position.x * w + vv * position.y * (0.8 + 1.4 * t);
  vUv = uv; vA = uOn * smoothstep(0.0, 0.05, t) * (1.0 - t / life) * step(aSeed.x * 0.9, uOn);
  gl_Position = projectionMatrix * vec4(mv, 1.0);
}`;
const waterFrag = 'uniform vec3 uSky, uFire, uFireAt; varying vec2 vUv; varying float vA; varying vec3 vP; void main(){ vec2 p = vUv * 2.0 - 1.0; float a = exp(-p.x * p.x * 5.0) * (1.0 - p.y * p.y); vec3 d = uFireAt - vP; gl_FragColor = vec4((uSky * 3.4 + min(uFire / (dot(d, d) + 40.0), vec3(7.0)) * 0.35 + 0.05) * a * vA * 0.95, 1.0); }';

/** Inside the pad's group: origin where the rocket stands. */
export function Debris({ spec, size }: { spec: RocketSpec; size: number }): React.JSX.Element {
  const ice = useMemo(() => seeds(620, 1, 1, (i, a) => a.push(rand(i, 1), rand(i, 2), rand(i, 3), rand(i, 4))), []);
  const water = useMemo(() => {
    const heads = DELUGE.length, each = 44, at: number[] = [], dir: number[] = [];
    const g = seeds(heads * each, 2, 1, (i, a) => { const h = DELUGE[i % heads]!; at.push(...h.at); dir.push(...h.dir); a.push(rand(i, 5), rand(i, 6), rand(i, 7), rand(i, 8)); });
    g.setAttribute('aAt', new InstancedBufferAttribute(new Float32Array(at), 3));
    g.setAttribute('aDir', new InstancedBufferAttribute(new Float32Array(dir), 3));
    return g;
  }, []);
  const iceMat = useMemo(() => new ShaderMaterial({ side: DoubleSide, vertexShader: iceVert, fragmentShader: iceFrag, uniforms: { uAge: { value: 0 }, uR: { value: 1 }, uLow: { value: 0 }, uHigh: { value: 1 }, uSize: { value: 1 }, uFireAt: light.at, uFire: light.fire, uSky: light.sky } }), []);
  const waterMat = useMemo(() => new ShaderMaterial({ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending, vertexShader: waterVert, fragmentShader: waterFrag, uniforms: { uTime: { value: 0 }, uOn: { value: 0 }, uFireAt: light.at, uFire: light.fire, uSky: light.sky } }), []);
  for (const x of [ice, water, iceMat, waterMat]) useDispose(x);
  const a = useRef<Group>(null);
  const b = useRef<Group>(null);
  useFrame(() => {
    const { t } = ascent;
    const age = t - BEATS.ignition;
    if (a.current) a.current.visible = age > 0 && age < 16;
    if (b.current) b.current.visible = t > BEATS.deluge && t < BEATS.liftoff + 5;
    iceMat.uniforms.uAge!.value = age;
    iceMat.uniforms.uR!.value = spec.r;
    iceMat.uniforms.uLow!.value = spec.split * 0.35;
    iceMat.uniforms.uHigh!.value = spec.fairing * 0.96;
    iceMat.uniforms.uSize!.value = 0.28 + 0.75 * size;
    waterMat.uniforms.uTime!.value = t;
    waterMat.uniforms.uOn!.value = Math.min(1, Math.max(0, (t - BEATS.deluge) / 1.1)) * Math.min(1, Math.max(0, (BEATS.liftoff + 5 - t) / 2));
  });
  return (
    <>
      <group ref={a} visible={false}><mesh geometry={ice} material={iceMat} frustumCulled={false} /></group>
      <group ref={b} visible={false}><mesh geometry={water} material={waterMat} frustumCulled={false} renderOrder={4} /></group>
    </>
  );
}
export const MOUTH = new Vector3(...TRENCH.mouth.at);
