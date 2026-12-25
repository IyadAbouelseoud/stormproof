// The mission the player is on: what was picked, built, promised, flown and decided, and the saved copy
// of it. Wraps store.ts (which owns the design and the engine runs) and never keeps a second copy of a
// result: everything is re-simulated from the design and the player's decisions, so a reload gives the
// same flight on the same day.
import { create } from 'zustand';
import {
  bestNextFix, decodeMission, defaultDesign, encodeMission, nextMoment as engineNext, opsMoments, scenario, simulate, simulatePlan,
  useEngineStatus, withStandingOrder, withStormDecision, withStripDecision,
  type MissionDesign, type SimResult,
} from '../../engineAdapter';
import { ALL_CHALLENGES, challengeMet, type Challenge } from '../../challenges';
import { useMission, type Flight, type Votes } from '../../store';
import { flightClock, resetClock, useClock } from './clock';
import { SCENE_IDS, type OperationsPlan, type OpsMoment, type RoleId, type SceneId, type StormPolicy, type StripAction } from './contracts';
import { crew, useCrew } from './crew';
import { freeOf, placeOf } from './dressing';
import { director } from './director';
import { safeStorage, type Store } from './settings';

// ---- shapes -----------------------------------------------------------------------------------
/** The flight that has ended and whose card nobody has seen on the wall yet. Not saved: after a reload it hangs there. */
export const unseen: { card: string | null } = { card: null };
/** What one past flight leaves on the black box wall. Numbers are re-simulated from the code, never stored. */
export interface PastFlight {
  id: string;
  design: MissionDesign;
  challengeId: string | null;
  /** Stations and names of the crew that flew it; stays on the device. */
  crew: Partial<Record<RoleId, string>> | null;
  /** Storm id -> open votes. */
  votes: Record<string, Votes>;
}
export type FlightPhase = 'commit' | 'ascent' | 'release' | 'wings' | 'orbit' | 'over';
export interface Saved {
  schema: 1;
  scene: SceneId;
  challengeId: string | null;
  accepted: boolean;
  /** The bench test has been done on this design. */
  built: boolean;
  design: MissionDesign;
  standingOrder: StormPolicy;
  /** The design came with its own luck (a challenge, a demo, a shared code): keep its seed. */
  fixedSeed: boolean;
  /** The committed flight: its design carries the decisions. */
  flying: { design: MissionDesign; phase: FlightPhase; day: number; votes: Record<string, Votes> } | null;
  past: PastFlight[];
  crew: { on: boolean; names: Partial<Record<RoleId, string>>; holder: RoleId | 'table' };
}
export const SAVE_KEY = 'sp-v2-mission';
export const BROKEN_KEY = 'sp-v2-mission.broken';
const PAST_CAP = 40;

// ---- reading a save ---------------------------------------------------------------------------
const isObj = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
/** A design is good if the engine accepts it. Never trust stored text further than that. */
function goodDesign(v: unknown): MissionDesign | null {
  if (!isObj(v) || typeof v.scenarioId !== 'string' || !scenario(v.scenarioId) || !isObj(v.parts) || !isObj(v.orbit)) return null;
  try {
    const d = v as unknown as MissionDesign;
    const r = simulate({ ...d, mode: 'truth' });
    return r.timeline.length > 0 && Number.isFinite(r.lifetimeDays) ? d : null;
  } catch {
    return null;
  }
}
const goodNames = (v: unknown): Partial<Record<RoleId, string>> => {
  const out: Partial<Record<RoleId, string>> = {};
  if (isObj(v)) for (const [k, n] of Object.entries(v)) if (typeof n === 'string') out[k as RoleId] = n.slice(0, 24);
  return out;
};

