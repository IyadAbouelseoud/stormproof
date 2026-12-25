// A camera of your own: the world stands still while the player walks round it with a lens.
// Every scene moves by the seconds the canvas hands out, so freezing is done in that one place: they all get (almost) none.
import { create } from 'zustand';
import { MathUtils, Matrix4, Quaternion, Spherical, Vector3, type PerspectiveCamera } from 'three';

export const FILMS = ['game', 'warm', 'cold', 'silver'] as const;
export type Film = (typeof FILMS)[number];
export const SHAPES = { full: 0, wide: 2.39, square: 1, portrait: 4 / 5, tall: 9 / 16 } as const;
export type Shape = keyof typeof SHAPES;
export interface PhotoState {
  on: boolean;
  /** Focal length on a 35 mm film, mm. */
  lens: number;
  /** How wide the lens is open: 0 = everything sharp. */
  blur: number;
  /** Where it is sharp, against the distance of the subject. */
  focus: number;
  /** Stops of light. */
  light: number;
  /** Turned round the line of sight, degrees. */
  tilt: number;
  film: Film;
  shape: Shape;
  caption: boolean;
}
export const START = { blur: 1, focus: 1, light: 0, tilt: 0, film: 'game' as Film, shape: 'full' as Shape };
export const usePhoto = create<PhotoState>(() => ({ on: false, lens: 35, caption: true, ...START }));

/** What each film does to the picture: white balance, contrast, colour. */
export const FILM: Record<Film, { balance: readonly [number, number, number]; contrast: number; colour: number }> = {
  game: { balance: [1, 1, 1], contrast: 1, colour: 1 },
  warm: { balance: [1.14, 1.0, 0.8], contrast: 0.97, colour: 1.04 },
  cold: { balance: [0.84, 0.98, 1.2], contrast: 1.04, colour: 0.88 },
  silver: { balance: [1, 1, 1], contrast: 1.1, colour: 0 },
};

/** Real seconds since the last frame, while the world gets none. */
export const real = { dt: 0 };
interface ClockLike { elapsedTime: number; getDelta: () => number }
/** The world's clock stands still until the returned function is called. Not quite zero: some scenes divide by it. */
export function freeze(clock: ClockLike): () => void {
  const own = clock.getDelta;
  const at = clock.elapsedTime;
  clock.getDelta = () => {
    const d = own.call(clock);
    clock.elapsedTime = at;
    real.dt = Math.min(Math.max(d, 0), 0.1);
    return 1e-7;
  };
  return () => { clock.getDelta = own; clock.getDelta(); clock.elapsedTime = at; real.dt = 0; };
}

const FILM_HALF = 12; // half the height of a 24 x 36 mm picture
export const fovOf = (lens: number): number => MathUtils.radToDeg(2 * Math.atan(FILM_HALF / lens));
export const lensOf = (fov: number): number => FILM_HALF / Math.tan(MathUtils.degToRad(fov / 2));
export const LENS = { min: 14, max: 200 } as const;

const HALL = { min: new Vector3(-11.6, 0.08, -7.6), max: new Vector3(11.6, 9.4, 7.6) };
const CONTROL = { min: new Vector3(2.15, 2.85, -14.85), max: new Vector3(10.85, 5.5, -8.3) };
const within = (b: { min: Vector3; max: Vector3 }, p: Vector3): boolean => p.x > b.min.x && p.y > b.min.y && p.z > b.min.z && p.x < b.max.x && p.y < b.max.y && p.z < b.max.z;
const Y = new Vector3(0, 1, 0);

/** Goes round what the scene was looking at. It keeps to the room it starts in, above the ground, and never far away. */
export class PhotoCamera {
  private goal = { yaw: 0, pitch: 0, zoom: 1, tilt: 0, fov: 35 };
  private now = { ...this.goal };
  private pan = new Vector3();
  private panNow = new Vector3();
  private target = new Vector3();
  private up = new Vector3(0, 1, 0);
  private toUp = new Quaternion();
  private from = new Spherical();
  private box: { min: Vector3; max: Vector3 } | null = null;
  private site = true;
  private near = 1;
  private readonly right = new Vector3();
  private readonly over = new Vector3();
  distance = 1;

