// The scene director: which scene is on, how we travel, what loads next, and the browser's back button.
import type { Vector3Tuple } from 'three';
import { create } from 'zustand';
import { camera } from './camera';
import type { CameraPose, Director, LightMood, SceneId, SceneModule, SitePlace, SpaceId, Travel } from './contracts';
import { pictured, room } from './drawn';
import { usePhoto } from './photo';
import { reducedMotion } from './settings';

type Loader = () => Promise<{ default: SceneModule }>;
const LOADERS: Record<SceneId, Loader> = {
  title: () => import('../scenes/title'),
  briefing: () => import('../scenes/briefing'),
  hangar: () => import('../scenes/hangar'),
  planning: () => import('../scenes/planning'),
  launch: () => import('../scenes/launch'),
  orbit: () => import('../scenes/orbit'),
  debrief: () => import('../scenes/debrief'),
  archive: () => import('../scenes/archive'),
};
/** Tests swap in their own scenes. */
export function setLoader(id: SceneId, l: Loader): void {
  LOADERS[id] = l;
  delete loaded[id];
}

export interface DirectorState {
  scene: SceneId | null;
  /** Still on screen while the camera leaves it. */
  leaving: SceneId | null;
  travelling: boolean;
  /** 0..1, the black in front of a cut between spaces. */
  veil: number;
  mods: Partial<Record<SceneId, SceneModule>>;
  /** A scene may change the light or go to space without changing scene (the launch does both). */
  mood: LightMood;
  space: SpaceId;
  visits: Partial<Record<SceneId, number>>;
  failed: SceneId | null;
  /** On the way to a scene whose files are still coming in. */
  waiting: boolean;
  /** The first scene's words are up and its room is still coming in. */
  coming: boolean;
}
export const useDirector = create<DirectorState>(() => ({
  scene: null, leaving: null, travelling: false, veil: 1, mods: {}, mood: 'dark', space: 'site', visits: {}, failed: null, waiting: false, coming: false,
}));

/** The code of the rooms a scene looks into: without it the first picture would have a hole. */
const ROOMS: Record<SitePlace, () => Promise<unknown>> = {
  hall: () => import('../places/Hall'),
  control: () => import('../places/ControlRoom'),
  pad: () => import('../places/PadExterior'),
};
const loaded: Partial<Record<SceneId, Promise<SceneModule>>> = {};
/** Code and first-frame assets of a scene. Safe to call early and often. A failure can be tried again. */
export function preload(id: SceneId): Promise<SceneModule> {
  loaded[id] ??= LOADERS[id]()
    .then(async (m) => {
      const files = Promise.all([m.default.preload(), ...(m.default.space === 'site' ? m.default.places ?? ['hall'] : []).map((p) => ROOMS[p]().catch(() => undefined))]);
      if (m.default.early && useDirector.getState().scene === null) {
        room.coming = true;
        useDirector.setState({ coming: true });
        const done = (): void => { room.coming = false; useDirector.setState({ coming: false }); };
        files.then(done, () => { done(); delete loaded[id]; useDirector.setState({ failed: id }); });
      } else await files;
      useDirector.setState((s) => ({ mods: { ...s.mods, [id]: m.default } }));
      return m.default;
    })
    .catch((e: unknown) => {
      delete loaded[id];
      throw e;
    });
  return loaded[id]!;
}

const wait = (ms: number): Promise<void> => new Promise((r) => { setTimeout(r, ms); });
const frames = async (n: number): Promise<void> => {
  if (typeof requestAnimationFrame === 'undefined') return;
  // A hidden tab gives no frames: do not wait for them for ever.
  for (let i = 0; i < n; i++) await Promise.race([new Promise((r) => { requestAnimationFrame(r); }), wait(120)]);
};
const FADE_MS = 320;

/** Doorways and windows the camera passes on its way between rooms. */
type Room = 'hall' | 'control' | 'pad';
const roomOf = (p: CameraPose): Room => (p.position[0] > 12 ? 'pad' : p.position[2] < -8 ? 'control' : 'hall');
const VIA: Record<string, Vector3Tuple[]> = {
  'hall-control': [[5.6, 4.5, -4.5]],
  'control-hall': [[5.6, 4.5, -4.5]],
  'control-pad': [[14, 5, -10]],
  'pad-control': [[14, 5, -10]],
  'hall-pad': [[11, 2.2, 0], [20, 3, 0]],
  'pad-hall': [[20, 3, 0], [11, 2.2, 0]],
};
export function travelPlan(from: CameraPose, to: CameraPose, visits: number): { seconds: number; via: Vector3Tuple[] } {
  const d = Math.hypot(...from.position.map((x, i) => x - to.position[i]!));
  const full = Math.min(5, 1.4 + Math.sqrt(d) * 0.55);
  // Travel shortens once seen (docs/GAME.md, "The loop").
  return { seconds: visits > 0 ? full * 0.6 : full, via: VIA[`${roomOf(from)}-${roomOf(to)}`] ?? [] };
}

type BackRule = (from: SceneId, to: SceneId) => boolean;
let mayGoBack: BackRule = () => true;
let onBackRefused: () => void = () => undefined;
/** The mission decides which steps can be undone (not a launch). */
export function setBackRule(rule: BackRule, refused: () => void): void {
  mayGoBack = rule;
  onBackRefused = refused;
}

