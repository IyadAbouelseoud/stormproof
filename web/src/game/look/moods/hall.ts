// Light of the integration hall. Owner: Hangar.
import type { MoodDef } from '../state';

export const HALL = {
  // Moonlight: the eye sees little colour in it, and the shadows are black.
  dark: { groups: [1, 0, 0], exposure: 24, bloom: 0.25, balance: [1.02, 1, 1.03], saturation: 0.8, contrast: 1.4, peak: 0.17 },
  lamp: { groups: [3.0, 1, 0], exposure: 2.5, bloom: 0.45, balance: [0.95, 1, 1.12] },
  // The work lights are up: the bench lamp is the key, the tent's cool panels fill the shadow side, the hall behind stays low.
  work: { groups: [1.7, 2.5, 0.62], room: 0.4, exposure: 2.15, bloom: 0.38, balance: [0.97, 1, 1.12] },
} satisfies Record<string, MoodDef>;
