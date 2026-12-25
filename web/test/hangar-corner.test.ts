// The bench: what is on it is always the design the engine receives, whatever the player does and in whatever order.
import { beforeAll, describe, expect, it } from 'vitest';
import { realEngine } from './helpers/engine';
import { hingeAt, hingeSwing } from '../src/game/satellite/motion';
import type { Act, Corner } from '../src/game/scenes/hangar/corner';
import type { PartSlot } from '../src/game/core/contracts';

type C = typeof import('../src/game/scenes/hangar/corner');
type S = typeof import('../src/game/scenes/hangar/store');
type N = typeof import('../src/game/scenes/hangar/numbers');
let c: C, st: S, n: N, a: typeof import('../src/engineAdapter'), mi: typeof import('../src/game/core/mission'), m: typeof import('../src/store'), cr: typeof import('../src/game/core/crew');
beforeAll(async () => {
  a = await realEngine();
  m = await import('../src/store'); mi = await import('../src/game/core/mission'); cr = await import('../src/game/core/crew');
  c = await import('../src/game/scenes/hangar/corner'); st = await import('../src/game/scenes/hangar/store'); n = await import('../src/game/scenes/hangar/numbers');
}, 30_000);

const run = (s: Corner, ...acts: Act[]): Corner => acts.reduce(c.corner, s);
const fit = (id: string, slot: PartSlot): Act[] => [{ do: 'open', slot }, { do: 'pick', id, by: 'tap' }, { do: 'place', mount: slot }, { do: 'seated' }, { do: 'home' }];
const now = (): Corner => st.useCorner.getState().s;
const begin = (sc: string): void => { mi.fixtureMission('hangar', sc); st.dressBench(false); };
const build = (parts: Record<string, string>): void => { for (const slot of c.ORDER) for (const x of fit(parts[slot]!, slot)) st.act(x); };

describe('one part', () => {
  it('goes from tray to home, by drag, by tap and by key alike', () => {
    const s0 = c.start(c.emptyDoc('6U'));
    let s = run(s0, { do: 'pick', id: 'panels-large', by: 'drag' }, { do: 'aim', mount: 'panels' });
    expect([s.note.kind, c.nextStep(s)]).toEqual(['near', 'place']);
    s = run(s, { do: 'drop' });
    expect([s.seating?.id, s.doc.installed.panels, c.nextStep(s)]).toEqual(['panels-large', null, 'wait']);
    s = run(s, { do: 'seated' });
    expect([s.doc.installed.panels?.partId, s.securing, c.canUndo(s)]).toEqual(['panels-large', 'panels', false]);
    s = run(s, { do: 'home' });
    for (const by of ['tap', 'key'] as const) expect(run(s0, { do: 'pick', id: 'panels-large', by }, { do: 'place', mount: 'panels' }, { do: 'seated' }, { do: 'home' }).doc).toEqual(s.doc);
  });
  it('a wrong mount says so while the part is still in the hand, and letting go costs nothing', () => {
    const s0 = c.start(c.emptyDoc('6U'));
    for (const slot of c.ORDER) for (const mount of c.ORDER) {
      if (slot === mount) continue;
      const id = a.partsFor(slot, 'jeddah-flood')[0]!.id;
      const held = run(s0, { do: 'open', slot }, { do: 'pick', id, by: 'drag' }, { do: 'aim', mount });
      expect([held.note.kind, held.note.slot]).toEqual(['against', mount]);
      const let_go = run(held, { do: 'drop' });
      expect([let_go.note.kind, let_go.hand, let_go.seating, let_go.doc]).toEqual(['wrong', null, null, s0.doc]);
    }
  });
  it('taking another part for a filled mount empties it first, and one undo brings the old one back', () => {
    let s = run(c.start(c.emptyDoc('6U')), ...fit('battery-small', 'battery'), { do: 'open', slot: 'battery' });
    expect(run(s, { do: 'pick', id: 'battery-small', by: 'tap' })).toBe(s);
    s = run(s, { do: 'pick', id: 'battery-large', by: 'tap' });
    expect([s.doc.installed.battery, s.hand?.id]).toEqual([null, 'battery-large']);
    s = run(s, { do: 'drop' }, { do: 'undo' });
    expect(s.doc.installed.battery?.partId).toBe('battery-small');
  });
  it('turns only what looks the same from four sides', () => {
    const pick = (id: string, slot: PartSlot): Corner => run(c.start(c.emptyDoc('6U')), { do: 'open', slot }, { do: 'pick', id, by: 'key' }, { do: 'turn' });
    expect([pick('camera-sharp', 'camera').hand?.step, pick('camera-radar', 'camera').hand?.step, pick('battery-small', 'battery').hand?.step]).toEqual([1, 0, 0]);
    expect(run(pick('radio-fast', 'radio'), { do: 'place', mount: 'radio' }, { do: 'seated' }).doc.installed.radio?.step).toBe(1);
  });
});

