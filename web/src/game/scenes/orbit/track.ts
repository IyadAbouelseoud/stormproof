// Where along her orbit she is shown. Between moments the picture turns by itself; for a pass it follows the one track
// that crosses the place, at the ground's true speed while the frame is open. The day and the height are the engine's.
import { auroraEdge } from '../../sky/Earth';
import { BETA, EARTH_R_KM, orbitView } from '../../sky/orbitView';
import { damp } from '../../core/camera';
import { reducedMotion } from '../../core/settings';

const RAD = Math.PI / 180;
/** Speed of the ground under the satellite, radians of orbit a second: 7.1 km/s near 500 km. */
export const GROUND_SPEED = 7.1 / EARTH_R_KM;
interface Goal { u: number; node: number; noon: number }
const near = (x: number, to: number): number => to + Math.round((x - to) / (2 * Math.PI)) * 2 * Math.PI;
/** The southbound track over a place. `noon`: how far past it the Sun stands highest. */
export function trackOver(lat: number, lon: number, noon: number): Goal {
  const s = Math.max(-1, Math.min(1, Math.sin(lat * RAD) / Math.sin(orbitView.incl)));
  const u = Math.PI - Math.asin(s);
  return { u, node: lon * RAD - Math.atan2(Math.cos(orbitView.incl) * Math.sin(u), Math.cos(u)), noon: u + noon };
}
/** The Sun from the side: it rakes over the wings, one flank is dark and she throws shadows on herself. */
const SIDE = -40 * RAD;
/** How far the Sun stands ahead of her (+) or behind her (-) along the orbit, so that it falls on the face the camera sees. */
const FACE = 0.95, BACK = -0.75;
/** The first look at her in orbit: early in the day, low gold light along the wings and long shadows under the clouds. */
const EARLY = 1.42;
/** How far the Sun has come round from its highest point, -pi to pi: it rises near -2.08 and sets near 2.08. */
export const phase = (): number => Math.atan2(Math.sin(orbitView.u - orbitView.noon), Math.cos(orbitView.u - orbitView.noon));
/** Depth of the horizon under her, as the sine of the angle. */
const dipNow = (): number => Math.sqrt(1 - (EARTH_R_KM / (EARTH_R_KM + orbitView.view.altitudeKm)) ** 2);
/**
 * After a pass the picture cuts from the ground back to her. How long after is not said, so it may be any hour of an orbit.
 * `sun`: how far the Sun has come round, degrees (see phase()); `lat`, `lon`: what lies below. By night always lit country.
 */
