// Music by state. Paths under public/. A state without a file is silence, which is allowed.
// The Story lane adds the recordings here.
import type { MusicState } from '../core/contracts';

export const MUSIC: Partial<Record<MusicState, { file: string; gain?: number; loop?: boolean }>> = {};
