// v2: the game's door to operations in orbit: adapter exports, skyAt, the Jeddah challenge, Arabic for every engine line.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { MissionDesign, SimResult } from '@stormproof/engine';
import engineAr from '../src/i18n/engine-ar.json';

let a: typeof import('../src/engineAdapter');
beforeAll(async () => {
  vi.stubGlobal('fetch', async (url: string) => {
    const buf = readFileSync(resolve(__dirname, '../public/data', String(url).split('/').pop()!));
    return { ok: true, status: 200, json: async () => JSON.parse(buf.toString('utf8')), arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) };
  });
  a = await import('../src/engineAdapter');
  await a.loadEngine();
});

describe('engine adapter: operations', () => {
  it('the engine and its data load', () => expect(a.isLive()).toBe(true));
  it('plays a flight through the adapter and carries it in a code, for both missions', () => {
    for (const id of a.SCENARIO_IDS) {
      let r: SimResult = a.simulate(a.withOperations({ ...a.defaultDesign(id), mode: 'truth' }));
      for (let m = a.nextMoment(r, -1); m; m = a.nextMoment(r, m)) {
        if (m.kind === 'storm') r = a.simulate(a.withStormDecision(r.design, m.id, 'safe-mode'));
        if (m.kind === 'strip') r = a.simulate(a.withStripDecision(r.design, m.id, 'hold'));
      }
      expect(a.opsMoments(r).every((m) => m.decided !== false)).toBe(true);
      expect(a.operationsOf(r)!.totals.stripsHome).toBeGreaterThan(6);
      expect(a.decodeMission(r.missionCode)).toEqual(r.design);
    }
    expect(a.decodeMission('SP2-nonsense')).toBeNull();
    expect(a.operationsOf(a.simulate(a.defaultDesign()))).toBeNull();
  }, 30_000); // whole flights are worked out here: slow beside other suites
  it('the plan flight ignores decisions', () => {
    const d = a.defaultDesign();
    expect(a.simulatePlan(a.withOperations(d))).toBe(a.simulatePlan(d));
  });
});

describe('skyAt', () => {
  it('follows the flight: altitude, ghost, air, Sun and Kp', () => {
    const f = a.fixtureFlight('angola');
    const first = a.skyAt(f, 0);
    expect(first).toMatchObject({ date: f.truth.timeline[0]!.date, densityRatio: 1, altitudeKm: 500, ghostAltitudeKm: 500, forecast: false });
    expect(first.f107).toBeGreaterThan(60);
    const half = a.skyAt(f, 100.5);
    expect(half.altitudeKm).toBeCloseTo((f.truth.timeline[100]!.altitudeKm + f.truth.timeline[101]!.altitudeKm) / 2, 6);
    const storm = f.truth.operations!.storms[0]!;
    expect(a.skyAt(f, storm.day + 0.3)).toMatchObject({ date: storm.date });
    expect(a.skyAt(f, storm.day).kp!).toBeCloseTo(storm.kp, 0);
    const end = a.skyAt(f, 1e6);
    expect(end.altitudeKm).toBe(f.truth.timeline.at(-1)!.altitudeKm);
    expect(end.ghostAltitudeKm).toBeNull();
    expect(end.densityRatio).toBeGreaterThan(1);
  });
  it('in forecast time the Sun is NASA\'s prediction and Kp is unknown', () => {
    const d: MissionDesign = { ...a.defaultDesign('angola'), launchDate: '2025-06-01' };
    const f = { design: d, truth: a.simulate(d), plan: a.simulatePlan(d) };
    const s = a.skyAt(f, f.truth.timeline.findIndex((t) => t.forecast) + 40);
    expect(s).toMatchObject({ forecast: true, kp: null });
    expect(s.f107).toBeGreaterThan(60);
  });
  it('planning sees the 2019 forecast only', () => {
    const m = a.planSunMonths()!;
    expect([m.length, m[0]!.month, m.at(-1)!.month]).toEqual([144, '2015-01', '2026-12']);
    const real = a.sunMonths()!.find((x) => x.month === '2024-10')!.f107;
    expect(m.find((x) => x.month === '2024-10')!.f107).toBeLessThan(real); // the real Sun ran hotter
    expect(a.planDensityAt('SSO', 400, '2024-10-01')!).toBeGreaterThan(a.planDensityAt('SSO', 500, '2024-10-01')!);
  });
});

describe('Jeddah challenge', () => {
  it('start misses the flood, solution meets every goal, with or without decisions in orbit', async () => {
    const { ALL_CHALLENGES, CHALLENGES, JEDDAH_CHALLENGES, challengeMet } = await import('../src/challenges');
    expect(ALL_CHALLENGES.slice(0, 3)).toEqual(CHALLENGES);
    expect(ALL_CHALLENGES.slice(-JEDDAH_CHALLENGES.length)).toEqual(JEDDAH_CHALLENGES);
    expect(JEDDAH_CHALLENGES.length).toBeGreaterThanOrEqual(1);
    // The ones with limits have tests of their own: rules-more.test.ts.
    for (const c of JEDDAH_CHALLENGES.filter((x) => x.rule.kind !== 'limits')) {
      const [s, f] = [a.decodeMission(c.start)!, a.decodeMission(c.solution)!];
      expect(s.scenarioId).toBe('jeddah-flood');
      const [rs, rf] = [a.simulate(s), a.simulate(f)];
      expect([rs.missionCode, rf.missionCode]).toEqual([c.start, c.solution]);
      expect(rs.timeline[0]!.date > '2022-11-24').toBe(true);
      expect([challengeMet(c, rs), challengeMet(c, rf)]).toEqual([false, true]);
      expect(rf.fit.every((x) => x.pass)).toBe(true);
      for (const o of ['ride-out', 'safe-mode'] as const) expect(challengeMet(c, a.simulate(a.withOperations(f, o)))).toBe(true);
    }
  });
});

describe('Arabic for the engine\'s operations lines', () => {
  it('every ops line has an Arabic template with the same values', () => {
    const src = readFileSync(resolve(__dirname, '../../engine/src/operations.ts'), 'utf8');
    const keys = new Set([...src.matchAll(/msg\('(ops\.[a-z_.]+)'/g)].map((m) => m[1]!));
    expect(keys.size).toBeGreaterThan(30);
    const ar = engineAr as Record<string, string>;
    expect([...keys].filter((k) => !ar[k])).toEqual([]);
    expect(Object.keys(ar).filter((k) => k.startsWith('ops.') && !keys.has(k))).toEqual([]);
    const seen = new Map<string, Record<string, unknown>>();
    const walk = (x: unknown): void => {
      if (!x || typeof x !== 'object') return;
      const m = x as { key?: string; params?: Record<string, unknown> };
      if (m.key?.startsWith('ops.') && m.params) seen.set(m.key, m.params);
      Object.values(x).forEach(walk);
    };
    for (const id of a.SCENARIO_IDS) walk(a.fixtureFlight(id).truth.operations);
    for (const [k, p] of seen) for (const [, name] of ar[k]!.matchAll(/\{(\w+)\}/g)) expect(Object.keys(p), k).toContain(name);
  });
});
