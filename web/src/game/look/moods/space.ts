// Light in orbit. Owner: Orbit.
import type { MoodDef } from '../state';

export const SPACE = {
  // One hard white source, no fill but Earthshine from below.
  space: {
    groups: [0, 0, 0], exposure: 0.8, bloom: 0.3,
    sun: { color: '#FFFDF8', intensity: 5.2, from: [40, 14, 22], size: 0.0046 },
    sky: { zenith: '#000000', horizon: '#05080D', ground: '#5C84B8', intensity: 0.22 },
  },
} satisfies Record<string, MoodDef>;
