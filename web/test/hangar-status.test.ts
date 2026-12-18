// Rebuild Phase 2B: the Launch gate (rule G1) only applies to the design the hangar measured.
import { describe, expect, it } from 'vitest';
import { launchMissing, stampOf } from '../src/game/state/hangarStatus';

const d = { scenarioId: 'angola', formFactor: '6U' as const, parts: { camera: 'camera-standard', radio: 'radio-fast' } };

describe('launchMissing', () => {
  it('blocks with the measured empty mounts while the design is the same', () => {
    expect(launchMissing(['camera'], stampOf(d), { ...d, parts: { ...d.parts } })).toEqual(['camera']);
  });
  it('ignores a stale list once a part, the frame or the scenario changed elsewhere', () => {
    expect(launchMissing(['camera'], stampOf(d), { ...d, parts: { ...d.parts, radio: 'radio-slow' } })).toEqual([]);
    expect(launchMissing(['camera'], stampOf(d), { ...d, formFactor: '3U' })).toEqual([]);
    expect(launchMissing(['camera'], stampOf(d), { ...d, scenarioId: 'other' })).toEqual([]);
  });
  it('never blocks without a stamp or with nothing missing', () => {
    expect(launchMissing(['camera'], null, d)).toEqual([]);
    expect(launchMissing([], stampOf(d), d)).toEqual([]);
  });
});
