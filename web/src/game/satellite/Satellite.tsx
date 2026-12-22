// The hero object, the same in every scene. Origin = body centre, long axis = y, camera end = -y, wings on +x and -x.
// Stub by the lead; the look agent replaces it with the real model.
import React from 'react';
import type { SatelliteProps } from '../core/contracts';
import { sharedMaterial } from '../look';

export const BODY_M = { '1U': [0.1, 0.1135, 0.1], '3U': [0.1, 0.3405, 0.1], '6U': [0.2263, 0.366, 0.1] } as const;

export function Satellite({ formFactor, deploy = 0 }: SatelliteProps): React.JSX.Element {
  const [x, y, z] = BODY_M[formFactor];
  return (
    <group name="satellite">
      <mesh material={sharedMaterial('alu_brushed')} castShadow><boxGeometry args={[x, y, z]} /></mesh>
      {[1, -1].map((s) => (
        <mesh key={s} position={[s * (x / 2 + 0.004 + deploy * y * 0.45), 0, 0]} material={sharedMaterial('solar_cell')} castShadow>
          <boxGeometry args={[0.006 + deploy * y * 0.9, y * 0.9, 0.09]} />
        </mesh>
      ))}
    </group>
  );
}