export type LoadResult = { state: 'none' } | { state: 'broken' } | { state: 'ok'; saved: Saved };
/** Call after the engine has loaded. Keeps whatever part of a damaged save still makes sense. */
export function readSave(raw: string | null): LoadResult {
  if (raw === null) return { state: 'none' };
  let o: unknown;
  try {
    o = JSON.parse(raw);
  } catch {
    return { state: 'broken' };
  }
  if (!isObj(o) || o.schema !== 1) return { state: 'broken' };
  const design = goodDesign(o.design);
  if (!design) return { state: 'broken' };
  const past: PastFlight[] = [];
  if (Array.isArray(o.past)) {
    for (const p of o.past.slice(-PAST_CAP)) {
      const d = isObj(p) ? goodDesign(p.design) : null;
      if (d && isObj(p)) past.push({ id: String(p.id), design: d, challengeId: typeof p.challengeId === 'string' ? p.challengeId : null, crew: isObj(p.crew) ? goodNames(p.crew) : null, votes: isObj(p.votes) ? (p.votes as PastFlight['votes']) : {} });
    }
  }
  let flying: Saved['flying'] = null;
  if (isObj(o.flying)) {
    const d = goodDesign(o.flying.design);
    const phases: FlightPhase[] = ['commit', 'ascent', 'release', 'wings', 'orbit', 'over'];
    const phase = o.flying.phase as FlightPhase;
    const day = Number(o.flying.day);
    if (d && phases.includes(phase)) flying = { design: d, phase, day: Number.isFinite(day) ? Math.max(0, day) : 0, votes: isObj(o.flying.votes) ? (o.flying.votes as Record<string, Votes>) : {} };
  }
  const c = isObj(o.crew) ? o.crew : {};
  let scene = SCENE_IDS.includes(o.scene as SceneId) ? (o.scene as SceneId) : 'briefing';
  if ((scene === 'orbit' || scene === 'launch') && !flying) scene = 'planning';
  if (scene === 'debrief' && !flying) scene = past.length ? 'archive' : 'briefing';
  return {
    state: 'ok',
    saved: {
      schema: 1, scene, design, flying, past,
      challengeId: typeof o.challengeId === 'string' && ALL_CHALLENGES.some((x) => x.id === o.challengeId) ? o.challengeId : null,
      accepted: o.accepted === true, built: o.built === true,
      standingOrder: o.standingOrder === 'safe-mode' ? 'safe-mode' : 'ride-out', fixedSeed: o.fixedSeed === true,
      crew: { on: c.on === true, names: goodNames(c.names), holder: c.holder === 'table' ? 'table' : ((c.holder as RoleId) ?? 'systems-lead') },
    },
  };
}

// ---- state ------------------------------------------------------------------------------------
interface GameState {
  challengeId: string | null;
  /** A mission has been picked on the board (not only the default one behind the title). */
  picked: boolean;
  accepted: boolean;
  built: boolean;
  standingOrder: StormPolicy;
  fixedSeed: boolean;
  phase: FlightPhase | null;
  votes: Record<string, Votes>;
  past: PastFlight[];
  /** What a save on this device holds, for the title's Continue. */
  resume: { scenarioId: string; challengeId: string | null; scene: SceneId } | null;
  /** The last save could not be read or written. */
  saveTrouble: 'broken' | 'blocked' | null;
}
export const useGame = create<GameState>(() => ({
  challengeId: null, picked: false, accepted: false, built: false, standingOrder: 'ride-out', fixedSeed: false, phase: null, votes: {}, past: [], resume: null, saveTrouble: null,
}));

let store: Store | undefined;
let pendingSave: Saved | null = null;
let scene: SceneId = 'title';
/** Fixture scenes (#scene=...) never touch the player's save. */
let saving = false;

function snapshot(): Saved {
  const g = useGame.getState();
  const m = useMission.getState();
  return {
    schema: 1, scene, challengeId: g.challengeId, accepted: g.accepted, built: g.built, design: m.design, standingOrder: g.standingOrder, fixedSeed: g.fixedSeed,
    flying: m.flight && g.phase ? { design: m.flight.design, phase: g.phase, day: useClock.getState().day, votes: g.votes } : null,
    past: g.past, crew: { on: m.teamMode, names: m.names, holder: useCrew.getState().holder },
  };
}
export function save(): void {
  if (!saving || !useGame.getState().picked) return;
  try {
    store?.setItem(SAVE_KEY, JSON.stringify(snapshot()));
    if (!store) throw new Error('no storage');
    if (useGame.getState().saveTrouble === 'blocked') useGame.setState({ saveTrouble: null });
  } catch {
    useGame.setState({ saveTrouble: 'blocked' });
  }
}

