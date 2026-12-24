// The planning table's sounds. Files are made by assets/audio/plan.py; levels and lengths: public/audio/manifest-plan.json.
import type { CueDef, CueTable } from '../../core/contracts';

const fx = (name: string, more: Partial<CueDef> = {}, count = 1): CueDef => ({ files: count === 1 ? [`audio/plan-${name}.mp3`] : Array.from({ length: count }, (_, i) => `audio/plan-${name}-${i + 1}.mp3`), bus: 'effects', pitch: 0.02, ...more });

export const PLAN_CUES: CueTable = {
  'plan.take': fx('take', { gain: 0.7 }),
  'plan.leave': fx('leave', { gain: 0.6 }),
  'plan.stop': fx('stop'),
  'plan.click': fx('click', {}, 3),
  'plan.rocket': fx('rocket'),
  'plan.air-1': fx('air-1', { loop: true, pitch: 0, gain: 0.6 }),
  'plan.air-2': fx('air-2', { loop: true, pitch: 0, gain: 0.8 }),
  'plan.air-3': fx('air-3', { loop: true, pitch: 0 }),
};
