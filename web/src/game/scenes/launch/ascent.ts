// The ascent as one list of beats in seconds. An illustration: nothing here is a measurement, and the HUD
// shows only the design's own numbers.
import { create } from 'zustand';

export const BEATS = {
  range: 1.5,
  count: 8,       // T-10
  ignition: 15.4,
  liftoff: 18,
  space: 33,      // the sky goes black
  staging: 40,
  fairing: 50,
  cutoff: 58,
  release: 62,    // from here the player acts
} as const;
/** Later flights start at the count and run faster. */
export const SHORT = { from: BEATS.count + 4, rate: 1.7 };

export interface AscentState { t: number; short: boolean; released: number; wings: number }
/** Seconds are kept here and changed every frame; `useBeat` re-renders only when the beat changes. */
export const ascent: AscentState = { t: 0, short: false, released: 0, wings: 0 };
export type Beat = 'dawn' | 'count' | 'climb' | 'space' | 'staged' | 'open' | 'coast' | 'release' | 'drift' | 'wings' | 'unfold' | 'done';
export const useBeat = create<{ beat: Beat; count: number }>(() => ({ beat: 'dawn', count: 10 }));

export function beatAt(a: AscentState): Beat {
  if (a.wings > 0) return a.wings >= 1 ? 'done' : 'unfold';
  if (a.released > 0) return a.released >= 1 ? 'wings' : 'drift';
  const { t } = a;
  return t < BEATS.count ? 'dawn' : t < BEATS.liftoff ? 'count' : t < BEATS.space ? 'climb' : t < BEATS.staging ? 'space' : t < BEATS.fairing ? 'staged' : t < BEATS.cutoff ? 'open' : t < BEATS.release ? 'coast' : 'release';
}
export const countAt = (t: number): number => Math.max(0, Math.ceil(BEATS.liftoff - t));
/** Height of the rocket over the mount, metres, for the picture. */
export const climb = (t: number): number => { const s = Math.max(0, t - BEATS.liftoff); return 1.1 * s * s + 0.09 * s * s * s; };
