// The mixer. Buses: Master > Music, World, Effects, Voice, Interface, each with a slider, into a limiter.
// Voice ducks Music and World. The browser only lets sound start after a gesture, so nothing is made
// before the first one; loops and music asked for earlier start then. A missing file is silent in play
// and loud in development.
import type { AudioMixer, Bus, CueDef, CueId, CueTable, MusicState } from '../core/contracts';
import type { VolumeId } from '../core/settings';
import type { Vector3Tuple } from 'three';

/** Next variation: any but the last one. */
export function pickVariation(count: number, last: number | undefined, random: () => number = Math.random): number {
  if (count <= 1) return 0;
  if (last === undefined) return Math.floor(random() * count);
  const i = Math.floor(random() * (count - 1));
  return i >= last ? i + 1 : i;
}
export const pitchFor = (spread: number, random: () => number = Math.random): number => 1 + (random() * 2 - 1) * spread;
/** Sliders are perceived loudness; gain follows roughly its square. */
export const sliderGain = (x: number): number => (x <= 0 ? 0 : x * x);

const DUCK = 0.32;
const DUCKED: Bus[] = ['music', 'world'];
const SPEED_OF_SOUND = 343;
export interface PlayOpts { at?: Vector3Tuple; gain?: number; /** Let the sound arrive when it would, from its distance. */ travel?: boolean }

interface Loop { cue: CueId; opts: PlayOpts & { fade?: number }; stop: (() => void) | null; dead: boolean }

export class Mixer implements AudioMixer {
  private ctx: AudioContext | null = null;
  private bus: Partial<Record<VolumeId, GainNode>> = {};
  private duck: Partial<Record<Bus, GainNode>> = {};
  private buffers = new Map<string, Promise<AudioBuffer | null>>();
  private last = new Map<CueId, number>();
  private loops = new Set<Loop>();
  private voices = 0;
  private playing = new Map<CueId, number>();
  private wanted: MusicState = 'none';
  private track: { state: MusicState; gain: GainNode; src: AudioBufferSourceNode } | null = null;
  private listener: Vector3Tuple = [0, 0, 0];
  private volumes: Record<VolumeId, number> = { master: 0.8, music: 0.7, world: 0.8, effects: 0.9, voice: 1, interface: 0.6 };
  private muted = false;
  private complained = new Set<string>();

  constructor(
    private cues: CueTable,
    private music_: Partial<Record<MusicState, { file: string; gain?: number; loop?: boolean }>>,
    private base: string,
    private dev: boolean,
  ) {}

  has(cue: CueId): boolean { return cue in this.cues; }
  get running(): boolean { return this.ctx?.state === 'running'; }

