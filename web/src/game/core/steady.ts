// A steady picture matters more than a fine one. When frames come too slowly for a second or two, the picture is drawn a
// little smaller (temporal.ts hides most of it). If that does not help, the graphics card was not what held it up: the size goes back.
import { create } from 'zustand';

/** Share of the wanted size, per side. */
export const SHARES = [1, 0.85, 0.72, 0.6] as const;
/** A verdict needs this many frames, or this many seconds with a handful of frames: a very slow device is noticed as fast as a quick one. */
const WINDOW = 45;
const SPAN = 0.8;
const FEWEST = 6;
/** Slower than this (seconds) is a picture that stutters: under 45 a second. */
const SLOW = 0.022;
/** Under 34 a second at the smallest size: this picture level is too much for the device. */
const TOO_SLOW = 0.029;
/** Under 14 a second: do not even wait for the next scene. */
const HOPELESS = 0.07;
/** One frame longer than this is loading or a hidden tab, and says nothing about drawing. Several close together are the drawing. */
const PAUSE = 0.2;
const PAUSES = 4;

export class Pace {
  step = 0;
  /** The size is not enough: a lower picture level would help. */
  lower = false;
  /** The same, and at once. */
  hopeless = false;
  private last = SHARES.length - 1;
  private times: number[] = [];
  private sum = 0;
  private long = 0;
  private bad = 0;
  private rest = 0;
  private before: number | null = null;
  private stop = false;

  /** Give it every frame's time. True when the size should change: read `share`. */
  push(dt: number): boolean {
    if (dt <= 0) return false;
    this.long = dt > PAUSE ? this.long + 1 : Math.max(0, this.long - 0.1);
    if (dt > PAUSE && this.long < PAUSES) { this.clear(); this.bad = 0; this.rest = 0.35; return false; }
    if (this.rest > 0) { this.rest -= dt; return false; }
    this.times.push(dt);
    this.sum += dt;
    if (this.times.length < WINDOW && (this.sum < SPAN || this.times.length < FEWEST)) return false;
    const mid = this.times.sort((a, b) => a - b)[this.times.length >> 1]!;
    this.clear();
    this.bad = mid > SLOW ? this.bad + 1 : 0;
    if (this.stop || this.step >= this.last) {
      // Nothing left to win by size. Two verdicts in a row, or it was only a busy moment.
      this.lower = this.bad >= 2 && mid > TOO_SLOW;
      this.hopeless = this.bad >= 3 && mid > HOPELESS;
      return false;
    }
    if (this.before !== null) {
      const helped = mid < this.before * 0.94;
      this.before = null;
      if (!helped && mid > SLOW) { this.step--; this.stop = true; return true; }
    }
    if (this.bad < 2) return false;
    this.before = mid; this.step++; this.bad = 0; this.rest = 0.35;
    return true;
  }
  get share(): number { return SHARES[this.step]!; }
  private clear(): void { this.times.length = 0; this.sum = 0; }
  /** Another scene: what did not help there may help here. */
  again(): void { this.clear(); this.bad = 0; this.rest = 1; this.before = null; this.stop = false; this.lower = this.hopeless = false; }
  /** `last`: the smallest size allowed, as a place in SHARES. */
  reset(last = SHARES.length - 1): void { this.again(); this.step = 0; this.last = last; }
}

export const useSteady = create<{ share: number }>(() => ({ share: 1 }));
