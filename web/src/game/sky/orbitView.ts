// Where the satellite is over the Earth, for the picture. One state shared by launch and orbit, so the cut
// between them is not seen. The flight clock runs in days; a picture turning 15 times a day would be a blur,
// so the view turns at its own slow pace and says so in Engineer. Position on the flight's day, height, storms
// and the Sun's picture are the engine's.
//
// THREE WAYS OF LOOKING. <SpaceStage from="..."> draws the same moment in one of them; the scene moves the camera.
//   'near'     (default) The satellite stands at the origin in METRES, +y away from the Earth, -z the way it flies.
//              The Earth is drawn at true scale round the camera, so a camera a few metres off sees the true view.
//   'down'     The same scene as 'near' with the camera at DOWN_POSE: straight down, the way ahead at the top.
//   'outside'  The Earth stands at the origin, OUT_R units to its radius (one unit is 637 km), north up. The orbit keeps
//              still and the Earth turns inside it. The Earth hides what is behind it (it writes depth).
//              satOut(), ringOut(), placeOut() and sunOut give positions there. Good from 2,000 to 60,000 km out.
// To mark a place on the ground in any of the three: <GroundMark lat lon> in GroundMark.tsx.
import { Vector3 } from 'three';
import type { CameraPose } from '../core/contracts';
import type { EarthView } from './Earth';

export const EARTH_R_KM = 6371;
export type SpaceFrom = 'near' | 'down' | 'outside';
/** Radius of the Earth in the 'outside' scene, in scene units. */
export const OUT_R = 10;
/** Straight down at whatever is under the satellite; bring the target there with orbitView.over(lat, lon). A smaller fov is a longer lens. */
export const DOWN_POSE: CameraPose = { position: [0, -0.6, 0], target: [0, -40, -1.2], fov: 34, look: { yaw: 0, pitch: 0 } };
/** The whole orbit with the Earth in it. */
export const OUTSIDE_POSE: CameraPose = { position: [13, 9, -22], target: [0, 0, 0], fov: 38, keep: 13, look: { yaw: 3.1, pitch: 0.9 } };

const RAD = Math.PI / 180;
/** Seconds the picture takes for one turn round the Earth, and the Sun's angle to the orbit (drawn, not computed). */
export const TURN_SECONDS = 150;
/** The Sun's angle to the plane of the orbit: to the right of the way she flies, or to the left when negative. */
export const BETA = 38 * RAD;

class OrbitView {
  u = -0.5;
  node = 0;
  incl = 97.5 * RAD;
  /** Where along the orbit the Sun stands highest. */
  noon = 0.1;
  beta = BETA;
  pace = 1;
  /** Slower than its usual pace for a moment, 0 to 1: the scene holds a sunrise a little (track.ts). */
  ease = 1;
  /** 1 in sunlight, 0 in the Earth's shadow. */
  lit = 1;
  /** Which way of looking is on screen; <SpaceStage from> sets it. */
  from: SpaceFrom = 'near';
  /** Direction to the Sun in the 'outside' scene. */
  readonly sunOut = new Vector3(1, 0, 0);
  /** Direction to the Moon in the scene on screen, and its light as a share of a full Moon's: SpaceStage sets both. */
  readonly moon = new Vector3(0, -1, 0);
  moonLight = 0;
  /** For the capture scripts: a date whose Moon is to be shown. */
  moonDate: string | null = null;
  readonly view: EarthView = { altitudeKm: 500, lat: 0, lon: 0, heading: 0, sun: new Vector3(0.4, 0.5, -0.7), kp: 0 };
  private noonAim: number | null = null;
  private aim: { u: number; node: number } | null = null;