  start(cam: PerspectiveCamera, distance: number, site: boolean): void {
    const p = cam.position;
    this.site = site;
    this.up.copy(Y);
    if (!site) this.up.applyQuaternion(cam.quaternion);
    this.toUp.setFromUnitVectors(Y, this.up);
    this.target.set(0, 0, -distance).applyQuaternion(cam.quaternion).add(p);
    this.from.setFromVector3(p.clone().sub(this.target).applyQuaternion(this.toUp.clone().invert()));
    this.box = !site ? null : within(HALL, p) ? HALL : within(CONTROL, p) ? CONTROL : null;
    this.near = Math.min(p.y, 0.4);
    this.goal = { yaw: 0, pitch: 0, zoom: 1, tilt: 0, fov: cam.fov };
    this.now = { ...this.goal };
    this.pan.set(0, 0, 0);
    this.panNow.set(0, 0, 0);
    this.distance = distance;
  }
  /** Shares of the picture's height. */
  turn(dx: number, dy: number): void {
    // Through a long lens the same drag turns less.
    const k = Math.min(1, this.goal.fov / 30);
    this.goal.yaw -= dx * 2.6 * k;
    this.goal.pitch = MathUtils.clamp(this.goal.pitch - dy * 2 * k, 0.05 - this.from.phi, Math.PI - 0.05 - this.from.phi);
  }
  move(dx: number, dy: number): void {
    const h = 2 * this.distance * Math.tan(MathUtils.degToRad(this.goal.fov / 2));
    this.pan.addScaledVector(this.right, -dx * h).addScaledVector(this.over, dy * h).clampLength(0, this.from.radius * 1.1);
  }
  zoom(by: number): void { this.goal.zoom = MathUtils.clamp(this.goal.zoom * by, this.site ? 0.3 : 0.45, 2.5); }

  step(dt: number, cam: PerspectiveCamera, lens: number, tilt: number, calm: boolean): void {
    this.goal.fov = fovOf(lens);
    this.goal.tilt = MathUtils.degToRad(tilt);
    const k = calm ? 1 : 1 - Math.exp(-9 * dt);
    for (const id of ['yaw', 'pitch', 'zoom', 'tilt', 'fov'] as const) this.now[id] += (this.goal[id] - this.now[id]) * k;
    this.panNow.lerp(this.pan, k);
    const s = new Spherical(this.from.radius * this.now.zoom, MathUtils.clamp(this.from.phi + this.now.pitch, 0.04, Math.PI - 0.04), this.from.theta + this.now.yaw);
    const at = this.panNow.clone().add(this.target);
    const p = cam.position.setFromSpherical(s).applyQuaternion(this.toUp).add(at);
    if (this.box) p.clamp(this.box.min, this.box.max);
    else if (this.site) p.y = Math.max(p.y, this.near);
    cam.quaternion.setFromRotationMatrix(new Matrix4().lookAt(p, at, this.up));
    this.right.set(1, 0, 0).applyQuaternion(cam.quaternion);
    this.over.set(0, 1, 0).applyQuaternion(cam.quaternion);
    cam.quaternion.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), this.now.tilt));
    cam.fov = this.now.fov;
    this.distance = Math.max(p.distanceTo(at), 0.05);
    cam.near = MathUtils.clamp(this.distance * 0.02, 0.01, 2);
  }
}
export const photoCamera = new PhotoCamera();

/** The part of a picture w x h that a shape keeps, in the middle. */
export function cropOf(shape: Shape, w: number, h: number): { x: number; y: number; w: number; h: number } {
  const a = SHAPES[shape];
  if (!a) return { x: 0, y: 0, w, h };
  const cw = Math.min(w, h * a);
  const ch = Math.min(h, w / a);
  return { x: (w - cw) / 2, y: (h - ch) / 2, w: cw, h: ch };
}

/** A picture asked for: the canvas gathers it, larger than the screen where the machine can, and hands over a copy. */
let wanted: ((c: HTMLCanvasElement | null) => void) | null = null;
export const takePicture = (): Promise<HTMLCanvasElement | null> => new Promise((r) => { wanted = r; });
/** The camera was put away before the shutter closed. */
export const cancelPicture = (): void => { wanted?.(null); wanted = null; };
export const pictureWanted = (): boolean => wanted !== null;
export function handOver(from: HTMLCanvasElement): void {
  const c = document.createElement('canvas');
  const crop = cropOf(usePhoto.getState().shape, from.width, from.height);
  c.width = Math.round(crop.w);
  c.height = Math.round(crop.h);
  c.getContext('2d')!.drawImage(from, crop.x, crop.y, crop.w, crop.h, 0, 0, c.width, c.height);
  const f = wanted;
  wanted = null;
  f?.(c);
}
