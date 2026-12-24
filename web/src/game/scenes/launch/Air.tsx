// Two small things in space: the last blue of the sky as the climb leaves it, and the breath of gas when parts let go.
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Color, MeshBasicMaterial, ShaderMaterial, type Mesh, type Vector3Tuple } from 'three';
import { useDispose } from '../../places/build';
import { PAD_TOP } from '../../places/PadExterior';
import { BEATS, ascent } from './ascent';
import { VEIL_FROM } from './shots';
import { billow, flat } from './volume';

export function LastBlue(): React.JSX.Element {
  const mesh = useRef<Mesh>(null);
  const mat = useMemo(() => new ShaderMaterial({
    side: BackSide, depthTest: false, depthWrite: false, blending: AdditiveBlending, uniforms: { uK: { value: 0 } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uK; varying vec3 vD; void main(){ float h = normalize(vD).y; vec3 c = mix(vec3(0.050, 0.105, 0.22), vec3(0.010, 0.020, 0.052), smoothstep(-0.12, 0.45, h)) + vec3(0.16, 0.13, 0.10) * exp(-abs(h + 0.13) * 15.0); gl_FragColor = vec4(c * uK, 1.0); }',
  }), []);
  useDispose(mat);
  useFrame(({ camera }) => {
    const m = mesh.current;
    if (!m) return;
    const k = 1 - Math.min(1, Math.max(0, (ascent.t - BEATS.space) / 7.5));
    m.visible = k > 0;
    m.position.copy(camera.position);
    mat.uniforms.uK!.value = k * k * 0.9;
  });
  return <mesh ref={mesh} material={mat} scale={9000} frustumCulled={false} renderOrder={-80}><sphereGeometry args={[1, 24, 16]} /></mesh>;
}

/** Gas let go in vacuum: it is gone in a second, spreading as it thins. `since` = seconds since it was released, or below 0. */
export function Breath({ at, size, since, lit }: { at: Vector3Tuple; size: number; since: () => number; lit: () => number }): React.JSX.Element {
  const mesh = useRef<Mesh>(null);
  const mat = useMemo(() => new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uNoise: { value: flat }, uT: { value: 0 }, uLit: { value: 1 }, uSize: { value: 1 } },
    vertexShader: 'uniform float uSize; varying vec2 vP; void main(){ vP = position.xy; vec4 m = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); m.xy += position.xy * uSize; gl_Position = projectionMatrix * m; }',
    fragmentShader: `precision highp sampler3D; uniform sampler3D uNoise; uniform float uT, uLit; varying vec2 vP;
      void main(){ float r = length(vP); float n = textureLod(uNoise, vec3(vP * 0.55 / (0.6 + uT), uT * 0.15), 0.0).r; float a = smoothstep(1.0, 0.15, r + (n - 0.5) * 0.7) * exp(-uT * 3.4) * smoothstep(0.0, 0.05, uT);
        gl_FragColor = vec4(vec3(0.72, 0.78, 0.92) * a * (0.12 + uLit) * 0.75, 1.0); }`,
  }), []);
  useDispose(mat);
  useEffect(() => { void billow().then((t) => { mat.uniforms.uNoise!.value = t; }, () => undefined); }, [mat]);
  useFrame(() => {
    const m = mesh.current;
    if (!m) return;
    const t = since();
    m.visible = t > 0 && t < 2.2;
    mat.uniforms.uT!.value = t;
    mat.uniforms.uLit!.value = lit();
    mat.uniforms.uSize!.value = size * (0.5 + 3.2 * (1 - Math.exp(-Math.max(0, t) * 1.6)));
  });
  return <mesh ref={mesh} material={mat} position={at} visible={false} frustumCulled={false} renderOrder={6}><planeGeometry args={[2, 2]} /></mesh>;
}

/** The land seen from kilometres back, for the far view only: low dunes in the dark, one behind the other. Drawn, not mapped. */
export function FarLand(): React.JSX.Element {
  const mesh = useRef<Mesh>(null);
  const geo = useMemo(() => {
    const at: number[] = [], tint: number[] = [], idx: number[] = [];
    const rows: [number, number, string][] = [[45, 5.1, '#05070b'], [110, 6, '#080b12'], [260, 11, '#0e131e'], [640, 20, '#182031'], [1600, 30, '#263246']];
    rows.forEach(([far, high, c], r) => {
      const col = new Color(c);
      for (let i = 0; i <= 160; i++) {
        const a = (i / 160 - 0.5) * 2.4, s = a * (9 + r * 3) + r * 5.1;
        const y = 6.2 + 0.016 * far + (high - 5) * 0.16 + Math.min(high * 1.6, 0.6 + far * 0.055) * (0.16 * Math.sin(s) + 0.1 * Math.sin(s * 2.3 + 1.3) + 0.05 * Math.sin(s * 5.1 + r));
        for (const [yy, dim] of [[y, 1], [-40 - far * 0.05, 0.6]] as const) { at.push(VEIL_FROM[0] - PAD_TOP[0] + Math.cos(a) * far, yy, VEIL_FROM[2] - PAD_TOP[2] + Math.sin(a) * far); tint.push(col.r * dim, col.g * dim, col.b * dim); }
        if (i < 160) { const n = r * 322 + i * 2; idx.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
      }
    });
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(at), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(tint), 3));
    g.setIndex(idx);
    return g;
  }, []);
  const mat = useMemo(() => new MeshBasicMaterial({ vertexColors: true, side: 2 }), []);
  useDispose(geo);
  useDispose(mat);
  useFrame(() => { if (mesh.current) mesh.current.visible = ascent.t > BEATS.down; });
  return <mesh ref={mesh} geometry={geo} material={mat} visible={false} frustumCulled={false} />;
}
