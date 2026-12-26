// What the light is doing right now. One set of uniforms that every shared material reads, so a mood
// change is a few numbers and never a recompile. LookRig eases them; scenes may take the lamp by hand.
import { Vector2, Vector3, Vector4, type CubeTexture, type Texture } from 'three';
import type { Pass } from 'postprocessing';
import type { LightMood } from '../core/contracts';
import { FRAME } from './temporal';
import { CONTROL } from './moods/control';
import { HALL } from './moods/hall';
import { PAD } from './moods/pad';
import { SPACE } from './moods/space';

/** Few, because the picture gathers them over time; low does not gather. */
export const QUALITY_TAPS = { lite: 1, low: 5, medium: 5, high: 7, ultra: 14 } as const;

/** x = night (windows, moon), y = lamp, z = work panels. */
export const U = {
  ...FRAME,
  /** Strength of each baked group and of its reflections. */
  uGroups: { value: new Vector3(1, 0, 0) },
  /** Seconds, for what sways. */
  uWind: { value: 0 },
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
  sky?: { zenith: string; horizon: string; ground: string; intensity: number; glow?: string; /** Surroundings a scene has made itself; used instead of the painted sky. */ own?: Texture };
  bloom: number;
  /** Colour strength and contrast of the film. Defaults 1.16 and 1.18. */
  saturation?: number;
  contrast?: number;
  /** Brightest a surface may shine back, on the film. Default 2.6. */
  peak?: number;
  /** Moonlight and lamplight hanging in the air of the hall. Default 0. */
  shafts?: { moon: number; work: number };
  /** How wide the lens is open. Default 1 indoors. */
  open?: number;
}

/** One file per owner in moods/. */
export const MOODS: Record<LightMood, MoodDef> = { ...HALL, ...CONTROL, ...PAD, ...SPACE };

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
  /** A scene's own full-picture pass (the launch smoke), laid over the scene before bloom and film. */
  extra: Pass | null;
  /** Contact shadows of the post chain; a scene turns them off while its picture has no use for them. */
  contact: boolean;
  /** Metres to what the lens is sharp at (the camera's subject), and how wide it is open: 0 = everything sharp. */
  focus: number;
  open: number;
  /** Seconds the shutter stands open: what moves is drawn out along its way. 0 with reduced motion. */
  shutter: number;
  /** What the night outside is doing: 1 = a clear Moon, less under a cloud, more in a flash of lightning. */
  night: number;
  /** How much the air of a room shows in the light. 1 = a hall with a little dust. */
  air: number;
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
  extra: null,
  contact: true,
  focus: 1.6,
  open: 1,
  air: 1,
  shutter: 0.011,
  night: 1,
  lampLight: { cd: 2.2, color: [1, 0.66, 0.36] },
  panelLight: { cd: 7.2, color: [1, 0.87, 0.71] },
  moon: { cd: 3, from: [-2.75, 2.35, -1.9], color: [0.78, 0.89, 1] },
};
export const captureRoom = (): void => { look.captureWanted++; };

/** The big fan in the hall's north wall, with the yard light behind it: where, how large, which way its light falls, and how it turns now. */
export const FAN = { at: [-3.75, 3.2, -7.86] as const, radius: 0.72, dir: [0.02, -0.42, 0.91] as const, turn: { value: new Vector2(0.72, 0) } };
