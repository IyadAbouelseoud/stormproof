// Prompt H: Cadet wording, requirement tracker, coupling map.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import couplings from '../../content/text/couplings.json';

const dataDir = resolve(__dirname, '../public/data');
beforeAll(() => {
  vi.stubGlobal('fetch', async (url: string) => {
    const buf = readFileSync(resolve(dataDir, String(url).split('/').pop()!));
    return { ok: true, status: 200, json: async () => JSON.parse(buf.toString('utf8')), arrayBuffer: async () => buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) };
  });
});

describe('H2 requirement tracker', () => {
  it('default Angola design misses revisit (14.1 > 10 days) and the projected score equals the flown Report score', async () => {
    const { loadEngine } = await import('../src/engineAdapter');
    await loadEngine();
    const { useMission } = await import('../src/store');
    useMission.getState().refresh();
    const live = useMission.getState().result;
    const rev = live.score.requirements.find((q) => q.id === 'revisit')!;
    expect(rev.met).toBe(false);
    expect(rev.value).toBeCloseTo(14.1, 1);
    expect(rev.target).toBe(10);
    useMission.getState().launch();
    expect(useMission.getState().flight!.truth.score.total).toBe(live.score.total);
  });
  it('coupling map covers every requirement id with valid movers', () => {
    const ok = new Set(['camera', 'panels', 'battery', 'radio', 'computer', 'pointing', 'fuel', 'altitude', 'launch', 'orbit', 'formFactor', 'rocket']);
    const c = (couplings as unknown as { couplings: Record<string, { movers: string[] }> }).couplings;
    for (const id of ['revisit', 'gsd', 'data-delivered', 'lifetime', 'cost', 'event-look']) {
      expect(c[id], id).toBeDefined();
      for (const m of c[id]!.movers) expect(ok.has(m), m).toBe(true);
    }
  });
});
