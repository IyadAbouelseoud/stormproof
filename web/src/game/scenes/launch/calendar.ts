// The slip: the calendar runs from the planned month to the real one in front of the player.
import { create } from 'zustand';
import type { ISODate } from '../../core/contracts';
import { reducedMotion } from '../../core/settings';

export const useCalendar = create<{ date: ISODate | null; running: boolean }>(() => ({ date: null, running: false }));
const day = (iso: string): number => Date.parse(`${iso}T00:00:00Z`) / 86_400_000;
const iso = (d: number): ISODate => new Date(d * 86_400_000).toISOString().slice(0, 10) as ISODate;
export function runCalendar(from: ISODate, to: ISODate, onTick: () => void): Promise<void> {
  const a = day(from);
  const b = day(to);
  if (b <= a || reducedMotion()) { useCalendar.setState({ date: to, running: false }); return Promise.resolve(); }
  const ms = Math.min(5200, 1400 + (b - a) * 11);
  const t0 = performance.now();
  let month = from.slice(0, 7);
  useCalendar.setState({ date: from, running: true });
  return new Promise((resolve) => {
    const step = (): void => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      const date = iso(Math.round(a + (b - a) * (1 - (1 - k) ** 2)));
      if (date.slice(0, 7) !== month) { month = date.slice(0, 7); onTick(); }
      if (date !== useCalendar.getState().date) useCalendar.setState({ date });
      if (k < 1) setTimeout(step, 60);
      else { useCalendar.setState({ running: false }); resolve(); }
    };
    step();
  });
}
