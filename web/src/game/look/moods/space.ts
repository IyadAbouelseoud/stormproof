// Light in orbit. Owner: Orbit (sky).
import type { MoodDef } from '../state';

export const SPACE = {
  // One hard white source. The only fill is the Earth itself: sky/earthLight.ts draws it into `sky.own`, and
  // sky/SpaceStage.tsx reddens the Sun as it passes through the rim of the air.
  space: {
    groups: [0, 0, 0], exposure: 1.3, bloom: 0.42, contrast: 1.2, saturation: 1.12,
    sun: { color: '#FFFFFF', intensity: 5.2, from: [40, 14, 22], size: 0.0046 },
    sky: { zenith: '#000000', horizon: '#05080D', ground: '#5C84B8', intensity: 0.22 },
  },
} satisfies Record<string, MoodDef>;
