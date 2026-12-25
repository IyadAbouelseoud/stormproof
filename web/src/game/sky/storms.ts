// Lightning. Where: the thickest cloud of the tropics on the very cloud map the Earth is drawn with, 170 places as whole
// degrees. When and how bright: drawn, not measured. One flash at a time, and never more than two begin in a second, so
// the whole screen stays under three a second (WCAG 2.3.1).
import { Vector3, Vector4 } from 'three';
import { reducedMotion, useGameSettings } from '../core/settings';

const RAD = Math.PI / 180;
/** lat, lon, lat, lon ... */
const PLACES = [12,29,-20,129,-21,125,-23,132,20,85,20,-75,17,107,14,99,11,-4,-7,157,-7,-76,23,79,12,22,10,13,9,81,0,-72,28,96,11,-74,9,-69,8,100,8,26,-7,147,-22,-43,-28,30,32,103,29,-104,11,37,6,12,5,97,4,-73,29,88,14,-90,-24,128,-25,33,-25,-49,13,109,9,8,-10,150,-25,136,27,78,19,-69,4,-67,-9,143,31,92,7,40,7,-3,4,102,-3,11,-3,-77,-5,152,-9,-36,-14,19,7,-76,1,26,-18,-42,32,109,-21,141,13,-14,-1,36,26,-98,22,94,22,89,-5,-81,0,109,29,83,25,86,24,122,2,-77,-15,49,25,100,-1,-66,-5,140,18,-95,-5,-62,9,-83,-15,-62,-28,133,3,-62,-13,-57,32,97,12,104,10,-63,-19,-46,-13,-39,5,6,-5,39,31,-64,27,-62,24,-73,17,153,10,-33,2,84,1,80,0,76,-26,-28,-27,-151,-30,-105,9,1,8,33,2,31,0,103,29,-160,24,-86,22,115,20,135,15,-107,13,-60,9,-140,8,180,7,-45,-10,-156,-23,-108,-8,-65,32,-169,27,-177,17,166,13,83,12,-135,10,-121,10,-147,9,-29,8,75,6,-35,-8,174,-22,-32,-23,-154,-30,99,32,-41,24,-106,23,126,19,99,14,-99,11,136,9,173,6,-11,-3,71,-23,72,-29,-25,-29,-109,28,-47,26,-66,16,116,12,-113,11,-106,-21,-36,21,64,15,146,14,-67,11,163,10,152,10,-18,3,-8,-9,64,26,92,22,-117,17,89,14,174,13,-131,5,71,-19,100,-20,-162,-28,36,13,76,-25,124,13,-21,4,93,-4,162,-5,56,-9,165,-32,160];
const DIRS: Vector3[] = [];
for (let i = 0; i < PLACES.length; i += 2) {
  const la = PLACES[i]! * RAD, lo = PLACES[i + 1]! * RAD, c = Math.cos(la);
  DIRS.push(new Vector3(c * Math.cos(lo), Math.sin(la), -c * Math.sin(lo)));
}
/** Seconds between the starts of two flashes, at the least. */
export const FLASH_GAP = 0.5;
interface Bolt { age: number; of: number }
/** Three slots: a flash fades while the next one starts elsewhere. xyz: where, in the Earth's own axes; w: how bright. */
export class Lightning {
  readonly slots = [new Vector4(), new Vector4(), new Vector4()];
  private bolts: Bolt[] = [{ age: 9, of: 0 }, { age: 9, of: 0 }, { age: 9, of: 0 }];
  private next = 0;
  private slot = 0;
  /** The storm that is busy now, and how many more flashes it has. */
  private at = 0;
  private left = 0;
  constructor(private readonly rnd: () => number = Math.random) {}
  /** `eye`: straight up from the Earth to the camera; `sun`: to the Sun; both in the Earth's axes. Returns true when a flash begins. */
  step(dt: number, eye: Vector3, sun: Vector3, on = useGameSettings.getState().flashes && !reducedMotion()): boolean {
    let began = false;
    this.next -= dt;
    if (on && this.next <= 0) {
      const near = (d: Vector3): boolean => d.dot(eye) > 0.945 && d.dot(eye) < 0.9995 && d.dot(sun) < -0.12;
      if (this.left <= 0 || !near(DIRS[this.at]!)) {
        const list = DIRS.map((_, i) => i).filter((i) => near(DIRS[i]!));
        this.at = list.length ? list[Math.floor(this.rnd() * list.length)]! : -1;
        this.left = 2 + Math.floor(this.rnd() * 5);
      }
      if (this.at < 0) { this.at = 0; this.left = 0; this.next = 0.6; }
      else {
        this.left--;
        const v = this.slots[this.slot]!, b = this.bolts[this.slot]!, d = DIRS[this.at]!;
        // Another cell of the same storm each time, up to 60 km apart.
        const j = (): number => (this.rnd() - 0.5) * 0.019;
        const l = Math.hypot(d.x, d.y, d.z);
        v.set(d.x / l + j(), d.y / l + j(), d.z / l + j(), 0);
        b.age = 0;
        b.of = 0.35 + 0.65 * this.rnd() ** 2;
        this.slot = (this.slot + 1) % 3;
        this.next = FLASH_GAP + (this.left > 0 ? 0.5 * this.rnd() : 0.5 + 2 * this.rnd());
        began = true;
      }
    }
    // Up in a few hundredths of a second, down in a quarter: one flash, without flicker inside it.
    this.bolts.forEach((b, i) => { b.age += dt; this.slots[i]!.w = b.age > 1.2 ? 0 : b.of * Math.min(1, b.age / 0.05) * Math.exp(-Math.max(0, b.age - 0.05) * 7); });
    return began;
  }
}
