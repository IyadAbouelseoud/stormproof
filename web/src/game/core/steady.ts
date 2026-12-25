// A steady picture matters more than a fine one. When frames come too slowly for a second or two, the picture is drawn a
// little smaller (temporal.ts hides most of it). If that does not help, the graphics card was not what held it up: the size goes back.
import { create } from 'zustand';

/** Share of the wanted size, per side. */
export const SHARES = [1, 0.85, 0.72, 0.6] as const;
const WINDOW = 45;
/** Slower than this (seconds) is a picture that stutters: under 45 a second. */
const SLOW = 0.022;
/** Longer than this is loading or a hidden tab, and says nothing about drawing. */
const PAUSE = 0.2;

export class Pace {
  step = 0;
  private times: number[] = [];
  private bad = 0;
  private rest = 0;
  private before: number | null = null;
  private stop = false;

  /** Give it every frame's time. True when the size should change: read `share`. */
  push(dt: number): boolean {
    if (this.stop || dt <= 0) return false;
    if (dt > PAUSE) { this.times.length = 0; this.bad = 0; this.rest = 20; return false; }
    if (this.rest > 0) { this.rest--; return false; }
    this.times.push(dt);
    if (this.times.length < WINDOW) return false;
    const mid = this.times.sort((a, b) => a - b)[WINDOW >> 1]!;
    this.times.length = 0;
    if (this.before !== null) {
      const helped = mid < this.before * 0.94;
      this.before = null;
      if (!helped && mid > SLOW) { this.step--; this.stop = true; return true; }
    }
    this.bad = mid > SLOW ? this.bad + 1 : 0;
    if (this.bad < 2 || this.step >= SHARES.length - 1) return false;
    this.before = mid; this.step++; this.bad = 0; this.rest = 20;
    return true;
  }
  get share(): number { return SHARES[this.step]!; }
  reset(): void { this.step = 0; this.times.length = 0; this.bad = 0; this.rest = 60; this.before = null; this.stop = false; }
}

export const useSteady = create<{ share: number }>(() => ({ share: 1 }));
