// The flight as it is played: every flight in content/demo from the first day to the last, with the real engine.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { easeAt, flightClock, resetClock, tickClock, useClock } from '../src/game/core/clock';
import { crew, useCrew } from '../src/game/core/crew';
import { orderPicture } from '../src/game/core/dressing';
import { commitLaunch, lastDay, openCode, setPhase, startMission, useGame } from '../src/game/core/mission';
import { useGameSettings } from '../src/game/core/settings';
import { skyAt } from '../src/game/core/sky';
import { smallEvents, APART, QUIET } from '../src/game/scenes/orbit/events';
import {
  answerStorm, answerStrip, askCrew, carryOn, daysToEvent, fell, fly, homeSoFar, operations, startOps, stepOps, stormCost, stripNow, stripShown, take, useOps, waits,
} from '../src/game/scenes/orbit/ops';
import { sunUpTo } from '../src/game/scenes/orbit/sun';
import { viewFor } from '../src/game/scenes/orbit/views';
import { ROLES, majority, useMission, type Votes } from '../src/store';
import { realEngine } from './helpers/engine';

const read = (f: string): { missions: { id: string; code: string }[] } => JSON.parse(readFileSync(resolve(__dirname, `../../content/demo/${f}.json`), 'utf8'));
/** Not in the demo list: down after 114 days; fallen before the flood; launched after it. */
const EDGES = [
  { id: 'short', code: 'SP1-YW5nb2xhfmNhbWVyYS1zdGFuZGFyZH5wYW5lbHMtbGFyZ2V-YmF0dGVyeS1tZWRpdW1-cmFkaW8tZmFzdH5jb21wdXRlci1zdGFuZGFyZH5wb2ludGluZy1wcmVjaXNlfmZ1ZWwtc21hbGx-NlV-U34zNTB-ZWxlY3Ryb25-MjAyMy0wNS0xNX50fjIwMjMwNDE1fn4' },
  { id: 'fell-early', code: 'SP1-amVkZGFoLWZsb29kfmNhbWVyYS1idWRnZXR-cGFuZWxzLWxhcmdlfmJhdHRlcnktbWVkaXVtfnJhZGlvLWZhc3R-Y29tcHV0ZXItc3RhbmRhcmR-cG9pbnRpbmctcHJlY2lzZX5mdWVsLXNtYWxsfjZVflN-MzUwfmVsZWN0cm9ufjIwMjEtMTEtMTV-dH4xfn4' },
  { id: 'too-late', code: 'SP1-amVkZGFoLWZsb29kfmNhbWVyYS1idWRnZXR-cGFuZWxzLWxhcmdlfmJhdHRlcnktbWVkaXVtfnJhZGlvLWZhc3R-Y29tcHV0ZXItc3RhbmRhcmR-cG9pbnRpbmctcHJlY2lzZX5mdWVsLXNtYWxsfjZVflN-NTAwfmVsZWN0cm9ufjIwMjMtMDMtMTV-dH4xfn4' },
];
const FLIGHTS = [...read('angola-demo').missions, ...read('jeddah-demo').missions, ...EDGES];
const mem = (): Storage => {
  const all = new Map<string, string>();
  return { getItem: (k: string) => all.get(k) ?? null, setItem: (k: string, v: string) => { all.set(k, v); }, removeItem: (k: string) => { all.delete(k); } } as never;
};
beforeAll(async () => { await realEngine(); });
beforeEach(() => {
  useGame.setState({ past: [], phase: null, resume: null, saveTrouble: null, picked: false });
  startMission({ storage: mem() });
  useMission.setState({ teamMode: false });
  useGameSettings.setState({ takeYourTime: false });
  crew.reset();
});
function launch(code: string): () => void {
  expect(openCode(code)).toBeTruthy();
  commitLaunch();
  setPhase('orbit');
  resetClock(0);
  return startOps();
}
interface Log { seconds: number; flying: number; longest: number; stops: string[]; spoken: number }
/** Plays a flight at 20 frames a second and looks at every frame. `think`: seconds a player takes over a card. */
async function play(storm: 'ride-out' | 'safe-mode', strip: 'hold' | 'send', think = 5, look: () => void = () => {}): Promise<Log> {
  const log: Log = { seconds: 0, flying: 0, longest: 0, stops: [], spoken: 0 };
  let quiet = 0, card = 0;
  fly();
  for (let i = 0; i < 60 * 20 * 30; i++) {
    const s = useOps.getState();
    if (s.mode === 'over') return log;
    tickClock(1 / 20);
    stepOps(1 / 20);
    look();
    log.seconds += 1 / 20;
    if (s.mode === 'flying') { log.flying += 1 / 20; quiet += 1 / 20; log.longest = Math.max(log.longest, quiet); } else quiet = 0;
    if (s.beat === 'framing') take();
    if (s.beat === 'ask' || s.beat === 'told' || s.beat === 'rain') {
      card += 1 / 20;
      if (card < think) continue;
      card = 0;
      log.stops.push(`${s.stop!.kind}@${s.stop!.day}`);
      if (s.beat === 'ask' && s.stop!.kind === 'strip') answerStrip(strip);
      else if (s.beat === 'ask') await answerStorm(storm);
      else carryOn();
    }
  }
  throw new Error('the flight never ends');
}

