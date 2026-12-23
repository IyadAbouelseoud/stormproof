// The flight loop: run the clock to the next thing that needs the player, stop, ask, fly on. The engine's
// result already holds what happens next, so nothing past the clock, and no storm's outcome before the
// player has answered it, is ever handed to the screen from here.
import { create } from 'zustand';
import type { SimResult } from '../../../engineAdapter';
import { useMission, type Votes } from '../../../store';
import { audio } from '../../audio';
import { camera } from '../../core/camera';
import { flightClock, useClock } from '../../core/clock';
import type { OperationsResult, OpsMoment, StormPolicy, StripAction } from '../../core/contracts';
import { crew } from '../../core/crew';
import { dressingOf } from '../../core/dressing';
import { decideStorm, decideStrip, endFlight, lastDay, nextMoment, useGame } from '../../core/mission';
import { reducedMotion } from '../../core/settings';
import { say } from '../../hud';
import { orbitView } from '../../sky/orbitView';

type Order = OperationsResult['orders'][number];
type Strip = Order['strips'][number];
type Storm = OperationsResult['storms'][number];
export type Stop = OpsMoment | { kind: 'event'; id: 'event'; day: number; at: number };
export interface Passing { id: string; kind: 'storm' | 'print'; storm?: Storm; order?: Order }

interface OpsState {
  /** Not started yet, on the way, stopped for the player, showing what came of it, or the last minutes. */
  mode: 'ready' | 'flying' | 'stopped' | 'answer' | 'ending' | 'over';
  stop: Stop | null;
  everyStorm: boolean;
  passing: Passing | null;
  /** Seconds into the last minutes. */
  fall: number;
}
export const useOps = create<OpsState>(() => ({ mode: 'ready', stop: null, everyStorm: false, passing: null, fall: 0 }));
export const FALL_SECONDS = 17;

const result = (): SimResult => useMission.getState().flight!.truth;
export const operations = (): OperationsResult | undefined => useMission.getState().flight?.truth.operations;
const dayOf = (iso: string): number => Math.round((Date.parse(iso) - Date.parse(result().timeline[0]!.date)) / 86_400_000);
/** The event's own day, if she is up on it: the clock stops there even when no pass comes that day. */
export function eventDay(): number | null {
  const f = useMission.getState().flight;
  const date = f && dressingOf(f.design.scenarioId).eventDate;
  if (!date) return null;
  const d = dayOf(date);
  return d >= 0 && d < f.truth.timeline.length - 1 ? d : null;
}
const fell = (): boolean => result().outcome.kind === 'reentered';
function stopAfter(after: number | OpsMoment): Stop {
  const m = nextMoment(after, useOps.getState().everyStorm);
  const from = typeof after === 'number' ? after : after.at ?? after.day;
  const e = eventDay();
  return e !== null && e > from && e < (m.at ?? m.day) ? { kind: 'event', id: 'event', day: e, at: e } : m;
}
function goTo(stop: Stop): void {
  // The last minutes of a fall are played as a scene, from two days out.
  const at = stop.kind === 'end' && fell() ? Math.max(useClock.getState().day, lastDay() - 2) : stop.at ?? stop.day;
  orbitView.free();
  useOps.setState({ mode: 'flying', stop });
  flightClock.runTo(at);
  flightClock.play();
  if (at <= useClock.getState().day + 1e-6) arrive();
}
export const fly = (): void => goTo(stopAfter(useClock.getState().day - 1e-7));
export function carryOn(): void {
  const { stop } = useOps.getState();
  if (stop) goTo(stopAfter(stop.kind === 'event' ? stop.at : stop));
}
function arrive(): void {
  const { stop, mode } = useOps.getState();
  if (!stop || mode !== 'flying') return;
  flightClock.pause();
  const f = useMission.getState().flight!;
  if (stop.kind === 'end') {
    audio.music('end');
    orbitView.sunrise(fell() ? 1.35 : 0.9);
    if (!fell()) { finish(); return; }
    useOps.setState({ mode: 'ending', fall: 0 });
    say('radio.falling', 'power-spacecraft');
    return;
  }
  const { target } = dressingOf(f.design.scenarioId);
  if (stop.kind === 'storm') { audio.play('ui.warn'); camera.shake(0.45); orbitView.over(62, target.lon + 20, true); }
  else { audio.play('radio.open'); orbitView.over(target.lat, target.lon); }
  useOps.setState({ mode: 'stopped' });
}
export function answerStrip(action: StripAction): void {
  const { stop } = useOps.getState();
  if (stop?.kind !== 'strip') return;
  decideStrip(stop.id, action);
  say(action === 'send' ? 'radio.sending' : 'radio.holding', action === 'send' ? 'orbit-comms' : 'science');
  carryOn();
}
export async function answerStorm(policy: StormPolicy, votes: Votes = {}): Promise<void> {
  const { stop } = useOps.getState();
  if (stop?.kind !== 'storm') return;
  decideStorm(stop.id, policy, votes);
  useOps.setState({ mode: 'answer' });
}
export const askCrew = (id: string): void => { void crew.vote(id).then(({ policy, votes }) => answerStorm(policy, votes)); };
export function finish(): void {
  flightClock.seek(lastDay());
  endFlight();
  useOps.setState({ mode: 'over' });
}
export function setEveryStorm(everyStorm: boolean): void {
  useOps.setState({ everyStorm });
  if (useOps.getState().mode === 'flying') { const playing = useClock.getState().playing; fly(); if (!playing) flightClock.pause(); }
}

