// What a place sounds like when nothing is being done in it: the beds of the room, the weather on its roof, and things that
// happen by themselves in far corners. Follows where the camera is, not a scene's code. Every flight is another night.
import type { Vector3Tuple } from 'three';
import type { CueId } from '../core/contracts';
import { useClock } from '../core/clock';
import { useDirector } from '../core/director';
import { useGame } from '../core/mission';
import type { Bed, Mixer } from './mixer';
import type { Room } from './mix';

type Place = 'title' | 'hall' | 'control' | 'pad' | 'orbit' | 'still';
interface Happening { cue: CueId; every: readonly [number, number]; gain: readonly [number, number]; at?: readonly Vector3Tuple[]; first?: number; /** Only this many times in a visit. */ times?: number }
interface Scene { room: Room; beds: readonly CueId[]; /** How much of the weather comes through. */ roof: number; life: readonly Happening[] }

const CORNERS: readonly Vector3Tuple[] = [[-9, 6, 7], [8, 7, 6], [-7, 5, -6]];
const PLACES: Record<Place, Scene> = {
  title: { room: 'hall', beds: ['hall.night'], roof: 1, life: [
    { cue: 'room.pipe', every: [22, 60], gain: [0.4, 0.8], at: CORNERS, first: 9 },
    { cue: 'room.door', every: [120, 240], gain: [0.4, 0.7], at: [[-10, 1.5, 7]], first: 70 },
  ] },
  hall: { room: 'hall', beds: ['hall.vent'], roof: 0.8, life: [
    { cue: 'room.crane', every: [70, 150], gain: [0.5, 0.9], at: CORNERS },
    { cue: 'room.pipe', every: [28, 75], gain: [0.35, 0.8], at: CORNERS, first: 14 },
    { cue: 'room.door', every: [90, 220], gain: [0.5, 0.9], at: [[-10, 1.5, 7]] },
  ] },
  control: { room: 'control', beds: ['hall.vent'], roof: 0.4, life: [
    { cue: 'room.tape', every: [16, 48], gain: [0.4, 0.8], at: [[9.5, 1.4, -13], [9.5, 1.4, -11]], first: 6 },
    { cue: 'room.kettle', every: [400, 700], gain: [0.6, 0.8], at: [[1.5, 1, -14]], first: 40, times: 1 },
    { cue: 'orbit.relay', every: [25, 70], gain: [0.15, 0.35], at: [[8, 1.2, -10]] },
    { cue: 'room.crane', every: [130, 280], gain: [0.25, 0.4], at: [[-4, 6, 6]] },
  ] },
  pad: { room: 'pad', beds: ['pad.wind', 'pad.sea'], roof: 0, life: [] },
  orbit: { room: 'none', beds: ['orbit.carrier', 'orbit.wheel'], roof: 0, life: [
    { cue: 'orbit.relay', every: [14, 45], gain: [0.4, 0.8], first: 8 },
    { cue: 'orbit.tick', every: [40, 90], gain: [0.15, 0.35] },
  ] },
  still: { room: 'none', beds: [], roof: 0, life: [] },
};
export function placeOf(d: { space: string; mood: string; scene: string | null }): Place {
  if (d.space === 'space') return 'orbit';
  if (d.mood === 'dawn') return 'pad';
  if (d.scene === 'title') return 'title';
  if (d.scene === 'planning' || d.scene === 'debrief' || d.scene === 'archive' || d.scene === 'launch') return 'control';
  return d.scene ? 'hall' : 'still';
}

/** The weather of a night: which kind, and how it comes and goes. Between showers there is nothing, for longer than the shower. */
export interface Weather { cue: CueId; most: number; lull: readonly [number, number]; spell: readonly [number, number] }
const NIGHTS: readonly Weather[] = [
  { cue: 'room.gust', most: 0.8, lull: [18, 45], spell: [12, 26] },
  { cue: 'room.rain', most: 0.9, lull: [30, 70], spell: [28, 60] },
  { cue: 'room.gust', most: 0.35, lull: [40, 90], spell: [8, 16] },
  { cue: 'room.rain', most: 0.45, lull: [50, 110], spell: [18, 34] },
  { cue: 'room.gust', most: 1, lull: [10, 24], spell: [14, 34] },
];
export const nightOf = (flights: number): Weather => NIGHTS[((flights % NIGHTS.length) + NIGHTS.length) % NIGHTS.length]!;

const between = ([a, b]: readonly [number, number]): number => a + (b - a) * Math.random();
/** The Sun comes up and goes down for the satellite at these angles from noon (scenes/orbit/track.ts). */
const EDGE = 2.08;
export const crossed = (before: number, now: number): boolean => Math.abs(now - before) < 0.6 && Math.abs(before) < EDGE !== Math.abs(now) < EDGE;
export const hitsPerSecond = (kp: number): number => 2.5 + 3 * Math.max(0, Math.min(2.5, kp - 6.5));

