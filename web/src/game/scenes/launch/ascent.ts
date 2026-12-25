// The ascent as one list of beats in seconds. An illustration: nothing here is a measurement, and the HUD
// shows only the design's own numbers.
import { create } from 'zustand';

export const BEATS = {
  door: 0.7,       // the hall door starts to roll
  road: 4.4,       // out through it and down the road
  frost: 11.4,     // close on the venting hull
  range: 12.4,
  wide: 16.4,
  count: 17,       // T-10
  base: 20.4,      // water into the trench
  deluge: 21,
  stand: 23.3,     // back to the long view: light, then sound, then movement
  ignition: 24,
  liftoff: 27,
  under: 33.4,     // from below, as it clears the tower
  track: 38,       // the long lens from the dunes, low cloud rushing by
  deck: 45,        // over the clouds: it bursts up through them
  cone: 47.6,      // close by, at the speed of sound
  fall: 50.6,      // looking down along the hull at the coast
  down: 54.6,      // kilometres back, the whole trail
  space: 60.4,     // the sky is black
  engineOff: 66.4,
  staging: 68,
  relight: 71,
  nose: 76.6,      // close on the fairing, in the dark
  fairing: 79.2,
  sunrise: 80.5,   // the raw Sun
  cutoff: 88.7,
  release: 95,     // from here the player acts
} as const;
/** Ten to zero ends at liftoff. */
export const countAt = (t: number): number => Math.max(0, Math.ceil(BEATS.liftoff - t));

/**
 * Later flights and the calm version leave shots out instead of running faster, so that motion and sound keep their
 * natural speed. Each pair is [leave at, arrive at] and falls on a cut.
 */
export const SHORT = { from: BEATS.stand - 1.5, cuts: [[37.7, BEATS.deck], [BEATS.cone, BEATS.space + 1.5], [BEATS.relight + 2.8, BEATS.nose + 0.6], [BEATS.sunrise + 5.1, BEATS.cutoff + 3.1]] as readonly (readonly [number, number])[] };
/** Between the long lens and the view over the clouds: from an aircraft under the deck, the sea and the dawn behind. */
export const UNDER_DECK = 40.6;
/** Where a flight that was interrupted during the climb starts again: the count. */
export const RESUME = BEATS.wide;

export interface AscentState { t: number; short: boolean; released: number; wings: number; /** The player has pressed on: the rest of this move goes quickly by. */ hurry?: boolean }
/** Seconds are kept here and changed every frame; `useBeat` re-renders only when the beat changes. */
export const ascent: AscentState = { t: 0, short: false, released: 0, wings: 0 };
/** Seconds that the drift after release, and the opening of the wings, take. */
export const DRIFT = 5.5;
export const UNFOLD = 6.5;

/** Moves the sequence on by real seconds. It never runs past the point where the player has to act. */
export function advance(a: AscentState, dt: number): void {
  if (!(dt > 0)) return;
  if (a.t < BEATS.release) {
    const from = a.t;
    let to = from + dt;
    if (a.short) for (const [leave, arrive] of SHORT.cuts) if (from < arrive && to >= leave) to = Math.max(to, arrive);
    a.t = Math.min(BEATS.release, to);
  }
  // From the second flight on both moves are a third shorter; a press takes the rest at eight times the speed, not as a jump.
  const k = dt * (a.short ? 1.5 : 1) * (a.hurry ? 8 : 1), moving = (x: number): boolean => x > 0 && x < 1;
  if (moving(a.released)) { a.released = Math.min(1, a.released + k / DRIFT); if (a.released >= 1) a.hurry = false; }
  if (moving(a.wings)) { a.wings = Math.min(1, a.wings + k / UNFOLD); if (a.wings >= 1) a.hurry = false; }
}
/** Seconds from one point to another as they will be played. */
export function playTime(from: number, to: number, short: boolean): number {
  let s = to - from;
  if (short) for (const [leave, arrive] of SHORT.cuts) s -= Math.max(0, Math.min(to, arrive) - Math.max(from, leave));
  return s;
}

export type Beat = 'dawn' | 'count' | 'climb' | 'space' | 'staged' | 'open' | 'coast' | 'release' | 'drift' | 'wings' | 'unfold' | 'done';
export const useBeat = create<{ beat: Beat; count: number }>(() => ({ beat: 'dawn', count: 10 }));

export function beatAt(a: AscentState): Beat {
  if (a.wings > 0) return a.wings >= 1 ? 'done' : 'unfold';
  if (a.released > 0) return a.released >= 1 ? 'wings' : 'drift';
  const { t } = a;
  return t < BEATS.count ? 'dawn' : t < BEATS.liftoff ? 'count' : t < BEATS.space ? 'climb' : t < BEATS.staging ? 'space' : t < BEATS.fairing ? 'staged' : t < BEATS.cutoff ? 'open' : t < BEATS.release ? 'coast' : 'release';
}

// ---- the picture of the climb ------------------------------------------------------------------
/** Height over the mount in metres, `s` seconds after release: the same curve is in the smoke's shader (volume.ts). */
export const CLIMB = [0.95, 0.085] as const;
export const heightAt = (s: number): number => (s <= 0 ? 0 : CLIMB[0] * s * s + CLIMB[1] * s * s * s);
export const climb = (t: number): number => heightAt(t - BEATS.liftoff);
/** The two layers of cloud it goes through, metres over the mount: a few low rags, then the broken deck. */
export const RAGS = [330, 430] as const;
export const DECK = [700, 930] as const;
/** It leans out over the sea: metres east at a height, and the angle of its path there. */
export const BEND = 6e-5;
export const eastAt = (y: number): number => BEND * y * y;
export const leanAt = (y: number): number => Math.atan(2 * BEND * y);

const smooth = (x: number, a: number, b: number): number => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
/** Outside pressure as the picture needs it: 0 at the pad .. 1 in vacuum. One value drives the whole plume. */
export const thinAt = (t: number): number => (t < BEATS.space ? 0.62 * smooth(t, BEATS.track + 1, BEATS.space) : Math.min(1, 0.62 + 0.38 * smooth(t, BEATS.space, BEATS.engineOff)));
/** Thrust of whichever engine is running, 0..1. `gentle` = without a sudden flash. */
export function burnAt(t: number, gentle = false): number {
  if (t < BEATS.engineOff) return smooth(t, BEATS.ignition, BEATS.ignition + (gentle ? 2.4 : 0.55)) * (0.72 + 0.28 * smooth(t, BEATS.ignition + 0.8, BEATS.liftoff - 0.2)) * (1 - smooth(t, BEATS.engineOff - 0.25, BEATS.engineOff));
  return smooth(t, BEATS.relight, BEATS.relight + 0.9) * (1 - smooth(t, BEATS.cutoff - 0.2, BEATS.cutoff));
}
/** Metres the first stage has fallen behind. */
export const gapAt = (t: number): number => { const s = Math.max(0, t - BEATS.staging); return s === 0 ? 0 : 1.4 * s + 0.9 * s * s + (t > BEATS.relight ? 6 * (t - BEATS.relight) ** 2 : 0); };
