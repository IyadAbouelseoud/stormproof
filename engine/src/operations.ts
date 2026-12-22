/**
 * Player operations in orbit (v2): photo orders, strips, storm calls. Rules: docs/GAME.md, "Rules in orbit".
 * Fields and worked examples: docs/handoff/engine.md.
 *
 * Runs only when the design carries `ops`. It reads the finished flight (altitude, dates, flood looks) and never
 * changes it: decisions touch data and pictures, not lifetime, density or the score formula.
 *
 * Order of a day, the same as the daily data model in flight.ts: storms first, on what was on board overnight; then
 * passes and radio contacts in the order they happen.
 */
import type { Part, Scenario } from './catalog';
import type {
  EventReplay, FitVerdict, GroundContact, ISODate, MissionDesign, Msg, OperationsPlan, OperationsResult, OpsCommand, OpsMoment,
  OrbitType, PhotoOrder, SimResult, StormMoment, StormPolicy, Strip, StripAction, TargetPass, TimelineDay,
} from './contracts';
import {
  AFTER_EVENT_DAYS, ELEVATION_MASK_DEG, FUNDA_LAT_DEG, FUNDA_LON_DEG, MIN_SUN_ELEVATION_DEG, ORDERS, ORDERS_AFTER_EVENT, STRIPS_PER_ORDER, STRIP_SPACING_DAYS, TARGET_LAT_DEG, TARGET_LON_DEG,
} from './constants';
import { dayNum, isoOf } from './dates';
import { cameraKind, lookSwathKm } from './event';
import { RESET_CHANCE, type Storm, type StormAlert, type StormOutcome } from './events';
import { msg, r1 } from './msg';
import { siteOverflights, SSO_SOUTHBOUND_LOCAL_H, sunElevationDeg } from './passes';
import { createRng } from './rng';

// ---------------------------------------------------------------------------
// Storms
// ---------------------------------------------------------------------------

/** Would this storm reset the computer if ridden out? Depends on the seed and the storm id, nothing else. */
export function stormResets(seed: number, stormId: string): boolean {
  let h = (0x811c9dc5 ^ (seed >>> 0)) >>> 0;
  for (let i = 0; i < stormId.length; i++) h = Math.imul(h ^ stormId.charCodeAt(i), 0x01000193) >>> 0;
  return createRng(h).next() < RESET_CHANCE;
}

const isPolicy = (v: unknown): v is StormPolicy => v === 'ride-out' || v === 'safe-mode';
const isAction = (v: unknown): v is StripAction => v === 'hold' || v === 'send';
const own = <T>(o: Record<string, T> | undefined, k: string): T | undefined => (o && Object.hasOwn(o, k) ? o[k] : undefined);

export interface OpsStorm extends StormAlert {
  policy: StormPolicy;
  decided: boolean;
  reset: boolean;
}

/** Each alert answered by its own decision, or by the standing order. */
export function resolveOpsStorms(alerts: StormAlert[], ops: OperationsPlan, seed: number): OpsStorm[] {
  const standing = isPolicy(ops.standingOrder) ? ops.standingOrder : 'ride-out';
  return alerts.map((a) => {
    const d = own(ops.storms, a.id);
    const policy = isPolicy(d) ? d : standing;
    return { ...a, policy, decided: isPolicy(d), reset: policy === 'ride-out' && stormResets(seed, a.id) };
  });
}

/** Per day, for the daily data model: any storm in safe mode switches the camera off, any reset wipes the buffer. */
export function stormDays(storms: OpsStorm[]): StormOutcome[] {
  const byDay = new Map<number, StormOutcome>();
  for (const s of storms) {
    const o = byDay.get(s.day) ?? { day: s.day, payloadOff: false, bufferLost: false };
    byDay.set(s.day, { day: s.day, payloadOff: o.payloadOff || s.policy === 'safe-mode', bufferLost: o.bufferLost || s.reset });
  }
  return [...byDay.values()];
}

// ---------------------------------------------------------------------------
// The flight's operations
// ---------------------------------------------------------------------------