class Places {
  private place: Place = 'still';
  private hushed = false;
  private beds: Bed[] = [];
  private roof: Bed | null = null;
  private due = new Map<CueId, { at: number; left: number }>();
  private shower = { on: false, until: 0, level: 0 };
  private hull: { at: number; gain: number }[] = [];
  private sun = 0;
  private storm: number | null = null;
  private nextHit = 0;
  constructor(private audio: Mixer, private now: () => number) {}

  go(place: Place): void {
    if (place === this.place) return;
    this.hushed = false;
    this.place = place;
    if (place !== 'still') this.audio.air(1);
    this.set(PLACES[place]);
  }
  /** Nothing is heard here until the camera is somewhere else. */
  hush(): void { this.hushed = true; this.set(PLACES.still); }
  private set(p: Scene): void {
    for (const b of this.beds) b.stop();
    this.beds = p.beds.filter((c) => this.audio.has(c)).map((c) => this.audio.bed(c, { fade: 1.6 }));
    this.audio.enter(p.room);
    this.due.clear();
    this.hull = [];
    const t = this.now();
    for (const h of p.life) this.due.set(h.cue, { at: t + (h.first ?? between(h.every) * 0.7), left: h.times ?? Infinity });
    this.weather(2);
  }
  private weather(glide: number): void {
    const { roof } = PLACES[this.hushed ? 'still' : this.place];
    if (!roof) { this.roof?.stop(); this.roof = null; return; }
    this.roof ??= this.audio.bed(nightOf(useGame.getState().past.length).cue, { gain: 0, fade: 2 });
    this.shower.until ||= this.now() + 12;
    this.roof.gain(this.shower.level * roof, glide);
  }
  /** Four times a second. `orbitPhase`: how far the Sun has come round from its highest point, when she is flying. */
  tick(orbitPhase: number | null): void {
    const t = this.now();
    if (this.roof && t > this.shower.until) {
      const w = nightOf(useGame.getState().past.length);
      const on = !this.shower.on;
      this.shower = { on, until: t + between(on ? w.spell : w.lull), level: on ? w.most * (0.6 + 0.4 * Math.random()) : 0 };
      this.weather(on ? 9 : 14);
    }
    if (this.hushed) return;
    for (const h of PLACES[this.place].life) {
      const d = this.due.get(h.cue);
      if (!d || t < d.at || d.left <= 0) continue;
      this.due.set(h.cue, { at: t + between(h.every), left: d.left - 1 });
      this.audio.play(h.cue, { gain: between(h.gain), ...(h.at && { at: h.at[Math.floor(Math.random() * h.at.length)] }) });
    }
    if (this.place !== 'orbit') return;
    // Into the light and out of it: the hull takes up the heat, or gives it back, in a flurry that thins out.
    if (orbitPhase !== null) {
      if (crossed(this.sun, orbitPhase) && !this.hull.length) for (let i = 0, at = 0.3; i < 11; i++, at += 0.12 + 0.2 * i * Math.random()) this.hull.push({ at: t + at, gain: (0.4 + 0.6 * Math.random()) * (1 - i / 14) });
      this.sun = orbitPhase;
    }
    while (this.hull.length && t >= this.hull[0]!.at) this.audio.play('orbit.tick', { gain: this.hull.shift()!.gain });
  }
  storming(kp: number | null): void { this.storm = kp; this.nextHit = 0; }
  /** Particles through the counter for as long as the storm is over her, in no order at all. */
  hits(): void {
    if (this.storm === null || this.place !== 'orbit' || this.hushed) return;
    const t = this.now();
    if (this.nextHit && t < this.nextHit) return;
    if (this.nextHit) this.audio.play('orbit.hit', { gain: 0.25 + 0.75 * Math.random() ** 2 });
    const swell = 0.45 + 0.55 * Math.sin(t * 0.9) ** 2;
    this.nextHit = t - Math.log(1 - Math.random()) / (hitsPerSecond(this.storm) * swell);
  }
}

let places: Places | null = null;
/** The room and its music stop, for a silence that is part of the scene. The next change of place brings them back. */
export const hushPlace = (audio: Mixer): void => { places?.hush(); audio.silence(); };
/** A storm is over her, this strong; null when it has passed. */
export const stormPlace = (kp: number | null): void => places?.storming(kp);
/** Follows the director. `mood` tells the pad from the control room and space from both. */
export function startPlaces(audio: Mixer): () => void {
  const p = new Places(audio, () => performance.now() / 1000);
  places = p;
  let phase: (() => number) | null = null;
  const see = (): void => {
    const d = useDirector.getState();
    p.go(placeOf(d));
    // The orbit's own code tells where the Sun stands; it is only there once somebody flies.
    if (d.scene === 'orbit' && !phase) void import('../scenes/orbit/track').then((m) => { phase = m.phase; }).catch(() => undefined);
  };
  see();
  const off = useDirector.subscribe(see);
  const live = (): boolean => audio.running && !audio.held && !useClock.getState().holds.length;
  const slow = setInterval(() => { if (live()) p.tick(useDirector.getState().scene === 'orbit' ? phase?.() ?? null : null); }, 250);
  const quick = setInterval(() => { if (live()) p.hits(); }, 40);
  return () => { off(); clearInterval(slow); clearInterval(quick); p.go('still'); places = null; };
}
