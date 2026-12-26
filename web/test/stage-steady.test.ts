import { describe, expect, it } from 'vitest';
import { Pace, SHARES } from '../src/game/core/steady';
import { dotsFor } from '../src/game/state/settingsStore';

/** Runs so many frames whose time depends on the share, and counts the changes. */
function run(p: Pace, frames: number, time: (share: number) => number): number {
  let n = 0;
  for (let i = 0; i < frames; i++) if (p.push(time(p.share))) n++;
  return n;
}

describe('steady picture', () => {
  it('leaves a quick computer alone', () => {
    const p = new Pace();
    expect(run(p, 2000, () => 1 / 60)).toBe(0);
    expect(p.share).toBe(1);
  });
  it('draws smaller until the frames are quick enough, and stays there', () => {
    const p = new Pace();
    run(p, 3000, (s) => 0.03 * s * s);
    expect(p.share).toBe(0.85);
    run(p, 3000, (s) => 0.09 * s * s);
    expect(p.share).toBe(SHARES.at(-1));
  });
  it('goes back when a smaller picture does not help', () => {
    const p = new Pace();
    expect(run(p, 3000, () => 0.03)).toBe(2);
    expect(p.share).toBe(1);
  });
  it('takes no notice of loading, or of a few slow frames', () => {
    const p = new Pace();
    let i = 0;
    expect(run(p, 3000, () => (i++ % 40 === 0 ? 0.6 : 0.03))).toBe(0);
    i = 0;
    expect(run(p, 3000, () => (i++ % 6 === 0 ? 0.05 : 1 / 60))).toBe(0);
  });
});

describe('a device that cannot keep up', () => {
  it('is noticed within seconds even at four pictures a second', () => {
    const p = new Pace();
    let t = 0;
    while (!p.hopeless && t < 60) { p.push(0.25); t += 0.25; }
    expect(t).toBeLessThan(20);
    expect(p.lower).toBe(true);
  });
  it('asks for a lower level only when the smallest picture is still slow', () => {
    const quick = new Pace();
    run(quick, 4000, (s) => 0.03 * s * s);
    expect(quick.lower).toBe(false);
    const slow = new Pace();
    run(slow, 4000, (s) => 0.12 * s * s);
    expect(slow.step).toBe(SHARES.length - 1);
    expect(slow.lower).toBe(true);
    expect(slow.hopeless).toBe(false);
  });
  it('tries again in another scene, and keeps to the smallest size it was given', () => {
    const p = new Pace();
    p.reset(2);
    run(p, 6000, (s) => 0.12 * s * s);
    expect(p.step).toBe(2);
    p.again();
    expect(p.lower).toBe(false);
    expect(p.step).toBe(2);
  });
});

describe('dots of the picture', () => {
  const on = (dpr: number) => ({ coarse: false, minSide: 900, dpr });
  it('keeps the screen\'s own dots where they fit', () => {
    expect(dotsFor('high', on(1), 1440, 900)).toBe(1);
    expect(dotsFor('high', on(2), 1440, 900)).toBe(2);
    expect(dotsFor('low', on(2), 1440, 900)).toBe(1);
    expect(dotsFor('ultra', on(1), 1440, 900)).toBeCloseTo(1.4);
  });
  it('draws a third of a million dots at most in the lightest picture', () => {
    const redmi = { coarse: true, minSide: 360, dpr: 2 };
    expect(dotsFor('lite', redmi, 360, 720) ** 2 * 360 * 720).toBeLessThanOrEqual(0.33e6);
    expect(dotsFor('lite', redmi, 360, 720)).toBeGreaterThan(1);
  });
  it('never asks for more than a graphics card holds, however large the window', () => {
    for (const q of ['low', 'medium', 'high', 'ultra'] as const) for (const d of [1, 2, 3]) expect(dotsFor(q, on(d), 3840, 2160) ** 2 * 3840 * 2160).toBeLessThan(8.4e6);
  });
});
