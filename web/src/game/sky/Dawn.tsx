// The sky over the site before sunrise: a dome with a glow on the eastern horizon. Illustrative.
// `useDawn` 0 = deep blue, 1 = the moment before the Sun. Sol stays out of it: the glow is pale.
import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BackSide, Color, ShaderMaterial, type Mesh } from 'three';
import { create } from 'zustand';
import { damp } from '../core/camera';
import { useDispose } from '../places/build';

export const useDawn = create<{ goal: number }>(() => ({ goal: 0.45 }));

export function Dawn(): React.JSX.Element {
  const mesh = useRef<Mesh>(null);
  const mat = useMemo(() => new ShaderMaterial({
    side: BackSide, depthWrite: false, depthTest: true, fog: false,
    uniforms: { uK: { value: useDawn.getState().goal }, uZen: { value: new Color('#0c1a33') }, uMid: { value: new Color('#3f6390') }, uLow: { value: new Color('#c9a68c') }, uGlow: { value: new Color('#ffd9ae') } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `uniform float uK; uniform vec3 uZen, uMid, uLow, uGlow; varying vec3 vD;
      void main(){ vec3 d = normalize(vD); float h = max(d.y, 0.0); float east = pow(max(dot(normalize(vec3(d.x, 0.0, d.z)), vec3(1.0, 0.0, 0.09)), 0.0), 3.0);
        vec3 c = mix(uMid * 0.55, uZen * 0.5, smoothstep(0.0, 0.55, h));
        c = mix(c, uLow * 0.62, exp(-h * mix(13.0, 7.0, uK)) * mix(0.16, 1.0, east) * mix(0.35, 1.0, uK));
        c += uGlow * exp(-h * 24.0) * pow(east, 5.0) * uK * 0.75;
        gl_FragColor = vec4(c * mix(0.3, 0.95, uK), 1.0); }`,
  }), []);
  useDispose(mat);
  useFrame(({ camera }, dt) => {
    mesh.current?.position.copy(camera.position);
    mat.uniforms.uK!.value = damp(mat.uniforms.uK!.value as number, useDawn.getState().goal, 0.35, Math.min(dt, 0.1));
  });
  return <mesh ref={mesh} material={mat} frustumCulled={false} renderOrder={-50}><sphereGeometry args={[1000, 48, 24]} /></mesh>;
}
