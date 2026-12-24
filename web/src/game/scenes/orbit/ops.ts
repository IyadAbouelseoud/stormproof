// The flight loop: run the clock to the next thing that needs the player, stop, play it out, ask, fly on.
// The engine's result already holds what happens next, so nothing past the clock, and no storm's outcome
// before the player has answered it, is ever handed to the screen from here.
import { create } from 'zustand';
import type { SimResult } from '../../../engineAdapter';
import { useMission, type Votes } from '../../../store';
import { audio } from '../../audio';
import { hushPlace } from '../../audio/places';
import { camera } from '../../core/camera';
import { SPEEDS, flightClock, useClock } from '../../core/clock';
import type { OperationsResult, OpsMoment, StormPolicy, StripAction } from '../../core/contracts';
import { crew } from '../../core/crew';
import { dressingOf } from '../../core/dressing';
import { decideStorm, decideStrip, endFlight, lastDay, nextMoment, useGame } from '../../core/mission';
import { reducedMotion, useGameSettings } from '../../core/settings';
import { hush, say } from '../../hud';
import { smallEvents, type SmallEvent } from './events';
import { track } from './track';
import { lookAway, useViews } from './views';

type Order = OperationsResult['orders'][number];
type Strip = Order['strips'][number];
type Storm = OperationsResult['storms'][number];
type Pass = OperationsResult['passes'][number];
export type Stop = OpsMoment | { kind: 'event'; id: 'event'; day: number; at: number };
export interface Passing { id: string; kind: 'storm' | 'print'; storm?: Storm; order?: Order }
/**
 * Where a stop has got to. A pass: the target comes up, the camera frames it, the strip is read out, the question.
 * A storm: it arrives, the question, the hours after the answer, what came of it. `rain`: the event's own day.
 */
export type Beat = 'coming' | 'framing' | 'shutter' | 'alert' | 'ask' | 'through' | 'told' | 'rain';

interface OpsState {
  /** Not started yet, on the way, stopped for the player, showing what came of it, or the last minutes. */
  mode: 'ready' | 'flying' | 'stopped' | 'answer' | 'ending' | 'over';
  stop: Stop | null;
  beat: Beat | null;
  /** How the strip was taken. Feel only: the engine never hears of it. */
  framed: 'centre' | 'near' | 'itself' | null;
  everyStorm: boolean;
  passing: Passing | null;
  /** Seconds into the last minutes. */
  fall: number;
}
export const useOps = create<OpsState>(() => ({ mode: 'ready', stop: null, beat: null, framed: null, everyStorm: false, passing: null, fall: 0 }));
export const FALL_SECONDS = 21;
/** A satellite still at work when the record ends gets a held shot too. */
export const REST_SECONDS = 9;
/** Nothing moves and nothing is heard for this long before a word is said about it. */
export const HUSH_SECONDS = 3.4;
/** Seconds of each beat. The first pass of a flight takes its time; later ones are quick. */
export const BEATS = { coming: 2.7, comingFirst: 5, comingLater: 1.9, framing: 9, centreAt: 3.4, shutter: 1.7, alert: 3.6, through: 3.6 } as const;
/** Seconds into the present beat. Read every frame, so it is not in the store. */
export const beatClock = { t: 0, coming: BEATS.comingFirst as number };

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
/** Days left to the mission's date, from the calendar alone: it says nothing about being up there then. */
export function daysToEvent(day: number): number | null {
  const f = useMission.getState().flight;
  const date = f && dressingOf(f.design.scenarioId).eventDate;
  if (!date) return null;
  const left = dayOf(date) - day;
  return left > 0 ? left : null;
}
export const fell = (): boolean => result().outcome.kind === 'reentered';
/** The clock waits for people: with a crew round the table, or when the player asked for time. */
export const waits = (): boolean => useGameSettings.getState().takeYourTime || useMission.getState().teamMode;

