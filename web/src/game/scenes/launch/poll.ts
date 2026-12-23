// The order of the poll, and what may follow it. Pure.
import type { RoleId } from '../../core/contracts';
import type { Report } from './go';

/** Who speaks next: the Lead is always last. Null when everybody has answered. */
export function nextToSpeak(list: readonly Report[], given: readonly RoleId[]): RoleId | null {
  const open = list.filter((r) => !given.includes(r.role)).map((r) => r.role);
  return open.find((r) => r !== 'systems-lead') ?? open[0] ?? null;
}
/** In a crew the three stations may answer in any order; the final go is the Lead's. */
export const maySpeak = (list: readonly Report[], given: readonly RoleId[], role: RoleId): boolean => !given.includes(role) && (role !== 'systems-lead' || nextToSpeak(list, given) === 'systems-lead');
export type PollEnd = 'open' | 'stopped' | 'go';
/** A no-go stops the launch as soon as it is said. */
export function pollEnd(list: readonly Report[], given: readonly RoleId[]): PollEnd {
  if (list.some((r) => r.verdict === 'hold' && given.includes(r.role))) return 'stopped';
  return list.every((r) => given.includes(r.role)) ? 'go' : 'open';
}
/** Where a stopped launch sends the player: the plan for the rocket, orbit and date; the bench for the rest. */
export const wayBack = (list: readonly Report[]): 'planning' | 'hangar' => (list.some((r) => r.verdict === 'hold' && r.role === 'orbit-comms') ? 'planning' : 'hangar');
