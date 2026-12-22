/** v2: player operations in orbit (docs/GAME.md "Rules in orbit", docs/handoff/engine.md). */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { MissionDesign, OperationsPlan, OpsMoment, SimResult, StripAction } from '../src/contracts';
import { dayNum } from '../src/dates';
import { RESET_CHANCE, type Storm } from '../src/events';
import { simulate, type EngineData } from '../src/flight';
import { decodeMission, encodeMission } from '../src/mission-code';
import { momentsOf, nextMoment, stormResets, withOperations, withStandingOrder, withStormDecision, withStripDecision } from '../src/operations';
import { realEngineData } from './helpers/content';

const data = realEngineData();
const demo = (f: string): Record<string, MissionDesign> =>
  Object.fromEntries((JSON.parse(readFileSync(new URL(`../../content/demo/${f}`, import.meta.url), 'utf8')) as { missions: { id: string; design: MissionDesign }[] }).missions.map((m) => [m.id, m.design]));
const ANGOLA = demo('angola-demo.json');
const JEDDAH = demo('jeddah-demo.json');
const fix = ANGOLA['angola-fix']!;
const optical = JEDDAH['optical-fails']!;
const radar = JEDDAH['lean-radar-recovery']!;
const ALL: [string, MissionDesign][] = [...Object.entries(ANGOLA), ...Object.entries(JEDDAH)];
const ops = (o: Partial<OperationsPlan> = {}): OperationsPlan => ({ standingOrder: 'ride-out', ...o });
const fly = (d: MissionDesign, o: Partial<OperationsPlan> = {}, dat: EngineData = data): SimResult => simulate({ ...d, ops: ops(o) }, dat);
const O = (r: SimResult) => r.operations!;
const strips = (r: SimResult) => O(r).orders.flatMap((x) => x.strips);
const launchDay = (r: SimResult): number => dayNum(r.timeline[0]!.date);

/** Extra storms on chosen flight days, to set up a case the record does not hold. */
const withStorms = (extra: { id: string; day: number; kp?: number }[]): EngineData => ({
  ...data, storms: [...data.storms, ...extra.map((s): Storm => {
    const date = new Date(s.day * 86_400_000).toISOString().slice(0, 10);
    return { id: s.id, start: `${date}T03:00Z`, date, kpMax: s.kp ?? 8 };
  })],
});

/** Everything the player could have seen happen before a day, as text. */
function before(r: SimResult, day: number): string {
  const o = O(r);
  const past = <T extends { day: number | null }>(xs: T[]): T[] => xs.filter((x) => x.day !== null && x.day < day);
  return JSON.stringify([
    r.timeline.slice(0, day),
    past(o.passes), past(o.contacts), past(o.storms),
    o.orders.filter((x) => x.opensDay < day).map((x) => [x.id, x.opensDay, x.closedDay !== null && x.closedDay < day ? x.closedDay : null]),
    strips(r).filter((s) => s.day !== null && s.day < day).map((s) => [s.id, s.passId, s.day, s.status === 'missed', s.homeDay !== null && s.homeDay < day ? s.homeDay : null]),
  ]);
}

describe('operations are additive', () => {
  it('no plan, no operations; a plan never changes the flight, the air, the plan life or the gauges', () => {
    for (const [name, d] of ALL) {
      const a = simulate(d, data);
      expect(a.operations, name).toBeUndefined();
      expect('operations' in a, name).toBe(false);
      for (const p of [ops(), ops({ standingOrder: 'safe-mode', strips: { 'o1-s1': 'send' } })]) {
        const b = simulate({ ...d, ops: p }, data);
        const flight = (r: SimResult) => JSON.stringify([r.timeline.map((t) => [t.date, t.altitudeKm, t.densityKgM3, t.stormKp, t.forecast]), r.outcome, r.lifetimeDays, r.planVsTruth, r.gauges, r.fit, r.disposal, r.causes, r.eventReplay]);
        expect(flight(b), name).toBe(flight(a));
        const reqs = (r: SimResult) => r.score.requirements.filter((q) => q.id !== 'data-delivered');
        expect(reqs(b), name).toEqual(reqs(a));
      }
    }
  }, 30_000);
  it('is deterministic', () => {
    expect(JSON.stringify(fly(radar))).toBe(JSON.stringify(fly(radar)));
  });
  it('a forecast flight with a plan has orders and no storms', () => {
    const r = simulate({ ...fix, mode: 'plan', ops: ops() }, data);
    expect(O(r).storms).toEqual([]);
    expect(O(r).totals.stripsHome).toBeGreaterThan(0);
  });
});