/** After the engine is ready: look at the save, start saving, offer Continue. */
export function startMission(opts: { fixture?: boolean; storage?: Store } = {}): void {
  store = opts.storage ?? safeStorage();
  saving = !opts.fixture;
  if (opts.fixture) return;
  let raw: string | null = null;
  try {
    raw = store?.getItem(SAVE_KEY) ?? null;
  } catch {
    useGame.setState({ saveTrouble: 'blocked' });
  }
  const r = readSave(raw);
  if (r.state === 'broken') {
    // Keep the unreadable text beside the new save: nothing of the player's is thrown away.
    try { store?.setItem(BROKEN_KEY, raw!); store?.removeItem(SAVE_KEY); } catch { /* storage blocked */ }
    useGame.setState({ saveTrouble: 'broken' });
  } else if (r.state === 'ok') {
    pendingSave = r.saved;
    useGame.setState({ past: r.saved.past, resume: { scenarioId: r.saved.design.scenarioId, challengeId: r.saved.challengeId, scene: r.saved.scene } });
    // The crew is remembered even if a new mission is started.
    useMission.setState({ teamMode: r.saved.crew.on, names: r.saved.crew.names });
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(); });
    setInterval(() => { if (useClock.getState().playing) save(); }, 4000);
  }
}
export function enteredScene(id: SceneId): void {
  if (id === 'title') return;
  scene = id;
  save();
}

/** Puts a saved mission back exactly where it was. Returns the scene to open. */
export function resumeMission(s: Saved | null = pendingSave): SceneId | null {
  if (!s) return null;
  pendingSave = null;
  useMission.setState({ teamMode: s.crew.on, names: s.crew.names, flight: null, baseline: null });
  useMission.getState().loadDesign(onTable(s.design));
  useCrew.setState({ holder: s.crew.holder, handover: null, vote: null });
  useGame.setState({ challengeId: s.challengeId, picked: true, accepted: s.accepted, built: s.built, standingOrder: s.standingOrder, fixedSeed: s.fixedSeed, past: s.past, phase: s.flying?.phase ?? null, votes: s.flying?.votes ?? {}, resume: null });
  resetClock(0);
  if (s.flying) {
    fly(s.flying.design);
    resetClock(Math.min(s.flying.day, lastDay()));
  }
  scene = s.scene;
  return s.scene;
}

// ---- before the flight ------------------------------------------------------------------------
export const challengeById = (id: string | null): Challenge | undefined => ALL_CHALLENGES.find((c) => c.id === id);

/** Every design the game puts on the table flies by the v2 rules: the revisit counts the orbit's tilt and radar's night looks. */
const onTable = (d: MissionDesign): MissionDesign => ({ ...d, mode: 'truth', rules: 2 });

/**
 * Pin a mission (or a challenge) on the board. A challenge starts from its own design; a mission from its starting design
 * the first time, and from the last satellite flown there after that.
 */
export function pickMission(scenarioId: string, challengeId: string | null = null): void {
  const m = useMission.getState();
  const c = challengeById(challengeId);
  const { past } = useGame.getState();
  const last = c ? undefined : past.filter((p) => p.design.scenarioId === scenarioId && !p.challengeId).at(-1);
  const { ops: _ops, roles: _roles, ...design } = (c && decodeMission(c.start)) || last?.design || defaultDesign(scenarioId);
  useMission.setState({ flight: null, baseline: null });
  m.loadDesign(onTable(design));
  crew.reset();
  resetClock(0);
  useGame.setState({ challengeId: c ? c.id : null, fixedSeed: Boolean(c), picked: true, accepted: false,
    // Seven parts by hand once. After that the satellite stands on the bench whole, and the puzzle is what to change.
    built: Boolean(last) || (Boolean(c) && past.length > 0),
    phase: null, votes: {}, resume: null });
  save();
}
/** A free flight opens once any flight is over. */
export const mayFlyFree = (past: PastFlight[] = useGame.getState().past): boolean => past.length > 0;
/** No goal but your own promise: any month, the camera over either mission's place. Starts from the last satellite flown there. */
export async function flyFree(mission: string): Promise<void> {
  if (!mayFlyFree()) return;
  const id = freeOf(mission);
  const last = useGame.getState().past.filter((p) => placeOf(p.design.scenarioId) === placeOf(mission)).at(-1);
  pickMission(id);
  if (last) {
    const { ops: _ops, roles: _roles, ...plain } = last.design;
    useMission.getState().loadDesign(onTable({ ...plain, scenarioId: id }));
  }
  useGame.setState({ accepted: true, built: true });
  save();
  await crew.handTo('orbit-comms', { key: 'handover.plan', params: {}, en: 'Plan the orbit and the launch.' });
  await director.go('planning');
}
export async function acceptMission(): Promise<void> {
  const { scenarioId } = useMission.getState().design;
  if (placeOf(scenarioId) !== scenarioId) pickMission(placeOf(scenarioId));
  useGame.setState({ accepted: true });
  save();
  await crew.handTo('power-spacecraft', { key: 'handover.build', params: {}, en: 'Build the satellite.' });
  await director.go('hangar');
}
/** The power-on is over: from the bench to the plan. */
export async function finishBuild(): Promise<void> {
  useGame.setState({ built: true });
  save();
  await crew.handTo('orbit-comms', { key: 'handover.plan', params: {}, en: 'Plan the orbit and the launch.' });
  await director.go('planning');
}
export async function finishPlan(): Promise<void> {
  save();
  await crew.handTo('systems-lead', { key: 'handover.launch', params: {}, en: 'Take the final go.' });
  await director.go('launch');
}
export function setStandingOrder(p: StormPolicy): void {
  const f = useMission.getState().flight;
  if (f && useGame.getState().phase) {
    // Storms already met keep what they got.
    fly(withStandingOrder(f.design, f.truth, useClock.getState().day, p));
  }
  useGame.setState({ standingOrder: p });
  save();
}

