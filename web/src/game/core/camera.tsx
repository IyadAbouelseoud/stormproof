// The one camera. Scenes ask it to go somewhere; it owns the path, the framing on narrow screens, the
// player's look-around, and shake. Everything is damped with 1 - exp(-rate * dt), so it feels the same
// at any frame rate. Nobody else mounts a camera.
import { useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { CatmullRomCurve3, MathUtils, PerspectiveCamera, Quaternion, Spherical, Vector3, type Vector3Tuple } from 'three';
import { create } from 'zustand';
import type { CameraPose, CameraRig as Rig, Ease } from './contracts';
import { usePhoto } from './photo';
import { reducedMotion, useGameSettings } from './settings';

const EASE: Record<Ease, (t: number) => number> = {
  linear: (t) => t,
  in: (t) => t * t * t,
  out: (t) => 1 - (1 - t) ** 3,
  inOut: (t) => t * t * t * (t * (6 * t - 15) + 10),
};
export const DEFAULT_LOOK = { yaw: 0.35, pitch: 0.18 };
export const damp = (from: number, to: number, rate: number, dt: number): number => from + (to - from) * (1 - Math.exp(-rate * dt));

/** Part of the screen covered by panels, 0..1 from each edge. The picture is centred in what is left. */
export interface Inset { left: number; right: number; top: number; bottom: number }
export const useInset = create<Inset>(() => ({ left: 0, right: 0, top: 0, bottom: 0 }));

const BASE_ASPECT = 16 / 9;
const MAX_FOV = 62;
/**
 * Field of view and pull-back that keep the subject whole. A pose is composed at 16:9 on a clear screen;
 * narrower or partly covered screens first widen the lens, then step back.
 */
export function frameFor(pose: Pick<CameraPose, 'fov' | 'keep'>, distance: number, aspect: number, inset: Inset = { left: 0, right: 0, top: 0, bottom: 0 }): { fov: number; pull: number } {
  const freeW = Math.max(0.3, 1 - inset.left - inset.right);
  const freeH = Math.max(0.3, 1 - inset.top - inset.bottom);
  const t = Math.tan(MathUtils.degToRad(pose.fov / 2));
  const needH = t / freeH;
  // Without `keep`, hold on to a little over half of the composed width.
  const halfW = pose.keep !== undefined ? pose.keep / Math.max(distance, 1e-6) : t * BASE_ASPECT * 0.55;
  const need = Math.max(needH, halfW / (aspect * freeW));
  const max = Math.max(t, Math.tan(MathUtils.degToRad(MAX_FOV / 2)));
  return need <= max ? { fov: MathUtils.radToDeg(2 * Math.atan(need)), pull: 1 } : { fov: MathUtils.radToDeg(2 * Math.atan(max)), pull: need / max };
}

interface Move { curve: CatmullRomCurve3; q0: Quaternion; q1: Quaternion; d0: number; d1: number; fov0: number; keep0: number | undefined; pose: CameraPose; t: number; seconds: number; ease: Ease; done: () => void }

const v = (a: readonly number[]): Vector3 => new Vector3(a[0], a[1], a[2]);
const UP = new Vector3(0, 1, 0);
const tmpCam = new PerspectiveCamera();
function facing(position: Vector3, target: Vector3): Quaternion {
  tmpCam.position.copy(position);
  tmpCam.up.copy(UP);
  tmpCam.lookAt(target);
  return tmpCam.quaternion.clone();
}

class CameraDirector implements Rig {
  pose: CameraPose = { position: [3, 2, 5], target: [0, 1, 0], fov: 35 };
  move: Move | null = null;
  trauma = 0;
  /** Where the player has dragged the view, and the damped value on screen. */
  look = { yaw: 0, pitch: 0 };
  shown = { yaw: 0, pitch: 0 };
  hover = { x: 0, y: 0 };
  private locks = 0;
  readonly position = new Vector3(3, 2, 5);
  readonly quaternion = facing(new Vector3(3, 2, 5), new Vector3(0, 1, 0));
  distance = 6;
  /** Axes the poses are given in, when the subject travels through the scene (the orbit seen from outside). */
  frame: { p: Vector3; q: Quaternion } | null = null;

  get moving(): boolean { return this.move !== null; }

  to(pose: CameraPose, opts: { seconds?: number; ease?: Ease; via?: Vector3Tuple[] } = {}): Promise<void> {
    const seconds = reducedMotion() ? 0 : opts.seconds ?? 1.6;
    this.move?.done();
    this.move = null;
    const end = v(pose.position);
    const target = v(pose.target);
    const from = { fov: this.pose.fov, keep: this.pose.keep };
    // The player's own look is folded into the start of the move, so nothing snaps. Before the new pose: it was turned by the old one's rule.
    this.bakeLook();
    this.pose = pose;
    if (seconds <= 0) {
      this.position.copy(end);
      this.quaternion.copy(facing(end, target));
      this.distance = end.distanceTo(target);
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      this.move = {
        curve: new CatmullRomCurve3([this.position.clone(), ...(opts.via ?? []).map(v), end], false, 'centripetal'),
        q0: this.quaternion.clone(), q1: facing(end, target),
        d0: this.distance, d1: end.distanceTo(target),
        fov0: from.fov, keep0: from.keep, pose, t: 0, seconds, ease: opts.ease ?? 'inOut', done: resolve,
      };
    });
  }

  /** Follow a moving subject: call every frame. Damped by the caller's subject, not by the rig. */
  hold(pose: CameraPose): void {
    if (this.move) return;
    this.pose = pose;
    this.position.set(...pose.position);
    this.quaternion.copy(facing(this.position, v(pose.target)));
    this.distance = this.position.distanceTo(v(pose.target));
  }

  shake(trauma: number): void {
    if (!useGameSettings.getState().shake || reducedMotion()) return;
    this.trauma = Math.min(1, this.trauma + trauma);
  }

  /** While something else owns the drag (turning the satellite, dragging the orbit ring). */
  lockLook(): () => void {
    this.locks++;
    let open = true;
    return () => { if (open) { open = false; this.locks--; } };
  }
  get lookLocked(): boolean { return this.locks > 0 || this.moving; }

  drag(dx: number, dy: number): void {
    if (this.lookLocked) return;
    const lim = this.pose.look ?? DEFAULT_LOOK;
    this.look.yaw = MathUtils.clamp(this.look.yaw - dx, -lim.yaw, lim.yaw);
    this.look.pitch = MathUtils.clamp(this.look.pitch - dy, -lim.pitch, lim.pitch);
  }

  private bakeLook(): void {
    const out = this.withLook(new Vector3(), new Quaternion());
    this.position.copy(out.p);
    this.quaternion.copy(out.q);
    this.look = { yaw: 0, pitch: 0 };
    this.shown = { yaw: 0, pitch: 0 };
  }

  /**
   * A pose that hardly lets the player look round stands still: a window, a long lens on the pad. There the head turns.
   * Swinging round a target 30 m off would carry the eye half a metre, up behind the blinds or through a wall.
   */
  private get stands(): boolean { return (this.pose.look ?? DEFAULT_LOOK).yaw < 0.1; }

  /** The base pose turned round its target by what the player has dragged. */
  withLook(p: Vector3, q: Quaternion): { p: Vector3; q: Quaternion } {
    p.copy(this.position);
    q.copy(this.quaternion);
    const { yaw, pitch } = this.shown;
    if (Math.abs(yaw) + Math.abs(pitch) < 1e-5) return { p, q };
    const arm = this.stands ? Math.min(this.distance, 1) : this.distance;
    const target = new Vector3(0, 0, -arm).applyQuaternion(q).add(p);
    const s = new Spherical().setFromVector3(p.clone().sub(target));
    s.theta += yaw;
    s.phi = MathUtils.clamp(s.phi + pitch, 0.08, Math.PI - 0.08);
    p.setFromSpherical(s).add(target);
    q.copy(facing(p, target));
    return { p, q };
  }

  step(dt: number, time: number, cam: PerspectiveCamera, aspect: number, inset: Inset): void {
    let fov = this.pose.fov;
    let keep = this.pose.keep;
    const m = this.move;
    if (m) {
      // A late first frame can carry a small negative time, and an ease can round past 1. Off the ends of the path three.js throws.
      m.t = MathUtils.clamp(m.t + dt / m.seconds, 0, 1);
      const k = MathUtils.clamp(EASE[m.ease](m.t), 0, 1);
      m.curve.getPointAt(k, this.position);
      this.quaternion.slerpQuaternions(m.q0, m.q1, k);
      this.distance = MathUtils.lerp(m.d0, m.d1, k);
      fov = MathUtils.lerp(m.fov0, m.pose.fov, k);
      keep = m.pose.keep !== undefined && m.keep0 !== undefined ? MathUtils.lerp(m.keep0, m.pose.keep, k) : k > 0.5 ? m.pose.keep : m.keep0;
      if (m.t >= 1) {
        this.move = null;
        m.done();
      }
    }
    // A turned head moves the whole picture, so through a long lens the pointer is felt less.
    const sway = reducedMotion() ? 0 : this.stands ? Math.min(1, fov / 60) : 1;
    this.shown.yaw = damp(this.shown.yaw, this.look.yaw - this.hover.x * 0.02 * sway, 9, dt);
    this.shown.pitch = damp(this.shown.pitch, this.look.pitch - this.hover.y * 0.012 * sway, 9, dt);
    const { p, q } = this.withLook(cam.position, cam.quaternion);
    const f = frameFor({ fov, keep }, this.distance, aspect, inset);
    if (f.pull > 1) p.add(new Vector3(0, 0, this.distance * (f.pull - 1)).applyQuaternion(q));
    if (this.trauma > 0) {
      const a = this.trauma * this.trauma;
      const n = (s: number): number => Math.sin(time * 31 + s * 12.9) * 0.6 + Math.sin(time * 47 + s * 78.2) * 0.4;
      q.multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), a * 0.014 * n(1)));
      q.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), a * 0.02 * n(2)));
      p.add(new Vector3(n(3), n(4), 0).multiplyScalar(a * 0.012 * Math.min(this.distance, 20)).applyQuaternion(q));
      this.trauma = Math.max(0, this.trauma - dt * 0.9);
    }
    if (this.frame) { p.applyQuaternion(this.frame.q).add(this.frame.p); q.premultiply(this.frame.q); }
    cam.fov = f.fov;
    cam.near = MathUtils.clamp(this.distance * 0.02, 0.015, 2);
    cam.far = 60000;
  }
}
export const camera = new CameraDirector();