export interface OperationsInputs {
  design: MissionDesign;
  scenario: Scenario;
  camera: Part;
  pointing: Part;
  fit: FitVerdict[];
  timeline: TimelineDay[];
  /** The satellite came down inside this record (false: still flying when it ends). */
  reentered: boolean;
  storms: OpsStorm[];
  /** The whole storm record, to tell an unknown id from one outside this flight. */
  stormRecord: Storm[];
  /** Everyday data wiped on a reset day, MB, by day of flight. */
  wipedMB: Map<number, number>;
  event: EventReplay | undefined;
  gaugeMinPerDay: number;
}

const PASS_WHY = {
  light: msg('ops.pass.light', 'Daylight pass: the camera can take a strip.'),
  radar: msg('ops.pass.radar', 'The radar can look by day or night.'),
  dark: msg('ops.pass.dark', 'Night pass: the camera needs daylight.'),
  power: msg('ops.pass.power', 'Not enough power or data margin to take a picture.'),
};

function contactsOf(type: OrbitType, altKm: number[], iso: (day: number) => ISODate): GroundContact[] {
  return siteOverflights({ type, altKm, latDeg: FUNDA_LAT_DEG, lonDeg: FUNDA_LON_DEG, reach: { maskDeg: ELEVATION_MASK_DEG } }).map((c) => {
    const minute = r1(Math.max(0, c.startMin));
    return { id: `c-${c.day}-${Math.round(minute)}`, day: c.day, date: iso(c.day), minute, durationMin: r1(c.durationMin) };
  });
}

function passesOf(x: OperationsInputs, altKm: number[], start: number, windowFrom: number, windowTo: number): TargetPass[] {
  const lat = x.scenario.targetLatDeg ?? TARGET_LAT_DEG;
  const lon = x.scenario.targetLonDeg ?? TARGET_LON_DEG;
  const type = x.design.orbit.type;
  const radar = cameraKind(x.camera) === 'radar';
  // The same condition as the flood looks (event.ts).
  const powered = ['power', 'energy', 'data'].every((c) => x.fit.find((f) => f.check === c)?.pass ?? false);
  const out: TargetPass[] = siteOverflights({
    type, altKm, latDeg: lat, lonDeg: lon, reach: { halfSwathKm: (alt) => lookSwathKm(x.camera, x.pointing, alt) / 2 },
  }).filter((p) => p.day < windowFrom || p.day > windowTo).map((p) => {
    const minute = r1(Math.max(0, p.midMin));
    const daylight = sunElevationDeg(start + p.day + p.midMin / 1440, lat, lon) >= MIN_SUN_ELEVATION_DEG;
    return {
      id: `p-${p.day}-${Math.round(minute)}`, day: p.day, date: isoOf(start + p.day), minute, daylight, source: 'orbit',
      usable: powered && (radar || daylight),
      why: !powered ? PASS_WHY.power : radar ? PASS_WHY.radar : daylight ? PASS_WHY.light : PASS_WHY.dark,
    };
  });
  // The flood looks: the day is the replay's; the minute follows from the orbit's local time over the target.
  x.event?.looks.forEach((l, i) => {
    const lookDay = dayNum(l.date);
    const day = lookDay - start;
    const utc = (localH: number): number => ((((localH - lon / 15) * 60) % 1440) + 1440) % 1440;
    const seeded = Math.max(0, Math.min(1439, (l.days - (lookDay - dayNum(x.event!.date))) * 1440));
    const morning = utc(SSO_SOUTHBOUND_LOCAL_H);
    const night = utc(SSO_SOUTHBOUND_LOCAL_H + 12);
    let at = seeded; // a radar on the 51.6 deg orbit
    if (!radar) at = type === 'SSO' ? morning : utc(12);
    else if (type === 'SSO') at = Math.abs(seeded - morning) <= Math.abs(seeded - night) ? morning : night;
    const minute = r1(at);
    out.push({
      id: `flood-${i + 1}`, day, date: l.date, minute, source: 'event', usable: l.usable, why: l.why,
      daylight: sunElevationDeg(lookDay + minute / 1440, lat, lon) >= MIN_SUN_ELEVATION_DEG,
    });
  });
  return out.sort((a, b) => a.day - b.day || a.minute - b.minute);
}

interface OpenOrder {
  o: PhotoOrder;
  /** First day on which this order can no longer take a picture. */
  until: number;
  /** Index of the next strip to take, and the first day it may be taken. */
  next: number;
  notBefore: number;
}

