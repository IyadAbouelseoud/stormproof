// The pad in numbers, shared by the model scripts' output, the ground, the sky and the launch sequence.
// Points are metres from PAD_TOP (the middle of the mount, where a rocket's base stands): x east, y up, z south.
import type { Vector3Tuple } from 'three';
import { create } from 'zustand';
import { SITE } from '../../core/contracts';

const [PX, , PZ] = SITE.pad.center;
/** Where a rocket's base stands. */
export const PAD_TOP: Vector3Tuple = [PX, 3.2, PZ];
/** Top of the concrete round the mount, in site metres. */
export const APRON_Y = 0.3;
/** Where the beach meets the water, and how low the water lies, in site metres. */
export const SHORE_X = 700;
export const SEA_Y = -3;

export interface PadPoint { at: Vector3Tuple; dir: Vector3Tuple }
/** The flame trench runs south under the mount: the north end is closed by the deflector, the south end opens to the sky. */
export const TRENCH = {
  /** Middle of the opening under the engines, and its half-width. */
  inlet: [0, -0.6, 0] as Vector3Tuple,
  /** Foot of the deflector, where the flame turns south. */
  turn: [0, -7, 1] as Vector3Tuple,
  /** Where smoke comes out into the open: the middle of the mouth, the way it leaves, half-width and length of the ramp. */
  mouth: { at: [0, -4.6, 16] as Vector3Tuple, dir: [0, 0.22, 0.975] as Vector3Tuple },
  halfWidth: 4,
  rampEnd: [0, -2.9, 44] as Vector3Tuple,
};
/** Water: heads on the deck that rain into the opening, then a row along each trench wall. */
export const DELUGE: readonly PadPoint[] = [
  ...Array.from({ length: 8 }, (_, i): PadPoint => {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    return { at: [Math.cos(a) * 4.9, 0.55, Math.sin(a) * 4.9], dir: [-Math.cos(a) * 0.94, 0.34, -Math.sin(a) * 0.94] };
  }),
  ...[8, 13, 18, 23].flatMap((z): PadPoint[] => [-1, 1].map((s) => ({ at: [s * 3.9, -3.3, z] as Vector3Tuple, dir: [-s * 0.96, -0.28, 0] as Vector3Tuple }))),
];

/** What a scene may move or change on the pad. Eased where it is drawn. */
export const usePad = create<{
  /** Time of year 0..1 (0 = 1 January). null = from the design's launch date. Shifts the grass and the haze. */
  season: number | null;
  /** 0 the tower's arms reach the rocket, 1 swung away. */
  arms: number;
  /** 0 the strongback holds the rocket, 1 leaning clear. */
  strongback: number;
  /** Floodlights, 0..1. */
  floods: number;
}>(() => ({ season: null, arms: 0, strongback: 0, floods: 1 }));
