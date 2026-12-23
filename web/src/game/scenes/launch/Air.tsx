// Two small things in space: the last blue of the sky as the climb leaves it, and the breath of gas when parts let go.
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, BackSide, ShaderMaterial, type Mesh, type Vector3Tuple } from 'three';
import { useDispose } from '../../places/build';
import { BEATS, ascent } from './ascent';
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