export function operations(x: OperationsInputs): OperationsResult {
  const { design, scenario, timeline } = x;
  const ops: OperationsPlan = design.ops ?? { standingOrder: 'ride-out' };
  const start = dayNum(timeline[0]!.date);
  const iso = (day: number): ISODate => isoOf(start + day);
  const last = timeline.length - 1;
  // The re-entry day itself has no propagated passes or contacts.
  const flown = x.reentered ? last : last + 1;
  const altKm = timeline.slice(0, flown).map((t) => t.altitudeKm);

  // ---- the flood window: only the replay's looks count on those days ----
  const eventDay = scenario.event ? dayNum(scenario.event.date) - start : null;
  const eventDate = scenario.event?.date ?? '';
  const window = scenario.lookWindowDays ?? 0;
  const contacts = contactsOf(design.orbit.type, altKm, iso);
  const passes = passesOf(x, altKm, start, eventDay ?? Infinity, eventDay === null ? -Infinity : eventDay + window);

  // ---- orders ----
  const routine = eventDay === null ? ORDERS : ORDERS - 1;
  const beforeFlood = eventDay !== null && eventDay >= 0;
  // Launched too late for the flood: the same number of routine orders, over the time the mission asks for.
  const span = beforeFlood ? eventDay : scenario.lifetimeMinDays;
  const makeOrder = (n: number, kind: PhotoOrder['kind'], opensDay: number, count: number, phase?: PhotoOrder['phase']): PhotoOrder => ({
    id: `o${n}`, n, kind, ...(phase ? { phase } : {}), opensDay, opensDate: iso(opensDay), closedDay: null,
    strips: Array.from({ length: count }, (_, i): Strip => ({
      id: `o${n}-s${i + 1}`, orderId: `o${n}`, n: i + 1, passId: null, day: null, date: null, action: i + 1 === count ? 'send' : 'hold',
      decided: false, status: 'not-reached', homeDay: null, lostToStormId: null, why: PASS_WHY.light,
    })),
    stripsHome: 0, status: 'never', stars: 0,
  });
  const orders = Array.from({ length: routine }, (_, k) => makeOrder(k + 1, 'routine', Math.round((k * span) / routine), STRIPS_PER_ORDER, eventDay === null ? undefined : beforeFlood ? 'before' : 'after'));
  if (eventDay !== null) {
    orders.push(makeOrder(ORDERS, 'flood', eventDay, Math.min(STRIPS_PER_ORDER, x.event?.looks.length ?? 0)));
    const after = eventDay + window + 1;
    if (beforeFlood) for (let k = 0; k < ORDERS_AFTER_EVENT; k++) orders.push(makeOrder(ORDERS + 1 + k, 'routine', after + Math.round((k * AFTER_EVENT_DAYS) / ORDERS_AFTER_EVENT), STRIPS_PER_ORDER, 'after'));
  }
  // An order is open until the next one opens (the flood order comes last in the list when it was missed).
  const until = orders.map((o, i) => orders.slice(i + 1).find((q) => q.opensDay >= o.opensDay)?.opensDay ?? Infinity);

  // ---- the flight, day by day ----
  const storms: StormMoment[] = [];
  const now: { open: OpenOrder | null; /** `going` strips leave at the next contact. */ onBoard: { s: Strip; going: boolean }[] } = { open: null, onBoard: [] };
  let [nextOrder, ip, ic, is] = [0, 0, 0, 0];
  const close = (day: number): void => {
    const c = now.open;
    if (!c) return;
    c.o.closedDay = day;
    for (const b of now.onBoard) if (b.s.orderId === c.o.id) b.going = true;
    now.open = null;
  };
  /** The pass the open order would photograph next, if it falls on `day`. */
  const due = (day: number): TargetPass | null => {
    const c = now.open;
    if (!c || day < c.notBefore) return null;
    for (let i = ip; i < passes.length && passes[i]!.day === day; i++) {
      const p = passes[i]!;
      if (c.o.kind === 'flood' ? p.source === 'event' : p.source === 'orbit' && p.usable) return p;
    }
    return null;
  };

  for (let day = 0; day <= last; day++) {
    if (now.open && day >= now.open.until) close(day);
    while (nextOrder < orders.length && orders[nextOrder]!.opensDay <= day) {
      const o = orders[nextOrder]!;
      nextOrder += 1;
      if (o.opensDay < 0 || (o.kind === 'routine' && day >= flown)) continue; // flood before the launch; or she is falling today
      close(day);
      now.open = { o, until: until[o.n - 1]!, next: 0, notBefore: day };
      o.status = 'empty';
      if (o.strips.length === 0 || until[o.n - 1]! <= day) close(day);
    }

    let cameraOff = false;
    let wipedToday = false;
    for (; is < x.storms.length && x.storms[is]!.day - start === day; is++) {
      const s = x.storms[is]!;
      const risk = now.onBoard.map((b) => b.s.id);
      const pass = cameraOff ? null : due(day);
      if (s.reset) {
        for (const b of now.onBoard) {
          b.s.status = 'lost';
          b.s.lostToStormId = s.id;
          b.s.why = msg('ops.strip.storm', `Wiped on ${iso(day)}: the computer reset in the storm.`, { date: iso(day) });
        }
        now.onBoard = [];
      }
      storms.push({
        id: s.id, day, date: iso(day), kp: r1(s.kp), stripsAtRisk: risk, passAtStake: pass?.id ?? null, stops: risk.length > 0 || pass !== null,
        policy: s.policy, decided: s.decided, reset: s.reset, stripsLost: s.reset ? risk : [],
        dataLostMB: s.reset && !wipedToday ? r1(x.wipedMB.get(day) ?? 0) : 0,
      });
      if (s.reset) wipedToday = true;
      if (s.policy === 'safe-mode') cameraOff = true;
    }

    for (;;) {
      const p = passes[ip]?.day === day ? passes[ip]! : null;
      const c = contacts[ic]?.day === day ? contacts[ic]! : null;
      if (c && (!p || c.minute <= p.minute)) {
        // A strip leaves at the first contact that starts after its pass.
        for (const b of now.onBoard) if (b.going) {
          b.s.status = 'home';
          b.s.homeDay = day;
          b.s.why = msg('ops.strip.home', `Came down at Funda on ${c.date}.`, { date: c.date });
        }
        now.onBoard = now.onBoard.filter((b) => !b.going);
        ic += 1;
        continue;
      }
      if (!p) break;
      const c0 = now.open;
      if (c0 && due(day) === p) {
        const s = c0.o.strips[c0.next]!;
        const lastOne = c0.next === c0.o.strips.length - 1;
        s.passId = p.id;
        s.day = day;
        s.date = p.date;
        let send = lastOne;
        if (cameraOff || !p.usable) {
          s.status = 'missed';
          s.why = cameraOff ? msg('ops.strip.safe', `No picture on ${p.date}: the camera was off in safe mode.`, { date: p.date }) : p.why;
        } else {
          const said = own(ops.strips, s.id);
          if (!lastOne && isAction(said)) s.action = said;
          s.decided = said === s.action;
          send = s.action === 'send';
          s.status = 'on-board';
          s.why = msg('ops.strip.on_board', `Taken on ${p.date}, still on board.`, { date: p.date });
          now.onBoard.push({ s, going: false });
        }
        c0.next += 1;
        c0.notBefore = day + (c0.o.kind === 'flood' ? 0 : STRIP_SPACING_DAYS);
        if (send) close(day);
      }
      ip += 1;
    }
  }
  const endDate = iso(last);
  if (x.reentered) for (const b of now.onBoard) {
    b.s.status = 'lost';
    b.s.why = msg('ops.strip.fell', `Still on board when the satellite came down on ${endDate}.`, { date: endDate });
  }

  // ---- results of the orders ----
  for (const o of orders) {
    o.stripsHome = o.strips.filter((s) => s.status === 'home').length;
    const reached = o.status !== 'never';
    for (const s of o.strips) if (s.status === 'not-reached') {
      if (o.closedDay === null) {
        s.why = x.reentered ? msg('ops.strip.gone', `The satellite came down on ${endDate}, before this picture.`, { date: endDate })
          : msg('ops.strip.record_end', `The record ends on ${endDate}, before this picture.`, { date: endDate });
      } else {
        s.why = o.strips.some((q) => q.n < s.n && q.action === 'send') ? msg('ops.strip.closed', 'The order was closed before this picture.')
          : msg('ops.strip.no_pass', 'No usable pass came before the next order.');
      }
    }
    if (o.kind === 'flood') {
      const home = o.strips.find((s) => s.status === 'home');
      const launched = timeline[0]!.date;
      o.stars = home ? Math.max(1, 3 - (home.day! - o.opensDay)) : 0;
      if (reached) o.status = home ? 'filled' : 'empty';
      if (o.opensDay < 0) o.why = msg('ops.order.flood_late', `Launched on ${launched}, after the flood of ${eventDate}.`, { launch: launched, date: eventDate });
      else if (!reached) o.why = msg('ops.order.flood_fell', `Came down on ${endDate}, before the flood of ${eventDate}.`, { reentry: endDate, date: eventDate });
      else if (home) o.why = msg('ops.order.flood_home', `Looked on ${home.date!} and sent the picture home.`, { date: home.date! });
      else if (o.strips.length === 0) o.why = msg('ops.order.flood_no_pass', `No pass over the city within ${window} days of the flood.`, { days: window });
      else if (o.strips.some((s) => s.status === 'lost' || s.status === 'on-board')) o.why = msg('ops.order.flood_lost', 'The picture was taken but never reached the ground.');
      else o.why = msg('ops.order.flood_blind', 'Passed over the city, but no pass gave a useful picture.');
    } else {
      o.stars = o.stripsHome;
      if (reached) o.status = o.stripsHome === o.strips.length ? 'filled' : o.stripsHome > 0 ? 'part-filled' : 'empty';
      if (!reached) {
        o.why = x.reentered ? msg('ops.order.never', `The satellite came down on ${endDate}, before this order.`, { date: endDate })
          : msg('ops.order.record_end', `The record ends on ${endDate}, before this order.`, { date: endDate });
      } else if (o.stripsHome > 0) o.why = msg('ops.order.home', `${o.stripsHome} of ${o.strips.length} pictures came home.`, { home: o.stripsHome, of: o.strips.length });
      else o.why = msg('ops.order.empty', 'No picture came home for this order.');
    }
  }

  const strips = orders.flatMap((o) => o.strips);
  const minutes = contacts.reduce((s, c) => s + c.durationMin, 0);
  return {
    passes, contacts, orders, storms,
    commands: answers(ops, strips, storms, x.stormRecord, start, last),
    totals: {
      stripsHome: strips.filter((s) => s.status === 'home').length,
      stripsLost: strips.filter((s) => s.status === 'lost').length,
      stars: orders.reduce((s, o) => s + o.stars, 0),
      maxStars: orders.length * 3,
      ordersFilled: orders.filter((o) => o.status === 'filled').length,
    },
    contactCheck: { gaugeMinPerDay: r1(x.gaugeMinPerDay), propagatedMinPerDay: r1(flown > 0 ? minutes / flown : 0) },
  };
}

