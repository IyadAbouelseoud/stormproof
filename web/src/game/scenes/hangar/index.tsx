// Build: the bench. Wave 1 fits the camera and wakes the satellite; the full build grows from the same files.
//   corner.ts   what may happen (pure)          Bench.tsx  how it moves, sounds and feels
//   store.ts    the bench as it was left        World.tsx  camera       Hud.tsx  words and buttons
import type { SceneModule } from '../../core/contracts';
import { useMission } from '../../../store';
import { preloadHall } from '../../places/Hall';
import { preloadSatellite } from '../../satellite/Satellite';
import { BUILD, HangarWorld } from './World';
import { HangarHud } from './Hud';
import './hangar.css';

const scene: SceneModule = {
  id: 'hangar',
  space: 'site',
  mood: 'work',
  places: ['hall'],
  World: HangarWorld,
  Hud: HangarHud,
  next: ['planning'],
  preload: async () => {
    const d = useMission.getState().design;
    await Promise.all([preloadHall(), preloadSatellite(d.parts, { ff: d.formFactor })]);
  },
  arrival: BUILD,
};
export default scene;
