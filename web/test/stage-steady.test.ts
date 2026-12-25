import { describe, expect, it } from 'vitest';
import { Pace, SHARES } from '../src/game/core/steady';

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
