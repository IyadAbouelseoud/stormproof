// The mix as numbers. The game plays with them (mixer.ts) and assets/audio/measure.py works out the same mix without a browser.
import type { Bus } from '../core/contracts';

export type Room = 'hall' | 'control' | 'pad' | 'none';
export const MIX = {
  /** While a voice speaks: how far each bus steps back, in dB, and how much deeper where speech lives. */
  duck: { music: -6, world: -6, effects: -6.5, interface: -4, voice: 0 } as Record<Bus, number>,
  dip: { hz: 2000, q: 0.55, db: -15.5 },
  /** Voice files are kept at -17 LUFS; this brings them to about -18 behind the usual sliders. */
  voice: 1,
  duckIn: 0.07, duckOut: 0.38,
  /** Seconds for a sound to die by 60 dB, how much of it comes back, and how dull. */
  rooms: {
    hall: { t60: 2.3, wet: 0.26, bright: 3200, early: 0.034 },
    control: { t60: 0.55, wet: 0.16, bright: 4200, early: 0.011 },
    pad: { t60: 1.5, wet: 0.05, bright: 1600, early: 0.12 },
    none: { t60: 0.3, wet: 0, bright: 3000, early: 0.01 },
  } satisfies Record<Room, { t60: number; wet: number; bright: number; early: number }>,
  /** Outside: with full air everything is heard; as it thins the top goes first, then the rest. */
  air: { openHz: 16000, thinHz: 220, thinDb: -30 },
  /** The last stage: a limiter for the odd peak, and a curve that nothing gets past. */
  limit: { threshold: -5, ratio: 20, knee: 3, attack: 0.002, release: 0.16 },
  ceiling: 0.84,
} as const;

export const db = (x: number): number => 10 ** (x / 20);
/** The browser's compressor adds its own make-up gain (Web Audio, 1.29.4). This takes it back out. */
export function limiterTrim(): number {
  const { threshold, ratio, knee } = MIX.limit;
  const full = threshold + knee / 2 + (0 - threshold - knee / 2) / ratio;
  return 1 / (1 / db(full)) ** 0.6;
}
/** Air at 1 is sea level, at 0 is space: cut-off of what is heard outside, and its level. */
export function airAt(k: number): { hz: number; gain: number } {
  const a = Math.min(1, Math.max(0, k));
  const { openHz, thinHz, thinDb } = MIX.air;
  return { hz: thinHz * (openHz / thinHz) ** a, gain: a <= 0 ? 0 : db(thinDb * (1 - a)) };
}
/** Straight up to three quarters of the ceiling, then bent so that it never gets past it. */
export function ceilingCurve(n = 2049): Float32Array<ArrayBuffer> {
  const c = MIX.ceiling, k = 0.72 * c;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    const a = Math.abs(x);
    out[i] = Math.sign(x) * (a <= k ? a : k + (c - k) * Math.tanh((a - k) / (c - k)));
  }
  return out;
}
/** Noise that dies away, with a first reflection as far off as the walls are. The same every time. */
export function roomSound(room: Room, rate: number): Float32Array<ArrayBuffer>[] {
  const { t60, bright, early } = MIX.rooms[room];
  const n = Math.max(64, Math.floor(rate * t60));
  let seed = 7 + room.length;
  const noise = (): number => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 31 - 1; };
  return [0, 1].map((side) => {
    const out = new Float32Array(n);
    let low = 0, slow = 0, sum = 0;
    for (let i = 0; i < n; i++) {
      const t = i / rate;
      // Air and paint take the top away as it goes round.
      const a = 1 - Math.exp((-2 * Math.PI * bright * Math.exp((-1.6 * t) / t60)) / rate);
      low += a * (noise() - low);
      slow += 0.012 * (low - slow);
      out[i] = (low - slow) * Math.exp((-6.91 * t) / t60) * Math.min(1, t / early);
    }
    for (const [k, g] of [[0.31, 0.5], [0.57, -0.42], [0.83, 0.36], [1.21, -0.3], [1.74, 0.22]] as const) {
      const i = Math.floor(early * (k + side * 0.07) * rate);
      if (i < n) out[i]! += g * 0.5;
    }
    for (const x of out) sum += x * x;
    const g = 1 / Math.sqrt(sum || 1);
    return out.map((x) => x * g);
  });
}