describe('storms', () => {
  it('one storm decision never changes another storm\'s luck', () => {
    const r = fly(fix);
    const resets = Object.fromEntries(O(r).storms.map((s) => [s.id, s.reset]));
    for (const s of O(r).storms) {
      const q = simulate(withStormDecision(r.design, s.id, 'safe-mode'), data);
      for (const t of O(q).storms) expect(t.reset, `${s.id} -> ${t.id}`).toBe(t.id === s.id ? false : resets[t.id]);
    }
  }, 30_000);
  it('the draw depends on the seed and the storm id only', () => {
    const late = fly({ ...fix, launchDate: '2023-09-01', orbit: { type: 'SSO', altitudeKm: 480 } });
    const base = new Map(O(fly(fix)).storms.map((s) => [s.id, s.reset]));
    const shared = O(late).storms.filter((s) => base.has(s.id));
    expect(shared.length).toBeGreaterThan(5);
    for (const s of shared) expect(s.reset).toBe(base.get(s.id));
  });
  it('resets one storm in five', () => {
    let n = 0;
    for (let seed = 0; seed < 5000; seed++) if (stormResets(seed, 'storm-x')) n++;
    expect(n / 5000).toBeGreaterThan(RESET_CHANCE - 0.02);
    expect(n / 5000).toBeLessThan(RESET_CHANCE + 0.02);
  });
  it('two recorded storms on 8 Sep 2017 each keep their own decision', () => {
    const d: MissionDesign = { ...fix, rocketId: 'electron', launchDate: '2016-06-01', orbit: { type: 'SSO', altitudeKm: 500 } };
    const pair = O(fly(d)).storms.filter((s) => s.date === '2017-09-08');
    expect(pair).toHaveLength(2);
    const [a, b] = pair as [typeof pair[0], typeof pair[0]];
    const q = simulate(withStormDecision({ ...d, ops: ops() }, a.id, 'safe-mode'), data);
    const [a2, b2] = O(q).storms.filter((s) => s.date === '2017-09-08') as [typeof a, typeof b];
    expect([a2.policy, a2.decided, a2.reset]).toEqual(['safe-mode', true, false]);
    expect([b2.policy, b2.decided, b2.reset]).toEqual(['ride-out', false, b.reset]);
    const day = q.timeline.find((t) => t.date === '2017-09-08')!;
    expect(day.dataGeneratedMB).toBe(0); // one safe-mode storm that day is enough to switch the camera off
  });
  it('safe mode costs the day of imaging and keeps the memory; a reset wipes the strips on board', () => {
    const r0 = fly(fix);
    const s1 = strips(r0)[0]!;
    // Find ids that do and do not reset for this seed.
    const id = (want: boolean) => Array.from({ length: 99 }, (_, i) => `test-${i}`).find((x) => stormResets(fix.seed, x) === want)!;
    const day = launchDay(r0) + s1.day! + 1;
    const hit = withStorms([{ id: id(true), day }]);
    const lost = fly(fix, {}, hit);
    const m = O(lost).storms.find((s) => s.id === id(true))!;
    expect(m).toMatchObject({ stripsAtRisk: ['o1-s1'], stops: true, reset: true, stripsLost: ['o1-s1'] });
    expect(strips(lost)[0]).toMatchObject({ status: 'lost', lostToStormId: m.id });
    const safe = fly(fix, { storms: { [m.id]: 'safe-mode' } }, hit);
    expect(strips(safe)[0]).toMatchObject({ status: 'home', lostToStormId: null });
    expect(safe.timeline[m.day]!.dataGeneratedMB).toBe(0);
    const lucky = fly(fix, {}, withStorms([{ id: id(false), day }]));
    expect(strips(lucky)[0]!.status).toBe('home');
  });
  it('safe mode on the day of a due pass loses that picture, riding out takes it', () => {
    const r0 = fly(fix);
    const s1 = strips(r0)[0]!;
    const dat = withStorms([{ id: 'test-pass-day', day: launchDay(r0) + s1.day! }]);
    const ride = fly(fix, {}, dat);
    const m = O(ride).storms.find((s) => s.id === 'test-pass-day')!;
    expect(m).toMatchObject({ stops: true, passAtStake: s1.passId, stripsAtRisk: [] });
    expect(strips(ride)[0]!.status).not.toBe('missed');
    expect(strips(fly(fix, { standingOrder: 'safe-mode' }, dat))[0]).toMatchObject({ status: 'missed', passId: s1.passId });
  });
  it('a storm stops the clock exactly when something is at stake', () => {
    for (const [, d] of ALL) for (const s of O(fly(d)).storms) expect(s.stops).toBe(s.stripsAtRisk.length > 0 || s.passAtStake !== null);
  });
});

