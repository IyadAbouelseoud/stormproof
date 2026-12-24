// Where along her orbit she is shown. Between moments the picture turns by itself; for a pass it follows the one track
// that crosses the place, at the ground's true speed while the frame is open. The day and the height are the engine's.
import { EARTH_R_KM, orbitView } from '../../sky/orbitView';
import { damp } from '../../core/camera';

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
class Track {
  private goal: Goal | null = null;
  private noon: number | null = null;
  /** Where on the pass, radians of orbit before (-) or after (+) the place. */
  offset = 0;
  /** 0 when she has just been sent somewhere, 1 once she follows. */
  private grip = 0;
  private set(g: Goal | null): void { this.goal = g; this.grip = 0; orbitView.free(); }
  pass(lat: number, lon: number, night: boolean): void { this.set(trackOver(lat, lon, night ? Math.PI : 0.5)); this.offset = -0.4; }
  above(lat: number, lon: number): void { this.set(trackOver(lat, lon, 0.5)); this.offset = 0; }
  /** Over the edge of the night: the Sun still grazes her from ahead, the ground is dark, the aurora stands to the north. */
  storm(lon: number): void { this.set(trackOver(43, lon, 1.95)); this.offset = 0; }
  sunrise(angle: number): void { this.set(null); this.noon = angle; }
  free(): void { this.goal = null; this.noon = null; }
  get following(): boolean { return this.goal !== null; }
  /** After <SpaceStage> has taken its own step. `spin`: extra turning while days fly by, radians a second. */
  step(dt: number, spin: number): void {
    const g = this.goal;
    if (g) {
      this.grip = Math.min(1, this.grip + dt / 1.1);
      const rate = 3 + 40 * this.grip ** 3;
      orbitView.u = damp(orbitView.u, near(orbitView.u, g.u + this.offset), rate, dt);
      orbitView.node = damp(orbitView.node, near(orbitView.node, g.node), rate, dt);
      orbitView.noon = damp(orbitView.noon, near(orbitView.noon, g.noon), rate, dt);
    } else {
      orbitView.u += spin * dt;
      if (this.noon !== null) orbitView.noon = damp(orbitView.noon, near(orbitView.noon, orbitView.u + this.noon), 1.2, dt);
    }
    orbitView.step(0);
  }
}
export const track = new Track();