  /** Call from the first pointer or key event. */
  unlock(): void {
    if (typeof AudioContext === 'undefined') return;
    if (!this.ctx) {
      const c = new AudioContext({ latencyHint: 'interactive' });
      this.ctx = c;
      const limiter = c.createDynamicsCompressor();
      limiter.threshold.value = -4;
      limiter.knee.value = 3;
      limiter.ratio.value = 20;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.18;
      limiter.connect(c.destination);
      const master = c.createGain();
      master.connect(limiter);
      this.bus.master = master;
      for (const b of ['music', 'world', 'effects', 'voice', 'interface'] as const) {
        const g = c.createGain();
        const d = c.createGain();
        d.connect(g);
        g.connect(master);
        this.bus[b] = g;
        this.duck[b] = d;
      }
      this.applyVolumes(0);
      for (const l of this.loops) void this.startLoop(l);
      if (this.wanted !== 'none') this.music(this.wanted);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
  }

  setVolumes(v: Record<VolumeId, number>, muted: boolean): void {
    this.volumes = v;
    this.muted = muted;
    this.applyVolumes(0.05);
  }
  private applyVolumes(glide: number): void {
    const c = this.ctx;
    if (!c) return;
    for (const [id, node] of Object.entries(this.bus) as [VolumeId, GainNode][]) {
      const g = id === 'master' && this.muted ? 0 : sliderGain(this.volumes[id]);
      node.gain.setTargetAtTime(g, c.currentTime, Math.max(0.001, glide));
    }
  }
  /** A hidden tab is quiet. */
  setHidden(hidden: boolean): void {
    if (!this.ctx) return;
    if (hidden) void this.ctx.suspend().catch(() => undefined);
    else void this.ctx.resume().catch(() => undefined);
  }
  setListener(p: Vector3Tuple, forward: Vector3Tuple): void {
    this.listener = p;
    const l = this.ctx?.listener;
    if (!l) return;
    if (l.positionX) {
      const t = this.ctx!.currentTime;
      l.positionX.setTargetAtTime(p[0], t, 0.03);
      l.positionY.setTargetAtTime(p[1], t, 0.03);
      l.positionZ.setTargetAtTime(p[2], t, 0.03);
      l.forwardX.setTargetAtTime(forward[0], t, 0.03);
      l.forwardY.setTargetAtTime(forward[1], t, 0.03);
      l.forwardZ.setTargetAtTime(forward[2], t, 0.03);
    } else {
      l.setPosition(...p);
      l.setOrientation(...forward, 0, 1, 0);
    }
  }

  private complain(what: string): void {
    if (!this.dev || this.complained.has(what)) return;
    this.complained.add(what);
    console.warn(`[audio] ${what}`);
  }
  private load(file: string): Promise<AudioBuffer | null> {
    let p = this.buffers.get(file);
    if (!p) {
      p = fetch(this.base + file)
        .then((r) => (r.ok && !(r.headers.get('content-type') ?? '').includes('text/html') ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((b) => this.ctx!.decodeAudioData(b))
        .catch(() => { this.complain(`missing or unreadable: ${file}`); return null; });
      this.buffers.set(file, p);
    }
    return p;
  }
  /** Fetch ahead, so the first use is on time. */
  prepare(...ids: CueId[]): void {
    if (!this.ctx) return;
    for (const id of ids) for (const f of this.cues[id]?.files ?? []) void this.load(f);
  }

  private async source(id: CueId, def: CueDef, opts: PlayOpts, loop: boolean): Promise<{ src: AudioBufferSourceNode; gain: GainNode } | null> {
    const c = this.ctx!;
    const i = pickVariation(def.files.length, this.last.get(id));
    this.last.set(id, i);
    const buf = await this.load(def.files[i]!);
    if (!buf) return null;
    const src = c.createBufferSource();
    src.buffer = buf;
    src.loop = loop;
    src.playbackRate.value = pitchFor(def.pitch ?? 0);
    const gain = c.createGain();
    gain.gain.value = (def.gain ?? 1) * (opts.gain ?? 1);
    src.connect(gain);
    const out = this.duck[def.bus]!;
    if (opts.at) {
      const p = c.createPanner();
      p.panningModel = 'equalpower';
      p.distanceModel = 'inverse';
      p.refDistance = def.refDistance ?? 2;
      p.positionX.value = opts.at[0];
      p.positionY.value = opts.at[1];
      p.positionZ.value = opts.at[2];
      gain.connect(p);
      p.connect(out);
    } else gain.connect(out);
    return { src, gain };
  }

  play(id: CueId, opts: PlayOpts = {}): void {
    const def = this.cues[id];
    if (!def) { this.complain(`no cue called ${id}`); return; }
    if (!this.ctx || this.ctx.state !== 'running') return;
    // Never a pile-up of one sound.
    const n = this.playing.get(id) ?? 0;
    if (n >= 4) return;
    this.playing.set(id, n + 1);
    const asked = this.ctx.currentTime;
    const late = opts.travel && opts.at ? Math.hypot(...opts.at.map((x, k) => x - this.listener[k]!)) / SPEED_OF_SOUND : 0;
    const free = (): void => { this.playing.set(id, Math.max(0, (this.playing.get(id) ?? 1) - 1)); };
    void this.source(id, def, opts, false).then((s) => {
      // A sound that took too long to load would be heard at the wrong moment: leave it out.
      if (!s || this.ctx!.currentTime - asked > 0.6 + late) { free(); return; }
      if (def.bus === 'voice') this.speak(+1);
      s.src.onended = () => { free(); if (def.bus === 'voice') this.speak(-1); s.gain.disconnect(); };
      s.src.start(Math.max(this.ctx!.currentTime, asked + late));
    });
  }
  private speak(n: number): void {
    this.voices = Math.max(0, this.voices + n);
    const c = this.ctx!;
    for (const b of DUCKED) this.duck[b]!.gain.setTargetAtTime(this.voices ? DUCK : 1, c.currentTime, this.voices ? 0.08 : 0.5);
  }

  loop(cue: CueId, opts: PlayOpts & { fade?: number } = {}): () => void {
    const l: Loop = { cue, opts, stop: null, dead: false };
    this.loops.add(l);
    if (this.ctx) void this.startLoop(l);
    return () => {
      if (l.dead) return;
      l.dead = true;
      this.loops.delete(l);
      l.stop?.();
    };
  }
  private async startLoop(l: Loop): Promise<void> {
    const def = this.cues[l.cue];
    if (!def) { this.complain(`no cue called ${l.cue}`); return; }
    const s = await this.source(l.cue, def, l.opts, true);
    if (!s || l.dead) return;
    const c = this.ctx!;
    const fade = l.opts.fade ?? 0.8;
    const level = s.gain.gain.value;
    s.gain.gain.setValueAtTime(0, c.currentTime);
    s.gain.gain.linearRampToValueAtTime(level, c.currentTime + fade);
    s.src.start();
    l.stop = () => {
      const t = c.currentTime;
      s.gain.gain.cancelScheduledValues(t);
      s.gain.gain.setTargetAtTime(0, t, fade / 3);
      s.src.stop(t + fade * 1.5);
    };
  }

  music(state: MusicState): void {
    this.wanted = state;
    const c = this.ctx;
    if (!c || this.track?.state === state) return;
    const CROSS = 2.4;
    const old = this.track;
    this.track = null;
    if (old) {
      old.gain.gain.setTargetAtTime(0, c.currentTime, CROSS / 3);
      old.src.stop(c.currentTime + CROSS * 1.6);
    }
    const def = this.music_[state];
    if (!def) return;
    void this.load(def.file).then((buf) => {
      if (!buf || this.wanted !== state || this.track) return;
      const src = c.createBufferSource();
      src.buffer = buf;
      src.loop = def.loop ?? true;
      const gain = c.createGain();
      gain.gain.setValueAtTime(0, c.currentTime);
      gain.gain.linearRampToValueAtTime(def.gain ?? 1, c.currentTime + CROSS);
      src.connect(gain).connect(this.duck.music!);
      src.start();
      this.track = { state, gain, src };
    });
  }
}
