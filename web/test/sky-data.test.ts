// The sky index and its lookups. The pictures themselves are judged by eye.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SKY, earthOn, parseStars, rainFrames, seasonGap, sunNear, targetInSeason } from '../src/skyData';

const file = (src: string): URL => new URL(`../public/${src}`, import.meta.url);

describe('sky index', () => {
  it('points only at files that are there, each with a credit and a link', () => {
    const one = [SKY.earthNight, SKY.earthClouds, SKY.earthWater, SKY.stars, SKY.milkyWay, SKY.starList];
    const all = [...SKY.sun, ...SKY.earthDay, ...one, ...Object.values(SKY.target).flat()];
    expect(all.length).toBeGreaterThan(300);
    for (const p of all) {
      expect(p, 'missing entry').toBeTruthy();
      expect(existsSync(file(p!.src)), p!.src).toBe(true);
      if (p!.small) expect(existsSync(file(p!.small)), p!.small).toBe(true);
      expect(p!.credit).toMatch(/NASA/);
      expect(p!.link).toMatch(/^https:\/\//);
    }
  });

  it('has a Sun within a month of every day from 2015 to the end of 2026', () => {
    for (let t = Date.UTC(2015, 0, 1); t <= Date.UTC(2026, 11, 31); t += 86_400_000) {
      const day = new Date(t).toISOString().slice(0, 10);
      expect(sunNear(day)!.standIn, day).toBe(false);
    }
    expect(sunNear('2024-05-11')!.date).toBe('2024-05-11');
    expect(sunNear('2024-05-11', 'HMI continuum')!.date).toBe('2024-05-11');
    expect(sunNear('2031-01-01')!.standIn).toBe(true);
  }, 30_000); // every day of twelve years: slow while others use the machine

  it('gives a season its own picture, across the turn of the year', () => {
    expect(seasonGap('2020-12-31', '2017-01-01')).toBeLessThan(3);
    expect(targetInSeason('angola', '2030-04-20')!.date.slice(5, 7)).toBe('04');
    expect(targetInSeason('angola', '2016-08-20', 'river')!.date.slice(5, 7)).toBe('08');
    expect(targetInSeason('jeddah-flood', '2021-12-25')!.place).toBe('target');
    expect(targetInSeason('nowhere', '2021-12-25')).toBeNull();
    expect(earthOn('2023-07-04')!.month).toBe(7);
  });

  it('puts the rain in order of time', () => {
    const at = rainFrames('jeddah-flood').map((p) => `${p.date} ${String(p.minuteUtc).padStart(4, '0')}`);
    expect(at.length).toBeGreaterThanOrEqual(12);
    expect(at).toEqual([...at].sort());
  });

  it('puts known stars where they belong', () => {
    const b = readFileSync(file(SKY.starList!.src));
    const s = parseStars(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);
    expect(s.count).toBe(SKY.starList!.count);
    const near = (raDeg: number, decDeg: number): { off: number; mag: number } => {
      const [ra, dec] = [(raDeg * Math.PI) / 180, (decDeg * Math.PI) / 180];
      const v = [Math.cos(dec) * Math.cos(ra), Math.sin(dec), -Math.cos(dec) * Math.sin(ra)];
      let best = -2, at = 0;
      for (let i = 0; i < s.count; i++) {
        const d = v[0]! * s.position[i * 3]! + v[1]! * s.position[i * 3 + 1]! + v[2]! * s.position[i * 3 + 2]!;
        if (d > best) [best, at] = [d, i];
      }
      return { off: (Math.acos(Math.min(1, best)) * 180) / Math.PI, mag: s.magnitude[at]! };
    };
    for (const [ra, dec, mag] of [[279.23, 38.78, 0.03], [81.28, 6.35, 1.64], [222.68, 74.16, 2.08], [37.95, 89.26, 1.98]] as const) {
      const n = near(ra, dec);
      expect(n.off).toBeLessThan(0.15);
      expect(Math.abs(n.mag - mag)).toBeLessThan(1);
    }
  });
});
