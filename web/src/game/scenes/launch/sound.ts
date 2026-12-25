// What the launch sounds like, second by second, as a list. Loops are started and stopped by comparing the list with
// what is playing, so a pause, a skip or a jump always ends with the right sounds on and nothing doubled.
import { audio } from '../../audio';
import type { CueId } from '../../core/contracts';
import { BEATS, thinAt } from './ascent';

const SPEED_OF_SOUND = 343;
export const lateBy = (metres: number): number => metres / SPEED_OF_SOUND;

export interface Bed { key: string; cue: CueId; from: number; to: number; gain: number; fade: number }
export interface Hit { key: string; cue: CueId; at: number; gain?: number }

/** `metres` = from the long view to the rocket: light comes first, and everything heard from there comes this much later. */
export function score(metres: number, calm: boolean): { beds: Bed[]; hits: Hit[] } {
  const B = BEATS;
  const late = lateBy(metres);
  const near = calm ? 0.55 : 1;
  const beds: Bed[] = [
    { key: 'door', cue: 'door.motor', from: B.door, to: 4.9, gain: 0.9, fade: 0.25 },
    { key: 'vent-far', cue: 'launch.vent', from: B.road + 3, to: B.ignition, gain: 0.28, fade: 1.6 },
    { key: 'vent', cue: 'launch.vent', from: B.frost, to: B.wide, gain: 0.6, fade: 0.3 },
    { key: 'water', cue: 'launch.water', from: B.deluge, to: B.stand, gain: 0.8, fade: 0.35 },
    { key: 'water-far', cue: 'launch.water', from: B.stand, to: B.ignition + late + 1, gain: 0.22, fade: 0.4 },
    { key: 'low', cue: 'launch.rumble', from: B.ignition + late, to: B.down, gain: 0.95, fade: 0.7 },
    { key: 'roar', cue: 'launch.roar', from: B.ignition + late + 0.7, to: B.under, gain: 0.5 * near + 0.05, fade: 2.6 },
    { key: 'crackle', cue: 'launch.crackle', from: B.liftoff + late - 0.8, to: B.under, gain: 0.5, fade: 2.2 },
    { key: 'roar-near', cue: 'launch.roar', from: B.under, to: B.track, gain: near, fade: 0.3 },
    { key: 'crackle-near', cue: 'launch.crackle', from: B.under, to: B.track, gain: 0.95 * near, fade: 0.3 },
    { key: 'roar-far', cue: 'launch.roar', from: B.track, to: B.deck, gain: 0.42, fade: 0.9 },
    { key: 'roar-deck', cue: 'launch.roar', from: B.deck, to: B.fall, gain: 0.6 * near, fade: 0.5 },
    { key: 'crackle-far', cue: 'launch.crackle', from: B.track, to: B.down - 1.5, gain: 0.62, fade: 1.8 },
    { key: 'thin', cue: 'launch.roar', from: B.fall, to: B.space, gain: 0.16, fade: 1.6 },
    { key: 'hull', cue: 'launch.hull', from: B.fall, to: B.engineOff, gain: 0.8, fade: 0.16 },
    { key: 'second', cue: 'launch.second', from: B.relight, to: B.cutoff, gain: 0.5, fade: 0.2 },
  ];
  const hits: Hit[] = [
    { key: 'door-stop', cue: 'door.stop', at: 4.75 },
    { key: 'ignite', cue: 'launch.ignite', at: B.ignition + late },
    { key: 'clamps', cue: 'launch.clamps', at: B.liftoff + late },
    { key: 'pass', cue: 'launch.pass', at: B.under + 0.1, gain: near },
    { key: 'cone', cue: 'launch.pass', at: B.cone + 0.5, gain: 0.45 * near },
    { key: 'engine-off', cue: 'launch.cutoff', at: B.engineOff - 0.05 },
    { key: 'stage', cue: 'launch.stage', at: B.staging },
    { key: 'relight', cue: 'launch.relight', at: B.relight },
    { key: 'fairing', cue: 'launch.fairing', at: B.fairing },
    { key: 'sun', cue: 'launch.sun', at: B.sunrise - 0.35 },
    { key: 'orbit', cue: 'launch.cutoff', at: B.cutoff - 0.05, gain: 0.6 },
  ];
  return { beds, hits };
}
export const bedsAt = (beds: readonly Bed[], t: number): Bed[] => beds.filter((b) => t >= b.from && t < b.to);
/** Sounds whose moment lies between two frames. After a jump only what is happening now is heard, not all that was left out. */
export const hitsBetween = (hits: readonly Hit[], from: number, to: number): Hit[] => hits.filter((h) => h.at > from && h.at <= to && to - h.at < 0.35);

export class LaunchSound {
  private on = new Map<string, () => void>();
  private last = -1;
  private readonly list: ReturnType<typeof score>;
  constructor(private metres: number, calm: boolean) { this.list = score(metres, calm); }
  ready(): void { audio.prepare(...new Set([...this.list.beds, ...this.list.hits].map((x) => x.cue))); }
  at(t: number): void {
    // The air carries less and less as she climbs. Before the engines are heard the world holds its breath: light first, in silence.
    const breath = t > BEATS.stand && t < BEATS.ignition + lateBy(this.metres);
    audio.air((breath ? 0.4 : 1) * (1 - thinAt(t)), breath ? 0.3 : 0.05);
    const want = bedsAt(this.list.beds, t);
    for (const [key, stop] of this.on) if (!want.some((b) => b.key === key)) { stop(); this.on.delete(key); }
    for (const b of want) if (!this.on.has(b.key)) this.on.set(b.key, audio.loop(b.cue, { gain: b.gain, fade: b.fade }));
    if (this.last >= 0) for (const h of hitsBetween(this.list.hits, this.last, t)) audio.play(h.cue, { gain: h.gain ?? 1 });
    this.last = t;
  }
  /** Everything off: a pause, a lost picture, or the end. The next at() brings back what belongs to its moment. */
  quiet(): void { for (const stop of this.on.values()) stop(); this.on.clear(); }
}