function stopAfter(after: number | OpsMoment): Stop {
  const m = nextMoment(after, useOps.getState().everyStorm);
  const from = typeof after === 'number' ? after : after.at ?? after.day;
  const e = eventDay();
  return e !== null && e > from && e < (m.at ?? m.day) ? { kind: 'event', id: 'event', day: e, at: e } : m;
}
function goTo(stop: Stop): void {
  // The last minutes of a fall are played as a scene, from two days out.
  const at = stop.kind === 'end' && fell() ? Math.max(useClock.getState().day, lastDay() - 2) : stop.at ?? stop.day;
  track.free();
  crackle(false);
  useOps.setState({ mode: 'flying', stop, beat: null, framed: null });
  // Time eases past storms nobody has to answer, with the days before them, when the Sun already shows it.
  flightClock.soften((operations()?.storms ?? []).filter((s) => !s.stops).map((s) => s.day - 0.5));
  flightClock.runTo(at);
  flightClock.play();
  pictured();
  if (at <= useClock.getState().day + 1e-6) arrive();
}
export const fly = (): void => goTo(stopAfter(useClock.getState().day - 1e-7));
export function carryOn(): void {
  const { stop } = useOps.getState();
  if (stop) goTo(stopAfter(stop.kind === 'event' ? stop.at : stop));
}
export const stripOf = (id: string | undefined): { order: Order; strip: Strip } | null => {
  for (const order of operations()?.orders ?? []) { const strip = order.strips.find((s) => s.id === id); if (strip) return { order, strip }; }
  return null;
};
export const passOf = (stop: Stop | null): Pass | null => {
  const o = operations();
  if (!stop || !o) return null;
  const id = stop.kind === 'strip' ? stripOf(stop.id)?.strip.passId : stop.kind === 'flood-look' ? stop.id : null;
  return o.passes.find((p) => p.id === id) ?? null;
};
let noise: (() => void) | null = null;
/** The storm on the radio, for as long as it is over her. */
function crackle(on: boolean): void {
  if (on) noise ??= audio.loop('flight.storm', { fade: 1.4 });
  else { noise?.(); noise = null; }
}
function beat(b: Beat | null): void { beatClock.t = 0; useOps.setState({ beat: b }); }

function arrive(): void {
  const { stop, mode } = useOps.getState();
  if (!stop || mode !== 'flying') return;
  flightClock.pause();
  useOps.setState({ passing: null });
  const f = useMission.getState().flight!;
  if (stop.kind === 'end') {
    audio.music('end');
    lookAway();
    track.sunrise(fell() ? -1.73 : 1.76);
    useOps.setState({ mode: 'ending', fall: 0 });
    if (fell()) { say('radio.falling', 'power-spacecraft'); audio.play('flight.fall'); }
    else say('radio.record_ends', 'science');
    return;
  }
  const look = dressingOf(f.design.scenarioId).look;
  useOps.setState({ mode: 'stopped' });
  if (stop.kind === 'storm') {
    const storm = operations()!.storms.find((s) => s.id === stop.id)!;
    audio.play('ui.warn');
    audio.play('flight.breakup');
    camera.shake(0.35);
    track.storm(storm.kp);
    crackle(true);
    beat('alert');
    say('radio.storm', 'orbit-comms', { kp: storm.kp });
    return;
  }
  if (stop.kind === 'event') { track.above(look.lat, look.lon); beat('rain'); audio.play('radio.open'); return; }
  // A pass: she turns towards the place while it comes over the horizon.
  const taken = operations()!.orders.reduce((n, x) => n + x.strips.filter((s) => s.decided).length, 0);
  beatClock.coming = reducedMotion() ? 0.9 : stop.kind === 'flood-look' ? 4 : taken > 3 ? BEATS.comingLater : taken ? BEATS.coming : BEATS.comingFirst;
  track.pass(look.lat, look.lon, passOf(stop)?.daylight === false);
  audio.play('flight.slew');
  beat('coming');
}
/** Press the shutter. Before the frame opens it brings the frame on; after that it takes the strip. */
export function take(auto = false): void {
  const { beat: b } = useOps.getState();
  if (b === 'coming' && !auto) { beatClock.t = Math.max(beatClock.t, beatClock.coming - 0.35); return; }
  if (b !== 'framing') return;
  const off = Math.abs(beatClock.t - BEATS.centreAt);
  useOps.setState({ framed: auto ? 'itself' : waits() || off < 0.6 ? 'centre' : 'near' });
  audio.play('flight.shutter');
  audio.play('flight.readout');
  camera.shake(0.12);
  beat('shutter');
}
export function answerStrip(action: StripAction): void {
  const { stop, beat: b } = useOps.getState();
  if (stop?.kind !== 'strip' || b !== 'ask') return;
  decideStrip(stop.id, action);
  audio.play(action === 'send' ? 'flight.downlink' : 'flight.hold');
  say(action === 'send' ? 'radio.sending' : 'radio.holding', action === 'send' ? 'orbit-comms' : 'science');
  carryOn();
}
export async function answerStorm(policy: StormPolicy, votes: Votes = {}): Promise<void> {
  const { stop, mode, beat: b } = useOps.getState();
  if (stop?.kind !== 'storm' || mode !== 'stopped' || b !== 'ask') return;
  decideStorm(stop.id, policy, votes);
  audio.play(policy === 'safe-mode' ? 'flight.safe' : 'flight.ride');
  say(policy === 'safe-mode' ? 'radio.going_safe' : 'radio.riding', 'power-spacecraft');
  useOps.setState({ mode: 'answer' });
  beat('through');
}
export const askCrew = (id: string): void => { void crew.vote(id).then(({ policy, votes }) => answerStorm(policy, votes)); };
export function finish(): void {
  flightClock.seek(lastDay());
  hush();
  endFlight();
  useOps.setState({ mode: 'over', beat: null });
}
export function setEveryStorm(everyStorm: boolean): void {
  useOps.setState({ everyStorm });
  if (useOps.getState().mode === 'flying') { const playing = useClock.getState().playing; fly(); if (!playing) flightClock.pause(); }
}

