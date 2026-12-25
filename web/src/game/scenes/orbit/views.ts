// Three ways of looking at the flight. The player can pick one at any time while time runs; the game picks when it
// matters (a pass, a storm, the end) and gives the player's own choice back afterwards.
import { create } from 'zustand';
import { Matrix4, Quaternion, Vector3 } from 'three';
import type { CameraPose } from '../../core/contracts';
import type { SpaceFrom } from '../../sky/orbitView';
import { ORBIT_POSE } from './pose';

export type View = SpaceFrom;
export const VIEWS: readonly View[] = ['near', 'outside', 'down'];
interface ViewState { chosen: View | null; game: View }
export const useViews = create<ViewState>(() => ({ chosen: null, game: 'near' }));
let back: ReturnType<typeof setTimeout> | undefined;
/** The game looks somewhere for a while. The player's own choice wins. Without a view: back to the satellite. */
export function lookAway(view: View = 'near', seconds = 0): void {
  clearTimeout(back);
  useViews.setState({ game: view });
  if (seconds) back = setTimeout(() => useViews.setState({ game: 'near' }), seconds * 1000);
}
export const choose = (view: View): void => useViews.setState({ chosen: view });
export const nextView = (now: View): void => choose(VIEWS[(VIEWS.indexOf(now) + 1) % VIEWS.length]!);

/** What is on screen for a state of play. */
export function viewFor(mode: string, beat: string | null, v: ViewState): View {
  if (mode === 'flying') return v.chosen ?? v.game;
  if (mode !== 'stopped' && mode !== 'answer') return 'near';
  if (beat === 'framing' || beat === 'shutter' || beat === 'rain') return 'down';
  return 'near';
}

// ---- where the camera stands. 'near' in metres; 'outside' in the satellite's own axes, one unit to 637 km ----
/** Behind her shoulder: the place she is turning to comes up over the edge of the Earth ahead. */
export const COMING: CameraPose = { position: [0.34, 0.5, 1.36], target: [0.2, -0.1, -0.35], fov: 46, keep: 0.62, look: { yaw: 0.8, pitch: 0.4 } };
/** It arrives: from behind her, the way she flies. The Earth curves across the lower half and the light stands along it. */
export const ARRIVE: CameraPose = { position: [0.22, 0.34, 1.62], target: [0.2, -0.15, 0], fov: 50, keep: 0.5, look: { yaw: 0.6, pitch: 0.3 } };
/** The question: the same view, a step to the side while it is thought over. */
export const STORM: CameraPose = { position: [0.4, 0.33, 1.5], target: [0.16, -0.14, 0], fov: 50, keep: 0.5, look: { yaw: 1.2, pitch: 0.4 } };
/** Riding it out or shutting down: close on the hull. */
export const HIT: CameraPose = { position: [0.34, 0.24, 1.02], target: [0.05, -0.12, 0], fov: 50, keep: 0.4, look: { yaw: 0.6, pitch: 0.3 } };
/** Across her path, with the Sun going down behind her and room for what she leaves. */
export const LAST: CameraPose = { position: [-1.5, 0.34, -0.92], target: [0, 0.05, 0.36], fov: 46, keep: 0.9, look: { yaw: 0.5, pitch: 0.3 } };
/** Closer, while the fire grows. */
export const LAST_NEAR: CameraPose = { position: [-0.98, 0.2, -0.82], target: [0, 0.02, 0.24], fov: 46, keep: 0.62, look: { yaw: 0.4, pitch: 0.2 } };
/** Still at work: from behind, with the next sunrise ahead of her. */
export const REST: CameraPose = { position: [-1.5, 0.34, 0.92], target: [0, 0.05, -0.36], fov: 46, keep: 0.9, look: { yaw: 0.5, pitch: 0.3 } };
/** The two paths running out over the edge of the Earth. */
/**
 * The whole Earth with her in front of it: the camera goes with her round the world, always where part of the day side and part
 * of the night side are seen. `sun`: the way to it in her own axes; `far`: from the Earth's middle to her. In her own axes.
 */
export function outsidePose(sun: { x: number; y: number; z: number }, far: number): CameraPose {
  const m = Math.max(-0.8, Math.min(0.8, sun.y)), over = 0.87, lit = 0.36;
  const b = (lit - over * m) / (1 - m * m), a = over - b * m, rest = Math.sqrt(Math.max(0, 1 - (over * a + lit * b)));
  const c = [b * sun.x + rest * sun.z, a + b * sun.y, b * sun.z - rest * sun.x], n = 31 / Math.hypot(c[0]!, c[1]!, c[2]!);
  return { position: [c[0]! * n, c[1]! * n - far, c[2]! * n], target: [0, 3.2 - far, 0], fov: 46, keep: 11, look: { yaw: 3.1, pitch: 0.9 } };
}
/** How big she is drawn from outside, as metres to units: first as big as from near, so the cut is not seen. */
export const SHIP_OUT = { start: 0.12, end: 4.2 };
export const LEAVE: CameraPose = { ...ORBIT_POSE, position: ORBIT_POSE.position.map((x) => x * SHIP_OUT.start) as [number, number, number], target: ORBIT_POSE.target.map((x) => x * SHIP_OUT.start) as [number, number, number], keep: 0.5 * SHIP_OUT.start };
/**
 * Looking straight down. The camera turns round the upright and may not come within 5 degrees of it: with a mouse on the
 * page that put the lens 40 km beside the target. So these views are written level, and the frame lays them over.
 * PASS has north at the top on a southbound pass, AHEAD the way she flies.
 */
