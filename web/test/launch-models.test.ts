// The rockets' and pad's models against the numbers the launch sequence works with (places/rocket/spec.ts, places/pad/site.ts).
import { readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import manifest from '../public/models/manifests/models.json';
import { PAD_TOP } from '../src/game/places/pad/site';
import built from '../src/game/places/pad/built.json';
import { ROCKETS, flameRadius } from '../src/game/places/rocket/spec';

type Entry = { id: string; file: string; bytes: number; nodes: string[]; boundsM: { min: number[]; max: number[] } };
const models = (manifest as unknown as { models: Entry[] }).models.filter((m) => m.id.startsWith('launch-'));
const get = (id: string): Entry => models.find((m) => m.id === `launch-${id}`)!;
const FILE: Record<string, string> = { electron: 'light', 'spacex-rideshare': 'heavy' };

describe('launch models', () => {
  it.each(Object.keys(ROCKETS))('%s: height, girth and moving parts agree with its numbers', (id) => {
    const s = ROCKETS[id]!;
    const m = get(`rocket-${FILE[id]}`);
    for (const n of ['first', 'second', 'engine', 'half_l', 'half_r']) expect(m.nodes).toContain(n);
    expect(m.boundsM.max[1]).toBeCloseTo(s.height, 1);
    expect(Math.abs(m.boundsM.max[0]! - s.rf)).toBeLessThan(0.06);
    expect(s.nozzles.first).toHaveLength(s.engines);
    expect(flameRadius(s, 'first')).toBeLessThan(s.r);
    expect(s.exit.second).toBeLessThan(s.split); // the second nozzle hangs inside the interstage
  });
  it('each pad has arms and a strongback to move, and six floodlights with a place and an aim', () => {
    for (const kind of ['light', 'heavy'] as const) {
      const nodes = get(`pad-${kind}`).nodes;
      expect(nodes).toContain('strongback');
      expect(nodes.filter((n) => n.startsWith('arm_')).length).toBeGreaterThan(0);
      const floods = built[kind].lamps.filter((l) => l.kind === 'flood');
      expect(floods).toHaveLength(6);
      for (const l of floods) expect((PAD_TOP[0] - l.at[0]!) * l.dir[0]! + (PAD_TOP[2] - l.at[2]!) * l.dir[2]!).toBeGreaterThan(0);
    }
  });
  it('stays inside the launch budget, plants included', () => {
    const plants = statSync('public/models/launch/scatter.bin').size;
    expect(plants % 8).toBe(0);
    expect(models.reduce((n, m) => n + m.bytes, plants)).toBeLessThan(10e6);
    expect(readFileSync('public/models/launch/land.glb').subarray(0, 4).toString()).toBe('glTF');
  });
});
