/** Prompt H7: challenge cards (content/demo/challenges.json) and their pure check against a SimResult. */
import { create } from 'zustand';
import type { SimResult } from '@stormproof/engine';
import challengesJson from '../../content/demo/challenges.json';

export type ChallengeRule =
  | { kind: 'reentryAfter'; date: string; maxCostUsd: number }
  | { kind: 'allGoals'; launchYear?: number; launchMonth?: string }
  /** Every check passes, the five-year rule too, and each limit that is given is kept. Dates are the planned launch. */
  | {
    kind: 'limits'; launchFrom?: string; launchTo?: string; maxAltitudeKm?: number; maxCostUsd?: number;
    /** Still in orbit when this day is over. */
    upOn?: string;
    minDays?: number;
    goals?: boolean;
    /** A useful look at the event at all, or on its own day. */
    look?: 'useful' | 'on-the-day';
  };

export interface Challenge {
  id: string;
  rule: ChallengeRule;
  title: { en: string; ar: string };
  text: { en: string; ar: string };
  start: string;
  solution: string;
}

const FILE = challengesJson as unknown as { challenges: Challenge[]; angola_more: Challenge[]; jeddah: Challenge[] };
/** The first three Angola challenges: what the classic screens list. */
export const CHALLENGES = FILE.challenges;
export const JEDDAH_CHALLENGES = FILE.jeddah;
/** All of them, for the briefing board. */
export const ALL_CHALLENGES: readonly Challenge[] = [...CHALLENGES, ...FILE.angola_more, ...JEDDAH_CHALLENGES];
/** The embroidered patch a challenge is given: its own, or its mission's until it has one. */
export const patchOf = (id: string): string => (CHALLENGES.some((c) => c.id === id) ? id : JEDDAH_CHALLENGES.some((c) => c.id === id) || id === 'free-jeddah' ? 'jeddah-flood' : ALL_CHALLENGES.some((c) => c.id === id) || id === 'free-angola' ? 'angola' : id);

/** Reentry date, or the predicted one when still flying (forecast end counts as later than any date). */
const endDate = (r: SimResult): string =>
  r.outcome.kind === 'reentered' ? r.outcome.date : r.outcome.kind === 'alive' ? r.outcome.predictedReentry : '9999-12-31';

export function challengeMet(c: Challenge, r: SimResult): boolean {
  const rule = c.rule;
  if (rule.kind === 'reentryAfter') return endDate(r) > rule.date && r.gauges.budget.value <= rule.maxCostUsd;
  if (rule.kind === 'limits') {
    const planned = r.design.launchDate;
    const look = r.eventReplay?.looks.find((l) => l.usable);
    return r.fit.every((f) => f.pass)
      && (!rule.launchFrom || planned >= rule.launchFrom) && (!rule.launchTo || planned <= rule.launchTo)
      && (!rule.maxAltitudeKm || r.design.orbit.altitudeKm <= rule.maxAltitudeKm)
      && (!rule.maxCostUsd || r.gauges.budget.value <= rule.maxCostUsd)
      && (!rule.upOn || endDate(r) > rule.upOn)
      && (!rule.minDays || r.lifetimeDays >= rule.minDays)
      && (!rule.look || (look !== undefined && (rule.look === 'useful' || look.date === r.eventReplay!.date)))
      && (!rule.goals || r.score.requirements.every((q) => q.met));
  }
  const plannedYear = Number(r.design.launchDate.slice(0, 4));
  if (rule.launchYear !== undefined && plannedYear !== rule.launchYear) return false;
  if (rule.launchMonth !== undefined && !r.design.launchDate.startsWith(rule.launchMonth)) return false;
  return r.score.requirements.every((q) => q.met);
}

export const useChallenge = create<{ active: string | null; setActive: (id: string | null) => void }>((set) => ({
  active: null,
  setActive: (active) => set({ active }),
}));
