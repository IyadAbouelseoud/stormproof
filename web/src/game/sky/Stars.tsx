// Real stars, from NASA's star map when it is bundled. Without it the sky is black: no invented stars.
import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BackSide, ShaderMaterial, type Mesh, type Quaternion } from 'three';
import { SKY } from '../../skyData';
import { useDispose } from '../places/build';
import { usePicture } from './textures';

/** The map is in equatorial coordinates; `turn` takes them to scene axes (the same turn as the Earth, less its spin). */
export function Stars({ turn, brightness = 1 }: { turn?: React.RefObject<Quaternion>; brightness?: number }): React.JSX.Element | null {
  const tex = usePicture(SKY.stars?.src, true);
  const mesh = useRef<Mesh>(null);
  const mat = useMemo(() => new ShaderMaterial({
    side: BackSide, depthTest: false, depthWrite: false, uniforms: { uMap: { value: null }, uGain: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    // The map is stretched over the whole sky: the curve keeps the stars to points instead of soft dots.
    fragmentShader: 'uniform sampler2D uMap; uniform float uGain; varying vec2 vUv; void main(){ vec3 c = texture2D(uMap, vUv).rgb; float l = max(max(c.r, c.g), c.b); gl_FragColor = vec4(c * l * l * uGain, 1.0); }',
  }), []);
  useDispose(mat);
  mat.uniforms.uMap!.value = tex;
  mat.uniforms.uGain!.value = brightness * 0.9;
  useFrame(({ camera }) => {
    mesh.current?.position.copy(camera.position);
    if (turn?.current) mesh.current?.quaternion.copy(turn.current);
  });
  if (!tex) return null;
  return <mesh ref={mesh} material={mat} scale={[20000, 20000, -20000]} frustumCulled={false} renderOrder={-99}><sphereGeometry args={[1, 48, 24]} /></mesh>;
}