/** One answer per decision in the plan. */
function answers(ops: OperationsPlan, strips: Strip[], storms: StormMoment[], record: Storm[], start: number, last: number): OpsCommand[] {
  const out: OpsCommand[] = [];
  const say = (target: string, command: OpsCommand['command'], status: OpsCommand['status'], reason: Msg): void => void out.push({ target, command, status, reason });
  const bad = msg('ops.cmd.unreadable', 'This decision could not be read.');
  for (const [id, v] of Object.entries(ops.storms ?? {})) {
    const flownThrough = storms.some((s) => s.id === id);
    const s = record.find((q) => q.id === id);
    const day = s ? dayNum(s.date) - start : 0;
    if (!isPolicy(v)) say(id, v, 'refused', bad);
    else if (flownThrough) say(id, v, 'accepted', v === 'safe-mode' ? msg('ops.cmd.safe', 'Safe mode for that day: camera off, memory safe.') : msg('ops.cmd.ride', 'Rode it out with the camera on.'));
    else if (!s) say(id, v, 'refused', msg('ops.cmd.storm_unknown', 'No storm with this name is in the record.'));
    else if (day < 0 || day > last) say(id, v, 'missed', msg('ops.cmd.storm_absent', `The satellite was not flying on ${s.date}.`, { date: s.date }));
    else say(id, v, 'refused', msg('ops.cmd.storm_quiet', 'This storm raised no alert.'));
  }
  for (const [id, v] of Object.entries(ops.strips ?? {})) {
    const s = strips.find((q) => q.id === id);
    if (!isAction(v)) say(id, v, 'refused', bad);
    else if (!s) say(id, v, 'refused', msg('ops.cmd.strip_unknown', 'No picture with this name is in the orders.'));
    else if (s.action !== v && s.passId !== null && s.status !== 'missed') say(id, v, 'refused', msg('ops.cmd.strip_last', 'The last picture of an order sends by itself.'));
    else if (s.status === 'not-reached') say(id, v, 'missed', msg('ops.cmd.strip_absent', 'This picture was never due.'));
    else if (s.status === 'missed') say(id, v, 'missed', msg('ops.cmd.strip_none', 'No picture was taken on that pass.'));
    else say(id, v, 'accepted', v === 'send' ? msg('ops.cmd.send', 'Sent home at the next contact, and the order closed.') : msg('ops.cmd.hold', 'Kept on board for the next picture.'));
  }
  return out;
}

