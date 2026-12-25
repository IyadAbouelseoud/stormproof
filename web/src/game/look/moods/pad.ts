// Light of the pad. Owner: Launch.
import type { MoodDef } from '../state';

export const PAD = {
  dawn: {
    groups: [1, 0.3, 0], exposure: 1.25, bloom: 0.35, contrast: 1.26, saturation: 1.34,
    // No Sun: it has not risen. The pad carries its own light (places/pad/outdoor.ts), and no shadow is drawn for it.
    sky: { zenith: '#1A2C4C', horizon: '#A8938E', ground: '#24262A', intensity: 0.55, glow: '#E8D3BE' },
  },
} satisfies Record<string, MoodDef>;
