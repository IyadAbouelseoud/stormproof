// The integration hall in SITE coordinates. Stub by the lead; the look agent replaces it with the real room.
import React from 'react';
import { SITE } from '../core/contracts';
import { sharedMaterial } from '../look';

export interface HallProps {
  /** 0 closed, 1 rolled up. */
  door?: number;
}
export function Hall({ door = 0 }: HallProps): React.JSX.Element {
  const [w, h, d] = SITE.hall.size;
  return (
    <group name="hall">
      <mesh rotation-x={-Math.PI / 2} material={sharedMaterial('floor_epoxy')}><planeGeometry args={[w, d]} /></mesh>
      <mesh position={[0, h / 2, -d / 2]} material={sharedMaterial('wall_panel')}><planeGeometry args={[w, h]} /></mesh>
      <mesh position={[SITE.door.x, SITE.door.height * (0.5 + door), 0]} rotation-y={-Math.PI / 2} material={sharedMaterial('door_panel')}><planeGeometry args={[SITE.door.width, SITE.door.height]} /></mesh>
      <mesh position={[...SITE.bench.center]} material={sharedMaterial('bench_top')}><boxGeometry args={[...SITE.bench.size]} /></mesh>
    </group>
  );
}
