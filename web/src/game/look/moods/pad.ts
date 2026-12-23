// Light of the pad. Owner: Launch.
import type { MoodDef } from '../state';

export const PAD = {
  dawn: {
    groups: [1, 0.3, 0], exposure: 1.25, bloom: 0.35,
    sun: { color: '#FFB27A', intensity: 1.7, from: [60, 9, 6], size: 0.03 },
    sky: { zenith: '#1B2A44', horizon: '#C9946B', ground: '#2A2622', intensity: 0.55, glow: '#FFC79A' },
  },
} satisfies Record<string, MoodDef>;
