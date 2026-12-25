// Wave 3 rules: Jeddah can be won, the leaning path, more challenges, free flight, the flight to beat, small frames.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.stubGlobal('fetch', async (url: string) => {
  const buf = readFileSync(resolve(__dirname, '../public/data', String(url).split('/').pop()!));
  return { ok: true, status: 200, json: async () => JSON.parse(buf.toString('utf8')), arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) };
});
const a = await import('../src/engineAdapter');
const ch = await import('../src/challenges');
const mi = await import('../src/game/core/mission');
const change = await import('../src/game/scenes/debrief/change');
const corner = await import('../src/game/scenes/hangar/corner');
const numbers = await import('../src/game/scenes/hangar/numbers');
const dress = await import('../src/game/core/dressing');
const { initialDoc } = await import('../src/game/assembly/AssemblyValidator');
const { useMission } = await import('../src/store');
type Design = ReturnType<typeof a.defaultDesign>;

beforeAll(async () => { await a.loadEngine(); });
beforeEach(() => { mi.useGame.setState({ past: [], challengeId: null, phase: null, fixedSeed: false }); useMission.setState({ flight: null }); });

const v2 = (d: Design): Design => ({ ...d, mode: 'truth', rules: 2 });
const RADAR = { camera: 'camera-radar', panels: 'panels-medium', battery: 'battery-small', radio: 'radio-fast', computer: 'computer-basic', pointing: 'pointing-standard', fuel: 'fuel-small' };
const lean = (over: Partial<Design> = {}): Design => v2({ ...a.defaultDesign('jeddah-flood'), parts: RADAR, orbit: { type: 'ISS51.6', altitudeKm: 510 }, rocketId: 'electron', launchDate: '2021-06-01', ...over });

describe('winning Jeddah', () => {
  it('the lean radar on the leaning path wins more than half of its launches, the first design none', () => {
    expect(change.odds(lean()).won).toBeGreaterThan(12);
    expect(change.odds(v2(a.defaultDesign('jeddah-flood'))).won).toBe(0);
  });
  it('without the v2 rules the same design keeps its old revisit', () => {
    const { rules: _r, ...old } = lean();
    const days = (d: Design): number => a.simulate(d).score.requirements.find((r) => r.id === 'revisit')!.value;
    expect(days(old)).toBeGreaterThan(5);
    expect(days(lean())).toBeLessThan(5);
  });
  it('following the advice from the first design gets there', () => {
    // the plan: better pointing. The flood: cloud, so a radar eye. The bench then names what to shrink until everything fits.
    let d = v2({ ...a.defaultDesign('jeddah-flood'), parts: { ...a.defaultDesign('jeddah-flood').parts, pointing: 'pointing-precise' }, seed: 1 });
    const flown = a.simulate(d);
    expect(change.blindOverEvent(flown)).toBe(true);
    expect(change.adviceNow(d, flown).needsRadar).toBe(true);
    d = { ...d, parts: { ...d.parts, camera: 'camera-radar' } };
    for (let i = 0; i < 8; i++) {
      const worst = numbers.troubles(initialDoc(d.parts, '6U'), d, a.partsFor).find((x) => x.check === 'volume' || x.check === 'budget');
      if (!worst) break;
      expect(worst.slot).not.toBe('camera');
      const now = a.partById(d.parts[worst.slot])!;
      const smaller = a.partsFor(worst.slot, d.scenarioId).filter((p) => (worst.check === 'budget' ? p.costUsd < now.costUsd : p.units < now.units)).sort((x, y) => y.costUsd - x.costUsd)[0]!;
      d = { ...d, parts: { ...d.parts, [worst.slot]: smaller.id } };
    }
    expect(numbers.troubles(initialDoc(d.parts, '6U'), d, a.partsFor)).toEqual([]);
    const tilted = a.leaned(d)!;
    expect(tilted).toMatchObject({ rocketId: 'electron', orbit: { type: 'ISS51.6' } });
    expect(change.odds(tilted).won).toBeGreaterThan(change.odds(d).won);
    expect(change.odds(tilted).won).toBeGreaterThanOrEqual(12);
  });
  it('an optical flight that missed the hour is sent to the radar, not to a luckier height', () => {
    const d = v2({ ...a.defaultDesign('jeddah-flood'), parts: { ...a.defaultDesign('jeddah-flood').parts, pointing: 'pointing-precise' } });
    const missed = Array.from({ length: 40 }, (_, i) => a.simulate({ ...d, seed: i + 1 })).filter((r) => change.onlyUnlucky(r)).slice(0, 3);
    expect(missed).toHaveLength(3);
    for (const r of missed) expect(change.adviceNow(r.design, r).needsRadar).toBe(true);
  });
  it('after a flight that only missed the hour, the advice is another launch, not another satellite', () => {
    const seed = Array.from({ length: 40 }, (_, i) => i + 1).find((s) => change.onlyUnlucky(a.simulate(lean({ seed: s }))));
    expect(seed).toBeDefined();
    const got = change.adviceNow(lean({ seed: seed! }), a.simulate(lean({ seed: seed! })));
    expect(got.change).not.toBeNull();
    if (got.change!.kind === 'again') expect(got.odds!.won).toBeGreaterThan(12);
  });
  it('a code carries the leaning path', () => {
    expect(a.decodeMission(a.encodeMission(lean()))!.orbit).toEqual({ type: 'ISS51.6', altitudeKm: 510 });
  });
});

