import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { Lightning } from '../src/game/sky/storms';
import { moonAt, moonBySun, moonDir } from '../src/game/sky/moon';

const RAD = Math.PI / 180;
describe('the Moon', () => {
  it('agrees with a worked example: Meeus, Astronomical Algorithms, 47.a', () => {
    const m = moonAt(Date.UTC(1992, 3, 12));
    expect(Math.abs(m.lon - 133.163)).toBeLessThan(0.35);
    expect(Math.abs(m.lat + 3.229)).toBeLessThan(0.25);
  });
  it('is full at a lunar eclipse and new at a solar one', () => {
    const full = moonAt(Date.UTC(2022, 4, 16, 4, 14)), dark = moonAt(Date.UTC(2023, 9, 14, 17, 55));
    expect(Math.abs(Math.abs(full.lon - full.sun) - 180)).toBeLessThan(0.6);
    expect(Math.abs(dark.lon - dark.sun)).toBeLessThan(0.6);
    expect(moonBySun('2022-05-16').light).toBeGreaterThan(0.7);
    expect(moonBySun('2023-10-14').light).toBeLessThan(0.001);
  });
  it('waxes in the east of the Sun', () => { // first quarter 2023-10-22
    const b = moonBySun('2023-10-22');
    expect(Math.sin(b.bearing)).toBeGreaterThan(0.87); // the Sun's path leans 23.4 degrees, the Moon's 5 more
    expect(Math.abs(b.apart / RAD - 90)).toBeLessThan(8);
  });
  it('keeps its angle to the Sun of the picture', () => {
    const s = new Vector3(0.3, -0.2, 0.9).normalize(), b = moonBySun('2024-02-20');
    expect(moonDir(s, new Vector3(0, 1, 0), b, new Vector3()).angleTo(s)).toBeCloseTo(b.apart, 5);
  });
});
describe('lightning', () => {
  it('never starts more than two flashes in a second, and none when it is off', () => {
    const l = new Lightning(), eye = new Vector3(1, 0.05, 0.05).normalize(), sun = new Vector3(-1, 0, 0), at: number[] = [];
    for (let lon = 0; lon < 360; lon += 4) for (let i = 0; i < 240; i++) {
      eye.set(Math.cos(lon * RAD), 0.05, -Math.sin(lon * RAD)).normalize(); sun.copy(eye).negate();
      if (l.step(1 / 60, eye, sun, true)) at.push(lon * 60 + i / 60);
    }
    expect(at.length).toBeGreaterThan(60);
    for (let i = 2; i < at.length; i++) expect(at[i]! - at[i - 2]!).toBeGreaterThan(0.95);
    for (let i = 0; i < 600; i++) expect(l.step(1 / 60, eye, sun, false)).toBe(false);
    expect(Math.max(...l.slots.map((s) => s.w))).toBe(0);
  });
});
