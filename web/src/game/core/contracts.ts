// The agreements every lane codes against (docs/ARCHITECTURE.md, "Agreements between lanes").
// Fixed once Stage is done; after that, additions are optional fields only.
import type { ComponentType } from 'react';
import type { Vector3Tuple } from 'three';
import type {
  FormFactor, ISODate, Msg, OperationsPlan, OperationsResult, OpsMoment, PartSlot, RoleId, StormPolicy, StripAction,
} from '@stormproof/engine';
import type { Flight, Votes } from '../../store';

export type { FormFactor, ISODate, Msg, OperationsPlan, OperationsResult, OpsMoment, PartSlot, RoleId, StormPolicy, StripAction, Flight, Votes };

// ---- the site ---------------------------------------------------------------------------------
// One continuous place in metres, glTF axes (y up). Origin: centre of the hall floor.
// +x is east: the hall door, then the pad, then the sea and the sunrise. +z is south.
export const SITE = {
  hall: { size: [24, 10, 16] as Vector3Tuple },          // x -12..12, y 0..10, z -8..8
  door: { x: 12, z: 0, width: 5, height: 6 },            // roll-up door in the east wall
  tent: { center: [-2, 0, 0] as Vector3Tuple, size: [5, 2.8, 4] as Vector3Tuple },
  /** Centre of the bench top. The bench is 2.0 (x) by 0.9 (z). */
  bench: { center: [-2, 0.9, 0] as Vector3Tuple, size: [2, 0.05, 0.9] as Vector3Tuple },
  /** Where the satellite's own origin (its body centre) sits when it is in the fixture. */
  fixture: { center: [-2, 1.2, 0] as Vector3Tuple },
  /** Briefing board and the one wall screen: west wall, facing the bench. */
  board: { center: [-11.8, 2, 0] as Vector3Tuple },
  /** Control room: upstairs against the north wall. South window looks into the hall, east window at the pad. */
  controlRoom: { center: [6.5, 4.2, -11.5] as Vector3Tuple, size: [9, 2.9, 7] as Vector3Tuple },
  pad: { center: [500, 0, 0] as Vector3Tuple },
} as const;

// ---- scenes -----------------------------------------------------------------------------------
export type SceneId = 'title' | 'briefing' | 'hangar' | 'planning' | 'launch' | 'orbit' | 'debrief' | 'archive';
export const SCENE_IDS: readonly SceneId[] = ['title', 'briefing', 'hangar', 'planning', 'launch', 'orbit', 'debrief', 'archive'];

/** 'site' scenes share the hall, control room and pad above; 'space' has its own origin. */
export type SpaceId = 'site' | 'space';

export interface CameraPose {
  position: Vector3Tuple;
  target: Vector3Tuple;
  /** Vertical field of view in degrees at 16:9. The camera widens it on tall screens so the subject stays in frame. */
  fov: number;
  /** Half-width in metres around the target that must stay visible on a phone. */
  keep?: number;
  /** How far the player may look around by dragging, radians each way. Default 0.35 / 0.18; 0 = locked. */
  look?: { yaw: number; pitch: number };
}

/** Rooms of the site. core/SiteStage mounts them once and keeps them across travel; a scene's World never mounts them itself. */
export type SitePlace = 'hall' | 'control' | 'pad';

export interface SceneModule {
  id: SceneId;
  space: SpaceId;
  /** Light the scene arrives in. */
  mood: LightMood;
  /** 3D, mounted inside the one canvas. */
  World: ComponentType;
  /** HTML over it. */
  Hud: ComponentType;
  /** Resolves when the first frame can draw with nothing popping in. */
  preload(): Promise<void>;
  /** Its words may stand before its room is there. */
  early?: boolean;
  /** Where the director's move ends. */
  arrival: CameraPose;
  /** Rooms this scene can see. Default ['hall'] for site scenes. */
  places?: readonly SitePlace[];
  /** Music the scene arrives with. Omit to keep what is playing. */
  music?: MusicState;
  /** Scenes to load quietly while the player is busy here. */
  next?: readonly SceneId[];
}

export type Travel = 'move' | 'cut' | 'fade';
export interface Director {
  /** Default is one continuous move; 'cut' when motion is reduced. Resolves on arrival. */
  go(to: SceneId, how?: Travel): Promise<void>;
}