/**
 * What may be known before launch: the design on the 2019 forecast Sun. The type leaves out every field
 * that carries the real Sun (plan against truth, causes, score, event looks), so a scene cannot show one
 * by accident.
 */
export type Promise2019 = Pick<SimResult, 'design' | 'gauges' | 'lifetimeDays' | 'timeline' | 'outcome' | 'disposal' | 'fit'> & {
  lowerBound: boolean;
  requirements: { id: string; met: boolean; value: number; target: number; unit: string; sense: 'max' | 'min' }[];
};
export function promiseOf(design: MissionDesign): Promise2019 {
  const { ops: _ops, ...plain } = design;
  const p = simulatePlan(plain as MissionDesign);
  return {
    design: p.design, gauges: p.gauges, lifetimeDays: p.lifetimeDays, timeline: p.timeline, outcome: p.outcome, disposal: p.disposal, fit: p.fit,
    lowerBound: p.planVsTruth.planIsLowerBound,
    // Whether the flood is seen depends on the real sky: not known before the flight.
    requirements: p.score.requirements.filter((r) => r.id !== 'event-look').map((r) => ({ ...r })),
  };
}
export const usePromise = (): Promise2019 => {
  const design = useMission((s) => s.design);
  useEngineStatus((s) => s.status);
  return promiseOf(design);
};
/** The real Sun may be shown for a mission once one flight of it is over. */
export const hasFlown = (scenarioId: string, past: PastFlight[] = useGame.getState().past): boolean => past.some((p) => p.design.scenarioId === scenarioId);
const flown = new WeakMap<MissionDesign, SimResult>();
/** A past flight's result, worked out again from its design once per visit. */
export function pastResult(p: PastFlight): SimResult {
  let r = flown.get(p.design);
  if (!r) { r = simulate({ ...p.design, mode: 'truth' }); flown.set(p.design, r); }
  return r;
}
/** The flight to beat: how high the best earlier one stood on every day it was up. */
export interface BestFlight {
  flight: PastFlight;
  /** Height at the start of each whole day since its own launch, km. The last entry is its last real day. */
  altitudeKm: readonly number[];
  /** Real days it flew: until it fell, or until the record ends. */
  days: number;
  fell: boolean;
  /** Height on a day of flight, fractions included; null once it is over. */
  at: (day: number) => number | null;
}
const bests = new WeakMap<PastFlight, BestFlight>();
function bestOf(p: PastFlight): BestFlight {
  let b = bests.get(p);
  if (!b) {
    const r = pastResult(p);
    const cut = r.timeline.findIndex((d) => d.forecast);
    const alt = (cut > 0 ? r.timeline.slice(0, cut + 1) : r.timeline).map((d) => d.altitudeKm);
    const days = alt.length - 1;
    b = { flight: p, altitudeKm: alt, days, fell: r.outcome.kind === 'reentered', at: (day) => { if (day < 0 || day > days) return null; const i = Math.floor(day); return alt[i]! + (alt[Math.min(i + 1, days)]! - alt[i]!) * (day - i); } };
    bests.set(p, b);
  }
  return b;
}
/**
 * The longest earlier flight of the same mission (a challenge races its own flights), for a second ghost beside the forecast's.
 * Null on a first flight. In the debrief the flight that has just ended is on the wall already: it never races itself.
 */
