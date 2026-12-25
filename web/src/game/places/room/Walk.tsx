// The path this flight really walked round the globe on the table: its height is the engine's, day by day. How many turns are
// drawn is ours (a real satellite makes thousands). If it came down, the last turn falls as a line of light and goes out
// high in the air: the engine knows the day, not the place, so no place is ever marked.
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferAttribute, BufferGeometry, ShaderMaterial, Vector3 } from 'three';
import { reducedMotion } from '../../core/settings';
import { useDispose } from '../build';
import { ringR, tilt } from '../TableGlobe';

const TURNS = 12;
const FALL_TURNS = 1.15;
const PER = 120;
/** Seconds the last turn takes. */
const FALL = 3.4;

/** A flat ribbon that turns its face to the eye. t = 0..1 the flight, 1..2 the fall. */
function ribbon(heights: readonly number[], fell: boolean): BufferGeometry {
  const pts: Vector3[] = [], ts: number[] = [];
  const n = TURNS * PER, last = heights.length - 1;
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = t * last, k = Math.min(last - 1, Math.floor(x));
    const km = last > 0 ? heights[k]! + (heights[k + 1]! - heights[k]!) * (x - k) : heights[0]!;
    const a = t * TURNS * Math.PI * 2;
    pts.push(new Vector3(Math.cos(a), Math.sin(a), 0).multiplyScalar(ringR(km)));
    ts.push(t);
  }
  if (fell) {
    const from = heights[last]!, m = Math.round(FALL_TURNS * PER);
    for (let i = 1; i <= m; i++) {
      const u = i / m, a = (TURNS + FALL_TURNS * u) * Math.PI * 2;
      pts.push(new Vector3(Math.cos(a), Math.sin(a), 0).multiplyScalar(ringR(from + (62 - from) * u ** 2.4)));
      ts.push(1 + u);
    }
  }
  const c = pts.length, pos = new Float32Array(c * 6), dir = new Float32Array(c * 6), side = new Float32Array(c * 2), t = new Float32Array(c * 2), ix = new Uint32Array((c - 1) * 6);
  for (let i = 0; i < c; i++) {
    const p = pts[i]!, d = pts[Math.min(c - 1, i + 1)]!.clone().sub(pts[Math.max(0, i - 1)]!).normalize();
    for (const s of [0, 1]) { p.toArray(pos, (i * 2 + s) * 3); d.toArray(dir, (i * 2 + s) * 3); side[i * 2 + s] = s * 2 - 1; t[i * 2 + s] = ts[i]!; }
    if (i < c - 1) ix.set([i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2], i * 6);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('aDir', new BufferAttribute(dir, 3));
  g.setAttribute('aSide', new BufferAttribute(side, 1));
  g.setAttribute('aT', new BufferAttribute(t, 1));
  g.setIndex(new BufferAttribute(ix, 1));
  return g;
}
const material = (): ShaderMaterial => new ShaderMaterial({
  transparent: true, side: 2,
  uniforms: { uHead: { value: 0 }, uOut: { value: 0 } },
  vertexShader: `attribute vec3 aDir; attribute float aSide, aT; uniform float uHead; varying float vS, vT;
    void main(){ vS = aSide; vT = aT;
      vec4 p = modelViewMatrix * vec4(position, 1.0); vec3 d = normalize(mat3(modelViewMatrix) * aDir), n = normalize(cross(d, normalize(p.xyz)));
      float near = exp(-max(uHead - aT, 0.0) * (aT > 1.0 ? 5.0 : 26.0));
      p.xyz += n * aSide * mix(0.0008, 0.0034, near); gl_Position = projectionMatrix * p; }`,
  fragmentShader: `uniform float uHead, uOut; varying float vS, vT;
    void main(){
      float behind = uHead - vT; if (behind < 0.0) discard;
      float fall = step(1.0, vT), head = exp(-behind * mix(26.0, 4.5, fall)), core = 1.0 - vS * vS;
      vec3 walked = mix(vec3(0.060, 0.056, 0.052), vec3(0.42, 0.36, 0.28), exp(-behind * 14.0));
      // where the air bites it is heat, and heat is the one thing that may be this colour
      vec3 hot = mix(vec3(1.0, 0.13, 0.014), vec3(1.6, 1.05, 0.62), head * core);
      vec3 c = mix(walked + vec3(0.75, 0.62, 0.42) * head, hot * (0.12 + 2.2 * head), fall);
      float live = mix(1.0, 1.0 - uOut, fall);
      if (core * live < 0.08) discard;
      gl_FragColor = vec4(c * live, smoothstep(0.0, 0.55, core));
    }`,
});

export function Walk({ heights, day, end, type, fell, onDown }: { heights: readonly number[]; day: number; end: number; type: 'SSO' | 'ISS51.6'; fell: boolean; /** Read every frame by others: 0 flying .. 1 gone out. */ onDown?: (k: number) => void }): React.JSX.Element {
  const geo = useMemo(() => ribbon(heights, fell), [heights, fell]);
  const mat = useMemo(material, []);
  useDispose(geo);
  useDispose(mat);
  const s = useRef({ head: 0, fall: 0 });
  useEffect(() => () => onDown?.(0), []); // eslint-disable-line react-hooks/exhaustive-deps
  useFrame((_, raw) => {
    const dt = Math.min(raw, 0.1), o = s.current, goal = Math.min(1, day / Math.max(1, end)), calm = reducedMotion();
    o.head = calm ? goal : Math.min(goal, o.head + Math.max((goal - o.head) * (1 - Math.exp(-dt * 14)), 0.0002));
    if (fell && o.head > 0.9995) o.fall = calm ? 2 : o.fall + dt / FALL; else o.fall = 0;
    const u = Math.min(1, o.fall);
    mat.uniforms.uHead!.value = o.fall > 0 ? 1 + u ** 0.8 : o.head;
    const out = Math.min(1, Math.max(0, (o.fall - 0.86) / 0.45));
    mat.uniforms.uOut!.value = out;
    onDown?.(out);
  });
  return <group rotation={tilt(type)}><mesh geometry={geo} material={mat} renderOrder={5} frustumCulled={false} raycast={() => null} /></group>;
}
