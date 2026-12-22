// Real stars, from NASA's star map when it is bundled. Without it the sky is black: no invented stars.
import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BackSide, MeshBasicMaterial, type Mesh, type Quaternion } from 'three';
import { SKY } from '../../skyData';
import { useDispose } from '../places/build';
import { usePicture } from './textures';

/** The map is in equatorial coordinates; `turn` takes them to scene axes (the same turn as the Earth, less its spin). */
export function Stars({ turn, brightness = 1 }: { turn?: React.RefObject<Quaternion>; brightness?: number }): React.JSX.Element | null {
  const tex = usePicture(SKY.stars?.src, true);
  const mesh = useRef<Mesh>(null);
  const mat = useMemo(() => new MeshBasicMaterial({ side: BackSide, depthTest: false, depthWrite: false, fog: false }), []);
  useDispose(mat);
  mat.map = tex;
  mat.color.setScalar(brightness);
  useFrame(({ camera }) => {
    mesh.current?.position.copy(camera.position);
    if (turn?.current) mesh.current?.quaternion.copy(turn.current);
  });
  if (!tex) return null;
  return <mesh ref={mesh} material={mat} scale={[-20000, 20000, 20000]} frustumCulled={false} renderOrder={-99}><sphereGeometry args={[1, 48, 24]} /></mesh>;
}
