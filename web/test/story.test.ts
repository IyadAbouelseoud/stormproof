// The debrief's one change and the crew's awards: both make claims to the player, so both are held to the engine.
import { beforeAll, describe, expect, it } from 'vitest';
import type { MissionDesign, SimResult } from '../src/engineAdapter';
import { adviceNow, blindOverEvent } from '../src/game/scenes/debrief/change';
import { awards, calls } from '../src/game/scenes/debrief/crewtalk';
import { SEATS, people } from '../src/game/core/crew';
import { memories } from '../src/game/hud/memory';
import { realEngine } from './helpers/engine';

let e: Awaited<ReturnType<typeof realEngine>>;
beforeAll(async () => { e = await realEngine(); });
const flown = (id: string, km?: number, more: Partial<MissionDesign> = {}): SimResult => {
  const d = e.defaultDesign(id);
  return e.simulate({ ...d, ...more, mode: 'truth', orbit: { ...d.orbit, altitudeKm: km ?? d.orbit.altitudeKm }, ops: { standingOrder: 'ride-out', storms: {}, strips: {} } });
};

describe('one change', () => {
  it('sends a satellite that fell early to a higher orbit that lasts longer and does more jobs', () => {
    const r = flown('angola', 400);
    expect(r.outcome.kind).toBe('reentered');
    const c = adviceNow(r.design, r).change!;
    expect(c.kind).toBe('alt_up');
    expect(c.jobs).toBeGreaterThan(0);
    expect(c.days).toBeGreaterThan(300);
  });
  it('only offers what can fly, and what it says it gains', () => {
    for (const [id, km] of [['angola', 500], ['angola', 400], ['jeddah-flood', 500], ['jeddah-flood', 400]] as const) {
      const r = flown(id, km);
      const { change } = adviceNow(r.design, r);
      if (!change) continue;
      const again = e.simulate(change.design);
      expect(again.fit.every((f) => f.pass)).toBe(true);
      expect(again.score.total - r.score.total).toBe(change.gain);
      expect(change.gain).toBeGreaterThan(0);
    }
  });
  it('knows when the flood was hidden by cloud', () => {
    const r = flown('jeddah-flood', 500, { parts: { ...e.defaultDesign('jeddah-flood').parts, pointing: 'pointing-precise' } });
    expect(blindOverEvent(r)).toBe(true);
    const a = adviceNow(r.design, r);
    expect(a.needsRadar || a.change?.kind === 'camera').toBe(true);
  });
});

describe('who called what', () => {
  it('gives "told you so" only to somebody who was right and outvoted', () => {
    const r = flown('angola');
    const s = r.operations!.storms.filter((x) => x.stops);
    expect(s.length).toBeGreaterThan(2);
    const votes = Object.fromEntries(s.map((x) => [x.id, { 'systems-lead': 'ride-out', science: 'ride-out', 'power-spacecraft': x.reset ? 'safe-mode' : 'ride-out', 'orbit-comms': 'safe-mode' } as const]));
    const list = calls(r, votes);
    expect(list.map((c) => c.right)).toEqual(s.map((x) => (x.reset ? 'safe-mode' : 'ride-out')));
    const a = awards(list);
    expect(a).toHaveLength(4);
    const power = a.find((x) => x.role === 'power-spacecraft')!;
    expect(power.right).toBe(power.of);
    const told = a.filter((x) => x.award === 'told_you');
    expect(told.length).toBe(s.some((x) => x.reset) ? 1 : 0);
    for (const x of told) expect(list.some((c) => (c.votes as Record<string, string>)[x.role] === c.right && c.did !== c.right)).toBe(true);
    expect(new Set(a.map((x) => x.award)).size).toBeGreaterThan(2);
  });
  it('says nothing about people who never voted', () => { expect(awards([])).toEqual([]); });
});

describe('seats', () => {
  it('gives every station to exactly one person, whatever the size of the crew', () => {
    for (const n of [2, 3, 4] as const) {
      expect(SEATS[n].flat().sort()).toEqual([...SEATS[4].flat()].sort());
      const names = Object.fromEntries(SEATS[n].flatMap((roles, i) => roles.map((r) => [r, `P${i}`])));
      expect(people(names)).toHaveLength(n);
    }
  });
  it('reads the same name twice as one person, and no name as somebody of their own', () => {
    expect(people({ 'systems-lead': 'Sara', 'orbit-comms': ' sara ' })).toHaveLength(3);
    expect(people({})).toHaveLength(4);
  });
});

describe('what the crew remembers', () => {
  const fell = (days: number) => ({ days, fell: true });
  it('has nothing to say on a first flight, or about days this flight never reaches', () => {
    expect(memories([], 900)).toEqual([]);
    expect(memories([fell(800)], 700)).toEqual([]);
  });
  it('knows the day it fell last time and the day it goes further than ever', () => {
    expect(memories([fell(812)], 1400).map((m) => [m.key, m.day])).toEqual([['mem.further', 813]]);
    expect(memories([fell(900), fell(400)], 1400).map((m) => [m.key, m.day])).toEqual([['mem.last', 400], ['mem.record', 901]]);
  });
  it('claims no record over a flight that never fell', () => {
    expect(memories([{ days: 1200, fell: false }], 1400)).toEqual([]);
  });
});
