// Music by state. Paths under public/. A state without a file is silence, which is allowed.
// The Story lane adds the recordings here.
import type { MusicState } from '../core/contracts';

const hall = { file: 'audio/music/hall.mp3', loop: true };
export const MUSIC: Partial<Record<MusicState, { file: string; gain?: number; loop?: boolean }>> = {
  hall,
  plan: { ...hall, gain: 0.8 },
  launch: { file: 'audio/music/launch.mp3', loop: false },
};