describe('the whole bench', () => {
  it('always equals the design the engine receives: 300 random sittings', () => {
    let seed = 7;
    const r = (k: number): number => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * k); };
    // The engine's flight is not what is tested here: write the design without flying it.
    const real = m.useMission.getState().setBuild;
    m.useMission.setState({ setBuild: (parts, ff) => m.useMission.setState((x) => ({ design: { ...x.design, parts: { ...x.design.parts, ...parts }, formFactor: ff ?? x.design.formFactor } })) });
    let changes = 0;
    for (let run_ = 0; run_ < 300; run_++) {
      if (run_ === 0) begin('jeddah-flood');
      if (run_ === 150) begin('angola');
      st.act({ do: 'reset', doc: c.emptyDoc('6U') });
      const sc = m.useMission.getState().design.scenarioId;
      const kinds: (() => Act)[] = [
        () => ({ do: 'open', slot: c.ORDER[r(7)]! }), () => { const o = a.partsFor(now().slot, sc); return { do: 'pick', id: o[r(o.length)]!.id, by: 'drag' }; },
        () => { const o = a.partsFor(now().slot, sc); return { do: 'pick', id: o[r(o.length)]!.id, by: 'key' }; },
        () => ({ do: 'aim', mount: r(3) ? now().slot : c.ORDER[r(7)]! }), () => ({ do: 'drop' }), () => ({ do: 'place', mount: r(4) ? now().slot : c.ORDER[r(7)]! }), () => ({ do: 'turn' }),
        () => ({ do: 'seated' }), () => ({ do: 'home' }), () => ({ do: 'seated' }), () => ({ do: 'home' }), () => ({ do: 'remove', slot: c.ORDER[r(7)]! }),
        () => ({ do: 'frame', ff: (['1U', '3U', '6U'] as const)[r(3)]! }), () => ({ do: 'framed' }), () => ({ do: 'undo' }), () => ({ do: 'redo' }), () => ({ do: 'power' }), () => ({ do: 'powered' }), () => ({ do: 'locked' }),
      ];
      for (let i = 0; i < 170; i++) {
        const before = now();
        st.act(kinds[r(kinds.length)]!());
        const s = now();
        if (s.doc !== before.doc) changes++;
        const d = m.useMission.getState().design;
        expect(s.doc.formFactor).toBe(d.formFactor);
        for (const slot of c.ORDER) if (s.doc.installed[slot]) expect(d.parts[slot]).toBe(s.doc.installed[slot]!.partId);
        if (s.power !== 'off') expect(c.missing(s.doc)).toEqual([]);
      }
      // Undo all the way back is an empty frame again; redo all the way is where we were.
      for (const x of [{ do: 'aim', mount: null }, { do: 'drop' }, { do: 'seated' }, { do: 'home' }, { do: 'framed' }, { do: 'powered' }, { do: 'locked' }] as Act[]) st.act(x);
      if (now().power !== 'off') st.act({ do: 'undo' });
      const end = now().doc;
      let back = 0;
      while (now().past.length) { st.act({ do: 'undo' }); st.act({ do: 'framed' }); back++; }
      expect(c.missing(now().doc)).toHaveLength(7);
      while (back--) { st.act({ do: 'redo' }); st.act({ do: 'framed' }); }
      expect(now().doc).toEqual(end);
      expect(st.inStep(now().doc)).toBe(true);
    }
    expect(changes).toBeGreaterThan(1500);
    m.useMission.setState({ setBuild: real });
  }, 30_000);
  it('changing the frame keeps the parts and is one step to undo', () => {
    // A small frame comes only with an old code: it may grow into the 6U, and the 6U never shrinks into one that fits nothing.
    const built = (ff: '3U' | '6U'): ReturnType<typeof run> => run(c.start(c.emptyDoc(ff)), ...fit('panels-large', 'panels'), ...fit('battery-large', 'battery'));
    expect(run(built('6U'), { do: 'frame', ff: '1U' }).framing).toBeFalsy();
    let s = run(built('3U'), { do: 'frame', ff: '6U' });
    expect([s.framing?.to, c.nextStep(s), c.canUndo(s)]).toEqual(['6U', 'wait', false]);
    s = run(s, { do: 'framed' });
    expect([s.doc.formFactor, s.doc.installed.battery?.partId]).toEqual(['6U', 'battery-large']);
    s = run(s, { do: 'undo' });
    expect([s.framing?.to, s.doc.formFactor]).toEqual(['3U', '3U']);
  });
  it('will not wake with a gap or with a design that cannot work, and says where to look', () => {
    begin('angola');
    st.pressPower();
    expect([now().power, now().note.kind, now().note.slot]).toEqual(['off', 'power-early', 'panels']);
    build({ panels: 'panels-small', battery: 'battery-large', computer: 'computer-large', pointing: 'pointing-precise', fuel: 'fuel-large', camera: 'camera-sharp', radio: 'radio-fast' });
    st.pressPower();
    expect([now().power, now().note.kind]).toEqual(['off', 'power-refused']);
    expect(n.troubles(now().doc, m.useMission.getState().design, a.partsFor).some((t) => t.check === 'power' && t.slot === 'panels')).toBe(true);
  });
  it('comes back whole after a flight, and stays as it was left otherwise', () => {
    begin('angola');
    expect(c.missing(now().doc)).toHaveLength(7);
    st.act({ do: 'pick', id: 'panels-medium', by: 'tap' }); st.act({ do: 'place', mount: 'panels' }); st.act({ do: 'seated' }); st.act({ do: 'home' });
    st.dressBench(false);
    expect(now().doc.installed.panels?.partId).toBe('panels-medium');
    mi.fixtureMission('planning', 'angola', { flown: true });
    st.dressBench(true);
    expect([c.missing(now().doc), now().power]).toEqual([[], 'off']);
  });
});

