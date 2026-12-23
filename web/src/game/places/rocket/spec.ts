// The two rockets in numbers. Origin = middle of the first stage's base, y up, metres.
import type { Vector3Tuple } from 'three';

export interface RocketSpec {
  height: number;
  /** Radii of the body and the fairing. */
  r: number;
  rf: number;
  /** Heights where the first stage ends and the fairing begins. */
  split: number;
  fairing: number;
  engines: number;
  /** Height of the nozzle exits of each stage: where `first` and `second` are mounted. */
  exit: { first: number; second: number };
  /** x, z and exit radius of every nozzle, by stage. */
  nozzles: { first: readonly Vector3Tuple[]; second: readonly Vector3Tuple[] };
  /** Where cold oxygen vapour leaves the hull, and which way. */
  vents: readonly { at: Vector3Tuple; dir: Vector3Tuple }[];
}
const cluster = (ring: number, r: number): Vector3Tuple[] => [[0, 0, r], ...Array.from({ length: 8 }, (_, i): Vector3Tuple => [Math.cos((i / 8) * Math.PI * 2) * ring, Math.sin((i / 8) * Math.PI * 2) * ring, r])];
const vent = (r: number, y: number, a: number): { at: Vector3Tuple; dir: Vector3Tuple } => ({ at: [Math.cos(a) * r, y, Math.sin(a) * r], dir: [Math.cos(a), 0, Math.sin(a)] });

export const ROCKETS: Record<string, RocketSpec> = {
  electron: {
    height: 18, r: 0.6, rf: 0.62, split: 12.1, fairing: 15.5, engines: 9,
    exit: { first: -0.34, second: 10.8 },
    nozzles: { first: cluster(0.4, 0.125), second: [[0, 0, 0.42]] },
    vents: [vent(0.62, 9.9, 2.5), vent(0.62, 14.3, 2.3)],
  },
  'spacex-rideshare': {
    height: 70, r: 1.83, rf: 2.6, split: 42.5, fairing: 56.8, engines: 9,
    exit: { first: -1, second: 39 },
    nozzles: { first: cluster(1.22, 0.46), second: [[0, 0, 1.3]] },
    vents: [vent(1.86, 34.6, 2.5), vent(1.86, 53.2, 2.3)],
  },
};
export const rocketSpec = (id: string): RocketSpec => ROCKETS[id] ?? ROCKETS['spacex-rideshare']!;

export interface RocketDrive {
  /** Metres the first stage has fallen behind; the second stage's engine shows once it is off. */
  stage: number;
  /** 0 closed .. 1 gone. */
  fairing: number;
  /** Flame of whichever engine is running, 0..1. */
  burn: number;
  /** 0 at sea level .. 1 in vacuum: the plume widens as the air thins. */
  thin: number;
  /** 0..1, how far the engines have swung, for the steering at liftoff. Optional. */
  gimbal?: number;
  /** 0..1, ice on the oxygen tanks. Default 1 on the pad; falls away as the scene says. Optional. */
  frost?: number;
}
export const stillRocket = (): RocketDrive => ({ stage: 0, fairing: 0, burn: 0, thin: 0 });

/** Where a flame hangs: the group's origin is the middle of the nozzle exits, gas leaves along -y. */
export const flameRadius = (s: RocketSpec, stage: 'first' | 'second'): number => {
  const n = s.nozzles[stage];
  return Math.max(...n.map(([x, z, r]) => Math.hypot(x, z) + r));
};
