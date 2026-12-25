/** The tilted orbit's revisit (crossingGain) against passes propagated from launch, and the frozen path beside it. */
import { describe, expect, it } from 'vitest';
import { crossingGain, revisitDays } from '../src/orbit';
import { siteOverflights } from '../src/passes';

const count = (type: 'SSO' | 'ISS51.6', km: number, lat: number, swath: number): number =>
  siteOverflights({ type, altKm: Array.from({ length: 2000 }, () => km), latDeg: lat, lonDeg: 39, reach: { halfSwathKm: swath / 2 } }).length;

describe('crossingGain', () => {
  it('matches the propagated passes over Jeddah and the Cunene within 12 %', () => {
    for (const lat of [21.5, -16]) for (const km of [475, 505, 535, 565, 595]) {
      const gain = crossingGain('ISS51.6', km, lat);
      const real = count('ISS51.6', km, lat, 360) / 2000;
      const said = 2 / (revisitDays(360, km, lat) / gain); // both crossings
      expect(Math.abs(real / said - 1)).toBeLessThan(0.12);
    }
    expect(crossingGain('SSO', 500, 21.5)).toBe(1);
    expect(crossingGain('ISS51.6', 500, 60)).toBe(0);
  });
});
