// The planning table: a hand on the comb finds the right month, and the goal flag stands on the right day.
import { describe, expect, it } from 'vitest';
import { monthOf, trackAngle, trackIndex } from '../src/game/scenes/planning/SunTrack';
import { goalOf } from '../src/game/scenes/planning';

const months = Array.from({ length: 144 }, (_, i) => ({ month: `${2015 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}` }));
const promise = (end: string, met: boolean) => ({ timeline: [{ date: end }], requirements: [{ id: 'lifetime', met, value: 1, target: 1095, unit: 'days', sense: 'min' }] }) as unknown as Parameters<typeof goalOf>[0];

describe('planning table', () => {
  it('turns a place on the comb into its month and back, and stops at both ends', () => {
    for (let i = 0; i < 144; i++) expect(Math.round(trackIndex(trackAngle(i, 144), 144))).toBe(i);
    expect(trackIndex(trackAngle(0, 144) + 0.3, 144)).toBe(0);
    expect(trackIndex(trackAngle(143, 144) - 0.3, 144)).toBe(143);
  });
  it('puts a day among the months', () => {
    expect(monthOf('2015-01-01', months)).toBe(0);
    expect(Math.floor(monthOf('2022-11-24', months))).toBe(94);
    expect(monthOf('2040-01-01', months)).toBe(143);
  });
  it('asks Jeddah for the day of the flood and Angola for its days', () => {
    expect(goalOf(promise('2023-01-01', false), '2021-06-15', '2022-11-24')).toEqual({ date: '2022-11-24', met: true, days: 0 });
    expect(goalOf(promise('2022-11-01', true), '2021-06-15', '2022-11-24')!.met).toBe(false);
    expect(goalOf(promise('2027-01-01', true), '2022-12-01', '2022-11-24')!.met).toBe(false);
    expect(goalOf(promise('2026-04-15', true), '2023-04-15', undefined)).toEqual({ date: '2026-04-14', met: true, days: 1095 });
  });
});
