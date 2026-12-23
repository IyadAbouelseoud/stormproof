// The air behaves like air: checked against what is known of it, not against itself.
import { describe, expect, it } from 'vitest';
import { airTables, sunThrough } from '../src/game/sky/air';

describe('air', () => {
  it('lets the overhead Sun through nearly white and the setting Sun through red', () => {
    const noon = sunThrough(0, 1);
    expect(noon[0]).toBeGreaterThan(0.85); // clear air: about nine tenths of red, seven of blue
    expect(noon[2]).toBeGreaterThan(0.65);
    expect(noon[2]).toBeLessThan(0.8);
    const set = sunThrough(0, 0.001);
    expect(set[0] / set[2]).toBeGreaterThan(50);
    expect(sunThrough(0, -0.05)).toEqual([0, 0, 0]);
  });
  it('from orbit the Sun is untouched until it reaches the rim', () => {
    expect(sunThrough(500, 0.2)).toEqual([1, 1, 1]);
    expect(Math.min(...sunThrough(500, -0.34))).toBeGreaterThan(0.99); // passes 90 km up
    expect(sunThrough(500, -0.42)).toEqual([0, 0, 0]);
    const rim = sunThrough(500, -0.372);
    expect(rim[0]).toBeGreaterThan(rim[2]);
  });
  it('makes its tables quickly, without a hole', () => {
    const t0 = performance.now();
    const t = airTables();
    console.log(`air tables ${Math.round(performance.now() - t0)} ms`);
    for (const x of [t.sun, t.soft]) expect((x.image.data as unknown as Uint16Array).every((v) => (v & 0x7c00) !== 0x7c00)).toBe(true);
  });
});
