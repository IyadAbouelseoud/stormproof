// How the moving parts of the satellite move. Pure numbers, so the bench and orbit agree.

/** 0..1 -> angle share: a sprung hinge that swings, touches its stop, gives a little and locks. Exactly 0 at 0 and 1 at 1. */
export function hingeSwing(k: number): number {
  if (k <= 0) return 0;
  if (k >= 1) return 1;
  const start = k * k * (3 - 2 * k); // the spring has to get the panel moving first
  const t = Math.pow(k, 0.85);
  const ring = 1 - Math.exp(-5.2 * t) * (Math.cos(10.5 * t) + 0.42 * Math.sin(10.5 * t));
  const mix = Math.min(1, k * 2.4);
  const v = start * (1 - mix) + ring * mix;
  const settle = k > 0.82 ? (k - 0.82) / 0.18 : 0;
  return v + (1 - v) * settle * settle * (3 - 2 * settle);
}
/** Share of one hinge at overall deploy d, from its window in sat.json. `late` staggers the second side slightly. */
export const hingeAt = (d: number, from: number, to: number, late = 0): number => {
  const a = from + late * (1 - to + 0.06);
  const b = Math.min(1, to + late * 0.06);
  return hingeSwing((d - a) / Math.max(1e-3, b - a));
};
