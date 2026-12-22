/** v2: every demo and challenge mission (no player operations) must stay byte-identical. Recorded before operations were added. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { MissionDesign, SimResult } from '../src/contracts';
import { simulate } from '../src/flight';
import { decodeMission } from '../src/mission-code';
import { realEngineData } from './helpers/content';

const json = <T>(p: string): T => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8')) as T;
type Demo = { missions: { id: string; code: string }[] };
type Challenges = { challenges: { id: string; start: string; solution: string }[] };

function hash(r: SimResult): string {
  const s = JSON.stringify(r); // the whole result, ground track included
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16);
}

const codes: Record<string, string> = {};
for (const m of json<Demo>('../../content/demo/jeddah-demo.json').missions) codes[`jeddah/${m.id}`] = m.code;
for (const m of json<Demo>('../../content/demo/angola-demo.json').missions) codes[`angola/${m.id}`] = m.code;
for (const c of json<Challenges>('../../content/demo/challenges.json').challenges) {
  codes[`challenge/${c.id}/start`] = c.start;
  codes[`challenge/${c.id}/solution`] = c.solution;
}

describe('frozen results: demos and challenges without operations', () => {
  const stored = json<Record<string, string>>('./fixtures/frozen-hashes.json');
  const fly = (id: string, over: Partial<MissionDesign> = {}): string => hash(simulate({ ...decodeMission(codes[id]!), ...over }, realEngineData()));
  it('every recorded mission still gives the same bytes', () => {
    const now = Object.fromEntries(Object.keys(stored).map((k) => {
      const [id, variant] = k.split('#') as [string, string?];
      return [k, fly(id, variant === 'safe' ? { stormPolicy: 'safe-mode' } : variant === 'plan' ? { mode: 'plan' } : {})];
    }));
    expect(now).toEqual(stored);
  });
  it('covers the three Jeddah demos, the Angola demos and the first three challenges', () => {
    expect(Object.keys(stored).length).toBe(24);
  });
});
