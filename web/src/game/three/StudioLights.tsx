// Bench lighting for spacecraft hardware on a dark stage (A18, docs/rebuild/QUALITY_BAR.md §3.1).
// The same rig as the Blender review renders (qa/rebuild/phase2a/bench_rig.py): a warm key from
// above-front, a cool fill, a warm rim that outlines the silhouette, a low hemisphere for the shadow
// side, and a local "studio" environment generated in code (three's RoomEnvironment through PMREM)
// so metals, gold foil and cell glass have something to reflect. The 2B hangar reuses this rig.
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
      <hemisphereLight args={[0xcfdcff, 0x1a1714, 0.35]} />
      {/* key: warm, above and in front, slightly to the left */}
      <directionalLight position={[-1.4, 2.6, 2.0]} intensity={2.4} color={0xffe6c7} />
      {/* fill: cool, low, from the right */}
      <directionalLight position={[2.4, 0.6, 1.2]} intensity={0.7} color={0xb8d1ff} />
      {/* rim: warm, from behind, picks out rails and wing edges */}
      <directionalLight position={[0.8, 1.6, -2.6]} intensity={1.8} color={0xffc98a} />
      <StudioEnvironment intensity={0.5} />
    </>
  );
}