describe('challenges with limits', () => {
  it('every start fails, every solution completes, codes come back the same, words are there in both languages', () => {
    const more = ch.ALL_CHALLENGES.filter((c) => c.rule.kind === 'limits');
    expect(more).toHaveLength(4);
    for (const c of more) {
      const fly = (code: string): ReturnType<typeof a.simulate> => a.simulate({ ...a.decodeMission(code)!, rules: 2 });
      expect(fly(c.start).missionCode).toBe(c.start);
      expect(fly(c.solution).missionCode).toBe(c.solution);
      expect(ch.challengeMet(c, fly(c.start)), `${c.id} start`).toBe(false);
      expect(ch.challengeMet(c, fly(c.solution)), `${c.id} solution`).toBe(true);
      for (const x of [c.title, c.text]) { expect(x.en.length).toBeGreaterThan(3); expect(x.ar).toMatch(/[؀-ۿ]/); }
      expect(['angola', 'jeddah-flood']).toContain(ch.patchOf(c.id));
    }
  });
});

describe('free flight', () => {
  it('asks for nothing but the forecast it made itself', () => {
    for (const id of ['free-angola', 'free-jeddah']) {
      const d = v2({ ...a.defaultDesign(id), launchDate: '2016-03-01', rocketId: 'spacex-rideshare' });
      expect(d.scenarioId).toBe(id);
      const r = a.simulate({ ...d, ops: { standingOrder: 'ride-out' } });
      expect(r.score.requirements.map((q) => q.id)).toEqual(['lifetime']);
      expect(r.score.requirements[0]!.target).toBe(r.planVsTruth.planLifetimeDays);
      expect(r.eventReplay).toBeUndefined();
      expect(r.operations!.orders.every((o) => o.kind === 'routine')).toBe(true);
      expect(Number.isFinite(r.score.total)).toBe(true);
      const dr = dress.dressingOf(id);
      expect(dr.free).toBe(true);
      expect(dr.eventDate).toBeUndefined();
      expect(dr.targetImages.length).toBeGreaterThan(0);
      expect(dress.orderPicture(id, '2023-05-01')).not.toBeNull();
    }
    expect(a.SCENARIO_IDS).toEqual(['angola', 'jeddah-flood']);
  });
  it('opens after the first finished flight', () => {
    expect(mi.mayFlyFree()).toBe(false);
    mi.fixtureMission('debrief', 'angola');
    expect(mi.mayFlyFree()).toBe(true);
  });
});

describe('coming back', () => {
  it('races the best earlier flight of the same mission, never itself', () => {
    mi.fixtureMission('debrief', 'angola');
    expect(mi.bestBefore()).toBeNull();
    const first = mi.pastResult(mi.useGame.getState().past[0]!);
    mi.pickMission('angola');
    useMission.getState().setAltitude(450);
    mi.commitLaunch();
    mi.setPhase('orbit');
    const best = mi.bestBefore()!;
    expect(best.at(0)).toBe(first.timeline[0]!.altitudeKm);
    expect(best.at(100.5)).toBeCloseTo((first.timeline[100]!.altitudeKm + first.timeline[101]!.altitudeKm) / 2, 6);
    expect(best.at(best.days + 1)).toBeNull();
    mi.pickMission('jeddah-flood');
    expect(mi.bestBefore()).toBeNull();
  });
  it('the satellite stands whole on the bench once a mission or any flight has been flown', () => {
    mi.pickMission('angola');
    expect(mi.useGame.getState().built).toBe(false);
    mi.fixtureMission('debrief', 'angola');
    mi.pickMission('angola');
    expect(mi.useGame.getState().built).toBe(true);
    mi.pickMission('jeddah-flood', 'one-shot');
    expect(mi.useGame.getState().built).toBe(true);
    mi.pickMission('jeddah-flood');
    expect(mi.useGame.getState().built).toBe(false);
  });
});

describe('frames', () => {
  it('no build in a 1U or 3U passes the volume check, so the bench offers only the 6U; an old small one may stay or grow', () => {
    for (const ff of ['1U', '3U'] as const) {
      const least = Object.fromEntries(a.PART_SLOTS.map((s) => [s, [...a.partsFor(s)].sort((x, y) => x.units - y.units)[0]!.id])) as Design['parts'];
      expect(a.simulate({ ...a.defaultDesign('angola'), parts: least, formFactor: ff }).fit.find((f) => f.check === 'volume')!.pass).toBe(false);
      expect(corner.framesFor(ff)).toEqual([ff, '6U']);
    }
    expect(corner.framesFor('6U')).toEqual(['6U']);
  });
});
