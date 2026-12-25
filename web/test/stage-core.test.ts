// The frame: clock holds, director, text, crew table and votes. Logic only; how it looks is judged by eye.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';

// Rendering to a string reads zustand's first state; here it has to read the present one.
vi.mock('zustand', async (original) => {
  const z = await original<typeof import('zustand')>();
  const make = (init: never): unknown => {
    const api = z.createStore(init) as unknown as { getState: () => unknown; getInitialState: () => unknown };
    api.getInitialState = () => api.getState();
    return Object.assign((pick: never) => z.useStore(api as never, pick), api);
  };
  return { ...z, create: (init?: never) => (init ? make(init) : make) };
});

import { flightClock, resetClock, tickClock, useClock } from '../src/game/core/clock';
import { PerspectiveCamera, Vector3 } from 'three';
import { camera } from '../src/game/core/camera';
import { SCENE_IDS, type SceneModule } from '../src/game/core/contracts';
import { STATIONS, crew, stationOf, useCrew } from '../src/game/core/crew';
import { director, setLoader, travelPlan, useDirector } from '../src/game/core/director';
import { parseRoute } from '../src/game/core/route';
import { parseSettings } from '../src/game/core/settings';
import { DICT, DUPLICATE_KEYS, lookup } from '../src/game/core/text';
import { Handover, VotePanel, WhoseCall } from '../src/game/hud/crew';
import { ROLES, useMission } from '../src/store';

describe('flight clock', () => {
  beforeEach(() => resetClock(0));
  it('stands still while anybody holds it, and holds stack', () => {
    flightClock.play();
    const a = flightClock.holdFor('pause menu');
    const b = flightClock.holdFor('handover');
    tickClock(0.1);
    a(); a(); // releasing twice frees only its own hold
    tickClock(0.1);
    expect(useClock.getState().day).toBe(0);
    b();
    tickClock(0.1);
    expect(useClock.getState().day).toBeGreaterThan(0);
  });
  it('arrives exactly on the day it runs to, at any speed, and says so once', () => {
    for (const speed of [0.25, 1, 8]) {
      resetClock(10);
      const seen: number[] = [];
      const off = flightClock.onArrive((d) => { seen.push(d); flightClock.pause(); });
      flightClock.setSpeed(speed);
      flightClock.runTo(12.37);
      flightClock.play();
      for (let i = 0; i < 4000; i++) { tickClock(0.05); expect(useClock.getState().day).toBeLessThanOrEqual(12.37); }
      off();
      expect(seen).toEqual([12.37]);
    }
  });
  it('a long frame does not jump days', () => {
    flightClock.play();
    tickClock(30);
    expect(useClock.getState().day).toBeLessThan(1);
  });
});

describe('director', () => {
  const fake = (id: SceneModule['id'], space: SceneModule['space']): void => setLoader(id, async () => ({
    default: { id, space, mood: 'work', music: 'hall', next: [], preload: async () => undefined, World: () => null, Hud: () => null, arrival: { position: [0, 1, 2], target: [0, 1, 0] } } as unknown as SceneModule,
  }));
  it('a newer order replaces one that waits, and a scene that fails leaves us where we were', async () => {
    fake('briefing', 'site'); fake('orbit', 'space'); fake('planning', 'site');
    await director.go('briefing', 'cut');
    expect(useDirector.getState().scene).toBe('briefing');
    void director.go('orbit');
    await director.go('planning', 'cut');
    expect(useDirector.getState().scene).toBe('planning');
    expect(useDirector.getState().visits.orbit).toBeUndefined();
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    setLoader('archive', () => Promise.reject(new Error('gone')));
    await director.go('archive');
    expect(useDirector.getState()).toMatchObject({ scene: 'planning', failed: 'archive', veil: 0 });
    fake('archive', 'site'); // the next try may work
    await director.go('archive', 'cut');
    expect(useDirector.getState().scene).toBe('archive');
    quiet.mockRestore();
  });
  it('travel is shorter once seen and never long', () => {
    const a = { position: [0, 1, 0], target: [0, 1, -1] } as const;
    const b = { position: [8, 4.2, -11], target: [6, 4, -11] } as const;
    const first = travelPlan(a as never, b as never, 0);
    expect(first.seconds).toBeLessThanOrEqual(5);
    expect(first.via).toHaveLength(1);
    expect(travelPlan(a as never, b as never, 1).seconds).toBeLessThan(first.seconds);
  });
});

