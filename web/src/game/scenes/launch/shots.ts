// Where the camera stands through the launch, as pure functions of time. A new id is a cut; the World holds the
// camera on the pose every frame. Positions are site metres on the ground and metres from the satellite in space.
import { MathUtils, Matrix4, Quaternion, Vector3, type Vector3Tuple } from 'three';
import type { CameraPose } from '../../core/contracts';
import { PAD_TOP } from '../../places/PadExterior';
import type { RocketSpec } from '../../places/Rocket';
import { BEATS, UNDER_DECK, DECK, climb, eastAt } from './ascent';

const [PX, PY, PZ] = PAD_TOP;
const mix = MathUtils.lerp;
const ss = MathUtils.smoothstep;
const sss = MathUtils.smootherstep;
/** 0 = the light rocket, 1 = the big one. */
export const bigness = (s: RocketSpec): number => MathUtils.clamp((s.height - 18) / 52, 0, 1);
/** Size of the flame's cloud. */
export const cloudSize = (s: RocketSpec): number => mix(0.42, 1, bigness(s));

export const windowPose = (s: RocketSpec): CameraPose => ({ position: [7.9, 4.42, -12.1], target: [40, 4.6 + s.height * 0.034, -10.9], fov: s.height > 40 ? 17 : 11, look: { yaw: 0.02, pitch: 0.02 } });

export type ShotId = 'road' | 'frost' | 'stand' | 'base' | 'under' | 'track' | 'deck' | 'cone' | 'fall' | 'veil' | 'far' | 'nose' | 'coast';
export interface Shot { id: ShotId; pose: CameraPose; /** How much the hand on the camera is felt. */ hand: number }

/** The long view down the road: one clear subject, the road close by, the sea far off. */
export function standPose(s: RocketSpec, up = 0): CameraPose {
  const b = bigness(s);
  const x = PX - mix(215, 345, b);
  const d = PX - x;
  const high = mix(34, 92, b); // metres of picture height at the pad
  const wide = 1 + 0.9 * ss(up, 0, 90 * mix(0.6, 1, b));
  return { position: [x, 2.6, 1.2], target: [PX, PY + mix(9.5, 30, b) + up, PZ + mix(3, 7, b)], fov: 2 * MathUtils.radToDeg(Math.atan((high * wide) / 2 / d)), keep: mix(9, 22, b), look: { yaw: 0.03, pitch: 0.02 } };
}