describe('orders and strips add up', () => {
  const plans: Partial<OperationsPlan>[] = [{}, { standingOrder: 'safe-mode' }, { strips: { 'o1-s1': 'send', 'o2-s2': 'send', 'o3-s1': 'send' } }];
  for (const [name, d] of ALL) it(name, () => {
    for (const p of plans) {
      const r = fly(d, p);
      const o = O(r);
      const all = strips(r);
      expect(o.orders).toHaveLength(d.scenarioId === 'angola' ? 6 : 9);
      expect(new Set([...all.map((s) => s.id), ...o.passes.map((x) => x.id), ...o.contacts.map((x) => x.id), ...o.storms.map((x) => x.id)]).size)
        .toBe(all.length + o.passes.length + o.contacts.length + o.storms.length);
      const pass = new Map(o.passes.map((x) => [x.id, x]));
      let last = -1;
      for (const s of all) {
        if (s.passId !== null) {
          const q = pass.get(s.passId)!;
          expect(q.day).toBe(s.day);
          expect(q.date).toBe(s.date);
          expect(r.timeline[s.day!]!.date).toBe(s.date);
          expect(s.day!).toBeGreaterThanOrEqual(last);
          last = s.day!;
          if (s.status !== 'missed') expect(q.usable).toBe(true);
        } else expect(s.status).toBe('not-reached');
        if (s.status === 'home') {
          const c = o.contacts.filter((x) => x.day === s.homeDay);
          expect(c.length).toBeGreaterThan(0);
          expect(s.homeDay!).toBeGreaterThanOrEqual(s.day!);
        } else expect(s.homeDay).toBeNull();
        expect(s.why.en.length).toBeGreaterThan(5);
      }
      for (const x of o.orders) {
        expect(x.stripsHome).toBe(x.strips.filter((s) => s.status === 'home').length);
        expect(x.stars).toBeLessThanOrEqual(3);
        expect(x.why!.en.length).toBeGreaterThan(5);
      }
      expect(o.totals.stripsHome).toBe(all.filter((s) => s.status === 'home').length);
      expect(o.totals.stripsLost).toBe(all.filter((s) => s.status === 'lost').length);
      expect(o.totals.stars).toBe(o.orders.reduce((n, x) => n + x.stars, 0));
      expect(o.totals.ordersFilled).toBe(o.orders.filter((x) => x.status === 'filled').length);
      expect(o.storms.flatMap((s) => s.stripsLost).sort()).toEqual(all.filter((s) => s.lostToStormId).map((s) => s.id).sort());
      // MB: every megabyte made is sent, lost or still on board.
      const sum = (k: 'dataGeneratedMB' | 'dataDownlinkedMB' | 'dataLostMB') => r.timeline.reduce((n, t) => n + t[k], 0);
      expect(Math.abs(sum('dataGeneratedMB') - sum('dataDownlinkedMB') - sum('dataLostMB') - r.timeline.at(-1)!.dataStoredMB)).toBeLessThan(r.timeline.length * 0.2);
    }
  });
  it('sending closes the order with the strips on board; the last strip sends by itself', () => {
    const r = fly(fix, { strips: { 'o1-s1': 'send' } });
    const [a, b, c] = O(r).orders[0]!.strips as [ReturnType<typeof strips>[0], ReturnType<typeof strips>[0], ReturnType<typeof strips>[0]];
    expect(a).toMatchObject({ action: 'send', decided: true, status: 'home' });
    expect([b.status, c.status]).toEqual(['not-reached', 'not-reached']);
    expect(O(r).orders[0]).toMatchObject({ status: 'part-filled', stars: 1, closedDay: a.day });
    const full = O(fly(fix)).orders[0]!;
    expect(full.strips[2]).toMatchObject({ action: 'send', decided: false });
  });
});

