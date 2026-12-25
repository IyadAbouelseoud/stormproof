// Light of the control room. Owner: Story.
import type { MoodDef } from '../state';

export const CONTROL = {
  // The third group stays just above nothing, so the hall's live panels stay off: the room's own screens and the Earth
  // take their strength from ControlRoom.tsx. Lamps are warm and the eye half forgets it; the dawn at the window stays blue.
  control: { open: 0.65, groups: [1, 0.62, 0.0002], exposure: 2.3, balance: [0.96, 1, 1.1], bloom: 0.35 },
} satisfies Record<string, MoodDef>;