const LOCK = { yaw: 0, pitch: 0 };
/** Poses on the site. `seen` is the height the operator has caught up with, in metres over the mount. */
export function siteShot(t: number, s: RocketSpec, seen: number, short: boolean, calm: boolean): Shot {
  const b = bigness(s);
  const e = eastAt(seen);
  if (t < BEATS.frost && !short) {
    // One move: the door rolls up, out through it, down the road to the long view.
    const k = sss(t, BEATS.road - 1.6, BEATS.frost - 0.6);
    const creep = ss(t, 0, BEATS.road) * 1.6;
    const end = standPose(s);
    const go = k ** 1.5;
    const p: Vector3Tuple = [mix(4.6 + creep, end.position[0], go), mix(1.7, end.position[1], go), mix(0.55, end.position[2], go)];
    const aim = new Vector3(PX, mix(PY + s.height * 0.32 + 4, end.target[1], k), mix(-2, end.target[2], k)).sub(new Vector3(...p)).normalize();
    const reach = mix(12, PX - end.position[0], go);
    return { id: 'road', hand: 1, pose: { position: p, target: [p[0] + aim.x * reach, p[1] + aim.y * reach, p[2] + aim.z * reach], fov: mix(38, end.fov, ss(k, 0.25, 1)), keep: mix(1.4, end.keep!, go), look: LOCK } };
  }
  if (t < BEATS.wide && !short) {
    // The hull, breathing.
    const k = ss(t, BEATS.frost, BEATS.wide + 1);
    const y = PY + mix(s.vents[0]!.at[1] * 1.02, s.vents[0]!.at[1] * 0.90, k);
    const d = mix(30, 88, b);
    return { id: 'frost', hand: 1, pose: { position: [PX - d * 0.80, PY + mix(1.4, 6, b), PZ + d * 0.62], target: [PX - s.r * 1.5, y, PZ + s.r], fov: mix(15, 14.5, b), keep: s.r * 2.6, look: LOCK } };
  }
  if (t >= BEATS.base && t < BEATS.stand && !calm && !short) {
    const k = ss(t, BEATS.base, BEATS.stand);
    const d = mix(17, 30, b);
    return { id: 'base', hand: 0.7, pose: { position: [PX - d * 0.86, PY + mix(-0.9, 0.2, b), PZ + d * 0.60 - k * 1.2], target: [PX, PY + mix(1.0, 2.6, b), PZ + 0.8], fov: mix(26, 27, b), keep: mix(2.4, 5, b), look: LOCK } };
  }
  if (t < BEATS.under || calm) {
    // The calm version keeps this view for the whole climb and tilts after the rocket.
    const p = standPose(s, seen);
    return { id: 'stand', hand: 1, pose: { ...p, target: [PX + e, p.target[1], p.target[2]], fov: Math.min(p.fov, calm ? 26 : 40) } };
  }
  if (t < BEATS.track) {
    const k = ss(t, BEATS.under, BEATS.track);
    const d = mix(52, 92, b);
    return { id: 'under', hand: 1.3, pose: { position: [PX - d * 0.62, PY + mix(3, 8, b), PZ - d * 0.78], target: [PX + e, PY + seen - mix(3, 9, b), PZ], fov: mix(mix(34, 42, b), mix(20, 30, b), k), keep: mix(4, 8, b), look: LOCK } };
  }
  const at = new Vector3(PX + e, PY + seen, PZ);
  const arr = (v: Vector3): Vector3Tuple => v.toArray() as Vector3Tuple;
  const over = BEATS.deck + 0.55 * (1 - b); // the small one is shorter: its nose comes through later
  if (t >= UNDER_DECK && t < over) {
    // An aircraft holds beside the climb, under the ceiling of cloud: rags close by, the sea and the dawn far below and behind.
    // It rises through the whole picture and goes into the ceiling.
    const k = (t - UNDER_DECK) / (over - UNDER_DECK);
    const d = mix(210, 520, b);
    const eye = new Vector3(PX - d * 0.95 - 10 * k, PY + mix(500, 455, b) + 14 * k, PZ - d * 0.32 + 26 * k);
    const pitch = MathUtils.degToRad(mix(mix(-10, 2, b), mix(44, 21, b), ss(k, -0.1, 1)));
    return { id: 'track', hand: 1.6, pose: { position: arr(eye), target: [PX + e * 0.8, mix(eye.y + Math.tan(pitch) * d, at.y + s.height * 0.2, 0.62), PZ + d * 0.06], fov: mix(28, 24, b), keep: mix(30, 80, b), look: LOCK } };
  }
  if (t < over) {
    // From the dunes behind the pad, on a very long lens, into the dawn: low cloud runs through the picture as the camera tilts.
    const from = new Vector3(PX - 1270, 9, PZ - 60);
    const k = ss(t, BEATS.track, UNDER_DECK + 1);
    at.y += mix(mix(-5, -14, b), mix(0, 4, b), k);
    const high = mix(46, 150, b) * mix(1, 1.35, k);
    return { id: 'track', hand: 2.2, pose: { position: arr(from), target: arr(at), fov: 2 * MathUtils.radToDeg(Math.atan(high / 2 / from.distanceTo(at))), keep: mix(10, 26, b), look: LOCK } };
  }
  if (t < BEATS.cone) {
    // Over the clouds, towards the place where the Sun will be. They light up from below, then it is through.
    const k = ss(t, BEATS.deck, BEATS.cone);
    const d = mix(180, 470, b);
    const top = PY + DECK[1];
    const eye = new Vector3(PX - d * 0.93, top + mix(42, 80, b) + 30 * k, PZ - d * 0.36);
    const y = top + mix(12, 35, b) + Math.max(0, seen - DECK[1] + mix(10, 0, b)) * 0.92;
    return { id: 'deck', hand: 0.9, pose: { position: arr(eye), target: [PX + e * 0.7, y, PZ + d * 0.05], fov: mix(36, 40, k), keep: mix(40, 110, b), look: LOCK } };
  }
  if (t < BEATS.fall) {
    // Flying beside it, the clouds falling away underneath.
    const k = ss(t, BEATS.cone, BEATS.fall);
    const h = s.height;
    const y = climb(t);
    at.set(PX + eastAt(y), PY + y, PZ);
    const eye = at.clone().add(new Vector3(-h * mix(2.5, 2.1, k), h * mix(0.75, 0.55, k), -h * mix(1.3, 1.75, k)).multiplyScalar(mix(1.3, 1.14, b)));
    return { id: 'cone', hand: 1.5, pose: { position: arr(eye), target: [at.x, at.y + h * mix(0.42, 0.32, k), at.z], fov: 32, keep: h * 0.34, look: LOCK } };
  }
  if (t < BEATS.down) {
    // Over its shoulder, straight down the trail: the coast, the surf, and the pad it stood on.
    const k = ss(t, BEATS.fall, BEATS.down);
    const h = s.height;
    const y = climb(t);
    at.set(PX + eastAt(y), PY + y, PZ);
    const eye = at.clone().add(new Vector3(-h * mix(0.75, 1.05, k), h * mix(1.75, 2.1, k), -h * mix(0.42, 0.62, k)).multiplyScalar(mix(1.25, 1, b)));
    return { id: 'fall', hand: 1.1, pose: { position: arr(eye), target: [at.x + h * mix(0.24, 0.42, k), at.y - h * 0.12, at.z + h * 0.10], fov: 58, keep: h * 0.40, look: LOCK } };
  }
  // Six kilometres back, everything in one picture: the dark land, the glow in the east, the trail from its blue foot to its
  // golden top, and the flame opening like a flower where the air ends.
  const from = VEIL_FROM;
  const d = PX - from[0];
  const k = ss(t, BEATS.down, BEATS.space);
  return { id: 'veil', hand: 0.5, pose: { position: from, target: [PX + 200, from[1] + Math.tan(mix(0.290, 0.365, k)) * d, PZ + 420], fov: 47, keep: 1500, look: LOCK } };
}
export const VEIL_FROM: Vector3Tuple = [PX - 5200, 9, PZ - 800];