describe('decisions reach forward only', () => {
  it('nothing before the day of a decision ever changes, either mission', () => {
    for (const d of [fix, radar, optical]) {
      let r = fly(d);
      let m: OpsMoment | null = nextMoment(r, -1);
      let n = 0;
      while (m && m.kind !== 'end') {
        if (m.kind !== 'flood-look') {
          const design = m.kind === 'storm' ? withStormDecision(r.design, m.id, n % 2 ? 'ride-out' : 'safe-mode') : withStripDecision(r.design, m.id, n % 3 === 1 ? 'send' : 'hold');
          const q = simulate(design, data);
          expect(before(q, m.day), `${m.kind} ${m.id}`).toBe(before(r, m.day));
          r = q;
        }
        m = nextMoment(r, m);
        n++;
      }
      expect(m?.kind).toBe('end');
      expect(n).toBeGreaterThan(4);
      expect(O(r).commands.every((c) => c.status === 'accepted')).toBe(true);
    }
  }, 60_000);
  it('changing the standing order in flight leaves the storms already met as they were', () => {
    const r = fly(fix);
    const mid = O(r).storms[Math.floor(O(r).storms.length / 2)]!;
    const q = simulate(withStandingOrder(r.design, r, mid.day, 'safe-mode'), data);
    expect(before(q, mid.day).replaceAll('"decided":true', '"decided":false')).toBe(before(r, mid.day));
    for (const s of O(q).storms) expect(s.policy).toBe(s.day < mid.day ? 'ride-out' : 'safe-mode');
  });
  it('helpers do not touch the design they are given', () => {
    const d = withOperations(fix, 'safe-mode');
    const copy = JSON.stringify(d);
    withStormDecision(d, 'x', 'ride-out');
    withStripDecision(d, 'o1-s1', 'send');
    expect(JSON.stringify(d)).toBe(copy);
    expect(fix.ops).toBeUndefined();
    expect(withOperations({ ...fix, stormPolicy: 'safe-mode' }).ops!.standingOrder).toBe('safe-mode');
  });
  it('moments come in order, and one follows the other on the same day', () => {
    const r = fly(fix, {}, withStorms([{ id: 'same-a', day: launchDay(fly(fix)) + strips(fly(fix))[0]!.day! }, { id: 'same-b', day: launchDay(fly(fix)) + strips(fly(fix))[0]!.day! }]));
    const all = momentsOf(r);
    expect(all.map((m) => m.at!)).toEqual([...all.map((m) => m.at!)].sort((a, b) => a - b));
    const walked: string[] = [];
    for (let m = nextMoment(r, -1); m; m = nextMoment(r, m)) walked.push(m.id);
    expect(walked).toEqual(all.map((m) => m.id));
    const byNumber: string[] = [];
    for (let m = nextMoment(r, -1); m; m = nextMoment(r, m.at!)) byNumber.push(m.id);
    expect(byNumber).toEqual(walked);
    expect(walked).toEqual(expect.arrayContaining(['same-a', 'same-b', 'o1-s1']));
    expect(momentsOf(r, { everyStorm: true }).filter((m) => m.kind === 'storm')).toHaveLength(O(r).storms.length);
  });
});

describe('commands that cannot be done are answered, never thrown', () => {
  it('says accepted, missed or refused, and why', () => {
    const r = fly(fix, {
      storms: { nope: 'safe-mode', '2015-01-07T06:00:00-GST-001': 'safe-mode' },
      strips: { 'o1-s1': 'hold', 'o1-s3': 'hold', 'o9-s1': 'send', ['constructor']: 'send' as StripAction, 'o2-s1': 'explode' as StripAction },
    });
    const by = Object.fromEntries(O(r).commands.map((c) => [c.target, c.status]));
    expect(by).toEqual({ nope: 'refused', '2015-01-07T06:00:00-GST-001': 'missed', 'o1-s1': 'accepted', 'o1-s3': 'refused', 'o9-s1': 'refused', constructor: 'refused', 'o2-s1': 'refused' });
    expect(O(r).commands.every((c) => c.reason.en.length > 5 && c.reason.key.startsWith('ops.cmd.'))).toBe(true);
  });
  it('a decision for a strip that was never reached is "missed"', () => {
    const r = fly(ANGOLA['angola-fail']!, { strips: { 'o1-s1': 'send', 'o1-s2': 'send' } });
    expect(O(r).commands.map((c) => c.status)).toEqual(['accepted', 'missed']);
  });
  it('a malformed plan flies on the defaults', () => {
    const r = simulate({ ...fix, ops: {} as OperationsPlan }, data);
    expect(O(r).storms.every((s) => s.policy === 'ride-out')).toBe(true);
  });
});