// Whole flights take seconds each: one here, all of them with ALL_FLIGHTS=1.
const PLAYED = process.env.ALL_FLIGHTS ? FLIGHTS : FLIGHTS.filter((f) => f.id === 'angola-fail');

describe.each(PLAYED)('flight $id, played', ({ id, code }) => {
  it('lasts five to eight minutes, has no empty minute, and shows nothing before it is known or decided', async () => {
    const off = launch(code);
    let n = 0;
    const log = await play('ride-out', 'hold', 4, () => {
      if (n++ % 8) return;
      const st = useOps.getState();
      const day = Math.floor(useClock.getState().day);
      const o = operations()!;
      const before = st.beat !== null && st.beat !== 'told' && st.stop!.kind !== 'strip';
      for (const x of o.orders) for (const s of x.strips) {
        const now = stripShown(s, day, o, st);
        if (now !== 'due' && now !== 'never') expect(s.day!).toBeLessThanOrEqual(day);
        if (st.stop?.id === s.id && (st.beat === 'coming' || st.beat === 'framing')) expect(now).toBe('due');
        // While a storm or the flood is being asked about, nothing it did can be read off a strip.
        if (before && (s.lostToStormId === st.stop!.id || s.day === st.stop!.day)) expect(['due', 'on-board']).toContain(now);
      }
      const pic = sunUpTo(o.storms[0] ? useMission.getState().flight!.truth.timeline[day]!.date : '')[0];
      if (pic) expect(pic.date <= useMission.getState().flight!.truth.timeline[day]!.date).toBe(true);
    });
    off();
    process.stderr.write(`${id}: ${lastDay()} days, ${(log.seconds / 60).toFixed(1)} min, ${log.stops.length} stops, longest stretch without one ${log.longest.toFixed(0)} s\n`);
    if (lastDay() > 700) expect(log.seconds / 60).toBeGreaterThan(3.5); // a flight that fell early is over early
    // Between decisions something is said or shown every few seconds (next test). Without a decision: at most this, in the flight launched after the flood.
    expect(log.longest).toBeLessThan(130);
    expect(log.seconds / 60).toBeLessThan(8.5);
    expect(Math.floor(useClock.getState().day)).toBe(lastDay());
  });
  it.runIf(process.env.ALL_FLIGHTS)('gives the bill the engine wrote', async () => {
    const off = launch(code);
    await play('safe-mode', 'hold', 0.2);
    const o = operations()!;
    const routine = o.orders.filter((x) => x.kind === 'routine');
    expect(routine.reduce((n, x) => n + stormCost(o, x, lastDay()).missed, 0)).toBe(routine.flatMap((x) => x.strips).filter((s) => s.status === 'missed').length);
    expect(homeSoFar(o, lastDay())).toBe(o.orders.reduce((n, x) => n + x.stripsHome, 0));
    for (const x of o.orders) for (const s of x.strips) if (s.homeDay !== null && s.homeDay <= lastDay()) expect(stripNow(s, lastDay(), o, null)).toBe('home');
    off();
  });
});
describe.each(process.env.ALL_FLIGHTS ? FLIGHTS : FLIGHTS.filter((f) => /fix$|lean/.test(f.id)))('flight $id', ({ code }) => {
  it('says only numbers the engine has for that day, and is never quiet for long', () => {
    const off = launch(code);
    const f = useMission.getState().flight!;
    const list = smallEvents(f, lastDay());
    const stops = [...operations()!.storms.map((s) => s.day), ...operations()!.orders.flatMap((x) => x.strips.map((s) => s.day))].filter((d): d is number => d !== null);
    for (const e of list) {
      const s = skyAt(f, e.day);
      const gap = s.ghostAltitudeKm === null ? 0 : s.ghostAltitudeKm - s.altitudeKm;
      if (e.key === 'ev.gap') expect(e.params.x).toBe(Math.round(gap));
      if (e.key === 'ev.gap_over') expect(e.params.x).toBe(Math.round(-gap));
      if (e.key === 'ev.height') { expect(s.altitudeKm).toBeLessThan(e.params.x as number); expect(skyAt(f, e.day - 1).altitudeKm).toBeGreaterThanOrEqual(e.params.x as number); }
      if (e.key === 'ev.sun' || e.key === 'ev.sun_high') expect(e.params.x).toBe(Math.round(s.f107!));
      if (e.key === 'ev.promise') expect(e.day).toBe(f.plan.lifetimeDays);
      if (e.key === 'ev.order') expect(operations()!.orders.find((x) => x.n === e.params.n)!.opensDay).toBe(e.day);
    }
    const all = [0, ...list.map((e) => e.day), ...stops, lastDay()].filter((d) => d <= lastDay()).sort((a, b) => a - b);
    const longest = Math.max(...all.slice(1).map((d, i) => d - all[i]!));
    expect(longest).toBeLessThanOrEqual(QUIET + APART);
    off();
  });
});

