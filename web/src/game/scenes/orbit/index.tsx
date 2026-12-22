// Orbit: the flight itself. ops.ts runs it, World.tsx shows it, Hud.tsx is mission control.
import React, { useEffect } from 'react';
import type { SceneModule } from '../../core/contracts';
import { crew } from '../../core/crew';
import { Hud as OrbitHud } from './Hud';
import { startOps } from './ops';
import { ORBIT_POSE } from './pose';
import { World } from './World';

function Hud(): React.JSX.Element {
  // In flight the device stays on the table.
  useEffect(() => { crew.toTable(); return startOps(); }, []);
  return <OrbitHud />;
}
const scene: SceneModule = {
  id: 'orbit', space: 'space', mood: 'space', music: 'orbit', next: ['debrief'],
  World, Hud, preload: () => Promise.resolve(), arrival: ORBIT_POSE,
};
export default scene;