describe('SP2 mission codes', () => {
  const plan = ops({ standingOrder: 'safe-mode', storms: { '2017-09-07T21:00:00-GST-001': 'ride-out', 'odd ~ id,=': 'safe-mode' }, strips: { 'o1-s1': 'send', 'o6-s2': 'hold', 'x~': 'send' } });
  it('carries the plan and leaves player names out', () => {
    const d = { ...radar, ops: plan };
    const code = encodeMission({ ...d, roles: { science: 'Rawan' } });
    expect(code.startsWith('SP2-')).toBe(true);
    expect(decodeMission(code)).toEqual(d);
    expect(encodeMission(d)).toBe(code);
    expect(encodeMission(decodeMission(code))).toBe(code);
    expect(decodeMission(encodeMission({ ...fix, stormPolicy: 'safe-mode', ops: ops() }))).toEqual({ ...fix, stormPolicy: 'safe-mode', ops: ops() });
  });
  it('the result carries the SP2 code and it flies the same mission', () => {
    const r = fly(radar, { strips: { 'o1-s1': 'send' }, storms: { [O(fly(radar)).storms[0]!.id]: 'safe-mode' } });
    expect(simulate(decodeMission(r.missionCode), data)).toEqual(r);
  });
  it('SP1 codes stay SP1, names and all', () => {
    const d = { ...fix, roles: { science: 'Dua', 'systems-lead': 'Iyad' } };
    expect(encodeMission(d).startsWith('SP1-')).toBe(true);
    expect(decodeMission(encodeMission(d))).toEqual(d);
  });
  it('a broken code throws a plain mission-code error, whatever is broken', () => {
    const code = encodeMission({ ...radar, ops: plan });
    const bad = ['SP2-', 'SP2', 'SP3-abc', code.slice(0, -3), code + 'A', code.replace('SP2', 'SP1'), 'SP2-' + encodeMission(radar).slice(4)];
    for (let i = 4; i < code.length; i += 3) bad.push(code.slice(0, i) + (code[i] === 'A' ? 'B' : 'A') + code.slice(i + 1));
    for (const b of bad) expect(() => decodeMission(b), b).toThrow(/^mission code: /);
  });
});

describe('who plays and how much is explained change nothing', () => {
  it('crew or solo: same result, names only in the echoed design', () => {
    const plan = ops({ storms: { [O(fly(radar)).storms[0]!.id]: 'safe-mode' }, strips: { 'o1-s2': 'send' } });
    const solo = simulate({ ...radar, ops: plan }, data);
    const crew = simulate({ ...radar, ops: plan, roles: { 'systems-lead': 'A', science: 'B', 'power-spacecraft': 'C', 'orbit-comms': 'D' } }, data);
    const { design: _a, ...a } = solo;
    const { design: b0, ...b } = crew;
    expect(JSON.stringify(b)).toBe(JSON.stringify(a)); // the code too: names stay on the device
    expect(b0.roles!.science).toBe('B');
  });
  it('Cadet or Engineer is not something the engine can see', () => {
    const as = (presentation: string) => { const { design: _d, ...r } = simulate({ ...fix, ops: ops(), presentation } as MissionDesign, data); return JSON.stringify(r); };
    expect(as('cadet')).toBe(as('engineer'));
  });
});

/** Play a flight the way the game does: stop, decide, recompute, go on. */
function play(d: MissionDesign, decide: (m: OpsMoment, r: SimResult) => 'safe-mode' | 'ride-out' | 'send' | 'hold'): { r: SimResult; stops: OpsMoment[] } {
  let r = simulate(withOperations(d), data);
  const stops: OpsMoment[] = [];
  for (let m = nextMoment(r, -1); m; m = nextMoment(r, m)) {
    stops.push(m);
    const a = decide(m, r);
    if (m.kind === 'storm') r = simulate(withStormDecision(r.design, m.id, a as 'safe-mode'), data);
    if (m.kind === 'strip') r = simulate(withStripDecision(r.design, m.id, a as 'send'), data);
  }
  return { r, stops };
}
const careful = (m: OpsMoment, r: SimResult) =>
  m.kind === 'strip' ? 'hold' as const : O(r).storms.find((s) => s.id === m.id)?.stripsAtRisk.length ? 'safe-mode' as const : 'ride-out' as const;
const flood = (r: SimResult) => O(r).orders.find((x) => x.kind === 'flood')!;

