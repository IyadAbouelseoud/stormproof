// The hangar scene in 3D: the bench, played live, and where the camera stands for each step.
import React, { useEffect } from 'react';
import { camera } from '../../core/camera';
import { type CameraPose } from '../../core/contracts';
import { useDirector } from '../../core/director';
import { useGame } from '../../core/mission';
import { reducedMotion } from '../../core/settings';
import { useMission } from '../../../store';
import { BenchSet, table } from './Bench';
import { dressBench, useCorner } from './store';

/** Satellite and tray in one picture, from low enough that the hall stands behind them and not its floor. */
export const BUILD: CameraPose = { position: [-0.95, 1.55, 1.57], target: [-1.65, 1.17, 0.07], fov: 26, keep: 0.44 };
/** A camera or radio hangs high over its mount before it goes down: leave room for it. */
const OVER: CameraPose = { position: [-0.95, 1.6, 1.6], target: [-1.67, 1.24, 0.07], fov: 31, keep: 0.46 };
/** Closer while the part goes in: from above for what goes on an end, level for what goes in at the side. */
const TOP: CameraPose = { position: [-1.5, 1.74, 0.74], target: [-1.98, 1.31, 0], fov: 28, keep: 0.19 };
const SIDE: CameraPose = { position: [-1.42, 1.5, 0.86], target: [-1.98, 1.2, 0], fov: 28, keep: 0.21 };
/** From below the edge of the wings while they swing: they pass overhead. */
const OPENING: CameraPose = { position: [-1.52, 1.12, 1.12], target: [-2, 1.23, 0], fov: 33, keep: 0.31 };
/** Then up over the top plate, until the lens looks back. */
const ALIVE: CameraPose = { position: [-1.5, 1.7, 1.02], target: [-2, 1.22, 0], fov: 33, keep: 0.31 };
/** Three-quarter on, the cells turned towards the lamp. */
const CELLS = Math.PI - 0.32;

export function HangarWorld(): React.JSX.Element {
  const built = useGame((s) => s.built);
  const scenarioId = useMission((m) => m.design.scenarioId);
  useEffect(() => dressBench(built), [built, scenarioId]);
  const s = useCorner((c) => c.s);
  const here = useDirector((d) => d.scene === 'hangar' && !d.travelling);
  const slot = s.seating?.slot ?? s.securing;
  const shot = slot ? (slot === 'camera' || slot === 'radio' ? 'top' : 'side') : s.power === 'off' ? (s.hand && (s.hand.slot === 'camera' || s.hand.slot === 'radio') ? 'over' : 'build') : s.power === 'on' ? 'alive' : 'opening';
  useEffect(() => {
    if (!here) return;
    const calm = reducedMotion();
    if (shot === 'opening' || (shot === 'alive' && table.goal === null && Math.abs(Math.sin((table.angle - CELLS) / 2)) > 0.9)) { table.speed = 0; table.goal = CELLS; }
    const quick = useCorner.getState().s.made > 2 ? 0.6 : 1;
    const [pose, seconds] = { build: [BUILD, 1.5 * quick], over: [OVER, 0.9], top: [TOP, 1.2 * quick], side: [SIDE, 1.2 * quick], opening: [OPENING, 2.6], alive: [ALIVE, 3] }[shot] as [CameraPose, number];
    // The camera stays close until the light on the plate has turned green.
    const wait = shot === 'build' && useCorner.getState().s.note.kind === 'home' && !calm ? 700 * quick : 0;
    const id = setTimeout(() => { void camera.to(pose, { seconds: calm ? 0 : seconds }); }, wait);
    return () => clearTimeout(id);
  }, [shot, here]);
  return <BenchSet live={here} />;
}