describe('camera', () => {
  it('takes a frame with negative time and lands exactly on the pose', async () => {
    const cam = new PerspectiveCamera();
    const from = { position: [1, 2, 3], target: [0, 0, 0], fov: 40 } as const;
    const to = { ...from, position: [4, 2, 0], target: [5, 1, 0] } as const;
    void camera.to(from as never, { seconds: 0 });
    const there = camera.to(to as never, { seconds: 1 });
    for (let i = 0; i < 31; i++) camera.step(i ? 0.05 : -0.02, i * 0.05, cam, 16 / 9, { left: 0, right: 0, top: 0, bottom: 0 });
    await there;
    expect(camera.position.toArray()).toEqual([4, 2, 0]);
    expect(camera.quaternion.toArray().every(Number.isFinite)).toBe(true);
  });
});

describe('links and settings', () => {
  it('opens scenes, the old build and what replaced its test pages', () => {
    for (const id of SCENE_IDS) expect(parseRoute(`#scene=${id}&mission=jeddah-flood&crew=1`)).toMatchObject({ kind: 'game', link: { scene: id, mission: 'jeddah-flood', crew: true } });
    for (const h of ['#classic', '#gallery', '#tokens']) expect(parseRoute(h)).toEqual({ kind: 'game', link: null }); // old addresses open the title
    for (const h of ['#hangar', '#spike3d', '#assets3d']) expect(parseRoute(h)).toMatchObject({ link: { scene: 'hangar' } });
    for (const h of ['', '#scene=nowhere', '#%%%', '#lang=ar']) expect(parseRoute(h)).toEqual({ kind: 'game', link: null });
  });
  it('broken settings fall back piece by piece', () => {
    expect(parseSettings('{oops').volumes.master).toBe(parseSettings(null).volumes.master);
    const s = parseSettings('{"language":"ar","textScale":9,"volumes":{"music":7,"world":"x"},"muted":"yes"}');
    expect(s).toMatchObject({ language: 'ar', textScale: 1, muted: parseSettings(null).muted });
    expect(s.volumes.music).toBe(1);
    expect(s.volumes.world).toBe(parseSettings(null).volumes.world);
  });
});

