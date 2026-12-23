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
  /** The bulb, and how much of the hall the cells' coverglass shows. */
  uGlass: { value: new Vector4(-2.38, 1.62, 0.18, 1) },
  /** Brightest a surface may shine back, in scene light. */
  uPeak: { value: 1e4 },
  /** How much of the work light the room outside the tent gets: the pendants can be turned down. */
  uRoomWork: { value: 1 },
  uRoomMin: { value: new Vector3(-12, 0, -8) },
  uRoomMax: { value: new Vector3(12, 10, 8) },
};

export interface MoodDef {
  groups: [number, number, number];
  /** The room's share of the work light, 0..1. Default 1. */
  room?: number;
  /** Linear exposure before the film curve. */
  exposure: number;
  /** White balance: the eye (and the camera) half forgets that a warm room is warm. Default neutral. */
  balance?: [number, number, number];
  /** Live light of open places. */
  sun?: { color: string; intensity: number; from: [number, number, number]; size: number };
  sky?: { zenith: string; horizon: string; ground: string; intensity: number; glow?: string };
  bloom: number;
  /** Colour strength and contrast of the film. Defaults 1.16 and 1.18. */
  saturation?: number;
  contrast?: number;
  /** Brightest a surface may shine back, on the film. Default 2.6. */
  peak?: number;
}

/** Hall numbers are tuned on the bench; pad and orbit are honest defaults the later lanes can start from. */
export const MOODS: Record<LightMood, MoodDef> = {
  // Moonlight: the eye sees little colour in it, and the shadows are black.
  dark: { groups: [1, 0, 0], exposure: 24, bloom: 0.25, balance: [1.02, 1, 1.03], saturation: 0.8, contrast: 1.4, peak: 0.17 },
  lamp: { groups: [3.0, 1, 0], exposure: 2.5, bloom: 0.45, balance: [0.95, 1, 1.12] },
  // The bench lamp is the key; the tent's panels only fill, and the hall behind falls away.
  work: { groups: [1.1, 1.7, 0.26], room: 0.4, exposure: 2.15, bloom: 0.38, balance: [0.97, 1, 1.12] },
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
  /** Factor on the Sun of the dawn and space moods: 0 in the Earth's shadow. */
  sunGain: number;
  /** Set by a scene while nothing in it moves: the bench shadows are kept instead of drawn again. */
  still: boolean;
  /** Candela and linear colour of the bench lamp and of one tent panel, from hall.json, as baked. */
  lampLight: { cd: number; color: V3 };
  panelLight: { cd: number; color: V3 };
  /** Moonlight from a high window behind the bench: a thin cold edge on what stands there. Candela. */
  moon: { cd: number; from: V3; color: V3 };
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
  sunGain: 1,
  still: false,
  lampLight: { cd: 2.2, color: [1, 0.66, 0.36] },
  panelLight: { cd: 7.2, color: [1, 0.87, 0.71] },
  moon: { cd: 3, from: [-2.75, 2.35, -1.9], color: [0.78, 0.89, 1] },
};
export const captureRoom = (): void => { look.captureWanted++; };
