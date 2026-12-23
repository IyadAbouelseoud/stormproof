// The light of the flame and of the dawn, shared by the smoke, the falling ice and the water, so they agree.
// Positions are metres from PAD_TOP.
import { Color, Vector3 } from 'three';

export const light = {
  /** How much larger than life the first stage's flame is drawn, for the far view of it opening in thin air. */
  grow: 1,
  fire: { value: new Vector3() },
  at: { value: new Vector3() },
  sky: { value: new Color(0.1, 0.15, 0.25) },
};
