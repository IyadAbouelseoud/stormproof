// The mission: what may be known when, one launch one luck, and saves that survive reloads and damage.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { flightClock, useClock } from '../src/game/core/clock';
import {
  BROKEN_KEY, SAVE_KEY, commitLaunch, decideStorm, decideStrip, endFlight, hasFlown, lastDay, livedMonths, nextMoment, openCode, pickMission, promiseOf,
  readSave, resumeMission, setPhase, shareCode, startMission, useGame,
} from '../src/game/core/mission';
import { useGameSettings } from '../src/game/core/settings';
import { useMission } from '../src/store';
import { realEngine } from './helpers/engine';

let engine: Awaited<ReturnType<typeof realEngine>>;
const mem = (): Storage & { all: Map<string, string> } => {
  const all = new Map<string, string>();
  return { all, getItem: (k: string) => all.get(k) ?? null, setItem: (k: string, v: string) => { all.set(k, v); }, removeItem: (k: string) => { all.delete(k); } } as never;
};
let store = mem();
beforeAll(async () => { engine = await realEngine(); });
beforeEach(() => {
  store = mem();
  useGame.setState({ past: [], phase: null, resume: null, saveTrouble: null, picked: false });
  startMission({ storage: store });
});
/** Plays a flight, always answering the same way. */
function fly(storm: 'ride-out' | 'safe-mode', strip: 'hold' | 'send', until = Infinity): number {
  let n = 0;
  let m = nextMoment(-1);
  while (m.kind !== 'end' && m.day < until) {
    flightClock.seek(m.day);
    if (m.kind === 'storm') decideStorm(m.id, storm); else decideStrip(m.id, strip);
    n++;
    m = nextMoment(m);
    if (n > 200) throw new Error('the flight never ends');
  }
  return n;
}

describe.each(['angola', 'jeddah-flood'])('%s', (id) => {
  it('before the first flight nothing of the real Sun can be read', () => {
    pickMission(id);
    const p = promiseOf(useMission.getState().design);
    expect(p.requirements.map((r) => r.id)).not.toContain('event-look');
    for (const k of ['planVsTruth', 'causes', 'score', 'eventLooks', 'operations', 'storms']) expect(p).not.toHaveProperty(k);
    expect(hasFlown(id)).toBe(false);
    expect(livedMonths(useGame.getState().past).size).toBe(0);
    // and the forecast is a different flight from the real one
    const real = engine.simulate({ ...useMission.getState().design, mode: 'truth' });
    expect(real.lifetimeDays).not.toBe(p.lifetimeDays);
    expect(p.timeline).toEqual(engine.simulatePlan(useMission.getState().design).timeline);
    expect(p.timeline.some((d) => d.stormKp !== null)).toBe(false);
  });
  it('a flight saved in the middle comes back on the same day with the same result', () => {
    pickMission(id);
    commitLaunch();
    setPhase('orbit');
    expect(fly('ride-out', 'hold', 400)).toBeGreaterThan(0);
    flightClock.seek(400);
    setPhase('orbit');
    const before = useMission.getState().flight!.truth;
    const r = readSave(store.getItem(SAVE_KEY));
    expect(r.state).toBe('ok');
    useMission.setState({ flight: null });
    if (r.state === 'ok') resumeMission(r.saved);
    expect(useClock.getState().day).toBe(400);
    expect(JSON.stringify(useMission.getState().flight!.truth)).toBe(JSON.stringify(before));
    fly('safe-mode', 'send');
    flightClock.seek(lastDay());
    endFlight();
    endFlight(); // twice is once
    expect(useGame.getState().past).toHaveLength(1);
    expect(hasFlown(id)).toBe(true);
  });
  it('Cadet and Engineer fly the same numbers', () => {
    const run = (mode: 'cadet' | 'engineer'): string => {
      useGameSettings.getState().set({ presentation: mode });
      const d = engine.defaultDesign(id);
      return JSON.stringify([promiseOf(d), engine.simulate({ ...d, mode: 'truth' })]);
    };
    expect(run('cadet')).toBe(run('engineer'));
  });
});

describe('luck', () => {
  it('each launch draws its own, a shared code keeps the one it carries', () => {
    pickMission('angola');
    const seeds = new Set([0, 1, 2].map(() => commitLaunch().design.seed));
    expect(seeds.size).toBe(3);
    const code = shareCode(useMission.getState().flight!.design);
    const seed = useMission.getState().flight!.design.seed;
    expect(openCode(code)).toBe(true);
    expect(commitLaunch().design.seed).toBe(seed);
    expect(openCode('not a code')).toBe(false);
  });
});

describe('damaged saves', () => {
  const good = (): Record<string, unknown> => { pickMission('angola'); commitLaunch(); setPhase('orbit'); return JSON.parse(store.getItem(SAVE_KEY)!) as Record<string, unknown>; };
  it('text that cannot be read is kept beside a fresh start', () => {
    for (const raw of ['{', 'null', '[]', '{"schema":99}', '{"schema":1,"design":{}}']) {
      const s = mem();
      s.setItem(SAVE_KEY, raw);
      startMission({ storage: s });
      expect(useGame.getState().saveTrouble).toBe('broken');
      expect(s.getItem(BROKEN_KEY)).toBe(raw);
      expect(s.getItem(SAVE_KEY)).toBeNull();
    }
  });
  it('keeps the parts that still make sense', () => {
    const s = good();
    const r = readSave(JSON.stringify({ ...s, scene: 'orbit', flying: { design: { scenarioId: 'moon' }, phase: 'orbit', day: 3 }, past: [{ id: 'x', design: null }, 5], crew: 'four' }));
    expect(r.state === 'ok' && r.saved).toMatchObject({ scene: 'planning', flying: null, past: [], crew: { on: false, holder: 'systems-lead' } });
    const day = readSave(JSON.stringify({ ...s, flying: { ...(s.flying as object), day: 'soon' } }));
    expect(day.state === 'ok' && day.saved.flying?.day).toBe(0);
  });
  it('a full or blocked store does not stop the game', () => {
    startMission({ storage: { getItem: () => null, setItem: () => { throw new Error('full'); }, removeItem: () => undefined } });
    pickMission('angola');
    expect(useGame.getState().saveTrouble).toBe('blocked');
    expect(commitLaunch().truth.timeline.length).toBeGreaterThan(0);
  });
});
