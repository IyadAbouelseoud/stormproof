// Music by state. Paths under public/. A state without a file is silence, which is allowed.
// Hall and launch are edited recordings (assets/audio/build.py); the rest is made by assets/audio/story.py.
import type { MusicState } from '../core/contracts';

const hall = { file: 'audio/music/hall.mp3', loop: true };
export const MUSIC: Partial<Record<MusicState, { file: string; gain?: number; loop?: boolean }>> = {
  hall,
  plan: { ...hall, gain: 0.8 },
  launch: { file: 'audio/music/launch.mp3', loop: false },
  orbit: { file: 'audio/music-orbit.mp3', loop: true },
  storm: { file: 'audio/music-storm.mp3', loop: true },
  end: { file: 'audio/music-end.mp3', loop: false },
};
