// Three ways of looking at the flight. The player can pick one at any time while time runs; the game picks when it
// matters (a pass, a storm, the end) and gives the player's own choice back afterwards.
import { create } from 'zustand';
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
export function viewFor(mode: string, beat: string | null, stopKind: string | undefined, v: ViewState): View {
  if (mode === 'flying') return v.chosen ?? v.game;
  if (mode !== 'stopped' && mode !== 'answer') return 'near';
  if (beat === 'framing' || beat === 'shutter' || beat === 'rain') return 'down';
  if (beat === 'told' && stopKind === 'flood-look') return 'down';
  return 'near';
}

// ---- where the camera stands. 'near' in metres; 'outside' in the satellite's own axes, one unit to 637 km ----
/** Behind her shoulder: the place she is turning to comes up over the edge of the Earth ahead. */
export const COMING: CameraPose = { position: [0.34, 0.5, 1.36], target: [0.2, -0.1, -0.35], fov: 46, keep: 0.62, look: { yaw: 0.8, pitch: 0.4 } };
/** It arrives: from behind her, the way she flies. The Earth curves across the lower half and the light stands along it. */
export const ARRIVE: CameraPose = { position: [0.22, 0.34, 1.62], target: [0.2, -0.24, 0], fov: 50, keep: 0.5, look: { yaw: 0.6, pitch: 0.3 } };
/** The question: the same view, a step to the side while it is thought over. */
export const STORM: CameraPose = { position: [0.4, 0.33, 1.5], target: [0.16, -0.23, 0], fov: 50, keep: 0.5, look: { yaw: 1.2, pitch: 0.4 } };
/** Riding it out or shutting down: close on the hull. */
export const HIT: CameraPose = { position: [0.34, 0.24, 1.02], target: [0.05, -0.12, 0], fov: 50, keep: 0.4, look: { yaw: 0.6, pitch: 0.3 } };
/** Across her path, with the Sun going down behind her and room for what she leaves. */
export const LAST: CameraPose = { position: [-1.5, 0.34, -0.92], target: [0, 0.05, 0.36], fov: 46, keep: 0.9, look: { yaw: 0.5, pitch: 0.3 } };
/** Closer, while the fire grows. */
export const LAST_NEAR: CameraPose = { position: [-0.98, 0.2, -0.82], target: [0, 0.02, 0.24], fov: 46, keep: 0.62, look: { yaw: 0.4, pitch: 0.2 } };
/** Still at work: from behind, with the next sunrise ahead of her. */
export const REST: CameraPose = { position: [-1.5, 0.34, 0.92], target: [0, 0.05, -0.36], fov: 46, keep: 0.9, look: { yaw: 0.5, pitch: 0.3 } };
/** The two paths running out over the edge of the Earth. */
export const OUTSIDE: CameraPose = { position: [2.5, 0.72, -2.1], target: [0, 0.05, 0.75], fov: 36, keep: 1.15, look: { yaw: 3.1, pitch: 0.55 } };
/** How big she is drawn from outside, as metres to units: first as big as from near, so the cut is not seen. */
export const SHIP_OUT = { start: 0.12, end: 0.36 };
export const LEAVE: CameraPose = { ...ORBIT_POSE, position: ORBIT_POSE.position.map((x) => x * SHIP_OUT.start) as [number, number, number], target: ORBIT_POSE.target.map((x) => x * SHIP_OUT.start) as [number, number, number], keep: 0.5 * SHIP_OUT.start };
/** Through the camera: a lens long enough to see `km` of ground from this height, with north at the top on a southbound pass. */
export function lens(km: number, altitudeKm: number): CameraPose {
  const half = km / 2 / Math.max(120, altitudeKm);
  return { position: [0, -0.6, 0], target: [0, -400, 0.4], fov: (2 * Math.atan(half) * 180) / Math.PI, keep: half * 400 * 0.86, look: { yaw: 0, pitch: 0 } };
}
export const ORBIT = ORBIT_POSE;