export function CameraRig(): React.JSX.Element | null {
  const set = useThree((s) => s.set);
  const el = useThree((s) => s.gl.domElement);
  const get = useThree((s) => s.get);
  useEffect(() => {
    const cam = new PerspectiveCamera(35, 1, 0.02, 60000);
    cam.name = 'game_camera';
    const old = get().camera;
    set({ camera: cam as unknown as typeof old });
    return () => set({ camera: old });
  }, [get, set]);

  useEffect(() => {
    let id: number | null = null;
    let x = 0;
    let y = 0;
    const down = (e: PointerEvent): void => { if (e.isPrimary && e.button === 0) { id = e.pointerId; x = e.clientX; y = e.clientY; } };
    const move = (e: PointerEvent): void => {
      if (id === e.pointerId) {
        const s = Math.min(el.clientHeight, el.clientWidth) || 1;
        camera.drag(((e.clientX - x) / s) * 1.6, ((e.clientY - y) / s) * 1.1);
        x = e.clientX;
        y = e.clientY;
      } else if (e.pointerType === 'mouse') {
        camera.hover = { x: (e.clientX / window.innerWidth) * 2 - 1, y: (e.clientY / window.innerHeight) * 2 - 1 };
      }
    };
    const up = (e: PointerEvent): void => { if (id === e.pointerId) id = null; };
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [el]);

  // Runs after scenes (which use the default priority 0 order) because it is mounted last.
  const eased = useEasedInset();
  useFrame((state, dt) => {
    const cam = state.camera as PerspectiveCamera;
    if (!cam.isPerspectiveCamera || usePhoto.getState().on) return; // the player has it (PhotoRig)
    const { width, height } = state.size;
    const inset = eased(Math.min(dt, 0.1));
    camera.step(Math.min(dt, 0.1), state.clock.elapsedTime, cam, width / height, inset);
    cam.aspect = width / height;
    const x = ((inset.right - inset.left) / 2) * width;
    const y = ((inset.bottom - inset.top) / 2) * height;
    if (Math.abs(x) + Math.abs(y) > 0.5) cam.setViewOffset(width, height, x, y, width, height);
    else if (cam.view) cam.clearViewOffset();
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  });
  return null;
}

const shownInset: Inset = { left: 0, right: 0, top: 0, bottom: 0 };
function useEasedInset(): (dt: number) => Inset {
  return (dt) => {
    const goal = useInset.getState();
    const calm = reducedMotion();
    for (const k of ['left', 'right', 'top', 'bottom'] as const) shownInset[k] = calm ? goal[k] : damp(shownInset[k], goal[k], 5, dt);
    return shownInset;
  };
}