export type Ease = 'inOut' | 'out' | 'in' | 'linear';
export interface CameraRig {
  /** `via` = points the path passes through, e.g. a doorway. Resolves on arrival, or when a newer move takes over. */
  to(pose: CameraPose, opts?: { seconds?: number; ease?: Ease; via?: Vector3Tuple[] }): Promise<void>;
  /** Trauma 0..1, squared and decayed. An offset on top of the pose; obeys the comfort switch. */
  shake(trauma: number): void;
}

// ---- light and look ---------------------------------------------------------------------------
/** The hall's three baked light groups, 0..1 each, and the exposure the eye should settle at. */
export type LightMood = 'dark' | 'lamp' | 'work' | 'control' | 'dawn' | 'space';

// ---- the hero object --------------------------------------------------------------------------
export interface SatelliteProps {
  formFactor: FormFactor;
  /** Catalogue ids; a missing slot is an empty mount. */
  parts: Partial<Record<PartSlot, string>>;
  /** 0 stowed, 1 wings and antennas out. */
  deploy?: number;
  power?: 'off' | 'safe' | 'on';
  /** 0..1, re-entry glow. */
  heat?: number;
  /** Covers off. */
  open?: boolean;
  /** The forecast's satellite. */
  ghost?: boolean;
}

// ---- sky --------------------------------------------------------------------------------------
/** What the sky is doing on a day of the flight. Computed from the engine result, nowhere else. */
export interface SkyState {
  date: ISODate;
  forecast: boolean;
  f107: number | null;
  kp: number | null;
  /** Air density now against launch day. */
  densityRatio: number;
  altitudeKm: number;
  /** Null once the forecast's satellite would be gone, or beyond its record. */
  ghostAltitudeKm: number | null;
  /** NASA/SDO picture nearest the date. standIn = outside the picture record: say so. */
  sunImage: { src: string; date: ISODate; wavelength: string; credit: string; standIn?: boolean } | null;
}
export type SkyAt = (flight: Flight, day: number) => SkyState;

// ---- time -------------------------------------------------------------------------------------
/** Time in orbit. One clock; everything reads it. */
export interface FlightClock {
  /** Days since launch, fractional. */
  day: number;
  /** Days per second while playing. */
  rate: number;
  playing: boolean;
  /** Stop the clock for a reason; call the returned function to let go. Holds stack. */
  holdFor(reason: string): () => void;
}

// ---- missions ---------------------------------------------------------------------------------
/** Everything that differs by mission is looked up here by scenarioId. Scenes never test for a mission by name. */
export interface MissionDressing {
  scenarioId: string;
  /** Set dressing ids for the board, the desk and the wall. */
  props: string[];
  targetImages: { src: string; date: ISODate; kind: 'optical' | 'rain'; credit: string; place?: 'target' | 'river' | 'flood' | 'region' }[];
  /** Extra radio lines (text keys). */
  voice: string[];
}

// ---- depth and crew ---------------------------------------------------------------------------
export type Presentation = 'cadet' | 'engineer';
/** e.g. 'part.camera', 'orbit.altitude', 'strip.hold', 'launch.go' */
export type ControlId = string;
export interface StationUse { mine: boolean; role: RoleId; playerName?: string }
export interface Crew {
  /** Between acts; the scene stays mounted. Resolves at once in solo. */
  handTo(role: RoleId, reason: Msg): Promise<void>;
  /** Four open votes, the Lead breaks a tie (store.majority()). In solo: one choice. */
  vote(eventId: string): Promise<{ policy: StormPolicy; votes: Votes }>;
}

// ---- sound ------------------------------------------------------------------------------------
export type CueId = string;
export type Bus = 'music' | 'world' | 'effects' | 'voice' | 'interface';
export type MusicState = 'hall' | 'plan' | 'launch' | 'orbit' | 'storm' | 'end' | 'none';
export interface CueDef {
  /** Paths under public/, without a leading slash. Several = variations, never the same twice in a row. */
  files: string[];
  bus: Exclude<Bus, 'music'>;
  gain?: number;
  /** Random pitch spread, e.g. 0.04 = +/-4%. */
  pitch?: number;
  loop?: boolean;
  /** Metres at which a placed sound has lost half its level. */
  refDistance?: number;
}
export type CueTable = Record<CueId, CueDef>;
export interface AudioMixer {
  play(cue: CueId, opts?: { at?: Vector3Tuple; gain?: number }): void;
  /** Starts a loop and returns its stop function. */
  loop(cue: CueId, opts?: { at?: Vector3Tuple; gain?: number; fade?: number }): () => void;
  music(state: MusicState): void;
}