describe('a strip', () => {
  it('is the same strip however it was taken', async () => {
    const runs: string[] = [];
    for (const wait of [0, 100, 400]) {
      const off = launch(FLIGHTS[0]!.code);
      fly();
      let framed = 0;
      for (let i = 0; i < 20 * 200 && runs.length < 9; i++) {
        tickClock(1 / 20); stepOps(1 / 20);
        const s = useOps.getState();
        if (s.beat === 'framing' && framed++ >= wait) take();
        if (s.beat === 'ask' && s.stop!.kind === 'strip') { answerStrip('hold'); break; }
      }
      expect(useOps.getState().framed).toBeNull();
      runs.push(JSON.stringify(operations()));
      off();
    }
    expect(new Set(runs).size).toBe(1);
  });
  it('takes itself in solo, and waits for a crew or a player who wants time', () => {
    for (const [team, time] of [[false, false], [true, false], [false, true]] as const) {
      const off = launch(FLIGHTS[0]!.code);
      useMission.setState({ teamMode: team });
      useGameSettings.setState({ takeYourTime: time });
      fly();
      for (let i = 0; i < 20 * 60; i++) { tickClock(1 / 20); stepOps(1 / 20); }
      expect(useOps.getState().beat).toBe(team || time ? 'framing' : 'ask');
      expect(waits()).toBe(team || time);
      off();
    }
  });
});

