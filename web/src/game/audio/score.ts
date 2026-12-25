// The music, written as it is played: single notes on three instruments (assets/audio/life.py), a phrase at a time, with
// long rests. No track, so nothing loops and nothing has to be cut when the story moves. Pure: no sound here.
//
// One theme, four notes that climb: G C D G. In the hall the piano only ever gets three of them and stops. When the stages
// part the theme sets out again, wide, and the fourth note comes with the Sun. In orbit it is scattered, in a storm only the
// G is left with its neighbour rubbing on it, and at the end it climbs down.
import type { MusicState } from '../core/contracts';

export type Instrument = 'felt' | 'bow' | 'glass';
/** Seconds from the start of the phrase. `for` is how long a bowed note is held. */
export interface Note { at: number; on: Instrument; key: number; gain: number; for?: number }
export interface Phrase { notes: Note[]; seconds: number }
/** Things in the story the music answers at once, by the cue that marks them. */
export type Moment = 'parted' | 'sun' | 'released' | 'signal';
export const MOMENTS: Partial<Record<string, Moment>> = { 'launch.stage': 'parted', 'launch.sun': 'sun', 'launch.release': 'released', 'launch.signal': 'signal' };

/** The recorded keys: a note is played from the nearest one, a little faster or slower. */
export const KEYS: Record<Instrument, readonly number[]> = { felt: [43, 50, 57, 64, 71, 79], bow: [36, 43, 50, 57, 64], glass: [67, 74, 81, 88] };
export function voicing(on: Instrument, key: number): { cue: string; rate: number } {
  const near = KEYS[on].reduce((a, b) => (Math.abs(b - key) < Math.abs(a - key) ? b : a));
  return { cue: `note.${on}.${near}`, rate: 2 ** ((key - near) / 12) };
}
export type Random = () => number;
export function seeded(seed: number): Random {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const C2 = 36, F2 = 41, G2 = 43, A2 = 45, C3 = 48, D3 = 50, E3 = 52, F3 = 53, G3 = 55, A3 = 57, B3 = 59, C4 = 60, D4 = 62, E4 = 64, G4 = 67, A4 = 69, C5 = 72, D5 = 74, E5 = 76, G5 = 79;
const felt = (at: number, key: number, gain: number): Note => ({ at, on: 'felt', key, gain });
const glass = (at: number, key: number, gain: number): Note => ({ at, on: 'glass', key, gain });
const bow = (at: number, len: number, keys: readonly number[], gain: number): Note[] => keys.map((key, i) => ({ at: at + i * 0.35, on: 'bow' as const, key, gain: gain * (1 - 0.14 * i), for: len }));

const CHORDS: readonly (readonly number[])[] = [[C3, G3, D4], [A2, E3, C4], [F2, C3, A3], [G2, D3, C4], [E3, B3, G3], [F3, C4, G3], [C3, G3, E4], [G2, D3, B3]];
/** Where each chord may go next. */
const NEXT: readonly (readonly number[])[] = [[1, 2, 5], [2, 5, 3], [3, 0, 6], [0, 6, 4], [1, 5], [3, 0], [1, 4, 2], [0, 1]];
/** Three notes of the four, turned about. The hall never gets the last one. */
const ASKING: readonly (readonly number[])[] = [[G3, C4, D4], [G3, C4], [D4, C4, G3], [C4, D4], [G3, D4], [E3, G3, C4], [A3, C4, D4]];

export class Composer {
  private n = 0;
  private chord = 0;
  constructor(readonly state: MusicState, private readonly random: Random = Math.random, start = 0) { this.n = start; }
  private between = (a: number, b: number): number => a + (b - a) * this.random();
  private pick = <T>(list: readonly T[]): T => list[Math.min(list.length - 1, Math.floor(this.random() * list.length))]!;
  private step(): readonly number[] { const c = CHORDS[this.chord]!; this.chord = this.pick(NEXT[this.chord]!); return c; }

  /** What comes next, or null when this state has said what it had to say. */
  next(): Phrase | null {
    const i = this.n++;
    const r = this.between;
    switch (this.state) {
      case 'hall': {
        const words = i === 0 ? ASKING[0]! : this.pick(ASKING);
        const notes: Note[] = [];
        let at = i === 0 ? 2.2 : r(0, 1.5);
        for (const k of words) { notes.push(felt(at, k, r(0.48, 0.68))); at += r(2.1, 3.6); }
        if (this.random() < 0.4) notes.push(felt(at - 1, this.pick([C2 + 12, G2]), 0.4));
        // Now and then the strings breathe in the dark and are gone.
        if (i % 3 === 2) notes.push(...bow(at - 3, r(9, 13), this.pick([[C3, G3], [F2, C3], [A2, E3]]), 0.2));
        return { notes, seconds: at + r(9, 21) };
      }
      case 'plan': {
        const c = this.step();
        const notes = i % 2 === 0 ? bow(r(0, 1), r(10, 14), c.slice(0, 2), 0.2) : [];
        for (let k = 0, at = r(1, 3); k < 2 + (i % 2); k++, at += r(2.8, 5)) notes.push(this.random() < 0.3 ? glass(at, this.pick([G4, C5, D5]), 0.14) : felt(at, this.pick([G3, C4, D4, E4]), r(0.26, 0.4)));
        return { notes, seconds: r(19, 30) };
      }
      case 'orbit': {
        // Three or four slow chords, then nothing at all for a while.
        if (i % 5 === 4) return { notes: [glass(r(4, 9), this.pick([G4, C5, D5]), 0.12)], seconds: r(16, 26) };
        const len = r(9, 13);
        const notes = bow(0, len + 3.5, this.step(), 0.27);
        const theme = [G4, C5, D5, G5];
        if (this.random() < 0.75) notes.push(felt(r(3, 7), theme[i % 4]!, r(0.2, 0.32)));
        if (this.random() < 0.4) notes.push(glass(r(5, 9), this.pick([D5, E5, G5]), r(0.08, 0.14)));
        return { notes, seconds: len };
      }
      case 'storm': {
        const notes = bow(0, 11, [G2, D3], 0.3);
        notes.push(...bow(r(2, 4), 7, [G3 + 1], 0.16), glass(r(1, 3), G4, 0.16), glass(r(5, 7), G4 + 1, 0.13));
        // A pulse that will not settle.
        for (let at = 0.4; at < 9; at += r(1.1, 1.9)) notes.push(felt(at, this.random() < 0.8 ? G2 : G2 + 1, r(0.24, 0.42)));
        return { notes, seconds: 9 };
      }
      case 'end': {
        // 0 is heard while she falls: one voice, climbing down. The rest is for the room afterwards.
        if (i === 0) return { notes: [glass(0.6, G5, 0.3), glass(4.4, D5, 0.28), glass(8.2, C5, 0.27), glass(12, G4, 0.28)], seconds: 21 };
        if (i === 1) return { notes: [...bow(1, 12, [C3, G3], 0.27), felt(2.5, G4, 0.42), felt(6, D4, 0.42), ...bow(9, 12, [A2, E3], 0.25), felt(9.6, C4, 0.4), felt(13.4, G3, 0.44)], seconds: 24 };
        if (i === 2) return { notes: [...bow(0, 13, [F2, C3, A3], 0.24), felt(2, A3, 0.34), felt(5, C4, 0.34), ...bow(10, 14, [G2, D3], 0.24), felt(11, D4, 0.34)], seconds: 30 };
        // And then it starts up once more and stops one short: fly again.
        if (i === 3) return { notes: [felt(0, G3, 0.38), felt(2.4, C4, 0.4), felt(4.8, D4, 0.44), ...bow(4.4, 12, [G2, D3], 0.16)], seconds: 44 };
        return i > 6 ? null : { notes: [felt(r(0, 2), this.pick([G3, C4]), 0.3), felt(r(4, 6), D4, 0.3)], seconds: r(34, 55) };
      }
      default: return null; // the launch is silent until something happens in it
    }
  }
}
/** What a moment brings, at once. Its first note falls together with the sound that marks it. */
export function answer(m: Moment): Note[] {
  switch (m) {
    // The stages part. One low chord lands on the crack of the bolts, and the theme sets out.
    case 'parted': return [felt(0, G2, 0.85), felt(0.02, G3, 0.8), ...bow(0, 14, [C2, G2, G3], 0.42), felt(3, C4, 0.72), felt(3.02, C3, 0.5), ...bow(3, 11, [E4], 0.2), felt(6, D4, 0.76), felt(6.02, G2, 0.5), glass(6.4, D5, 0.22), ...bow(6.2, 8, [D4], 0.24)];
    // The Sun, and the note that was missing, in every octave. Then it is let go, slowly.
    case 'sun': return [
      felt(0.35, G4, 0.95), felt(0.35, G3, 0.85), felt(0.37, C3, 0.8), felt(0.6, G5, 0.5), glass(0.35, G4, 0.42), glass(0.5, G5, 0.4),
      ...bow(0, 10, [C2, C3, G3, D4, E4], 0.62), ...bow(5.5, 10, [F2, C3, A3, C4], 0.5), ...bow(11, 13, [C2, G2, E3, D4], 0.36),
      felt(4, E4, 0.6), felt(6, C4, 0.6), felt(6.02, F2 + 12, 0.45), glass(7.6, A4, 0.24), felt(9, D4, 0.5), felt(11.6, G3, 0.46), glass(14, D5, 0.16),
    ];
    case 'released': return [felt(1.4, D4, 0.4), felt(3.6, G4, 0.42), glass(3.7, G5, 0.16), ...bow(1.2, 9, [C3, G3], 0.24)];
    case 'signal': return [felt(1.2, C4, 0.4), felt(1.9, G4, 0.34), ...bow(1, 8, [C3, G3, D4], 0.26)];
  }
}
/** For assets/audio/measure.py: a stretch of each state, always the same one. */
export function forMeasuring(): { phrases: Record<string, Note[]>; moments: Record<string, Note[]>; keys: typeof KEYS } {
  const phrases: Record<string, Note[]> = {};
  for (const state of ['hall', 'plan', 'orbit', 'storm', 'end'] as const) {
    const c = new Composer(state, seeded(11));
    const all: Note[] = [];
    for (let at = 0; at < 180;) { const p = c.next(); if (!p) break; all.push(...p.notes.map((n) => ({ ...n, at: n.at + at }))); at += p.seconds; }
    phrases[state] = all;
  }
  return { phrases, moments: Object.fromEntries((['parted', 'sun', 'released', 'signal'] as const).map((m) => [m, answer(m)])), keys: KEYS };
}