  start(type: 'SSO' | 'ISS51.6', altitudeKm: number): void {
    this.beta = BETA;
    this.incl = (type === 'SSO' ? 97.5 : 51.6) * RAD;
    this.view.altitudeKm = altitudeKm;
    this.place();
  }
  /** Bring a place under the satellite, in daylight or at night, by the shortest turn. */
  over(lat: number, lon: number, night = false): void {
    const s = Math.max(-1, Math.min(1, Math.sin(lat * RAD) / Math.sin(this.incl)));
    // Southbound half: the daylight half of the 10:30 orbit.
    const u = Math.PI - Math.asin(s);
    const node = lon * RAD - Math.atan2(Math.cos(this.incl) * Math.sin(u), Math.cos(u));
    const near = (x: number, to: number): number => to + Math.round((x - to) / (2 * Math.PI)) * 2 * Math.PI;
    this.aim = { u: near(this.u, u), node: near(this.node, node) };
    this.noon = near(this.noon, u + (night ? Math.PI : 0.45));
  }
  free(): void { this.aim = null; this.noonAim = null; }
  /** Bring the Sun up over the limb for a moment that has to be seen: 0 = overhead, 1.5 = just rising. */
  sunrise(angle: number): void { this.noonAim = this.u + angle; }
  step(dt: number): void {
    if (this.noonAim !== null) this.noon += Math.atan2(Math.sin(this.noonAim - this.noon), Math.cos(this.noonAim - this.noon)) * (1 - Math.exp(-1.6 * dt));
    if (this.aim) {
      const k = 1 - Math.exp(-2.2 * dt);
      this.u += (this.aim.u - this.u) * k;
      this.node += (this.aim.node - this.node) * k;
    } else {
      this.u += (dt * this.pace * this.ease * 2 * Math.PI) / TURN_SECONDS;
      this.node -= (dt * this.pace * this.ease * 0.41) / TURN_SECONDS;
    }
    this.place();
  }
  // ---- the 'outside' scene: the ascending node is at +x and north is +y ----
  /** Where the satellite is. `ahead` radians further along; `km` another height, e.g. the forecast satellite's. `tall` draws heights larger. */
  satOut(out: Vector3, ahead = 0, km = this.view.altitudeKm, tall = 1): Vector3 {
    const a = this.u + ahead;
    return out.set(Math.cos(a), Math.sin(this.incl) * Math.sin(a), -Math.cos(this.incl) * Math.sin(a)).multiplyScalar(OUT_R * (1 + (km * tall) / EARTH_R_KM));
  }
  /** Points of the whole ring at a height, xyz each, closed. */
  ringOut(km: number, points = 256, tall = 1): Float32Array {
    const f = new Float32Array((points + 1) * 3);
    const p = new Vector3();
    for (let i = 0; i <= points; i++) this.satOut(p, (i / points) * 2 * Math.PI - this.u, km, tall).toArray(f, i * 3);
    return f;
  }
  /** A place on the turning Earth. */
  placeOut(lat: number, lon: number, km = 0, out = new Vector3()): Vector3 {
    const l = lon * RAD - this.node;
    const c = Math.cos(lat * RAD);
    return out.set(c * Math.cos(l), Math.sin(lat * RAD), -c * Math.sin(l)).multiplyScalar(OUT_R * (1 + km / EARTH_R_KM));
  }
  /** A place in the 'near' and 'down' scenes, in KILOMETRES from the satellite. <GroundMark> puts it round the camera. */
  placeNear(lat: number, lon: number, km = 0, out = new Vector3()): Vector3 {
    const { u, incl } = this;
    this.placeOut(lat, lon, km, out).multiplyScalar(EARTH_R_KM / OUT_R);
    const up = new Vector3(Math.cos(u), Math.sin(incl) * Math.sin(u), -Math.cos(incl) * Math.sin(u));
    const ahead = new Vector3(-Math.sin(u), Math.sin(incl) * Math.cos(u), -Math.cos(incl) * Math.cos(u));
    const right = ahead.clone().cross(up);
    return out.set(out.dot(right), out.dot(up) - EARTH_R_KM - this.view.altitudeKm, -out.dot(ahead));
  }
  private place(): void {
    const { u, incl, beta } = this;
    const v = this.view;
    v.lat = Math.asin(Math.sin(incl) * Math.sin(u)) / RAD;
    v.lon = (this.node + Math.atan2(Math.cos(incl) * Math.sin(u), Math.cos(u))) / RAD;
    v.heading = Math.atan2(Math.cos(incl), Math.sin(incl) * Math.cos(u)) / RAD;
    const a = this.noon - u;
    v.sun.set(Math.sin(beta), Math.cos(beta) * Math.cos(a), -Math.cos(beta) * Math.sin(a)).normalize();
    const n = this.noon;
    this.sunOut.set(Math.cos(n), Math.sin(incl) * Math.sin(n), -Math.cos(incl) * Math.sin(n)).multiplyScalar(Math.cos(beta));
    // right = ahead x up = minus the orbit's own axis
    this.sunOut.add(new Vector3(0, -Math.cos(incl), -Math.sin(incl)).multiplyScalar(Math.sin(beta))).normalize();
    const dip = -Math.sqrt(1 - (EARTH_R_KM / (EARTH_R_KM + v.altitudeKm)) ** 2);
    const k = Math.max(0, Math.min(1, (v.sun.y - dip + 0.03) / 0.06));
    this.lit = k * k * (3 - 2 * k);
  }
}
export const orbitView = new OrbitView();
