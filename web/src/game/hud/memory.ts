// What this crew remembers from its earlier flights of the same mission, said on the loop on the very day it is true.
// Nothing here is known before the clock reaches it, and a first flight has nothing to remember.
import { useEffect } from 'react';
import { useClock } from '../core/clock';
import { useDirector } from '../core/director';
import { pastResult, useGame } from '../core/mission';
import { useMission } from '../../store';
import { say, useLoop } from './kit';

export interface Memory { day: number; key: string; params: Record<string, number> }
/** `flights`: how long each earlier flight of this mission lasted and whether it fell, oldest first. */
export function memories(flights: { days: number; fell: boolean }[], end: number): Memory[] {
  if (!flights.length) return [];
  const out: Memory[] = [];
  const last = flights.at(-1)!;
  const best = Math.max(...flights.map((f) => f.days));
  if (last.fell && last.days < best) out.push({ day: last.days, key: 'mem.last', params: { day: last.days } });
  if (flights.every((f) => f.fell)) out.push({ day: best + 1, key: flights.length > 1 ? 'mem.record' : 'mem.further', params: { day: best + 1, n: flights.length } });
  return out.filter((m) => m.day > 5 && m.day < end - 3);
}
export function useMemories(): void {
  const scene = useDirector((s) => s.scene);
  const flight = useMission((s) => s.flight);
  useEffect(() => {
    if (scene !== 'orbit' || !flight) return undefined;
    const before = useGame.getState().past.filter((p) => p.design.scenarioId === flight.design.scenarioId).map(pastResult);
    let left = memories(before.map((r) => ({ days: Math.round(r.lifetimeDays), fell: r.outcome.kind === 'reentered' })), flight.truth.timeline.length);
    const from = useClock.getState().day;
    left = left.filter((m) => m.day > from);
    if (!left.length) return undefined;
    return useClock.subscribe((c) => {
      const m = left[0];
      if (!m || c.day < m.day) return;
      // Somebody is speaking or being asked: wait a little, then let it go rather than say it late.
      if (c.day > m.day + (m.key === 'mem.last' ? 6 : 12 * Math.max(1, c.speed))) { left = left.slice(1); return; }
      if (!c.playing || c.holds.length || useLoop.getState().lines.length) return;
      left = left.slice(1);
      say(m.key, 'systems-lead', { ...m.params, day: Math.floor(c.day) });
    });
  }, [scene, flight]);
}
