// Light of the control room. Owner: Story.
import type { MoodDef } from '../state';

export const CONTROL = {
  control: { groups: [1, 0.6, 0], exposure: 2.4, bloom: 0.35 },
} satisfies Record<string, MoodDef>;