// ---- things that pass without stopping --------------------------------------------------------
/** Orders whose print has been shown, or that were finished before this visit. */
let printed = new Set<string>();
const homeAt = (x: Order): number => (x.stripsHome > 0 ? Math.max(...x.strips.map((s) => s.homeDay ?? -1)) : x.closedDay ?? Infinity);
const finished = (x: Order, day: number): boolean => x.kind === 'routine' && homeAt(x) <= day && x.strips.some((s) => s.day !== null && s.day <= day);
/** Hangs up the print of an order that has just been finished. */
function pictured(): void {
  const day = Math.floor(useClock.getState().day);
  const order = operations()?.orders.find((x) => !printed.has(x.id) && finished(x, day));
  if (!order) return;
  printed.add(order.id);
  if (order.stripsHome > 0) audio.play('flight.print');
  show({ id: order.id, kind: 'print', order });
}
let events: SmallEvent[] = [];
let spoke = 0;
function passDay(day: number): void {
  const o = operations();
  if (!o || useOps.getState().mode !== 'flying') return;
  const storm = o.storms.find((s) => s.day === day && !s.stops);
  if (storm) {
    camera.shake(0.3);
    audio.play('flight.crackle');
    show({ id: storm.id, kind: 'storm', storm });
    return;
  }
  pictured();
  const e = events.find((x) => x.day === day);
  // At speed the crew says less, not faster.
  if (!e || performance.now() - spoke < 3600 || useOps.getState().passing) return;
  spoke = performance.now();
  if (e.view) lookAway(e.view, 7);
  if (e.cue) audio.play(e.cue);
  say(e.key, e.from, e.params);
}
let hide: ReturnType<typeof setTimeout> | undefined;
function show(passing: Passing): void {
  useOps.setState({ passing });
  clearTimeout(hide);
  hide = setTimeout(() => useOps.setState({ passing: null }), passing.kind === 'print' ? 7000 : 4200);
}

export function startOps(): () => void {
  const phase = useGame.getState().phase;
  const f = useMission.getState().flight;
  const today = Math.floor(useClock.getState().day);
  useOps.setState({ mode: phase === 'over' ? 'over' : 'ready', stop: null, beat: null, framed: null, passing: null, fall: 0 });
  useViews.setState({ chosen: null, game: 'near' });
  track.ready();
  printed = new Set((operations()?.orders ?? []).filter((x) => finished(x, today)).map((x) => x.id));
  events = f ? smallEvents(f, lastDay()) : [];
  const offArrive = flightClock.onArrive(arrive);
  let last = today;
  const offDay = useClock.subscribe((s) => {
    const d = Math.floor(s.day);
    // At speed several days can go by in one frame.
    for (let i = Math.max(last + 1, d - 20); i <= d; i++) passDay(i);
    last = d;
  });
  return () => { offArrive(); offDay(); clearTimeout(hide); track.free(); crackle(false); flightClock.pause(); flightClock.runTo(null); };
}
/** One frame of whatever is being played out. Returns the last minutes, 0..1. */
export function stepOps(dt: number): number {
  const s = useOps.getState();
  if (s.beat) {
    beatClock.t += dt;
    const { t } = beatClock;
    const pass = s.stop?.kind === 'strip' ? 'ask' : 'told';
    if (s.beat === 'coming' && t >= beatClock.coming) { beat('framing'); audio.play('flight.lock'); }
    else if (s.beat === 'framing' && t >= BEATS.framing && !waits()) take(true);
    else if (s.beat === 'shutter' && t >= (reducedMotion() ? 0.5 : BEATS.shutter)) beat(pass);
    else if (s.beat === 'alert' && t >= (reducedMotion() ? 1.2 : BEATS.alert)) beat('ask');
    else if (s.beat === 'through' && t >= (reducedMotion() ? 1.4 : BEATS.through)) {
      beat('told');
      const storm = operations()?.storms.find((x) => x.id === s.stop?.id);
      audio.play(storm?.reset && storm.policy === 'ride-out' ? 'flight.reset' : 'radio.open');
    }
  }
  if (s.mode !== 'ending') return s.mode === 'over' && fell() ? 1 : 0;
  const long = fell() ? FALL_SECONDS : REST_SECONDS;
  const fall = Math.min(long + HUSH_SECONDS, s.fall + dt * (reducedMotion() ? 2 : 1));
  const k = Math.min(1, fall / long);
  if (fell()) flightClock.seek(lastDay() - 2 * (1 - Math.min(1, k * 2)) ** 1.5);
  // The link is cut in the middle of a word; from there on there is nothing to hear.
  if (fell() && s.fall < 0.8 * long && fall >= 0.8 * long) { hushPlace(audio); hush(); }
  useOps.setState({ fall });
  if (fall >= long + HUSH_SECONDS) finish();
  return fell() ? k : 0;
}
export const faster = (by: 1 | -1): void => {
  const at = SPEEDS.indexOf(useClock.getState().speed as 1);
  flightClock.setSpeed(SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, at + by))]!);
};

