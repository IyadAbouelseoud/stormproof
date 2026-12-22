// Build scene: the corner. Stub by the lead; the look agent owns this folder in wave 1, the Hangar lane in wave 2.
import React from 'react';
import { SITE, type SceneModule } from '../../core/contracts';
import { TitleWorld } from '../title/World';

const scene: SceneModule = {
  id: 'hangar',
  space: 'site',
  mood: 'work',
  World: TitleWorld,
  Hud: () => <></>,
  preload: () => Promise.resolve(),
  arrival: { position: [-1.2, 1.55, 1.35], target: [...SITE.fixture.center], fov: 32, keep: 0.45 },
};
export default scene;
