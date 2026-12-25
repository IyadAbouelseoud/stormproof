// The night outside the hall, as the hall feels it: clouds over the Moon, and now and then lightning far off.
import { MathUtils } from 'three';
import { audio } from '../../audio';
import { reducedMotion, useGameSettings } from '../../core/settings';
import { look } from '../../look';

/** Seconds between flashes: long enough to be a surprise. */
const EVERY = [38, 95] as const;
/** Sound needs three seconds for a kilometre. */
const SOUND = 340;
const wait = (): number => MathUtils.lerp(EVERY[0], EVERY[1], Math.random());
let next = 24 + Math.random() * 20;
let since = Infinity;
let far = 5000;
let thunder = false;

/** One flash: a leader, the stroke, one or two weaker strokes after it. Never more than three in a second. */
const flash = (t: number): number => (t > 1.4 ? 0 : 0.35 * bump(t, 0, 0.05) + bump(t, 0.09, 0.09) + 0.55 * bump(t, 0.5, 0.16));
const bump = (t: number, at: number, w: number): number => (t < at ? 0 : Math.exp(-(t - at) / w));

export function nightStep(t: number, dt: number): void {
  if (reducedMotion()) { look.night = 1; return; }
  const cloud = 0.5 + 0.28 * Math.sin(t * 0.083) + 0.22 * Math.sin(t * 0.031 + 1.7);
  next -= dt;
  since += dt;
  if (next <= 0) { next = wait(); since = 0; far = 2500 + Math.random() * 5000; thunder = true; }
  if (!useGameSettings.getState().flashes) { look.night = MathUtils.lerp(0.72, 1.12, cloud); thunder = false; return; }
  if (thunder && since > far / SOUND) { thunder = false; audio.play('night.thunder', { gain: MathUtils.clamp(3200 / far, 0.3, 1) }); }
  look.night = MathUtils.lerp(0.72, 1.12, cloud) + flash(since) * MathUtils.clamp(9000 / far, 1, 3);
}
