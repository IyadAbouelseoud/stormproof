// Engine messages carry ISO days; players read dates the way the rest of the game writes them.
import { expect, it } from 'vitest';
import { makeText } from '../src/game/core/text';

it('writes the days inside engine messages like every other date, in both languages', () => {
  const m = { key: 'ops.order.flood_home', en: 'Looked on 2022-11-25 and sent the picture home.', params: { date: '2022-11-25' } };
  for (const lang of ['en', 'ar'] as const) {
    const x = makeText(lang, 'cadet');
    expect(x.msg(m)).toContain(x.date('2022-11-25'));
    expect(x.msg(m)).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  }
});
