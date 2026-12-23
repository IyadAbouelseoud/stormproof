import { describe, expect, it } from 'vitest';
import { canPower, canUndo, corner, nextStep, start, type Act, type Corner } from '../src/game/scenes/hangar/corner';
import { hingeAt, hingeSwing } from '../src/game/satellite/motion';

const run = (s: Corner, ...acts: Act[]): Corner => acts.reduce(corner, s);
const fresh = (): Corner => start(['camera'], ['battery', 'radio']);

describe('the bench', () => {
  it('goes from tray to alive by dragging', () => {
    let s = run(fresh(), { do: 'pick', slot: 'camera', by: 'drag' });
    expect(s.hand?.slot).toBe('camera');
    expect(nextStep(s)).toBe('place');
    s = run(s, { do: 'aim', mount: 'camera' });
    expect(s.note.kind).toBe('near');
    s = run(s, { do: 'drop' });
    expect(s.seating).toBe('camera');
    expect(canPower(s)).toBe(false);
    s = run(s, { do: 'seated' });
    expect(s.fitted).toEqual(['battery', 'radio', 'camera']);
    // Not complete while the screws still stand out.
    expect([canPower(s), canUndo(s), nextStep(s)]).toEqual([false, false, 'wait']);
    expect(run(s, { do: 'power' }, { do: 'undo' })).toBe(s);
    s = run(s, { do: 'home' });
    expect([canPower(s), nextStep(s), s.note.kind]).toEqual([true, 'power', 'home']);
    s = run(s, { do: 'power' }, { do: 'powered' }, { do: 'locked' });
    expect(s.power).toBe('on');
    expect(nextStep(s)).toBe('done');
  });
  it('tap then tap, and key then key, end in the same place as dragging', () => {
    const tap = run(fresh(), { do: 'pick', slot: 'camera', by: 'tap' }, { do: 'place', mount: 'camera' }, { do: 'seated' });
    const key = run(fresh(), { do: 'pick', slot: 'camera', by: 'key' }, { do: 'place', mount: 'camera' }, { do: 'seated' });
    expect(tap.fitted).toEqual(key.fitted);
    expect(tap.tray).toEqual([]);
  });
  it('a drop in the open or on the wrong mount returns the part and costs nothing', () => {
    const open = run(fresh(), { do: 'pick', slot: 'camera', by: 'drag' }, { do: 'drop' });
    expect(open.note.kind).toBe('returned');
    const wrong = run(fresh(), { do: 'pick', slot: 'camera', by: 'tap' }, { do: 'place', mount: 'radio' });
    expect(wrong.note.kind).toBe('wrong');
    for (const s of [open, wrong]) expect([s.tray, s.fitted, s.hand]).toEqual([['camera'], ['battery', 'radio'], null]);
  });
  it('ignores what makes no sense: twice, too early, in the wrong order', () => {
    const s0 = fresh();
    for (const a of [{ do: 'drop' }, { do: 'seated' }, { do: 'home' }, { do: 'powered' }, { do: 'locked' }, { do: 'aim', mount: 'camera' }, { do: 'place', mount: 'camera' }] as Act[]) expect(corner(s0, a)).toBe(s0);
    const seating = run(s0, { do: 'pick', slot: 'camera', by: 'tap' }, { do: 'place', mount: 'camera' });
    for (const a of [{ do: 'pick', slot: 'camera', by: 'tap' }, { do: 'undo' }, { do: 'power' }, { do: 'drop' }] as Act[]) expect(corner(seating, a)).toBe(seating);
    const early = run(s0, { do: 'power' });
    expect([early.power, early.note.kind]).toEqual(['off', 'power-early']);
    const on = run(seating, { do: 'seated' }, { do: 'home' }, { do: 'power' });
    expect(corner(on, { do: 'power' })).toBe(on);
    expect(corner(on, { do: 'pick', slot: 'camera', by: 'tap' })).toBe(on);
  });
  it('undo steps back one thing at a time and always reaches the tray', () => {
    let s = run(fresh(), { do: 'pick', slot: 'camera', by: 'tap' }, { do: 'place', mount: 'camera' }, { do: 'seated' }, { do: 'home' }, { do: 'power' }, { do: 'powered' }, { do: 'locked' });
    s = run(s, { do: 'undo' });
    expect([s.power, s.fitted.length]).toEqual(['off', 3]);
    s = run(s, { do: 'undo' });
    expect([s.tray, s.note.kind]).toEqual([['camera'], 'removed']);
    expect(canUndo(s, ['camera'])).toBe(false); // the rest was fitted before the player came
    s = run(s, { do: 'pick', slot: 'camera', by: 'drag' }, { do: 'undo' });
    expect([s.hand, s.note.kind]).toEqual([null, 'returned']);
    expect(canUndo(start(['camera']))).toBe(false);
  });
  it('every event is a new one, even the same thing twice', () => {
    const a = run(fresh(), { do: 'power' });
    expect(run(a, { do: 'power' }).note.n).toBe(a.note.n + 1);
  });
});

describe('hinges', () => {
  it('start shut, end open, and only overshoot a little on the way', () => {
    expect([hingeSwing(0), hingeSwing(1), hingeAt(0, 0.45, 1), hingeAt(1, 0, 0.6), hingeAt(1, 0.45, 1, 1)]).toEqual([0, 1, 0, 1, 1]);
    const all = Array.from({ length: 401 }, (_, i) => hingeSwing(i / 400));
    expect(Math.max(...all)).toBeGreaterThan(1.02);
    expect(Math.max(...all)).toBeLessThan(1.14);
    expect(Math.min(...all)).toBeGreaterThanOrEqual(0);
    const jumps = all.slice(1).map((v, i) => Math.abs(v - all[i]!));
    expect(Math.max(...jumps)).toBeLessThan(0.02);
  });
});