/** Called with every new day while the clock runs: storms with nothing at stake, and finished orders. */
function passDay(day: number): void {
  const o = operations();
  if (!o || useOps.getState().mode !== 'flying') return;
  const storm = o.storms.find((s) => s.day === day && !s.stops);
  if (storm) { camera.shake(0.3); show({ id: storm.id, kind: 'storm', storm }); return; }
  const order = o.orders.find((x) => x.stripsHome > 0 && Math.max(...x.strips.map((s) => s.homeDay ?? -1)) === day);
  if (order) { audio.play('ui.confirm'); show({ id: order.id, kind: 'print', order }); }
}
let hide = 0;
function show(passing: Passing): void {
  useOps.setState({ passing });
  clearTimeout(hide);
  hide = window.setTimeout(() => useOps.setState({ passing: null }), passing.kind === 'print' ? 6500 : 4000);
}

export function startOps(): () => void {
  const phase = useGame.getState().phase;
  useOps.setState({ mode: phase === 'over' ? 'over' : 'ready', stop: null, passing: null, fall: 0 });
  const offArrive = flightClock.onArrive(arrive);
  let last = Math.floor(useClock.getState().day);
  const offDay = useClock.subscribe((s) => {
    const d = Math.floor(s.day);
    // At speed several days can go by in one frame.
    for (let i = Math.max(last + 1, d - 20); i <= d; i++) passDay(i);
    last = d;
  });
  return () => { offArrive(); offDay(); clearTimeout(hide); flightClock.pause(); flightClock.runTo(null); };
}
/** The fall, one frame. Returns 0..1. */
export function stepFall(dt: number): number {
  const s = useOps.getState();
  if (s.mode !== 'ending') return s.mode === 'over' && fell() ? 1 : 0;
  const fall = Math.min(FALL_SECONDS, s.fall + dt * (reducedMotion() ? 2 : 1));
  const k = fall / FALL_SECONDS;
  flightClock.seek(lastDay() - 2 * (1 - Math.min(1, k * 1.15)));
  useOps.setState({ fall });
  if (k >= 1) finish();
  return k;
}

// ---- what may be shown now --------------------------------------------------------------------
export type StripShown = 'due' | 'on-board' | 'home' | 'lost' | 'missed' | 'never';
/** A strip as it stands on this day. A storm being asked about right now has not happened yet. */
export function stripNow(s: Strip, day: number, o: OperationsResult, asking: string | null): StripShown {
  if (s.day === null || s.status === 'not-reached') return s.status === 'not-reached' && s.day !== null && s.day <= day ? 'never' : 'due';
  if (s.day > day) return 'due';
  if (s.status === 'missed') return 'missed';
  if (s.homeDay !== null && s.homeDay <= day) return 'home';
  if (s.lostToStormId && s.lostToStormId !== asking) {
    const storm = o.storms.find((x) => x.id === s.lostToStormId);
    if (storm && storm.day <= day) return 'lost';
  }
  return 'on-board';
}
export function orderNow(o: OperationsResult, day: number): Order | undefined {
  let open: Order | undefined;
  for (const x of o.orders) if (x.opensDay <= day) open = x;
  return open;
}
export const homeSoFar = (o: OperationsResult, day: number): number => o.orders.reduce((n, x) => n + x.strips.filter((s) => s.homeDay !== null && s.homeDay <= day).length, 0);
export const starsSoFar = (o: OperationsResult, day: number): number => o.orders.reduce((n, x) => n + (x.kind === 'routine' ? x.strips.filter((s) => s.homeDay !== null && s.homeDay <= day).length : x.strips.some((s) => s.homeDay !== null && s.homeDay <= day) ? x.stars : 0), 0);
export type { Order, Strip, Storm };