/** The title needs no engine. Every other scene waits here until the numbers are in. */
let gate: () => Promise<boolean> = () => Promise.resolve(true);
export const setGate = (p: () => Promise<boolean>): void => { gate = p; };

/** True once the engine's numbers are in; asks for them if nobody has. */
export const numbersIn = (): Promise<boolean> => gate();
/** The title fetches for the next scenes only once its own picture is complete. */
let resting: Promise<void> = Promise.resolve();
export const setResting = (p: Promise<void>): void => { resting = p; };

let queue: Promise<void> = Promise.resolve();
let wanted: SceneId | null = null;
const listeners = new Set<(id: SceneId) => void>();
export const onScene = (fn: (id: SceneId) => void): (() => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

async function travel(to: SceneId, how: Travel | undefined, history: 'push' | 'replace' | 'none'): Promise<void> {
  if (wanted !== to) return; // a newer order replaced this one while it waited
  const before = useDirector.getState();
  if (before.scene === to) return;
  if (to !== 'title' && !(await gate())) return; // no numbers: the page says so itself
  if (wanted !== to) return;
  let mod: SceneModule;
  const slow = setTimeout(() => useDirector.setState({ waiting: before.scene !== null }), 250);
  try {
    mod = await preload(to);
  } catch (e) {
    console.error(`[director] ${to} did not load`, e);
    useDirector.setState({ failed: to, veil: 0 });
    return;
  } finally {
    clearTimeout(slow);
    useDirector.setState({ waiting: false });
  }
  usePhoto.setState({ on: false }); // the camera has to be free to travel
  const from = before.scene;
  const first = from === null;
  const sameSpace = !first && before.space === mod.space;
  let mode: Travel = how ?? (sameSpace ? 'move' : 'fade');
  if (mode === 'move' && !sameSpace) mode = 'fade';
  if (reducedMotion() && mode === 'move') mode = 'cut';
  const arrive = { mood: mod.mood, space: mod.space, failed: null } as const;
  const visits = before.visits[to] ?? 0;

  if (first || mode === 'fade') {
    useDirector.setState({ travelling: true, veil: 1 });
    if (!first) await wait(FADE_MS);
    useDirector.setState({ scene: to, leaving: null, ...arrive });
    void camera.to(mod.arrival, { seconds: 0 });
    if (first) await frames(3); else await pictured();
    useDirector.setState({ veil: 0 });
    await wait(first ? 60 : FADE_MS);
  } else if (mode === 'cut') {
    useDirector.setState({ scene: to, leaving: null, travelling: true, ...arrive });
    void camera.to(mod.arrival, { seconds: 0 });
    // A cut shows the new picture at once. If it is not ready, go dark instead of leaving the old one up.
    const dark = setTimeout(() => useDirector.setState({ veil: 1 }), 180);
    await pictured();
    clearTimeout(dark);
    useDirector.setState({ veil: 0 });
  } else {
    useDirector.setState({ scene: to, leaving: from, travelling: true, ...arrive });
    await pictured(); // the move starts when both rooms can be drawn
    await camera.to(mod.arrival, travelPlan(camera.pose, mod.arrival, visits));
  }
  useDirector.setState((s) => ({ leaving: null, travelling: false, visits: { ...s.visits, [to]: visits + 1 } }));
  if (typeof window !== 'undefined' && history !== 'none') {
    window.history[first || history === 'replace' ? 'replaceState' : 'pushState']({ spScene: to }, '');
  }
  for (const fn of [...listeners]) fn(to);
  const idle = typeof requestIdleCallback === 'function' ? requestIdleCallback : (f: () => void) => setTimeout(f, 400);
  void (to === 'title' ? resting : Promise.resolve()).then(() => idle(() => { for (const n of mod.next ?? []) void preload(n).catch(() => undefined); }));
}

function order(to: SceneId, how?: Travel, history: 'push' | 'replace' | 'none' = 'push'): Promise<void> {
  wanted = to;
  queue = queue.then(() => travel(to, how, history)).catch((e: unknown) => { console.error('[director]', e); });
  return queue;
}

export const director: Director & {
  /** Go without leaving a step to come back to. */
  replace(to: SceneId, how?: Travel): Promise<void>;
  back(): void;
  /** Change the light, or leave the site for space, inside a scene. */
  stage(p: { mood?: LightMood; space?: SpaceId }): void;
} = {
  go: (to, how) => order(to, how),
  replace: (to, how) => order(to, how, 'replace'),
  back: () => window.history.back(),
  stage: (p) => useDirector.setState(p),
};

let watching = false;
export function startHistory(): void {
  if (watching || typeof window === 'undefined') return;
  watching = true;
  window.addEventListener('popstate', (e) => {
    const to = (e.state as { spScene?: SceneId } | null)?.spScene;
    const from = useDirector.getState().scene;
    if (!to || !from || to === from) return;
    if (!mayGoBack(from, to)) {
      window.history.pushState({ spScene: from }, '');
      onBackRefused();
      return;
    }
    void order(to, undefined, 'none');
  });
}