describe('both missions, launch to end', () => {
  it('Angola: plays through, orders pay out, and a satellite that falls early leaves orders unfilled', () => {
    const a = play(fix, careful);
    expect(a.stops.at(-1)!.kind).toBe('end');
    expect(O(a.r).totals.ordersFilled).toBeGreaterThanOrEqual(4);
    expect(O(a.r).orders.every((x) => x.kind === 'routine')).toBe(true);
    const low = play({ ...fix, orbit: { type: 'SSO', altitudeKm: 450 }, launchDate: '2024-01-01' }, careful);
    expect(low.r.lifetimeDays).toBeLessThan(900);
    expect(O(low.r).orders.at(-1)!).toMatchObject({ status: 'never', stars: 0 });
    expect(O(low.r).orders.at(-1)!.strips.every((s) => s.status === 'not-reached')).toBe(true);
  }, 30_000);
  it('Jeddah optical: the flood pass is the replay\'s, cloud blocks it, the flight goes on', () => {
    const { r, stops } = play(optical, careful);
    const f = flood(r);
    const looks = r.eventReplay!.looks;
    expect(f.strips.map((s) => s.date)).toEqual(looks.map((l) => l.date));
    expect(f.strips[0]).toMatchObject({ status: 'missed', why: { key: 'event.optical_cloud' } });
    expect(f).toMatchObject({ status: 'empty', stars: 0 });
    expect(stops.filter((m) => m.kind === 'flood-look')).toHaveLength(looks.length);
    expect(O(r).passes.some((p) => p.date > '2022-11-26')).toBe(true);
    expect(O(r).orders.map((x) => x.phase ?? x.kind)).toEqual([...Array(5).fill('before'), 'flood', ...Array(3).fill('after')]);
    for (const x of O(r).orders) if (x.phase) expect(x.opensDate < '2022-11-24').toBe(x.phase === 'before');
  }, 30_000);
  it('Jeddah radar: the look comes home', () => {
    const { r } = play(radar, careful);
    expect(flood(r).status).toBe('filled');
    expect(flood(r).strips.some((s) => s.status === 'home')).toBe(true);
    expect(flood(r).stars).toBeGreaterThan(0);
  }, 30_000);
  it('one schedule in the flood window, for every seed', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const r = fly({ ...radar, seed });
      const inWindow = O(r).passes.filter((p) => p.date >= '2022-11-24' && p.date <= '2022-11-26');
      expect(inWindow.every((p) => p.source === 'event')).toBe(true);
      expect(inWindow.map((p) => p.date)).toEqual(r.eventReplay!.looks.map((l) => l.date));
      expect(O(r).passes.filter((p) => p.source === 'event')).toEqual(inWindow);
      // The order and the score agree about whether we saw the flood.
      expect(flood(r).strips.some((s) => s.status !== 'missed' && s.status !== 'not-reached')).toBe(r.eventReplay!.firstUsefulLookDays !== null);
    }
  }, 30_000);
  it('Jeddah, launched after the flood or slipped past it: a clear answer and still work to do', () => {
    const seed = Array.from({ length: 200 }, (_, i) => i).find((s) => fly({ ...radar, launchDate: '2022-10-01', seed: s }).timeline[0]!.date > '2022-11-24')!;
    for (const d of [{ ...radar, launchDate: '2022-10-01', seed }, { ...radar, launchDate: '2023-03-01' }]) {
      const { r, stops } = play(d, careful);
      expect(flood(r)).toMatchObject({ status: 'never', strips: [], stars: 0, why: { key: 'ops.order.flood_late' } });
      expect(stops.some((m) => m.kind === 'flood-look')).toBe(false);
      expect(stops.at(-1)!.kind).toBe('end');
      expect(O(r).totals.stripsHome).toBeGreaterThan(0);
    }
  }, 30_000);
  it('Jeddah, fallen before the flood: a clear answer', () => {
    const { r } = play({ ...optical, orbit: { type: 'SSO', altitudeKm: 300 }, rocketId: 'electron' }, careful);
    expect(r.eventReplay!.reentryBeforeEvent).toBe(true);
    expect(flood(r)).toMatchObject({ status: 'never', strips: [], why: { key: 'ops.order.flood_fell' } });
  });
  it('odd launch days around the flood never throw', () => {
    for (const launchDate of ['2022-11-20', '2022-11-23', '2022-11-24', '2022-11-25', '2022-11-26', '2022-11-27', '2015-01-01', '2026-12-31'])
      for (const seed of [1, 2, 3]) for (const d of [radar, optical, fix]) {
        const r = fly({ ...d, launchDate, seed });
        expect(O(r).orders).toHaveLength(d === fix || flood(r).opensDay < 0 ? 6 : 9);
        expect(momentsOf(r).at(-1)!.kind).toBe('end');
      }
  }, 60_000);
});
