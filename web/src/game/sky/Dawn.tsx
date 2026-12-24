// The sky over the site before sunrise: a dome with a glow on the eastern horizon, thin cloud, and the last stars.
// Illustrative. `useDawn` 0 = deep blue, 1 = the moment before the Sun. The colours live in places/pad/sky.ts.
import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BackSide, ShaderMaterial, type Mesh } from 'three';
import { create } from 'zustand';
import { damp } from '../core/camera';
import { useDispose } from '../places/build';
import { DOME_VERT, OUT, domeFragment } from '../places/pad/sky';

export const useDawn = create<{ goal: number }>(() => ({ goal: 0.45 }));

export function Dawn(): React.JSX.Element {
  const mesh = useRef<Mesh>(null);
  const mat = useMemo(() => {
    OUT.uK.value = useDawn.getState().goal;
    return new ShaderMaterial({ side: BackSide, depthWrite: false, depthTest: true, fog: false, uniforms: OUT, vertexShader: DOME_VERT, fragmentShader: domeFragment(true) });
  }, []);
  useDispose(mat);
  useFrame(({ camera }, raw) => {
    const dt = Math.min(raw, 0.1);
    mesh.current?.position.copy(camera.position);
    OUT.uK.value = damp(OUT.uK.value, useDawn.getState().goal, 0.35, dt);
    OUT.uTime.value += dt;
  });
  return <mesh ref={mesh} material={mat} frustumCulled={false} renderOrder={-50}><sphereGeometry args={[1000, 48, 32]} /></mesh>;
}
