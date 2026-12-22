// Time in orbit. One clock; everything reads it. Holds stack: it runs only when nobody holds it.
import { create } from 'zustand';
import type { FlightClock } from './contracts';

/** Days per second at 1x, and the steps the player can pick. game-balanced: a three-year flight at 1x is about five minutes of flying plus the stops. */
export const BASE_RATE = 4;
export const SPEEDS = [0.25, 1, 3, 8] as const;

interface ClockState {
  day: number;
  speed: number;
  playing: boolean;
  holds: { id: number; reason: string }[];
  /** The clock runs to this day and no further (the next moment, or the end). */
  stopAt: number | null;
}
export const useClock = create<ClockState>(() => ({ day: 0, speed: 1, playing: false, holds: [], stopAt: null }));

let nextId = 1;
const arrivals = new Set<(day: number) => void>();

export const flightClock: FlightClock & {
  play(): void;
  pause(): void;
  toggle(): void;
  setSpeed(x: number): void;
  seek(day: number): void;
  runTo(day: number | null): void;
  /** Called when the clock reaches the day given to runTo. */
  onArrive(fn: (day: number) => void): () => void;
  readonly held: boolean;
} = {
  get day() { return useClock.getState().day; },
  set day(v) { useClock.setState({ day: v }); },
  get rate() { return useClock.getState().speed * BASE_RATE; },
  set rate(v) { useClock.setState({ speed: v / BASE_RATE }); },
  get playing() { const s = useClock.getState(); return s.playing && !s.holds.length; },
  set playing(v) { useClock.setState({ playing: v }); },
  get held() { return useClock.getState().holds.length > 0; },
  holdFor(reason) {
    const id = nextId++;
    useClock.setState((s) => ({ holds: [...s.holds, { id, reason }] }));
    return () => useClock.setState((s) => (s.holds.some((h) => h.id === id) ? { holds: s.holds.filter((h) => h.id !== id) } : s));
  },
  play: () => useClock.setState({ playing: true }),
  pause: () => useClock.setState({ playing: false }),
  toggle: () => useClock.setState((s) => ({ playing: !s.playing })),
  setSpeed: (speed) => useClock.setState({ speed }),
  seek: (day) => useClock.setState({ day: Math.max(0, day) }),
  runTo: (stopAt) => useClock.setState({ stopAt }),
  onArrive: (fn) => { arrivals.add(fn); return () => { arrivals.delete(fn); }; },
};

export function resetClock(day = 0): void {
  useClock.setState({ day, speed: 1, playing: false, holds: [], stopAt: null });
}

/** Advance by real seconds. Slows into a stop so the moment is seen coming, and never steps over it. */
export function tickClock(dt: number): void {
  const s = useClock.getState();
  if (!s.playing || s.holds.length || dt <= 0) return;
  let rate = s.speed * BASE_RATE;
  if (s.stopAt !== null) {
    const left = s.stopAt - s.day;
    if (left <= 0) return;
    rate *= Math.min(1, Math.max(0.12, left / (rate * 0.9)));
    const day = s.day + rate * Math.min(dt, 0.1);
    if (day >= s.stopAt - 1e-6) {
      useClock.setState({ day: s.stopAt });
      for (const fn of [...arrivals]) fn(s.stopAt);
      return;
    }
    useClock.setState({ day });
    return;
  }
  useClock.setState({ day: s.day + rate * Math.min(dt, 0.1) });
}