// ---- what may be shown now --------------------------------------------------------------------
export type StripShown = 'due' | 'on-board' | 'home' | 'lost' | 'missed' | 'never';
/** A strip as it stands on this day. A storm being asked about right now has not happened yet. */
export function stripNow(s: Strip, day: number, o: OperationsResult, asking: string | null): StripShown {
  if (s.day === null || s.status === 'not-reached') return s.status === 'not-reached' && s.day !== null && s.day <= day ? 'never' : 'due';
  if (s.day > day) return 'due';
  if (s.status === 'missed') return o.storms.some((x) => x.id === asking && x.day === s.day) ? 'due' : 'missed';
  if (s.homeDay !== null && s.homeDay <= day) return 'home';
  if (s.lostToStormId && s.lostToStormId !== asking) {
    const storm = o.storms.find((x) => x.id === s.lostToStormId);
    if (storm && storm.day <= day) return 'lost';
  }
  return 'on-board';
}
/** The strip the player is looking for or being asked about is not there until the shutter has closed. */
export function stripShown(s: Strip, day: number, o: OperationsResult, st: Pick<OpsState, 'stop' | 'mode' | 'beat'>): StripShown {
  const { stop, mode, beat: b } = st;
  // The flood: what the pass saw is told after the pass, never while it rains or while she looks.
  if ((stop?.kind === 'event' || (stop?.kind === 'flood-look' && b !== 'told')) && s.day === stop.day) return 'due';
  if (stop?.id === s.id && (mode === 'flying' || b === 'coming' || b === 'framing')) return 'due';
  // Come back after a reload: what waits today has not been answered, so it has not happened yet either.
  const waits = mode === 'ready' ? nextMoment(Math.floor(day) - 1) : null;
  if (waits?.id === s.id) return 'due';
  return stripNow(s, day, o, stop?.kind === 'storm' && b !== 'told' ? stop.id : waits?.kind === 'storm' ? waits.id : null);
}
export function orderNow(o: OperationsResult, day: number): Order | undefined {
  let open: Order | undefined;
  for (const x of o.orders) if (x.opensDay <= day) open = x;
  return open;
}
/** What storms the crew has already answered took from an order, up to a day. */
export function stormCost(o: OperationsResult, order: Order, day: number): { lost: number; missed: number; dates: string[] } {
  const ids = new Set(order.strips.map((s) => s.id));
  const cost = { lost: 0, missed: 0, dates: [] as string[] };
  for (const s of o.storms) {
    if (s.day > day) continue;
    const lost = s.stripsLost.filter((x) => ids.has(x)).length;
    const missed = order.strips.filter((x) => x.status === 'missed' && x.day === s.day).length;
    if (lost + missed) { cost.lost += lost; cost.missed += missed; cost.dates.push(s.date); }
  }
  return cost;
}
export const homeSoFar = (o: OperationsResult, day: number): number => o.orders.reduce((n, x) => n + x.strips.filter((s) => s.homeDay !== null && s.homeDay <= day).length, 0);
export const starsSoFar = (o: OperationsResult, day: number): number => o.orders.reduce((n, x) => n + (x.kind === 'routine' ? x.strips.filter((s) => s.homeDay !== null && s.homeDay <= day).length : x.strips.some((s) => s.homeDay !== null && s.homeDay <= day) ? x.stars : 0), 0);
export type { Order, Strip, Storm, Pass };
if ((import.meta.env?.DEV || import.meta.env?.VITE_QA) && typeof window !== 'undefined') Object.assign(window, { __ops: useOps });
