// The slip: the calendar runs from the planned day to the real one in front of the player. The Sun's picture, the season
// on the site and the gap to a date that matters all follow the day it shows.
import { create } from 'zustand';
import type { ISODate } from '../../core/contracts';
import { reducedMotion } from '../../core/settings';

export const useCalendar = create<{ date: ISODate | null; running: boolean }>(() => ({ date: null, running: false }));
const day = (iso: string): number => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;
const iso = (d: number): ISODate => new Date(d * 86_400_000).toISOString().slice(0, 10) as ISODate;
/** Whole days from one date to another; negative once it has gone by. */
export const daysTo = (from: string, to: string): number => Math.round(day(to) - day(from));
/** Time of year, 0 = 1 January. */
export function seasonOf(date: string): number {
  const y = date.slice(0, 4);
  return Math.min(1, Math.max(0, (day(date) - day(`${y}-01-01`)) / 365.25));
}
/** The day the calendar shows at a share of its run: quick at first, slowing into the real day. */
export const dayAt = (from: ISODate, to: ISODate, k: number): ISODate => iso(Math.round(day(from) + (day(to) - day(from)) * (1 - (1 - Math.min(1, Math.max(0, k))) ** 2)));
/** Slow enough that no picture changes more than three times a second. */
export const runSeconds = (from: ISODate, to: ISODate): number => { const d = day(to) - day(from); return d <= 0 ? 0 : Math.min(6.5, 1.8 + d * 0.0125); };

let turn = 0;
let hurried = false;
/** Straight to the real day. */
export const hurryCalendar = (): void => { hurried = true; };
/** `share` = part of the full time it takes: shorter once the player has seen it. */
export function runCalendar(from: ISODate, to: ISODate, onTick: () => void, share = 1): Promise<void> {
  const mine = ++turn;
  const seconds = runSeconds(from, to) * share;
  hurried = false;
  if (seconds === 0 || reducedMotion()) { useCalendar.setState({ date: to, running: false }); return Promise.resolve(); }
  const t0 = performance.now();
  let month = from.slice(0, 7);
  useCalendar.setState({ date: from, running: true });
  return new Promise((resolve) => {
    const step = (): void => {
      if (mine !== turn) { resolve(); return; } // the player has left, or a newer run has taken over
      const k = hurried ? 1 : Math.min(1, (performance.now() - t0) / (seconds * 1000));
      const date = dayAt(from, to, k);
      if (date.slice(0, 7) !== month) { month = date.slice(0, 7); onTick(); }
      if (date !== useCalendar.getState().date) useCalendar.setState({ date });
      if (k < 1) setTimeout(step, 50);
      else { useCalendar.setState({ running: false }); resolve(); }
    };
    step();
  });
}
export function stopCalendar(): void { turn++; useCalendar.setState({ date: null, running: false }); }
