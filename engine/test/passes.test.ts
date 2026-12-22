/** Day-to-day propagation (passes.ts) against a brute-force 30 s walk of the same orbit equations. */
import { describe, expect, it } from 'vitest';
import type { OrbitType } from '../src/contracts';
import { ELEVATION_MASK_DEG, FUNDA_LAT_DEG, FUNDA_LON_DEG, J2, MU_KM3_S2, OMEGA_EARTH_RAD_S, R_EARTH_KM } from '../src/constants';
import { dayNum } from '../src/dates';
import { inclinationDeg, periodS, revisitDays } from '../src/orbit';
import { nodeLonAtLaunchDeg, siteOverflights, sunElevationDeg } from '../src/passes';

const DEG = Math.PI / 180;
/** Visible spells over Funda in minutes since launch, by stepping 10 s at a constant altitude. */
function brute(type: OrbitType, alt: number, days: number): { start: number; min: number }[] {
  const a = R_EARTH_KM + alt;
  const inc = inclinationDeg(type, alt) * DEG;
  const n = (2 * Math.PI) / periodS(alt);
  const raanDot = (-1.5 * J2 * R_EARTH_KM ** 2 * Math.sqrt(MU_KM3_S2) * Math.cos(inc)) / a ** 3.5;
  const node0 = nodeLonAtLaunchDeg(type) * DEG;
  const [la, lo] = [FUNDA_LAT_DEG * DEG, FUNDA_LON_DEG * DEG];
  const s = [Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la)] as const;
  const out: { start: number; min: number }[] = [];
  let open = -1;
  for (let t = 0; t < days * 86400; t += 10) {
    const u = n * t;
    const O = node0 + (raanDot - OMEGA_EARTH_RAD_S) * t;
    const p = [Math.cos(O) * Math.cos(u) - Math.sin(O) * Math.cos(inc) * Math.sin(u), Math.sin(O) * Math.cos(u) + Math.cos(O) * Math.cos(inc) * Math.sin(u), Math.sin(inc) * Math.sin(u)] as const;
    const dot = p[0] * s[0] + p[1] * s[1] + p[2] * s[2];
    const range = Math.sqrt(a * a + R_EARTH_KM ** 2 - 2 * a * R_EARTH_KM * dot);
    const vis = (a * dot - R_EARTH_KM) / range >= Math.sin(ELEVATION_MASK_DEG * DEG);
    if (vis && open < 0) open = t;
    if (!vis && open >= 0) { out.push({ start: open / 60, min: (t - open) / 60 }); open = -1; }
  }
  return out;
}

describe('propagated passes', () => {
  for (const [type, alt] of [['SSO', 500], ['SSO', 350], ['ISS51.6', 410]] as [OrbitType, number][])
    it(`${type} ${alt} km: contacts match a 10 s walk over 40 days`, () => {
      const got = siteOverflights({ type, altKm: Array(40).fill(alt) as number[], latDeg: FUNDA_LAT_DEG, lonDeg: FUNDA_LON_DEG, reach: { maskDeg: ELEVATION_MASK_DEG } }).filter((x) => x.durationMin >= 1);
      const want = brute(type, alt, 40).filter((x) => x.min >= 1);
      expect(Math.abs(got.length - want.length)).toBeLessThanOrEqual(1);
      const total = (xs: number[]) => xs.reduce((p, c) => p + c, 0);
      expect(total(got.map((x) => x.durationMin)) / total(want.map((x) => x.min))).toBeCloseTo(1, 1);
      let worst = 0;
      for (const w of want) {
        const g = got.reduce((b, x) => (Math.abs(x.day * 1440 + x.startMin - w.start) < Math.abs(b.day * 1440 + b.startMin - w.start) ? x : b));
        worst = Math.max(worst, Math.abs(g.day * 1440 + g.startMin - w.start));
      }
      expect(worst).toBeLessThan(0.6);
    });
  it('the 10:30 orbit crosses the target southbound in daylight and northbound at night, all year', () => {
    const start = dayNum('2022-01-01');
    const got = siteOverflights({ type: 'SSO', altKm: Array(365).fill(500) as number[], latDeg: -16, lonDeg: 13.5, reach: { halfSwathKm: 180 } });
    expect(got.length).toBeGreaterThan(60);
    for (const p of got) {
      const el = sunElevationDeg(start + p.day + p.midMin / 1440, -16, 13.5);
      if (p.southbound) expect(el).toBeGreaterThan(25); else expect(el).toBeLessThan(-25);
    }
  });
  it('the Sun stands where the almanac puts it', () => {
    // Equinox noon at 0 N 0 E: overhead within the equation of time; June solstice noon at 23.4 N.
    expect(sunElevationDeg(dayNum('2022-03-20') + 0.505, 0, 0)).toBeGreaterThan(88.5);
    expect(sunElevationDeg(dayNum('2022-06-21') + 0.5, 23.44, 0)).toBeGreaterThan(89);
    expect(sunElevationDeg(dayNum('2022-12-21') + 0.0, 0, 0)).toBeLessThan(-60);
  });
});

describe('camera passes', () => {
  /** Spells with the target within `km` of the track, stepping `dt` seconds. */
  function walk(alt: number, days: number, km: number, dt: number): number {
    const a = R_EARTH_KM + alt;
    const inc = inclinationDeg('SSO', alt) * DEG;
    const n = (2 * Math.PI) / periodS(alt);
    const rate = (-1.5 * J2 * R_EARTH_KM ** 2 * Math.sqrt(MU_KM3_S2) * Math.cos(inc)) / a ** 3.5 - OMEGA_EARTH_RAD_S;
    const [la, lo] = [-16 * DEG, 13.5 * DEG];
    const near = Math.cos(km / R_EARTH_KM);
    let count = 0;
    let was = false;
    for (let t = 0; t < days * 86400; t += dt) {
      const [u, O] = [n * t, nodeLonAtLaunchDeg('SSO') * DEG + rate * t];
      const x = Math.cos(O) * Math.cos(u) - Math.sin(O) * Math.cos(inc) * Math.sin(u);
      const y = Math.sin(O) * Math.cos(u) + Math.cos(O) * Math.cos(inc) * Math.sin(u);
      const is = x * Math.cos(la) * Math.cos(lo) + y * Math.cos(la) * Math.sin(lo) + Math.sin(inc) * Math.sin(u) * Math.sin(la) >= near;
      if (is && !was) count++;
      was = is;
    }
    return count;
  }
  it('counts the same passes as a 5 s walk, and agrees with the revisit formula', () => {
    for (const half of [90, 180]) {
      const got = siteOverflights({ type: 'SSO', altKm: Array(200).fill(500) as number[], latDeg: -16, lonDeg: 13.5, reach: { halfSwathKm: half } }).length;
      expect(Math.abs(got - walk(500, 200, half, 5))).toBeLessThanOrEqual(1);
      // revisitDays counts one crossing per orbit; day and night together make two.
      expect(200 / got / (revisitDays(2 * half, 500, -16) / 2)).toBeGreaterThan(0.8);
      expect(200 / got / (revisitDays(2 * half, 500, -16) / 2)).toBeLessThan(1.25);
    }
  });
});
