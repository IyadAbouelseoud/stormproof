// What the light is doing right now. One set of uniforms that every shared material reads, so a mood
// change is a few numbers and never a recompile. LookRig eases them; scenes may take the lamp by hand.
import { Vector3, Vector4, type CubeTexture, type Texture } from 'three';
import type { LightMood } from '../core/contracts';

export const QUALITY_TAPS = { low: 4, medium: 8, high: 14 } as const;

/** x = night (windows, moon), y = lamp, z = work panels. */
export const U = {
  /** Strength of each baked group and of its reflections. */
  uGroups: { value: new Vector3(1, 0, 0) },
  /** Strength of glowing materials in each group (they differ from uGroups only while the room is captured). */
  uGlow: { value: new Vector3(1, 0, 0) },
  /** The room as seen from the bench, by group. Night is scene.environment itself. */
  uEnvLamp: { value: null as Texture | CubeTexture | null },
  uEnvWork: { value: null as Texture | CubeTexture | null },
  /** As uEnvWork but without the panels themselves: for diffuse light, because the live panels cast that part. */
  uEnvWorkSoft: { value: null as Texture | CubeTexture | null },
  /** Where the room was captured, and whether rooms may use it at all (w). */
  uProbe: { value: new Vector4(-2, 1.42, 0, 1) },
  uRoomMin: { value: new Vector3(-12, 0, -8) },
  uRoomMax: { value: new Vector3(12, 10, 8) },
};

export interface MoodDef {
  groups: [number, number, number];
  /** Linear exposure before the film curve. */
  exposure: number;
  /** Live light of open places. */
  sun?: { color: string; intensity: number; from: [number, number, number]; size: number };
  sky?: { zenith: string; horizon: string; ground: string; intensity: number; glow?: string };
  bloom: number;
}

/** Hall numbers are tuned on the bench; pad and orbit are honest defaults the later lanes can start from. */
export const MOODS: Record<LightMood, MoodDef> = {
  dark: { groups: [1, 0, 0], exposure: 5.2, bloom: 0.25 },
  lamp: { groups: [0.8, 1, 0], exposure: 1.35, bloom: 0.45 },
  work: { groups: [0.6, 0.55, 1], exposure: 0.95, bloom: 0.3 },
  control: { groups: [1, 0.6, 0], exposure: 2.4, bloom: 0.35 },
  dawn: {
    groups: [1, 0.3, 0], exposure: 1.25, bloom: 0.35,
    sun: { color: '#FFB27A', intensity: 1.7, from: [60, 9, 6], size: 0.03 },
    sky: { zenith: '#1B2A44', horizon: '#C9946B', ground: '#2A2622', intensity: 0.55, glow: '#FFC79A' },
  },
  // One hard white source, no fill but Earthshine from below.
  space: {
    groups: [0, 0, 0], exposure: 0.8, bloom: 0.3,
    sun: { color: '#FFFDF8', intensity: 5.2, from: [40, 14, 22], size: 0.0046 },
    sky: { zenith: '#000000', horizon: '#05080D', ground: '#5C84B8', intensity: 0.22 },
  },
};

type V3 = [number, number, number];
interface Rig {
  /** null = the mood decides. Title and hangar drive the lamp filament through this. */
  lamp: number | null;
  /** Extra factor on the exposure, for a scene's own moment. 1 = none. */
  exposure: number;
  bulb: V3;
  aim: V3;
  panels: V3[];
  /** Raised by anything that changes the room for good (a model arrived): the reflections are taken again. */
  captureWanted: number;
  /** Rises each time the room has been captured. */
  captured: number;
  /** Hidden while the room is captured. */
  hideFromCapture: Set<{ visible: boolean }>;
  /** Eased values, for scenes that follow the light (dust in the beam, a glowing filament). */
  now: { groups: Vector3; exposure: number };
  sunFrom: V3 | null;
}
export const look: Rig = {
  lamp: null,
  exposure: 1,
  bulb: [-1.62, 1.72, -0.12],
  aim: [-2, 1.0, 0.02],
  panels: [[-2.9, 2.62, 0], [-1.1, 2.62, 0]],
  captureWanted: 1,
  captured: 0,
  hideFromCapture: new Set(),
  now: { groups: new Vector3(1, 0, 0), exposure: MOODS.dark.exposure },
  sunFrom: null,
};
export const captureRoom = (): void => { look.captureWanted++; };
