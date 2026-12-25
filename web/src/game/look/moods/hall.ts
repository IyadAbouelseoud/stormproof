// Light of the integration hall. Owner: Hangar.
import type { MoodDef } from '../state';

export const HALL = {
  // Moonlight: the eye sees little colour in it, and the shadows are black.
  dark: { shafts: { moon: 0.0011, work: 0 }, groups: [1, 0, 0], exposure: 24, bloom: 0.25, balance: [1.02, 1, 1.03], saturation: 0.8, contrast: 1.4, peak: 0.17 },
  lamp: { shafts: { moon: 0.04, work: 0 }, groups: [7.5, 1, 0], exposure: 2.5, bloom: 0.45, balance: [0.95, 1, 1.12] },
  // The work lights are up: the bench lamp is the key, the tent's cool panels fill the shadow side, the hall behind stays low.
  work: { open: 0.5, shafts: { moon: 0.042, work: 0.006 }, groups: [6.5, 2.4, 0.62], room: 0.2, exposure: 1.95, contrast: 1.25, bloom: 0.38, balance: [0.98, 1, 1.09] },
} satisfies Record<string, MoodDef>;