const over = (x: number): { p: Vector3; q: Quaternion } => ({ p: new Vector3(), q: new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3(x, 0, 0), new Vector3(0, 0, -x), new Vector3(0, 1, 0))) });
export const PASS = over(-1);
export const AHEAD = over(1);
export const GROUND: CameraPose = { position: [0, 0, -0.6], target: [0, 0, -40], fov: 34, look: { yaw: 0, pitch: 0 } };
/** Through the camera: a lens long enough to see `km` of ground from this height, with north at the top on a southbound pass. */
export function lens(km: number, altitudeKm: number): CameraPose {
  const half = km / 2 / Math.max(120, altitudeKm);
  return { position: [0, 0, -0.6], target: [0, 0, -400], fov: (2 * Math.atan(half) * 180) / Math.PI, keep: half * 400 * 0.86, look: { yaw: 0, pitch: 0 } };
}
export const ORBIT = ORBIT_POSE;

/**
 * The ordinary flight, by the hour of the orbit: ahead over the dark cities, ahead and to the side as the Sun comes up,
 * along the limb in the morning, down past her at noon, back along the way at sunset. Each line: where the Sun is on its
 * round (degrees; it rises at -119, stands highest at 0, sets at 119), where the camera looks (degrees from the way ahead,
 * to the right; and down), how far to the side of the picture's middle she stands (degrees), metres off, lens.
 */
const REEL: readonly (readonly [number, number, number, number, number, number])[] = [
  [-164, -16, 28, -9, 1.72, 46], [-134, -28, 26, 6, 1.72, 45], [-116, -33, 23.5, 12, 1.7, 43], [-98, -38, 25, 12, 1.62, 43],
  [-72, -44, 27, 10, 1.5, 44], [-34, -116, 31, 8, 1.45, 44], [-6, -140, 50, 7, 1.62, 46], [40, -146, 33, 8, 1.5, 44], [84, -134, 26, 12, 1.55, 43], [116, -126, 24, 13, 1.62, 43], [140, -112, 26, 8, 1.66, 45], [172, -58, 28, -4, 1.72, 46],
];
const DEG = Math.PI / 180;
/** `a`: radians, see track.phase(). The path is smooth through every line and closes on itself. */
export function flightPose(a: number): CameraPose {
  const n = REEL.length, at = (i: number): readonly number[] => { const r = REEL[((i % n) + n) % n]!, turns = Math.floor(i / n); return turns ? [r[0] + 360 * turns, ...r.slice(1)] : r; };
  let d = a / DEG;
  if (d < REEL[0]![0]) d += 360;
  let i = 0;
  while (i < n - 1 && REEL[i + 1]![0] <= d) i++;
  const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
  const h = p2[0]! - p1[0]!, x = (d - p1[0]!) / h;
  const v = [1, 2, 3, 4, 5].map((k) => {
    const m1 = ((p2[k]! - p0[k]!) / (p2[0]! - p0[0]!)) * h, m2 = ((p3[k]! - p1[k]!) / (p3[0]! - p1[0]!)) * h;
    return (2 * x ** 3 - 3 * x * x + 1) * p1[k]! + (x ** 3 - 2 * x * x + x) * m1 + (3 * x * x - 2 * x ** 3) * p2[k]! + (x ** 3 - x * x) * m2;
  }) as [number, number, number, number, number];
  const [az, down, side, off, fov] = v;
  const way = (s: number): [number, number, number] => { const q = (az + s) * DEG, e = down * DEG; return [Math.sin(q) * Math.cos(e), -Math.sin(e), -Math.cos(q) * Math.cos(e)]; };
  const her = way(side), look = way(0);
  const position = her.map((c, k) => -c * off + (k === 1 ? 0.03 : 0)) as [number, number, number];
  return { position, target: position.map((c, k) => c + look[k]! * off) as [number, number, number], fov, keep: 0.5 + 0.5 * Math.abs(Math.sin(side * DEG)) * off, look: { yaw: 3.1, pitch: 0.7 } };
}
/** Between two poses, `k` 0 to 1. */
export function between(a: CameraPose, b: CameraPose, k: number): CameraPose {
  const m = (x: number, y: number): number => x + (y - x) * k;
  const m3 = (x: readonly number[], y: readonly number[]): [number, number, number] => [0, 1, 2].map((i) => m(x[i]!, y[i]!)) as [number, number, number];
  // Round her, not through her: the way out is kept.
  const p = m3(a.position, b.position), far = m(Math.hypot(...a.position), Math.hypot(...b.position)), now = Math.max(0.2, Math.hypot(...p));
  return { ...b, position: p.map((c) => (c * far) / now) as [number, number, number], target: m3(a.target, b.target), fov: m(a.fov, b.fov), keep: m(a.keep ?? 0.5, b.keep ?? 0.5) };
}
