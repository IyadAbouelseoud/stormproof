// Lighting for small hardware on a dark stage: one hemisphere light, one directional key light,
// and a local "studio" environment generated in code (three's RoomEnvironment through PMREM).
// Nothing is fetched: drei <Environment preset> is banned (A8) because it downloads HDRIs.
import React, { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { PMREMGenerator } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

function StudioEnvironment({ intensity }: { intensity: number }): null {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const pmrem = new PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const target = pmrem.fromScene(room, 0.04);
    room.dispose();
    pmrem.dispose();
    scene.environment = target.texture;
    scene.environmentIntensity = intensity;
    invalidate();
    return () => {
      if (scene.environment === target.texture) scene.environment = null;
      target.dispose();
    };
  }, [gl, scene, intensity, invalidate]);
  return null;
}

export function StudioLights(): React.JSX.Element {
  return (
    <>
      <hemisphereLight args={[0xdfe8ff, 0x2a2622, 0.55]} />
      <directionalLight position={[1.6, 2.4, 1.8]} intensity={2.2} />
      <StudioEnvironment intensity={0.45} />
    </>
  );
}