export function bestBefore(past: PastFlight[] = useGame.getState().past): BestFlight | null {
  const { flight } = useMission.getState();
  const { challengeId, phase } = useGame.getState();
  const id = (flight?.design ?? useMission.getState().design).scenarioId;
  const earlier = flight && phase === 'over' ? past.slice(0, -1) : past;
  let best: BestFlight | null = null;
  for (const p of earlier) if (p.design.scenarioId === id && p.challengeId === challengeId) { const b = bestOf(p); if (!best || b.days > best.days) best = b; }
  return best;
}
/** Months of real Sun this crew has lived through. */
export function livedMonths(past: PastFlight[]): Set<string> {
  const out = new Set<string>();
  for (const p of past) for (const d of pastResult(p).timeline) if (!d.forecast) out.add(d.date.slice(0, 7));
  return out;
}

// ---- the flight -------------------------------------------------------------------------------
function fly(design: MissionDesign): Flight {
  const d: MissionDesign = { ...design, mode: 'truth' };
  const { ops: _ops, ...plain } = d;
  const flight: Flight = { design: d, truth: simulate(d), plan: simulatePlan(plain as MissionDesign) };
  useMission.setState({ flight });
  return flight;
}
/** The design is locked from here. */
export function commitLaunch(): Flight {
  const { roles: _roles, stormPolicy: _p, ...design } = useMission.getState().design;
  const ops: OperationsPlan = { standingOrder: useGame.getState().standingOrder, storms: {}, strips: {} };
  // Each new launch has its own luck, drawn once here and carried in the design from now on.
  const fresh = saving && !useGame.getState().fixedSeed;
  const seed = fresh ? crypto.getRandomValues(new Uint32Array(1))[0]! : design.seed;
  const f = fly({ ...(design as MissionDesign), seed, ops });
  resetClock(0);
  useGame.setState({ phase: 'commit', votes: {} });
  save();
  return f;
}
export function setPhase(phase: FlightPhase): void {
  useGame.setState({ phase });
  save();
}
/** Months the launch slipped, from the engine: the actual first day against the planned one. */
export function slipMonths(f: Flight): number {
  const [y0, m0] = f.design.launchDate.split('-').map(Number) as [number, number];
  const [y1, m1] = f.truth.timeline[0]!.date.split('-').map(Number) as [number, number];
  return (y1 - y0) * 12 + (m1 - m0);
}
/** Last whole day of the flight that is real, or the forecast end when the record runs out first. */
export function lastDay(): number {
  const f = useMission.getState().flight;
  if (!f) return 0;
  const t = f.truth.timeline;
  if (f.truth.outcome.kind === 'reentered') return t.length - 1;
  const cut = t.findIndex((d) => d.forecast);
  return cut > 0 ? cut : t.length - 1;
}
export function moments(): OpsMoment[] {
  const f = useMission.getState().flight;
  return f ? opsMoments(f.truth) : [];
}
/**
 * The next thing that needs the player after a day, or after the moment just handled. Decided ones are passed
 * over, so a reload carries on where it was. With `everyStorm`, storms with nothing at stake stop too.
 */
export function nextMoment(after: number | OpsMoment, everyStorm = false): OpsMoment {
  const f = useMission.getState().flight;
  const end = lastDay();
  const over: OpsMoment = { kind: 'end', id: 'end', day: end, at: end };
  let m = f ? engineNext(f.truth, after, { everyStorm }) : null;
  while (m && m.decided) m = engineNext(f!.truth, m, { everyStorm });
  return !m || m.kind === 'end' || m.day > end ? over : m;
}
export function decideStorm(id: string, policy: StormPolicy, votes: Votes = {}): void {
  const f = useMission.getState().flight;
  if (!f) return;
  if (Object.keys(votes).length) useGame.setState((s) => ({ votes: { ...s.votes, [id]: votes } }));
  fly(withStormDecision(f.design, id, policy));
  save();
}
export function decideStrip(id: string, action: StripAction): void {
  const f = useMission.getState().flight;
  if (!f) return;
  fly(withStripDecision(f.design, id, action));
  save();
}

/** The flight is over: pin it on the wall once, and remember it. */
export function endFlight(): void {
  const { flight, teamMode, names } = useMission.getState();
  const g = useGame.getState();
  flightClock.pause();
  if (!flight || g.phase === 'over') return;
  const card: PastFlight = { id: `${encodeMission({ ...flight.design })}#${g.past.length + 1}`, design: flight.design, challengeId: g.challengeId, crew: teamMode ? { ...names } : null, votes: g.votes };
  unseen.card = card.id;
  useGame.setState({ phase: 'over', past: [...g.past, card].slice(-PAST_CAP) });
  save();
}