// ---------------------------------------------------------------------------
// Playing a flight: what comes next, and a design with one more decision
// ---------------------------------------------------------------------------

/**
 * Everything that needs the player, in time order, ending with 'end'. Storms with nothing at stake are left out
 * unless everyStorm is set. Decided moments stay in the list, marked.
 */
export function momentsOf(r: SimResult, opts: { everyStorm?: boolean } = {}): OpsMoment[] {
  const o = r.operations;
  const last = r.timeline.length - 1;
  const out: OpsMoment[] = [];
  if (o) {
    const perDay = new Map<number, number>();
    for (const s of o.storms) {
      // Storms come first in their day; a second one the same day follows the first.
      const k = (perDay.get(s.day) ?? 0) + 1;
      perDay.set(s.day, k);
      if (s.stops || opts.everyStorm) out.push({ kind: 'storm', id: s.id, day: s.day, at: s.day + k * 1e-6, decided: s.decided });
    }
    const pass = new Map(o.passes.map((p) => [p.id, p]));
    // Just after the storms of the day, however early the pass; a strip's choice just after the look itself.
    const at = (p: TargetPass, k: number): number => p.day + 1e-5 + (p.minute + 0.005 * k) / 1440;
    for (const p of o.passes) if (p.source === 'event') out.push({ kind: 'flood-look', id: p.id, day: p.day, at: at(p, 0) });
    for (const q of o.orders) for (const s of q.strips) {
      if (s.passId === null || s.status === 'missed' || s.n === q.strips.length) continue;
      out.push({ kind: 'strip', id: s.id, day: s.day!, at: at(pass.get(s.passId)!, 1), decided: s.decided });
    }
  }
  out.sort((a, b) => a.at! - b.at!);
  out.push({ kind: 'end', id: 'end', day: last, at: last + 0.99999 });
  return out;
}