describe('text', () => {
  it('has every key in both languages, once', () => {
    expect(DUPLICATE_KEYS).toEqual([]);
    expect(Object.keys(DICT.en).filter((k) => !(k in DICT.ar))).toEqual([]);
    expect(Object.keys(DICT.ar).filter((k) => !(k in DICT.en))).toEqual([]);
  });
  it('the same values go into both languages and both depths', () => {
    const slots = (s: string): string => [...s.matchAll(/\{(\w+)/g)].map((m) => m[1]).sort().join();
    const off = Object.keys(DICT.en).filter((k) => slots(DICT.en[k]!) !== slots(DICT.ar[k]!));
    expect(off).toEqual([]);
  });
  it('Cadet wording replaces Engineer wording, and a missing key shows itself', () => {
    const k = Object.keys(DICT.en).find((x) => x.startsWith('cadet.') && DICT.en[x.slice(6)])!;
    expect(lookup('en', 'cadet', k.slice(6))).toBe(DICT.en[k]);
    expect(lookup('en', 'engineer', k.slice(6))).toBe(DICT.en[k.slice(6)]);
    expect(lookup('ar', 'cadet', 'no.such.key')).toBe('no.such.key');
  });
  it('counts words', () => {
    expect(lookup('en', 'engineer', 'box.days', { n: '1' })).toBe('1 day');
    expect(lookup('en', 'engineer', 'box.days', { n: '1,730' })).toBe('1,730 days');
    expect(lookup('ar', 'engineer', 'box.days', { n: 2 })).toBe('يومين');
    expect(lookup('ar', 'engineer', 'box.days', { n: 5 })).toBe('5 أيام');
    expect(lookup('ar', 'engineer', 'box.days', { n: '1,730' })).toBe('1,730 يومًا');
  });
});

describe('crew of four', () => {
  beforeEach(() => { useMission.setState({ teamMode: true, names: {} }); crew.reset(); });
  afterEach(() => useMission.setState({ teamMode: false, names: {} }));
  it('every station has work, and the longest matching name decides', () => {
    expect(new Set(Object.values(STATIONS))).toEqual(new Set(ROLES));
    expect(stationOf('part.camera')).toBe('science');
    expect(stationOf('part.camera.big')).toBe('science');
    expect(stationOf('part.battery')).toBe('power-spacecraft');
    expect(stationOf('strip.send')).toBe('orbit-comms');
  });
  it('hands the device over once, and not at all between two stations of one player', async () => {
    const why = { key: 'handover.build', params: {}, en: '' };
    let done = false;
    const p = crew.handTo('science', why).then(() => { done = true; });
    await Promise.resolve();
    expect(done).toBe(false);
    crew.confirmHandover();
    await p;
    expect(useCrew.getState()).toMatchObject({ holder: 'science', handovers: 1, handover: null });
    useMission.setState({ names: { science: 'Noor', 'orbit-comms': ' noor ' } });
    await crew.handTo('orbit-comms', why);
    expect(useCrew.getState()).toMatchObject({ holder: 'orbit-comms', handovers: 1 });
  });
  it('the majority decides, the Lead breaks a tie, and nobody voting decides nothing', async () => {
    const run = async (votes: Record<string, 'ride-out' | 'safe-mode'>): Promise<string> => {
      const p = crew.vote('s1');
      crew.closeVote();
      expect(useCrew.getState().vote).not.toBeNull();
      for (const [r, v] of Object.entries(votes)) crew.castVote(r as never, v);
      crew.closeVote();
      return (await p).policy;
    };
    expect(await run({ science: 'safe-mode', 'orbit-comms': 'safe-mode', 'systems-lead': 'ride-out' })).toBe('safe-mode');
    expect(await run({ science: 'safe-mode', 'orbit-comms': 'safe-mode', 'systems-lead': 'ride-out', 'power-spacecraft': 'ride-out' })).toBe('ride-out');
    expect(await run({ science: 'ride-out', 'orbit-comms': 'ride-out', 'systems-lead': 'safe-mode', 'power-spacecraft': 'safe-mode' })).toBe('safe-mode');
  });
  it('in solo nothing of it is on screen and nothing waits', async () => {
    const parts = (): string => [createElement(Handover), createElement(VotePanel), createElement(WhoseCall, { control: 'strip.send' })].map((e) => renderToStaticMarkup(e)).join('');
    expect(parts()).not.toBe('');
    useMission.setState({ teamMode: false });
    expect(parts()).toBe('');
    await crew.handTo('science', { key: 'x', params: {}, en: '' });
    const v = crew.vote('s1');
    crew.castVote('systems-lead', 'safe-mode');
    expect(await v).toEqual({ policy: 'safe-mode', votes: {} });
  });
});

describe('looking round', () => {
  const eyeAfter = (look: { yaw: number; pitch: number }): number => {
    const start = new Vector3(7.9, 4.42, -12.1);
    void camera.to({ position: [7.9, 4.42, -12.1], target: [40, 5.8, -10.9], fov: 17, look }, { seconds: 0 });
    camera.hover = { x: 1, y: 1 };
    const cam = new PerspectiveCamera();
    for (let i = 0; i < 120; i++) camera.step(1 / 60, i / 60, cam, 16 / 9, { left: 0, right: 0, top: 0, bottom: 0 });
    camera.hover = { x: 0, y: 0 };
    return cam.position.distanceTo(start);
  };
  it('stays at the window when the pointer moves, however far off the rocket stands', () => {
    expect(eyeAfter({ yaw: 0.02, pitch: 0.02 })).toBeLessThan(0.03);
  });
  it('still swings round a subject the player may look round', () => {
    expect(eyeAfter({ yaw: 0.6, pitch: 0.3 })).toBeGreaterThan(0.3);
  });
});