export interface Suggestion { kind: 'alt_up' | 'alt_down' | 'pointing' | 'launch'; design: MissionDesign; gain: number }
/** One change, found by flying the alternatives through the engine. */
export function suggestion(): Suggestion | null {
  const f = useMission.getState().flight;
  if (!f) return null;
  const { ops: _ops, ...plain } = f.design;
  const { best } = bestNextFix(plain as MissionDesign, f.truth);
  return best && { kind: best.kind, design: best.design, gain: best.gain };
}
/** Back to the control room with this design on the table, ready to launch. A challenge keeps its luck, unless the advice was to try another day's (newLuck). */
export async function flyAgain(design?: MissionDesign, to: SceneId = 'planning', challengeId = useGame.getState().challengeId, newLuck = false): Promise<void> {
  const m = useMission.getState();
  const { ops: _ops, ...plain } = design ?? m.flight?.design ?? m.design;
  m.keepBaseline();
  m.loadDesign(onTable(plain));
  resetClock(0);
  useGame.setState({ phase: null, votes: {}, accepted: true, built: true, picked: true, challengeId, fixedSeed: Boolean(challengeId) && !newLuck });
  save();
  await crew.handTo(to === 'hangar' ? 'power-spacecraft' : to === 'planning' ? 'orbit-comms' : 'systems-lead', { key: to === 'hangar' ? 'handover.build' : 'handover.plan', params: {}, en: '' });
  await director.go(to);
}
export const challengeResult = (r: SimResult): boolean | null => {
  const c = challengeById(useGame.getState().challengeId);
  return c ? challengeMet(c, r) : null;
};
/** Code to share. Names never go in it. */
export function shareCode(d: MissionDesign): string {
  const { roles: _roles, ...rest } = d;
  return encodeMission(rest as MissionDesign);
}
export function openCode(code: string): boolean {
  const d = decodeMission(code);
  if (!d || !scenario(d.scenarioId)) return false;
  const { roles: _roles, ...rest } = d;
  pickMission(d.scenarioId);
  useMission.getState().loadDesign(onTable(rest));
  useGame.setState({ fixedSeed: true });
  save();
  return true;
}

/** A mission in the right state for a scene opened by itself. */
export function fixtureMission(to: SceneId, scenarioId: string, opts: { challenge?: string; crew?: boolean; day?: number; flown?: boolean } = {}): void {
  const id = scenario(scenarioId) ? scenarioId : 'angola';
  if (opts.crew !== undefined) useMission.setState({ teamMode: opts.crew });
  pickMission(id, opts.challenge ?? null);
  if (to === 'title' || to === 'briefing') useGame.setState({ picked: to !== 'title' });
  if (opts.flown || to === 'archive') {
    const d = useMission.getState().design;
    useGame.setState({ past: [{ id: 'fixture#1', design: { ...d, ops: { standingOrder: 'ride-out' } }, challengeId: null, crew: null, votes: {} }] });
  }
  if (to === 'title' || to === 'briefing' || to === 'archive') return;
  useGame.setState({ accepted: true, built: to !== 'hangar' });
  const holder: Partial<Record<SceneId, RoleId>> = { hangar: 'power-spacecraft', planning: 'orbit-comms', launch: 'systems-lead', debrief: 'systems-lead' };
  if (useMission.getState().teamMode) useCrew.setState({ holder: to === 'orbit' ? 'table' : holder[to] ?? 'systems-lead' });
  if (to === 'orbit' || to === 'debrief') {
    commitLaunch();
    setPhase('orbit');
    if (to === 'debrief') { resetClock(lastDay()); endFlight(); } else resetClock(Math.min(opts.day ?? 0, lastDay()));
  }
}

/** For play-throughs by script, never in the shipped game: fly a mission code from its first day in orbit. */
if (import.meta.env?.DEV || import.meta.env?.VITE_QA) {
  if (typeof window !== 'undefined') Object.assign(window, { __flight: {
    game: useGame, mission: useMission, clock: useClock, lastDay, nextMoment,
    fly: (code: string, day = 0): boolean => {
      const d = decodeMission(code);
      if (!d) return false;
      fixtureMission('briefing', d.scenarioId);
      useMission.getState().loadDesign(onTable(d));
      commitLaunch();
      setPhase('orbit');
      resetClock(Math.min(day, lastDay()));
      void director.replace('orbit', 'cut');
      return true;
    },
  } });
}
