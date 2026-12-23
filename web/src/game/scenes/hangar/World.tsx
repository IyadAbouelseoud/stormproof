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
export const BUILD: CameraPose = { position: [-1.14, 1.76, 1.02], target: [-1.88, 1.18, 0.03], fov: 34, keep: 0.34 };
/** Closer, a little from above, while the part goes in. */
const SEAT: CameraPose = { position: [-1.5, 1.74, 0.74], target: [-1.98, 1.31, 0], fov: 28, keep: 0.19 };
/** From below the edge of the wings while they swing: they pass overhead. */
const OPENING: CameraPose = { position: [-1.52, 1.12, 1.12], target: [-2, 1.23, 0], fov: 33, keep: 0.31 };
/** Then up over the top plate, until the lens looks back. */
const ALIVE: CameraPose = { position: [-1.5, 1.7, 1.02], target: [-2, 1.22, 0], fov: 33, keep: 0.31 };
/** Three-quarter on, the cells turned towards the lamp. */
const CELLS = Math.PI - 0.32;

export function HangarWorld(): React.JSX.Element {
  const built = useGame((s) => s.built);
  useEffect(() => dressBench(built), [built]);
  const s = useCorner((c) => c.s);
  const here = useDirector((d) => d.scene === 'hangar' && !d.travelling);
  const shot = s.seating || s.securing ? 'seat' : s.power === 'off' ? 'build' : s.power === 'on' ? 'alive' : 'opening';
  useEffect(() => {
    if (!here) return;
    const calm = reducedMotion();
    if (shot === 'opening' || (shot === 'alive' && table.goal === null && Math.abs(Math.sin((table.angle - CELLS) / 2)) > 0.9)) { table.speed = 0; table.goal = CELLS; }
    const [pose, seconds] = { build: [BUILD, 1.8], seat: [SEAT, 1.3], opening: [OPENING, 2.6], alive: [ALIVE, 3] }[shot] as [CameraPose, number];
    // The camera stays close until the light on the plate has turned green.
    const wait = shot === 'build' && useCorner.getState().s.note.kind === 'home' && !calm ? 700 : 0;
    const id = setTimeout(() => { void camera.to(pose, { seconds: calm ? 0 : seconds }); }, wait);
    return () => clearTimeout(id);
  }, [shot, here]);
  return <BenchSet live={here} />;
}
