// The debrief as a sequence. flood: Jeddah's own question first. run: the flight again on the table, ours beside the
// promise. said: the sentence stands. wall: the sheets go up.
import { create } from 'zustand';
import { useMission } from '../../../store';
import { lastDay } from '../../core/mission';
import type { Advice } from './change';

export type Step = 'flood' | 'run' | 'said' | 'wall';
export const COLUMNS = ['flight', 'why', 'photos', 'storms'] as const;
export type Column = (typeof COLUMNS)[number];
interface DebriefState {
  step: Step;
  /** Seconds into the replay. */
  t: number;
  /** Day shown for ours, and for the promise. */
  day: number;
  planDay: number;
  /** How much of the sentence has been said, 0 to 3. */
  beat: 0 | 1 | 2 | 3;
  col: Column;
  advice: Advice | null;
}
export const useDebrief = create<DebriefState>(() => ({ step: 'run', t: 0, day: 0, planDay: 0, beat: 0, col: 'flight', advice: null }));

export function openDebrief(): void {
  const f = useMission.getState().flight;
  useDebrief.setState({ step: f?.truth.eventReplay ? 'flood' : 'run', t: 0, day: 0, planDay: 0, beat: 0, col: 'flight', advice: null });
}
export function finishRun(): void {
  const f = useMission.getState().flight;
  useDebrief.setState({ step: 'said', beat: 3, day: lastDay(), planDay: f ? f.plan.timeline.length - 1 : 0 });
}
/** Day of the mission's event, counted from the first day of flight; null when the flight never saw it. */
export function eventDay(): number | null {
  const f = useMission.getState().flight;
  const e = f?.truth.eventReplay;
  if (!f || !e) return null;
  const i = f.truth.timeline.findIndex((d) => d.date === e.date);
  return i >= 0 ? i : null;
}