describe('two satellites worth flying, built by hand', () => {
  const passes = (goals: string[] = []): void => {
    const d = m.useMission.getState().design;
    const p = mi.promiseOf(d);
    const real = a.simulate({ ...d, mode: 'truth' });
    expect(real.fit.filter((f) => !f.pass)).toEqual([]);
    expect(real.score.requirements.filter((x) => !x.met).map((x) => x.id)).toEqual(goals);
    // Before the flight only the orbit is still open (the plan's work), never the build.
    expect(p.fit.filter((f) => !f.pass && f.check !== 'disposal')).toEqual([]);
    st.pressPower();
    expect(now().power).toBe('starting');
    // The strip on the bench shows the engine's own gauges.
    const t = n.tally(now().doc, d);
    expect([t.kg.toFixed(1), t.loadW.toFixed(1), t.genW.toFixed(1), Math.round(t.usd)]).toEqual([p.gauges.mass.value.toFixed(1), p.gauges.power.value.toFixed(1), p.gauges.power.limit.toFixed(1), p.gauges.budget.value]);
  };
  it('an Angola imager', () => {
    begin('angola');
    build({ panels: 'panels-large', battery: 'battery-medium', computer: 'computer-standard', pointing: 'pointing-precise', fuel: 'fuel-small', camera: 'camera-standard', radio: 'radio-fast' });
    passes();
  });
  it('a Jeddah radar in the 6U', () => {
    begin('jeddah-flood');
    build({ panels: 'panels-medium', battery: 'battery-small', computer: 'computer-basic', pointing: 'pointing-standard', fuel: 'fuel-small', camera: 'camera-radar', radio: 'radio-fast' });
    // Every check passes. A radar eye works at night too, so it comes by often enough with the plainer pointing (the v2 rules).
    passes([]);
  });
  it('says what a part broke and what the next one put right', () => {
    begin('jeddah-flood');
    build({ panels: 'panels-small', battery: 'battery-small', computer: 'computer-basic', pointing: 'pointing-basic', fuel: 'fuel-small', camera: 'camera-budget', radio: 'radio-slow' });
    st.act({ do: 'open', slot: 'camera' }); st.act({ do: 'pick', id: 'camera-radar', by: 'tap' }); st.act({ do: 'place', mount: 'camera' }); st.act({ do: 'seated' });
    expect(st.useCorner.getState().said?.key).toBe('hangar.broke.power');
    for (const x of fit('panels-large', 'panels').slice(0, 4)) { if (x.do === 'open') st.act({ do: 'home' }); st.act(x); }
    expect(st.useCorner.getState().said?.key).toBe('hangar.fixed.power');
  });
});

describe('crew', () => {
  it('only the owner works a control; the bench changes hands twice, then lies on the table', () => {
    mi.fixtureMission('hangar', 'angola', { crew: true });
    st.dressBench(false);
    cr.useCrew.setState({ holder: 'power-spacecraft', handovers: 0 });
    expect(c.controlOf(now(), { do: 'open', slot: 'camera' })).toBeNull();
    const ids: Record<PartSlot, string> = { panels: 'panels-large', battery: 'battery-medium', computer: 'computer-standard', pointing: 'pointing-standard', fuel: 'fuel-small', camera: 'camera-standard', radio: 'radio-fast' };
    for (const slot of c.ORDER) {
      st.hand({ do: 'open', slot });
      if (!st.hand({ do: 'pick', id: ids[slot], by: 'tap' })) {
        expect(now().hand).toBeNull();
        cr.crew.confirmHandover();
        expect(st.hand({ do: 'pick', id: ids[slot], by: 'tap' })).toBe(true);
      }
      st.hand({ do: 'place', mount: slot }); st.act({ do: 'seated' }); st.act({ do: 'home' });
    }
    expect([cr.useCrew.getState().handovers, cr.useCrew.getState().holder]).toEqual([2, 'table']);
    st.pressPower();
    expect(now().power).toBe('starting');
    mi.fixtureMission('hangar', 'angola', { crew: false });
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
