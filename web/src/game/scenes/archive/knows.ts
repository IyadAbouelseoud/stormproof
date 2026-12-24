// What a crew has learned, read off its own flights. Every line is a result of the engine for a design they flew.
import { sunMonths, type SimResult } from '../../../engineAdapter';
import { livedMonths, pastResult, type PastFlight } from '../../core/mission';

/** Days that really happened: up to the fall, or up to where the record ends. */
export function flownDays(r: SimResult): number {
  const n = r.timeline.findIndex((d) => d.forecast);
  return n > 0 ? n : r.lifetimeDays;
}
export type Lesson = { key: string; params: Record<string, string | number> };
/** Raw values: the sheet formats them. */
export function lessons(past: PastFlight[]): Lesson[] {
  if (!past.length) return [];
  const all = past.map((p) => ({ p, r: pastResult(p), days: flownDays(pastResult(p)) }));
  const out: Lesson[] = [];
  const best = all.reduce((a, b) => (b.days > a.days ? b : a));
  out.push({ key: 'knows.longest', params: { days: best.days, km: best.p.design.orbit.altitudeKm, month: best.r.timeline[0]!.date.slice(0, 7) } });
  // The same mission from two heights: the widest pair says the most.
  let pair: { lo: (typeof all)[number]; hi: (typeof all)[number] } | null = null;
  for (const a of all) for (const b of all) {
    const gap = b.p.design.orbit.altitudeKm - a.p.design.orbit.altitudeKm;
    if (gap > 0 && a.p.design.scenarioId === b.p.design.scenarioId && b.days > a.days && (!pair || gap > pair.hi.p.design.orbit.altitudeKm - pair.lo.p.design.orbit.altitudeKm)) pair = { lo: a, hi: b };
  }
  if (pair) out.push({ key: 'knows.height', params: { a: pair.lo.p.design.orbit.altitudeKm, x: pair.lo.days, b: pair.hi.p.design.orbit.altitudeKm, y: pair.hi.days } });
  const lived = livedMonths(past);
  const months = sunMonths()?.filter((m) => !m.forecast && lived.has(m.month)) ?? [];
  if (months.length) { const top = months.reduce((a, b) => (b.f107 > a.f107 ? b : a)); out.push({ key: 'knows.sun', params: { month: top.month, f107: Math.round(top.f107) } }); }
  return out;
}
export const stormDays = (past: PastFlight[]): number => new Set(past.flatMap((p) => pastResult(p).timeline.filter((d) => !d.forecast && (d.stormKp ?? 0) >= 7).map((d) => d.date))).size;
