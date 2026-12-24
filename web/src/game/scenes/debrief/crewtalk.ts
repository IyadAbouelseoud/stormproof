// Who called what, for a crew of two to four. What riding a storm would really have done is worked out by the engine,
// also for the storms the crew sat out, so "told you so" is earned.
import { simulate, withStormDecision, type SimResult } from '../../../engineAdapter';
import { ROLES, majority, type Votes } from '../../../store';
import type { RoleId } from '../../core/contracts';

export interface Call { id: string; date: string; votes: Votes; did: 'ride-out' | 'safe-mode'; right: 'ride-out' | 'safe-mode' }
export type Award = 'told_you' | 'all_right' | 'nerve' | 'umbrella' | 'all_wrong' | 'odd_one' | 'steady';
export interface Verdict { role: RoleId; award: Award; right: number; of: number }

export function calls(truth: SimResult, votes: Record<string, Votes>): Call[] {
  return (truth.operations?.storms ?? []).flatMap((s) => {
    const v = votes[s.id];
    if (!v || !Object.keys(v).length) return [];
    let resets = s.reset;
    if (s.policy === 'safe-mode') resets = simulate(withStormDecision(truth.design, s.id, 'ride-out')).operations?.storms.find((x) => x.id === s.id)?.reset ?? false;
    return [{ id: s.id, date: s.date, votes: v, did: s.policy, right: resets ? 'safe-mode' : 'ride-out' }];
  });
}
/** One line for each person who voted. The rarest and the sharpest first; nobody gets the same joke twice if it can be helped. */
export function awards(list: Call[]): Verdict[] {
  const used = new Set<Award>();
  return ROLES.flatMap((role) => {
    const mine = list.filter((c) => c.votes[role]);
    if (!mine.length) return [];
    const right = mine.filter((c) => c.votes[role] === c.right).length;
    const alone = (c: Call): boolean => ROLES.filter((r) => c.votes[r]).length > 2 && ROLES.filter((r) => c.votes[r] === c.votes[role]).length === 1;
    const fits: Award[] = [];
    if (mine.some((c) => c.votes[role] === c.right && c.did !== c.right)) fits.push('told_you');
    if (mine.length > 1 && right === mine.length) fits.push('all_right');
    if (mine.some(alone)) fits.push('odd_one');
    if (mine.length > 1 && mine.every((c) => c.votes[role] === 'ride-out')) fits.push('nerve');
    if (mine.length > 1 && mine.every((c) => c.votes[role] === 'safe-mode')) fits.push('umbrella');
    if (mine.length > 1 && right === 0) fits.push('all_wrong');
    fits.push('steady');
    const award = fits.find((a) => !used.has(a)) ?? fits[0]!;
    used.add(award);
    return [{ role, award, right, of: mine.length }];
  });
}
export const unanimous = (list: Call[]): number => list.filter((c) => { const v = Object.values(c.votes); return v.length > 1 && v.every((x) => x === v[0]); }).length;
export const crewWas = (list: Call[]): number => list.filter((c) => majority(c.votes) === c.right).length;
