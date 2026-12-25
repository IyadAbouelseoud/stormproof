import { describe, expect, it } from 'vitest';
import { BEATS, RESUME, SHORT, advance, beatAt, burnAt, countAt, gapAt, heightAt, playTime, thinAt, type AscentState } from '../src/game/scenes/launch/ascent';
import { dayAt, daysTo, runSeconds, seasonOf } from '../src/game/scenes/launch/calendar';
import { HOLD_SECONDS, Hold } from '../src/game/scenes/launch/hold';
import { maySpeak, nextToSpeak, pollEnd, wayBack } from '../src/game/scenes/launch/poll';
import { bedsAt, hitsBetween, score } from '../src/game/scenes/launch/sound';
import type { Report } from '../src/game/scenes/launch/go';
import type { RoleId } from '../src/game/core/contracts';

const start = (over: Partial<AscentState> = {}): AscentState => ({ t: 0, short: false, released: 0, wings: 0, ...over });
const run = (a: AscentState, seconds: number, dt = 1 / 60): AscentState => { for (let s = 0; s < seconds; s += dt) advance(a, dt); return a; };

describe('beats', () => {
  it('come in order and leave time to be seen', () => {
    const t = Object.values(BEATS);
    for (let i = 1; i < t.length; i++) expect(t[i]!).toBeGreaterThan(t[i - 1]!);
  });
  it('take 60 to 75 seconds from ignition to release the first time, and much less later', () => {
    expect(playTime(BEATS.ignition, BEATS.release, false)).toBeGreaterThanOrEqual(60);
    expect(playTime(BEATS.ignition, BEATS.release, false)).toBeLessThanOrEqual(75);
    expect(playTime(SHORT.from, BEATS.release, true)).toBeLessThan(45);
  });
  it('stop at the release and wait for the player, however long the frame', () => {
    expect(run(start(), 200).t).toBe(BEATS.release);
    const a = start({ t: 90 }); advance(a, 60);
    expect(a.t).toBe(BEATS.release); expect(beatAt(a)).toBe('release');
  });
  it('the short flight still shows liftoff, staging, the fairing and the Sun', () => {
    const a = start({ t: SHORT.from, short: true }); const seen = new Set<string>(); let last = a.t;
    while (a.t < BEATS.release) { advance(a, 1 / 60); expect(a.t).toBeGreaterThan(last); last = a.t; for (const [k, v] of Object.entries(BEATS)) if (Math.abs(a.t - v) < 0.05) seen.add(k); }
    for (const k of ['ignition', 'liftoff', 'engineOff', 'staging', 'relight', 'fairing', 'sunrise']) expect(seen, k).toContain(k);
  });
  it('wait: no time passes with a zero, negative or missing step', () => {
    const a = start({ t: 30 }); advance(a, 0); advance(a, -1); advance(a, NaN); expect(a.t).toBe(30);
  });
  it('release and wings each run once to their end', () => {
    const a = start({ t: BEATS.release }); run(a, 3); expect(a.released).toBe(0);
    a.released = 0.001; run(a, 8); expect(a.released).toBe(1); expect(beatAt(a)).toBe('wings');
    a.wings = 0.001; run(a, 8); expect(a.wings).toBe(1); expect(beatAt(a)).toBe('done');
  });
  it('an interrupted flight starts again before the count', () => { expect(RESUME).toBeLessThanOrEqual(BEATS.count); expect(countAt(BEATS.count)).toBe(10); expect(countAt(BEATS.liftoff)).toBe(0); });
  it('the engine burns only when it should, and the rocket never goes down', () => {
    for (const g of [false, true]) { expect(burnAt(BEATS.ignition - 0.1, g)).toBe(0); expect(burnAt(BEATS.liftoff, g)).toBeGreaterThan(0.9); expect(burnAt(BEATS.engineOff + 0.1, g)).toBe(0); expect(burnAt(BEATS.relight + 2, g)).toBe(1); expect(burnAt(BEATS.cutoff + 0.1, g)).toBe(0); }
    let h = -1; let gap = -1; let thin = -1;
    for (let t = 0; t <= BEATS.release; t += 0.1) { expect(heightAt(t)).toBeGreaterThanOrEqual(h); h = heightAt(t); expect(gapAt(t)).toBeGreaterThanOrEqual(gap); gap = gapAt(t); expect(thinAt(t)).toBeGreaterThanOrEqual(thin - 1e-9); thin = thinAt(t); }
  });
});

describe('hold to launch', () => {
  const hold = (h: Hold, s: number): number => { let n = 0; for (let t = 0; t < s; t += 1 / 60) if (h.step(1 / 60)) n++; return n; };
  it('fires once after a full hold and never again', () => { const h = new Hold(); h.press('p1'); expect(hold(h, HOLD_SECONDS + 1)).toBe(1); expect(h.press('p1')).toBe(false); expect(hold(h, 5)).toBe(0); expect(h.tap()).toBe(false); });
  it('letting go early launches nothing and drains', () => { const h = new Hold(); h.press('p1'); hold(h, 1.2); h.letGo('p1'); expect(hold(h, 2)).toBe(0); expect(h.k).toBe(0); });
  it('presses do not add up across a release', () => { const h = new Hold(); for (let i = 0; i < 6; i++) { h.press('k '); expect(hold(h, 0.5)).toBe(0); h.letGo('k '); hold(h, 0.6); } });
  it('a second finger neither helps nor lets go', () => { const h = new Hold(); h.press('p1'); expect(h.press('p2')).toBe(false); h.letGo('p2'); expect(h.down).toBe(true); h.letGo(); expect(h.down).toBe(false); });
  it('one tap is enough where it is offered', () => { const h = new Hold(); expect(h.tap()).toBe(true); expect(h.tap()).toBe(false); });
});