describe('the vote', () => {
  const picks = ['ride-out', 'safe-mode', undefined] as const;
  const every: Votes[] = [];
  for (const a of picks) for (const b of picks) for (const c of picks) for (const d of picks) every.push(Object.fromEntries(ROLES.map((r, i) => [r, [a, b, c, d][i]]).filter(([, v]) => v)) as Votes);

  it('has 81 combinations, each decided as the rule says', () => {
    expect(every).toHaveLength(81);
    for (const v of every) {
      const safe = Object.values(v).filter((x) => x === 'safe-mode').length;
      const ride = Object.values(v).filter((x) => x === 'ride-out').length;
      expect(majority(v)).toBe(safe > ride ? 'safe-mode' : ride > safe ? 'ride-out' : v['systems-lead'] ?? 'ride-out');
    }
  });
  it('carries every combination from the table into the engine, open and by name', async () => {
    const code = FLIGHTS[0]!.code;
    const off = launch(code);
    useMission.setState({ teamMode: true });
    fly();
    for (let i = 0; i < 20 * 400; i++) {
      tickClock(1 / 20); stepOps(1 / 20);
      const s = useOps.getState();
      if (s.beat === 'framing') take();
      if (s.beat === 'ask' && s.stop!.kind === 'strip') answerStrip('hold');
      if (s.beat === 'ask' && s.stop!.kind === 'storm') break;
    }
    const at = useOps.getState();
    expect(at.stop?.kind).toBe('storm');
    const flight = useMission.getState().flight!;
    // The engine runs again for each: nine of them here, all 81 with ALL_FLIGHTS=1.
    for (const votes of every.filter((_, i) => process.env.ALL_FLIGHTS || i % 9 === 4)) {
      useMission.setState({ flight });
      useGame.setState({ votes: {} });
      useOps.setState({ ...at });
      askCrew(at.stop!.id);
      for (const r of ROLES) if (votes[r]) crew.castVote(r, votes[r]!);
      crew.closeVote();
      if (!Object.keys(votes).length) { expect(useCrew.getState().vote).not.toBeNull(); useCrew.setState({ vote: null }); continue; }
      await Promise.resolve(); await Promise.resolve();
      expect(useOps.getState().mode).toBe('answer');
      expect(operations()!.storms.find((s) => s.id === at.stop!.id)!.policy).toBe(majority(votes));
      expect(useGame.getState().votes[at.stop!.id]).toEqual(votes);
    }
    off();
  });
});

describe('the ground in the frame', () => {
  it('is a dated NASA picture from before the day, of the one place she looks at', () => {
    for (const [id, days] of [['angola', ['2023-05-17', '2023-11-23', '2024-06-14', '2025-07-01']], ['jeddah-flood', ['2021-11-04', '2022-11-24', '2024-05-10']]] as const) {
      const seen = days.map((d) => orderPicture(id, d)!);
      seen.forEach((p, i) => { expect(p.date <= days[i]!).toBe(true); expect(p.bbox).toEqual(seen[0]!.bbox); });
      if (id === 'angola') expect(new Set(seen.map((p) => p.src)).size).toBeGreaterThan(1);
    }
  });
});

describe('time', () => {
  it('eases past a soft day and picks up again after a stop', () => {
    resetClock(0);
    flightClock.soften([50]);
    expect(easeAt(50, 6)).toBeCloseTo(0.28, 1);
    expect(easeAt(10, 6)).toBe(1);
    flightClock.runTo(1000);
    flightClock.play();
    tickClock(1 / 60);
    const first = useClock.getState().day;
    for (let i = 0; i < 120; i++) tickClock(1 / 60);
    const before = useClock.getState().day;
    tickClock(1 / 60);
    expect(useClock.getState().day - before).toBeGreaterThan(first * 4);
    resetClock();
  });
  it('counts down to the flood from the calendar alone', () => {
    const off = launch(FLIGHTS.find((f) => f.id === 'optical-fails')!.code);
    expect(daysToEvent(0)).toBe(388);
    expect(daysToEvent(387)).toBe(1);
    expect(daysToEvent(388)).toBeNull();
    off();
  });
  it('the game looks where it matters and gives the player their view back', () => {
    const v = { chosen: 'outside', game: 'near' } as const;
    expect(viewFor('flying', null, 'strip', v)).toBe('outside');
    expect(viewFor('stopped', 'framing', 'strip', v)).toBe('down');
    expect(viewFor('stopped', 'ask', 'storm', v)).toBe('near');
    expect(viewFor('ending', null, 'end', v)).toBe('near');
    expect(fell).toBeTypeOf('function');
  });
});
vi.setConfig({ testTimeout: 60_000 });
