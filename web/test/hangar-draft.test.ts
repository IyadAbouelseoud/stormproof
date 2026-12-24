// A page reload keeps the bench, and a flown satellite comes back whole.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const kept = new Map<string, string>();
beforeEach(() => {
  kept.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); }, removeItem: (k: string) => { kept.delete(k); } });
  vi.stubGlobal('location', { hash: '' });
});
afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

const filled = (x: object): string[] => Object.entries(x).filter(([, v]) => v).map(([k]) => k);
/** One visit to the page: fresh modules, the same drawer. */
async function visit() {
  vi.resetModules();
  const store = await import('../src/game/scenes/hangar/store');
  const { useGame } = await import('../src/game/core/mission');
  const { useMission } = await import('../src/store');
  return { ...store, useGame, useMission };
}

describe('the bench across a reload', () => {
  it('keeps what was fitted and what was still empty', async () => {
    const a = await visit();
    a.useGame.setState({ picked: true, accepted: true, fixedSeed: false });
    a.dressBench(false);
    expect(filled(a.useCorner.getState().s.doc.installed)).toHaveLength(0);
    a.act({ do: 'open', slot: 'battery' });
    a.act({ do: 'pick', id: 'battery-medium', by: 'key' });
    a.act({ do: 'place', mount: 'battery' });
    a.act({ do: 'seated' });
    a.act({ do: 'home' });
    const design = a.useMission.getState().design;
    expect(design.parts.battery).toBe('battery-medium');

    const b = await visit();
    b.useMission.setState({ design });
    b.useGame.setState({ picked: true, accepted: true, fixedSeed: false });
    b.dressBench(false);
    const doc = b.useCorner.getState().s.doc;
    expect(filled(doc.installed)).toEqual(['battery']);
    expect(doc.installed.battery!.partId).toBe('battery-medium');
  });
  it('hands back a whole satellite after a flight', async () => {
    const a = await visit();
    a.useGame.setState({ picked: true, accepted: true, fixedSeed: false });
    a.dressBench(false);
    a.dressBench(true);
    a.useGame.setState({ past: [{} as never] });
    a.dressBench(true);
    expect(filled(a.useCorner.getState().s.doc.installed)).toHaveLength(7);
  });
});