const HOURS: readonly { sun: number; lat: number; lon: number }[] = [
  { sun: -84, lat: 6, lon: -28 }, // morning over the Atlantic: the Sun in the sea, cumulus and its shadows
  { sun: 80, lat: -16, lon: 84 }, // gold before sunset on the Indian Ocean
  { sun: -164, lat: 53, lon: 13 }, // night: central Europe, then Italy
  { sun: -34, lat: 27, lon: 20 }, // day over the Sahara
  { sun: -116.5, lat: 30, lon: 74 }, // sunrise, over northern India
  { sun: -92, lat: 4, lon: 122 }, // the first hour of the day: long shadows of tropical cloud
  { sun: -164, lat: 42, lon: 115 }, // night: over China to Java
  { sun: -8, lat: 22, lon: -76 }, // noon: straight down past her on the Bahamas
];
class Track {
  /** Where the Sun should stand beside the orbit. */
  private beta = SIDE;
  private goal: Goal | null = null;
  private noon: number | null = null;
  /** Where on the pass, radians of orbit before (-) or after (+) the place. */
  offset = 0;
  /** 0 when she has just been sent somewhere, 1 once she follows. */
  private grip = 0;
  private hour = 0;
  private was = 0;
  /** Radians a second she creeps on while a question stands open. */
  private creep = 0;
  private set(g: Goal | null): void { this.goal = g; this.creep = 0; this.grip = 0; this.beta = SIDE; orbitView.free(); }
  pass(lat: number, lon: number, night: boolean): void { this.set(trackOver(lat, lon, night ? Math.PI : BACK)); this.offset = -0.4; }
  /** The picture has cut from the ground back to her: by day the Sun is on this side of her now. */
  face(): void {
    const g = this.goal;
    if (!g || Math.abs(g.noon - g.u) > 1.2) return;
    g.noon = g.u + FACE;
    orbitView.noon = near(orbitView.noon, g.noon);
  }
  /** The cut back to her after a strip: another hour of another orbit each time. */
  next(): void {
    const at = HOURS[this.hour++ % HOURS.length]!;
    const g = trackOver(at.lat, at.lon, -at.sun * RAD);
    this.set(g);
    this.offset = 0;
    this.grip = 1;
    this.creep = Math.abs(at.sun) > 110 && Math.abs(at.sun) < 130 ? 0.004 : 0.01;
    orbitView.u = near(orbitView.u, g.u); orbitView.node = near(orbitView.node, g.node); orbitView.noon = near(orbitView.noon, g.noon);
    orbitView.beta = SIDE;
  }
  above(lat: number, lon: number): void { this.set(trackOver(lat, lon, 0.5)); this.offset = 0; }
  /**
   * She circles the Earth 15 times on that day: this is the pass that shows the storm. She comes south over Canada with the
   * oval of that day's Kp ahead of her, over dark cities; the last of the Sun, already behind the Earth, still grazes her back.
   */
  storm(kp: number): void {
    const dip = Math.sqrt(1 - (EARTH_R_KM / (EARTH_R_KM + orbitView.view.altitudeKm)) ** 2);
    this.set(trackOver(Math.min(74, auroraEdge(kp) + 6), -92, -Math.acos(-Math.min(0.75, dip + 0.004) / Math.cos(BETA))));
    this.beta = BETA;
    this.offset = 0;
  }
  sunrise(angle: number): void { this.set(null); this.noon = angle; this.beta = BETA; }
  /** With reduced motion it stays day: nothing sweeps across the picture. */
  free(): void { this.goal = null; this.creep = 0; orbitView.ease = 1; this.noon = reducedMotion() ? FACE : null; this.beta = SIDE; }
  /** Waiting for the player's word, by day. */
  ready(): void { this.free(); this.noon = reducedMotion() ? FACE : EARLY; }
  get following(): boolean { return this.goal !== null; }
  /** After <SpaceStage> has taken its own step. `spin`: extra turning while days fly by, radians a second. */
  step(dt: number, spin: number): void {
    if (QA) spin = (window as { __spin?: number }).__spin ?? spin;
    const g = this.goal;
    orbitView.beta = damp(orbitView.beta, this.beta, 1.3, dt);
    // The Sun on the edge of the Earth is the best of every orbit, and at her pace it would be over in a second: held a little.
    const over = orbitView.view.sun.y + dipNow();
    orbitView.ease = g ? 1 : 1 - 0.7 * Math.exp(-(((over - 0.012) / (over < 0.012 ? 0.04 : 0.05)) ** 2));
    if (g) {
      if (this.creep) this.offset = Math.min(this.creep > 0.005 ? 0.25 : 0.06, this.offset + this.creep * dt);
      this.grip = Math.min(1, this.grip + dt / 1.1);
      const rate = 3 + 40 * this.grip ** 3;
      orbitView.u = damp(orbitView.u, near(orbitView.u, g.u + this.offset), rate, dt);
      orbitView.node = damp(orbitView.node, near(orbitView.node, g.node), rate, dt);
      orbitView.noon = damp(orbitView.noon, near(orbitView.noon, g.noon), rate, dt);
    } else {
      orbitView.u += spin * orbitView.ease * dt;
      // The hours do not pass evenly in the picture: long by day, short by night. Only the light is moved, never the ground.
      const gone = orbitView.u - this.was;
      if (this.noon === null && gone > 0 && gone < 0.2) { const a = Math.abs(phase()) / RAD; orbitView.noon += gone * (a < 100 ? 0.5 : a > 128 ? -0.7 : 0); }
      if (this.noon !== null) orbitView.noon = damp(orbitView.noon, near(orbitView.noon, orbitView.u + this.noon), 1.2, dt);
    }
    this.was = orbitView.u;
    orbitView.step(0);
  }
}
export const track = new Track();
/** For the capture scripts, never in the shipped game. */
const QA = Boolean(import.meta.env?.DEV || import.meta.env?.VITE_QA) && typeof window !== 'undefined';
if (QA) Object.assign(window, { __track: track });
