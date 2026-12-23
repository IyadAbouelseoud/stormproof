// The small true things that happen between decisions, so that no stretch of a flight is empty. Every one is read off
// the engine's flight or a dated NASA picture, and only from days that have passed when it is said.
import { orbitPhysics } from '../../../engineAdapter';
import { sunNear } from '../../../skyData';
import type { Flight } from '../../../store';
import type { RoleId } from '../../core/contracts';
import { skyAt } from '../../core/sky';
import type { View } from './views';

export interface SmallEvent {
  day: number;
  key: string;
  from: RoleId;
  params: Record<string, string | number>;
  view?: View;
  cue?: string;
  /** Larger wins when two fall close together. */
  weight: number;
}
/** No two closer than this, and no quiet stretch longer than that. Days. */
export const APART = 9;
export const QUIET = 48;
const GAPS = [5, 12, 25, 50, 100, 200];
const HEIGHTS = [550, 500, 450, 400, 350, 300, 250];

export function smallEvents(f: Flight, last: number): SmallEvent[] {
  const all: SmallEvent[] = [];
  const o = f.truth.operations;
  const t = f.truth.timeline;
  const end = Math.min(last, t.length - 1);
  const start = t[0]!.altitudeKm;
  let below = 0, above = 0, peak = 0, peakDay = -99;
  let low = HEIGHTS.findIndex((h) => h < start - 2);
  const minutes = orbitPhysics(f.design).periodMin;
  for (let day = 1; day < end - 2; day++) {
    const s = skyAt(f, day);
    const gap = s.ghostAltitudeKm === null ? 0 : s.ghostAltitudeKm - s.altitudeKm;
    if (gap >= (GAPS[below] ?? Infinity)) { while (gap >= (GAPS[below] ?? Infinity)) below++; all.push({ day, key: 'ev.gap', from: 'orbit-comms', params: { x: Math.round(gap) }, view: 'outside', weight: 5 }); }
    if (!above && gap <= -4) { above = 1; all.push({ day, key: 'ev.gap_over', from: 'orbit-comms', params: { x: Math.round(-gap) }, view: 'outside', weight: 5 }); }
    if (low >= 0 && s.altitudeKm < (HEIGHTS[low] ?? -1)) { all.push({ day, key: 'ev.height', from: 'orbit-comms', params: { x: HEIGHTS[low]! }, weight: 4 }); low++; }
    // The strongest Sun since launch, when it is a good step stronger.
    if (!s.forecast && s.f107 !== null) {
      if (peak && s.f107 > peak + 12 && day - peakDay > 40) { all.push({ day, key: 'ev.sun_high', from: 'science', params: { x: Math.round(s.f107) }, weight: 3 }); peakDay = day; peak = s.f107; }
      else if (day < 20) peak = Math.max(peak, s.f107);
    }
    if (day % 365 === 0) all.push({ day, key: 'ev.year', from: 'systems-lead', params: { years: day / 365 }, weight: 6 });
    const turns = Math.floor((day * 1440) / minutes / 5000);
    if (turns > Math.floor(((day - 1) * 1440) / minutes / 5000)) all.push({ day, key: 'ev.turns', from: 'power-spacecraft', params: { n: turns * 5000 }, weight: 2 });
    if (day === f.plan.lifetimeDays) all.push({ day, key: 'ev.promise', from: 'systems-lead', params: { days: day }, view: 'outside', weight: 9 });
  }
  for (const x of o?.orders ?? []) if (x.opensDay > 1 && x.opensDay < end - 2 && x.kind === 'routine') all.push({ day: x.opensDay, key: 'ev.order', from: 'science', params: { n: x.n, of: o!.orders.length }, cue: 'radio.open', weight: 8 });

  // Keep the ones that matter apart from each other and from the stops.
  const stops = [...(o?.storms.map((s) => s.day) ?? []), ...(o?.orders.flatMap((x) => x.strips.map((s) => s.day)) ?? [])].filter((d): d is number => d !== null && d <= end);
  const kept: SmallEvent[] = [];
  for (const e of all.sort((a, b) => b.weight - a.weight || a.day - b.day)) {
    if (kept.some((k) => Math.abs(k.day - e.day) < APART) || stops.some((d) => d >= e.day - 1 && d <= e.day + 3)) continue;
    kept.push(e);
  }
  // Fill what is still quiet with the newest picture of the Sun.
  const busy = [0, ...kept.map((e) => e.day), ...stops, end].sort((a, b) => a - b);
  for (let i = 1; i < busy.length; i++) {
    let from = busy[i - 1]!;
    while (busy[i]! - from > QUIET) {
      let day = 0;
      for (let d = from + 14; d <= Math.min(from + QUIET, busy[i]! - 8); d++) if (sunNear(t[d]!.date)?.date === t[d]!.date) { day = d; break; }
      day ||= from + 40;
      const pic = sunNear(t[day]!.date);
      const s = skyAt(f, day);
      if (pic && pic.date <= t[day]!.date && s.f107 !== null) kept.push({ day, key: 'ev.sun', from: 'science', params: { x: Math.round(s.f107) }, weight: 1 });
      else kept.push({ day, key: 'ev.quiet', from: 'power-spacecraft', params: { x: Math.round(s.altitudeKm) }, weight: 1 });
      from = day;
    }
  }
  return kept.sort((a, b) => a.day - b.day);
}
