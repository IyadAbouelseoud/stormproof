// Weather, far corners, the hull in the Sun, things under the hand, the photo camera, and the notes the music is played with.
// Files are made by assets/audio/life.py; levels and lengths: public/audio/manifest-life.json. What plays the notes: ../score.ts.
import type { CueDef, CueTable } from '../../core/contracts';
import { KEYS, type Instrument } from '../score';

const files = (name: string, count: number): string[] => (count === 1 ? [`audio/${name}.mp3`] : Array.from({ length: count }, (_, i) => `audio/${name}-${i + 1}.mp3`));
const far = (name: string, count: number, more: Partial<CueDef> = {}): CueDef => ({ files: files(name, count), bus: 'world', pitch: 0.05, refDistance: 9, ...more });
const fx = (name: string, count: number, more: Partial<CueDef> = {}): CueDef => ({ files: files(name, count), bus: 'effects', pitch: 0.03, refDistance: 1.5, ...more });

export const LIFE_CUES: CueTable = {
  'room.rain': far('room-rain', 1, { loop: true, pitch: 0 }),
  'room.gust': far('room-gust', 1, { loop: true, pitch: 0 }),
  'room.crane': far('room-crane', 2, { gain: 0.5 }),
  'room.door': far('room-door', 2, { gain: 0.6 }),
  'room.pipe': far('room-pipe', 2, { gain: 0.5 }),
  'room.tape': far('room-tape', 3, { gain: 0.5, refDistance: 4 }),
  'room.kettle': far('room-kettle', 1, { gain: 0.5, refDistance: 4 }),

  'orbit.tick': fx('orbit-tick', 5, { pitch: 0.08, gain: 0.45 }),
  'orbit.relay': fx('orbit-relay', 3, { gain: 0.35, refDistance: 3 }),
  'orbit.hit': fx('orbit-hit', 5, { pitch: 0.1, gain: 0.5 }),

  // For anything the player touches. `touch.hover` is meant to be felt more than heard.
  'touch.metal': fx('touch-metal', 3, { gain: 0.7 }),
  'touch.plastic': fx('touch-plastic', 3, { gain: 0.7 }),
  'touch.paper': fx('touch-paper', 3, { gain: 0.8 }),
  'touch.glass': fx('touch-glass', 2, { gain: 0.7 }),
  'touch.switch': fx('touch-switch', 3, { gain: 0.7 }),
  'touch.valve': fx('touch-valve', 2, { gain: 0.8 }),
  'touch.hover': { files: files('touch-hover', 2), bus: 'interface', pitch: 0.06 },

  'photo.shutter': { files: files('photo-shutter', 2), bus: 'interface', pitch: 0.01, gain: 1.4 },
  'photo.print': { files: files('photo-print', 1), bus: 'interface', pitch: 0.01, gain: 1.2 },
};
for (const on of Object.keys(KEYS) as Instrument[]) for (const key of KEYS[on]) LIFE_CUES[`note.${on}.${key}`] = { files: [`audio/note-${on}-${key}.mp3`], bus: 'world', gain: 1.15, ...(on === 'bow' && { loop: true }) };