describe('poll', () => {
  const list = (over: Partial<Record<RoleId, Report['verdict']>> = {}): Report[] => (['science', 'power-spacecraft', 'orbit-comms', 'systems-lead'] as RoleId[]).map((role) => ({ role, verdict: over[role] ?? 'go', text: '', value: '' }));
  it('goes round the stations and ends with the Lead', () => {
    const l = list(); const given: RoleId[] = [];
    for (let r = nextToSpeak(l, given); r; r = nextToSpeak(l, given)) { expect(pollEnd(l, given)).toBe('open'); given.push(r); }
    expect(given).toHaveLength(4); expect(given.at(-1)).toBe('systems-lead'); expect(pollEnd(l, given)).toBe('go');
  });
  it('a crew answers in any order, the Lead last, nobody twice', () => {
    const l = list(); expect(maySpeak(l, [], 'systems-lead')).toBe(false); expect(maySpeak(l, [], 'orbit-comms')).toBe(true); expect(maySpeak(l, ['orbit-comms'], 'orbit-comms')).toBe(false);
    expect(maySpeak(l, ['orbit-comms', 'science', 'power-spacecraft'], 'systems-lead')).toBe(true);
  });
  it('a failed check stops it when it is said, not before; a risk does not', () => {
    const l = list({ 'power-spacecraft': 'hold', science: 'risk' }); expect(pollEnd(l, ['science'])).toBe('open'); expect(pollEnd(l, ['science', 'power-spacecraft'])).toBe('stopped'); expect(wayBack(l)).toBe('hangar'); expect(wayBack(list({ 'orbit-comms': 'hold' }))).toBe('planning');
  });
});

describe('slip', () => {
  it('runs forward from the planned day to the real one', () => {
    let last = '2022-03-15'; for (let k = 0; k <= 1; k += 0.01) { const d = dayAt('2022-03-15', '2022-12-15', k); expect(d >= last).toBe(true); last = d; }
    expect(dayAt('2022-03-15', '2022-12-15', 0)).toBe('2022-03-15'); expect(dayAt('2022-03-15', '2022-12-15', 1)).toBe('2022-12-15');
  });
  it('counts the days to the flood down through zero', () => { expect(daysTo('2022-11-23', '2022-11-24')).toBe(1); expect(daysTo('2022-11-24', '2022-11-24')).toBe(0); expect(daysTo('2022-12-01', '2022-11-24')).toBe(-7); });
  it('takes no time without a slip, and never too long', () => { expect(runSeconds('2022-03-15', '2022-03-15')).toBe(0); expect(runSeconds('2022-03-15', '2027-03-15')).toBeLessThanOrEqual(6.5); });
  it('season goes round with the year', () => { expect(seasonOf('2022-01-01')).toBe(0); expect(seasonOf('2022-07-02')).toBeCloseTo(0.5, 1); expect(seasonOf('2024-12-31')).toBeLessThanOrEqual(1); });
});

describe('what is heard', () => {
  const { beds, hits } = score(345, false);
  it('light first: nothing of the engine is heard from the long view until the sound has crossed over', () => {
    const late = 345 / 343; for (const b of beds.filter((x) => /roar|crackle|low/.test(x.key))) expect(b.from).toBeGreaterThanOrEqual(BEATS.ignition + late);
    expect(hits.find((h) => h.key === 'ignite')!.at).toBeCloseTo(BEATS.ignition + late);
  });
  it('is silent between the two stages and after the last engine', () => { for (const t of [BEATS.engineOff + 0.1, BEATS.staging + 1, BEATS.cutoff + 0.1, BEATS.release]) expect(bedsAt(beds, t)).toEqual([]); });
  it('a skip does not pour out everything it left out', () => { expect(hitsBetween(hits, 20, BEATS.release).length).toBe(0); expect(hitsBetween(hits, BEATS.staging - 0.01, BEATS.staging + 0.01).map((h) => h.key)).toEqual(['stage']); });
  it('is a third shorter from the second flight on, and a press takes the rest quickly without jumping', () => {
    const time = (a: AscentState): number => { let s = 0; while (a.released < 1) { advance(a, 1 / 60); s += 1 / 60; } return s; };
    const full = time(start({ t: BEATS.release, released: 0.001 })), again = time(start({ t: BEATS.release, released: 0.001, short: true }));
    expect(again / full).toBeCloseTo(2 / 3, 1);
    const a = start({ t: BEATS.release, released: 0.001, short: true, hurry: true }); advance(a, 1 / 60);
    expect(a.released).toBeLessThan(0.1); expect(time(a)).toBeLessThan(0.7); expect(a.hurry).toBe(false);
  });
});