/**
 * The next moment after a point in the flight: a moment you just handled, or a (fractional) day since launch.
 * Start with -1. Null after the end.
 */
export function nextMoment(r: SimResult, after: number | OpsMoment, opts: { everyStorm?: boolean } = {}): OpsMoment | null {
  const t = typeof after === 'number' ? after : (after.at ?? after.day);
  return momentsOf(r, opts).find((m) => m.at! > t) ?? null;
}

/** The design flown with player operations: the standing order given, or its team vote, or ride it out. */
export function withOperations(d: MissionDesign, standingOrder?: StormPolicy): MissionDesign {
  if (d.ops && standingOrder === undefined) return d;
  return { ...d, ops: { ...d.ops, standingOrder: standingOrder ?? d.stormPolicy ?? 'ride-out' } };
}

export function withStormDecision(d: MissionDesign, stormId: string, policy: StormPolicy): MissionDesign {
  const ops = withOperations(d).ops!;
  return { ...d, ops: { ...ops, storms: { ...ops.storms, [stormId]: policy } } };
}

export function withStripDecision(d: MissionDesign, stripId: string, action: StripAction): MissionDesign {
  const ops = withOperations(d).ops!;
  return { ...d, ops: { ...ops, strips: { ...ops.strips, [stripId]: action } } };
}

/**
 * A new standing order from `fromDay` on. Storms already met keep what they got: each is written down as its own
 * decision first, so the past does not change.
 */
export function withStandingOrder(d: MissionDesign, r: SimResult, fromDay: number, policy: StormPolicy): MissionDesign {
  const past = (r.operations?.storms ?? []).filter((s) => s.day < fromDay).map((s) => [s.id, s.policy] as const);
  const ops = withOperations(d).ops!;
  return { ...d, ops: { ...ops, standingOrder: policy, storms: { ...ops.storms, ...Object.fromEntries(past) } } };
}
