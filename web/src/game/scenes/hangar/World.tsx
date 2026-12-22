// The hangar scene in 3D: the bench, played live, and where the camera stands for each step.
import React, { useEffect } from 'react';
import { camera } from '../../core/camera';
import { type CameraPose } from '../../core/contracts';
import { useDirector } from '../../core/director';
import { useGame } from '../../core/mission';
import { reducedMotion } from '../../core/settings';
import { BenchSet, table } from './Bench';
import { dressBench, useCorner } from './store';

/** Satellite and tray in one picture. */
export const BUILD: CameraPose = { position: [-1.02, 1.5, 1.12], target: [-1.86, 1.14, 0.04], fov: 31, keep: 0.34 };
/** Closer, a little from above, while the part goes in. */
const SEAT: CameraPose = { position: [-1.32, 1.66, 0.86], target: [-1.96, 1.3, 0], fov: 29, keep: 0.24 };
/** Back and lower: the wings need the width. */
const ALIVE: CameraPose = { position: [-1.5, 1.42, 1.72], target: [-2, 1.19, 0], fov: 34, keep: 0.62 };
/** Turned so the cells look at the camera. */
const CELLS = Math.PI + 0.42;

export function HangarWorld(): React.JSX.Element {
  const built = useGame((s) => s.built);
  useEffect(() => dressBench(built), [built]);
  const s = useCorner((c) => c.s);
  const here = useDirector((d) => d.scene === 'hangar' && !d.travelling);
  const shot = s.seating ? 'seat' : s.power === 'off' ? 'build' : 'alive';
  useEffect(() => {
    if (!here) return;
    const calm = reducedMotion();
    if (shot === 'alive') { table.speed = 0; table.goal = CELLS; }
    const [pose, seconds] = { build: [BUILD, 1.8], seat: [SEAT, 1.3], alive: [ALIVE, 3.4] }[shot] as [CameraPose, number];
    // After the latch the camera stays close until the screws are in.
    const wait = shot === 'build' && useCorner.getState().s.note.kind === 'latched' && !calm ? 1500 : 0;
    const id = setTimeout(() => { void camera.to(pose, { seconds: calm ? 0 : seconds }); }, wait);
    return () => clearTimeout(id);
  }, [shot, here]);
  return <BenchSet live={here} />;
}
