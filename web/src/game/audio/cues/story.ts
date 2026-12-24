// The board's and the debrief's sounds. Files are made by assets/audio/story.py; levels and lengths: public/audio/manifest-story.json.
import type { CueDef, CueTable } from '../../core/contracts';

const fx = (name: string, count = 1, more: Partial<CueDef> = {}): CueDef => ({ files: count === 1 ? [`audio/${name}.mp3`] : Array.from({ length: count }, (_, i) => `audio/${name}-${i + 1}.mp3`), bus: 'effects', pitch: 0, ...more });

export const STORY_CUES: CueTable = {
  'board.pin': fx('board-pin', 3, { pitch: 0.03, gain: 0.8 }),
  'debrief.promise': fx('debrief-promise', 1, { gain: 0.7 }),
  'debrief.tick': fx('debrief-tick', 3, { pitch: 0.02, gain: 0.6 }),
  'debrief.stop': fx('debrief-stop'),
  'debrief.hold': fx('debrief-hold', 1, { gain: 0.8 }),
  'debrief.took': fx('debrief-took'),
};
