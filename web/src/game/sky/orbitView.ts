// Where the satellite is over the Earth, for the picture. One state shared by launch and orbit, so the cut
// between them is not seen. The flight clock runs in days; a picture turning 15 times a day would be a blur,
// so the view turns at its own slow pace and says so in Engineer. Position on the flight's day, height, storms
// and the Sun's picture are the engine's.
import { Vector3 } from 'three';
import type { EarthView } from './Earth';
import { EARTH_R_KM } from './Earth';

const RAD = Math.PI / 180;
/** Seconds the picture takes for one turn round the Earth, and the Sun's angle to the orbit (drawn, not computed). */
export const TURN_SECONDS = 150;
const BETA = 38 * RAD;

class OrbitView {
  u = -0.5;
  node = 0;
  incl = 97.5 * RAD;
  /** Where along the orbit the Sun stands highest. */
  noon = 0.62;
  pace = 1;
  /** 1 in sunlight, 0 in the Earth's shadow. */
  lit = 1;
  readonly view: EarthView = { altitudeKm: 500, lat: 0, lon: 0, heading: 0, sun: new Vector3(0.4, 0.5, -0.7), kp: 0 };
  private noonAim: number | null = null;
  private aim: { u: number; node: number } | null = null;

  start(type: 'SSO' | 'ISS51.6', altitudeKm: number): void {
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
      this.u += (dt * this.pace * 2 * Math.PI) / TURN_SECONDS;
      this.node -= (dt * this.pace * 0.41) / TURN_SECONDS;
    }
    this.place();
  }
  private place(): void {
    const { u, incl } = this;
    const v = this.view;
    v.lat = Math.asin(Math.sin(incl) * Math.sin(u)) / RAD;
    v.lon = (this.node + Math.atan2(Math.cos(incl) * Math.sin(u), Math.cos(u))) / RAD;
    v.heading = Math.atan2(Math.cos(incl), Math.sin(incl) * Math.cos(u)) / RAD;
    const a = this.noon - u;
    v.sun.set(Math.sin(BETA), Math.cos(BETA) * Math.cos(a), -Math.cos(BETA) * Math.sin(a)).normalize();
    const dip = -Math.sqrt(1 - (EARTH_R_KM / (EARTH_R_KM + v.altitudeKm)) ** 2);
    const k = Math.max(0, Math.min(1, (v.sun.y - dip + 0.03) / 0.06));
    this.lit = k * k * (3 - 2 * k);
  }
}
export const orbitView = new OrbitView();
