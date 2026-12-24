import { expect, it } from 'vitest';
import { seedOf } from '../src/game/hud/paper';

it('gives every sheet a finite seed, however long the design code in its name', () => {
  for (const n of [1, 40, 400, 4000]) expect(Number.isFinite(seedOf(`card-${'SP2-Zz9'.repeat(n)}`))).toBe(true);
  expect(seedOf('knows')).not.toBe(seedOf('code'));
});