// ---- space ---------------------------------------------------------------------------------------
/** The rocket's own axes in space: `axis` = the way it flies, `side` = the way a fairing half leaves. */
export interface Frame { axis: Vector3; side: Vector3; toSun: Vector3 }
/** How far round her the camera has swung from the line to the Sun at the end of the sunrise. */
export const SWING = 0.62;
/**
 * How the stage lies from the moment its engine stops: across the picture, its deck turned a little towards the camera, so
 * that she looks out over the edge into the open. The camera stands low, near where it will rest in orbit (ORBIT_POSE), and
 * the Sun comes in from the left. `eye` = from her to the camera.
 */
export interface Ride { eye: Vector3; axis: Vector3; turn: Quaternion }
export const RIDE: Ride = ((): Ride => {
  const eye = new Vector3(0.51, 0.33, -0.795).normalize();
  const right = eye.clone().negate().cross(new Vector3(0, 1, 0)).normalize();
  const axis = right.multiplyScalar(-0.84).addScaledVector(eye, 0.30).addScaledVector(new Vector3(0, 1, 0), 0.40).normalize();
  // Rolled so that the gap between two of the others (rockets.py) lies towards the camera, and with it her two best sides.
  const e = eye.clone().projectOnPlane(axis).normalize();
  const f = e.clone().cross(axis);
  const a = (37 * Math.PI) / 180;
  const x = e.multiplyScalar(Math.cos(a)).addScaledVector(f, Math.sin(a));
  return { eye, axis, turn: new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, axis, x.clone().cross(axis))) };
})();
/** On the first half of the space part the stack is seen whole; the satellite is the origin. */
export function spaceShot(t: number, s: RocketSpec, f: Frame, gap: number): Shot {
  const h = s.height;
  const at = (m: number): Vector3 => f.axis.clone().multiplyScalar(m);
  const nose = s.fairing + 0.8; // how far the satellite sits above the base
  const flat = f.toSun.clone().setY(0).normalize();
  if (t < BEATS.nose) {
    // Low behind the stack, looking along the way the Sun will come: the edge of the Earth lies across the picture.
    const k = ss(t, BEATS.space, BEATS.staging + 0.4);
    const j = ss(t, BEATS.staging, BEATS.nose);
    const mid = at(s.split - nose - h * 0.10 + mix(0, h * 0.16, j) - Math.min(gap, 60) * 0.10);
    const p = mid.clone().addScaledVector(flat, -h * mix(1.30, 0.98, k)).add(new Vector3(0, h * mix(0.30, 0.17, k), 0)).addScaledVector(f.side, h * 0.10 * j);
    return { id: 'far', hand: 0.25, pose: { position: p.toArray() as Vector3Tuple, target: mid.toArray() as Vector3Tuple, fov: 44, keep: h * 0.30, look: LOCK } };
  }
  if (t < BEATS.cutoff) {
    // The nose against the edge of the Earth. The halves leave like a curtain and the Sun comes up behind her.
    const k = ss(t, BEATS.nose, BEATS.cutoff);
    const r = s.rf;
    const mid = at(mix(r * 0.55, 0.05, ss(t, BEATS.fairing + 0.6, BEATS.sunrise + 2.4)));
    const near = sss(t, BEATS.fairing + 0.4, BEATS.sunrise + 4.6);
    const d = mix(r * 5.6, 1.5, near);
    // The Sun comes up behind her, a dark shape with a burning edge; then the camera swings round until its light lies
    // along her side. She keeps to the left of the picture and the Sun to the right.
    const right = f.toSun.clone().cross(new Vector3(0, 1, 0)).normalize();
    const round = 0.28 * ss(t, BEATS.fairing - 0.5, BEATS.sunrise) + (SWING - 0.28) * sss(t, BEATS.sunrise + 1.2, BEATS.sunrise + 6.4);
    const p = mid.clone().addScaledVector(f.toSun, -d * Math.cos(round)).addScaledVector(right, d * Math.sin(round)).add(new Vector3(0, d * mix(0.20, 0.16, k), 0));
    const across = right.clone().multiplyScalar(Math.cos(round)).addScaledVector(f.toSun, Math.sin(round));
    const aside = d * (0.10 * ss(t, BEATS.fairing - 0.5, BEATS.sunrise) + 0.10 * sss(t, BEATS.sunrise + 1.2, BEATS.sunrise + 6.4));
    const aim = mid.clone().addScaledVector(across, aside).add(new Vector3(0, d * 0.07, 0));
    return { id: 'nose', hand: 0.2, pose: { position: p.toArray() as Vector3Tuple, target: aim.toArray() as Vector3Tuple, fov: 42, keep: mix(r * 1.5, 0.30 + aside, near), look: LOCK } };
  }
  // The engine is off. She rides the stage in full light, and nothing moves: a long lens, a slow lean in.
  const k = ss(t, BEATS.cutoff, BEATS.release);
  const left = RIDE.eye.clone().cross(new Vector3(0, 1, 0)).normalize();
  // She stands right of the middle: the way she will go is open.
  const aim = left.multiplyScalar(0.10).addScaledVector(new Vector3(0, 1, 0), -0.03);
  const p = RIDE.eye.clone().multiplyScalar(mix(2.05, 1.72, k)).add(aim);
  return { id: 'coast', hand: 0.1, pose: { position: p.toArray() as Vector3Tuple, target: aim.toArray() as Vector3Tuple, fov: 25, keep: 0.33, look: { yaw: 0.9, pitch: 0.4 } } };
}

/** A steady hand, not a machine: slow wander in degrees of the lens, so that it reads the same at any focal length. */
export function sway(time: number, fov: number, hand: number): [number, number] {
  const a = (fov * hand * 0.011 * Math.PI) / 180;
  return [a * (Math.sin(time * 0.71) + 0.55 * Math.sin(time * 1.63 + 1.1) + 0.22 * Math.sin(time * 3.9 + 0.4)), a * (Math.sin(time * 0.83 + 2.0) + 0.5 * Math.sin(time * 1.91 + 0.3) + 0.22 * Math.sin(time * 4.3))];
}
