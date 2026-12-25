// The mixer. Buses: Master > Music, World, Effects, Voice, Interface, each with a slider, into a limiter and a ceiling.
// A voice makes the others step back, deepest where speech lives. Rooms have an echo, air outside thins with height, and a
// storm eats at the radio. The browser only lets sound start after a gesture, so nothing is made before the first one; loops
// and music asked for earlier start then. A missing file is silent in play and loud in development. Numbers: mix.ts.
import type { AudioMixer, Bus, CueDef, CueId, CueTable, MusicState } from '../core/contracts';
import type { VolumeId } from '../core/settings';
import type { Vector3Tuple } from 'three';
import { airAt, ceilingCurve, db, limiterTrim, MIX, roomSound, type Room } from './mix';
import { MusicPlayer } from './music';
import { MOMENTS } from './score';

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

const BUSES = ['music', 'world', 'effects', 'voice', 'interface'] as const;
const SPEED_OF_SOUND = 343, OPEN_HZ = 20000;
/** Heard through the air outside, and so gone in space. */
export const outside = (id: CueId): boolean => /^(pad\.|launch\.(vent|water|roar|crackle|rumble|pass|ignite|clamps)$)/.test(id);
/** Loops that bring their own music for as long as they last. */
const PASSING: Partial<Record<CueId, MusicState>> = { 'flight.storm': 'storm' };

export interface PlayOpts { at?: Vector3Tuple; gain?: number; /** Let the sound arrive when it would, from its distance. */ travel?: boolean }
/** A loop whose level can be moved. */
export interface Bed { stop(): void; gain(x: number, seconds: number): void }
/** A call being spoken. */
export interface Speech { readonly seconds: number; /** Seconds spoken so far. */ readonly said: number; stop(): void }

interface Loop { cue: CueId; opts: PlayOpts & { fade?: number }; level: number; node: GainNode | null; stop: (() => void) | null; dead: boolean }

export class Mixer implements AudioMixer {
  private ctx: AudioContext | null = null;
  private bus: Partial<Record<VolumeId, GainNode>> = {};
  private duck: Partial<Record<Bus, GainNode>> = {};
  private dip: Partial<Record<Bus, BiquadFilterNode>> = {};
  private open: { filter: BiquadFilterNode; gain: GainNode; bus: 'world' | 'effects' }[] = [];
  private send: GainNode | null = null;
  private echo: { room: Room; node: ConvolverNode; gain: GainNode } | null = null;
  private room: Room = 'none';
  private air_ = 1;
  private buffers = new Map<string, Promise<AudioBuffer | null>>();
  private last = new Map<CueId, number>();
  private loops = new Set<Loop>();
  private speaking = 0;
  private playing = new Map<CueId, number>();
  private listener: Vector3Tuple = [0, 0, 0];
  private volumes: Record<VolumeId, number> = { master: 0.8, music: 0.7, world: 0.8, effects: 0.9, voice: 1, interface: 0.6 };
  private muted = false;
  private complained = new Set<string>();
  private score: MusicPlayer;
  private far: { filter: BiquadFilterNode; gain: GainNode } | null = null;
  private held_ = false;
  private waiting: (() => void)[] = [];
  /** Told when the world is held or let go, and when a loop starts or stops. */
  onHold: (() => void) | null = null;
  onLoop: ((cue: CueId, on: boolean) => void) | null = null;

  constructor(private cues: CueTable, private base: string, private dev: boolean) {
    const mixer = this;
    this.score = new MusicPlayer({
      get now() { return mixer.ctx?.currentTime ?? 0; },
      get ctx() { return mixer.ctx; },
      get out() { return mixer.duck.music ?? null; },
      load: (f) => mixer.load(f),
    }, cues);
  }

  has(cue: CueId): boolean { return cue in this.cues; }
  get running(): boolean { return this.ctx?.state === 'running'; }
  get held(): boolean { return this.held_; }
  /** Runs once sound may be made: at once, or after the player's first touch. */
  onReady(fn: () => void): void { if (this.ctx) fn(); else this.waiting.push(fn); }

  /** Call from the first pointer or key event. */
  unlock(): void {
    if (typeof AudioContext === 'undefined') return;
    if (!this.ctx) {
      this.build(new AudioContext({ latencyHint: 'interactive' }));
      setInterval(() => this.score.tick(), 400);
    }
    if (this.ctx!.state === 'suspended') void this.ctx!.resume().catch(() => undefined);
  }
  private build(c: AudioContext): void {
    this.ctx = c;
    const { limit } = MIX;
    const limiter = c.createDynamicsCompressor();
    limiter.threshold.value = limit.threshold;
    limiter.knee.value = limit.knee;
    limiter.ratio.value = limit.ratio;
    limiter.attack.value = limit.attack;
    limiter.release.value = limit.release;
    const trim = c.createGain();
    trim.gain.value = limiterTrim();
    const ceiling = c.createWaveShaper();
    ceiling.curve = ceilingCurve();
    limiter.connect(trim).connect(ceiling).connect(c.destination);
    const master = c.createGain();
    master.connect(limiter);
    this.bus.master = master;
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = OPEN_HZ;
    filter.Q.value = 0.3;
    const gain = c.createGain();
    filter.connect(gain).connect(master);
    this.far = { filter, gain };
    for (const b of BUSES) {
      const g = c.createGain();
      const d = c.createGain();
      const dip = c.createBiquadFilter();
      dip.type = 'peaking';
      dip.frequency.value = MIX.dip.hz;
      dip.Q.value = MIX.dip.q;
      dip.gain.value = 0;
      d.connect(dip).connect(g).connect(b === 'interface' ? master : filter);
      this.bus[b] = g;
      this.duck[b] = d;
      this.dip[b] = dip;
    }
    for (const bus of ['world', 'effects'] as const) {
      const o = { filter: c.createBiquadFilter(), gain: c.createGain(), bus };
      o.filter.type = 'lowpass';
      o.filter.Q.value = 0.4;
      o.filter.connect(o.gain).connect(this.duck[bus]!);
      this.open.push(o);
    }
    this.send = c.createGain();
    this.air(this.air_, 0);
    this.enter(this.room);
    this.applyVolumes(0);
    this.score.prepare();
    for (const l of this.loops) void this.startLoop(l);
    this.score.follow();
    if (this.held_) { this.held_ = false; this.hold(true); }
    for (const fn of this.waiting.splice(0)) fn();
  }
  /** The world stands still, as for a photograph: everything but the interface goes far away until it is let go. */
  hold(on: boolean): void {
    if (on === this.held_) return;
    this.held_ = on;
    this.onHold?.();
    const c = this.ctx;
    if (!c || !this.far) return;
    const glide = on ? 0.25 / 3 : 0.5 / 3;
    this.far.filter.frequency.setTargetAtTime(on ? 350 : OPEN_HZ, c.currentTime, glide);
    this.far.gain.gain.setTargetAtTime(on ? db(-14) : 1, c.currentTime, glide);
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

  // ---- where we are ---------------------------------------------------------------------------
  /** The size of the room: what effects leave behind in it. */
  enter(room: Room): void {
    this.room = room;
    const c = this.ctx;
    if (!c || !this.send || this.echo?.room === room) return;
    const old = this.echo;
    this.echo = null;
    if (old) {
      old.gain.gain.setTargetAtTime(0, c.currentTime, 0.25);
      setTimeout(() => { this.send!.disconnect(old.node); old.gain.disconnect(); }, 1500);
    }
    const { wet } = MIX.rooms[room];
    if (wet <= 0) return;
    const node = c.createConvolver();
    node.normalize = false;
    const [left, right] = roomSound(room, c.sampleRate);
    const buf = c.createBuffer(2, left!.length, c.sampleRate);
    buf.copyToChannel(left!, 0);
    buf.copyToChannel(right!, 1);
    node.buffer = buf;
    const gain = c.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(wet, c.currentTime, 0.3);
    this.send.connect(node);
    node.connect(gain).connect(this.duck.effects!);
    this.echo = { room, node, gain };
  }
  /** How much air is left outside, 1 at sea level, 0 in space. */
  air(k: number, glide = 0.08): void {
    if (this.ctx && Math.abs(k - this.air_) < 0.004 && glide) return;
    this.air_ = k;
    const c = this.ctx;
    if (!c) return;
    const { hz, gain } = airAt(k);
    for (const o of this.open) {
      o.filter.frequency.setTargetAtTime(Math.min(hz, c.sampleRate / 2.1), c.currentTime, Math.max(0.001, glide));
      o.gain.gain.setTargetAtTime(gain, c.currentTime, Math.max(0.001, glide));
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
  prepareFiles(files: readonly string[]): void { if (this.ctx) for (const f of files) void this.load(f); }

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
    const out: AudioNode = (outside(id) ? this.open.find((o) => o.bus === def.bus)?.filter : undefined) ?? this.duck[def.bus]!;
    let last: AudioNode = gain;
    if (opts.at) {
      const p = c.createPanner();
      p.panningModel = 'equalpower';
      p.distanceModel = 'inverse';
      p.refDistance = def.refDistance ?? 2;
      p.positionX.value = opts.at[0];
      p.positionY.value = opts.at[1];
      p.positionZ.value = opts.at[2];
      gain.connect(p);
      last = p;
    }
    last.connect(out);
    // Things that happen in a room are heard in the room. Beds already are the room.
    if (def.bus === 'effects' && !loop && this.send) last.connect(this.send);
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
    const moment = MOMENTS[id];
    if (moment) this.score.moment(moment, asked + late + 0.02);
    const free = (): void => { this.playing.set(id, Math.max(0, (this.playing.get(id) ?? 1) - 1)); };
    void this.source(id, def, opts, false).then((s) => {
      // A sound that took too long to load would be heard at the wrong moment: leave it out.
      if (!s || this.ctx!.currentTime - asked > 0.6 + late) { free(); return; }
      s.src.onended = () => { free(); s.gain.disconnect(); };
      const at = Math.max(this.ctx!.currentTime, asked + late), level = s.gain.gain.value;
      // A thousandth of a second to open, so that no file can click by itself.
      s.gain.gain.setValueAtTime(0, at);
      s.gain.gain.linearRampToValueAtTime(level, at + 0.0012);
      s.src.start(at);
    });
  }

  // ---- voices ---------------------------------------------------------------------------------
  /** Speaks a file from `from` seconds on. `trouble`, 0..1, is how badly the storm has hold of the radio. */
  async speak(file: string, from: number, trouble: number, ended: () => void): Promise<Speech | null> {
    const c = this.ctx;
    if (!c || c.state !== 'running') return null;
    const buf = await this.load(file);
    if (!buf || from >= buf.duration) return null;
    const src = c.createBufferSource();
    src.buffer = buf;
    const gain = c.createGain(), level = MIX.voice;
    gain.gain.value = level;
    src.connect(gain).connect(this.duck.voice!);
    const t0 = c.currentTime + 0.03;
    // Short holes, never long enough to take a whole word.
    if (trouble > 0) for (const [at, len] of holes(buf.duration - from, trouble)) {
      gain.gain.setTargetAtTime(level * (1 - 0.85 * trouble), t0 + at, 0.004);
      gain.gain.setTargetAtTime(level, t0 + at + len, 0.006);
    }
    this.stepBack(+1);
    let done = false;
    const finish = (): void => { if (done) return; done = true; this.stepBack(-1); gain.disconnect(); };
    src.onended = () => { if (!done) { finish(); ended(); } };
    src.start(t0, from);
    return {
      seconds: buf.duration,
      get said() { return from + Math.max(0, c.currentTime - t0); },
      stop: () => {
        if (done) return;
        const t = c.currentTime;
        gain.gain.cancelScheduledValues(t);
        gain.gain.setTargetAtTime(0, t, 0.02);
        src.onended = null;
        src.stop(t + 0.1);
        setTimeout(finish, 120);
      },
    };
  }
  private stepBack(n: number): void {
    const before = this.speaking;
    this.speaking = Math.max(0, before + n);
    if (Boolean(before) === Boolean(this.speaking)) return;
    const on = this.speaking > 0;
    const c = this.ctx!;
    const glide = on ? MIX.duckIn : MIX.duckOut;
    for (const b of BUSES) if (b !== 'voice') {
      this.duck[b]!.gain.setTargetAtTime(on ? db(MIX.duck[b]) : 1, c.currentTime, glide);
      this.dip[b]!.gain.setTargetAtTime(on ? MIX.dip.db : 0, c.currentTime, glide);
    }
  }

  // ---- loops ----------------------------------------------------------------------------------
  loop(cue: CueId, opts: PlayOpts & { fade?: number } = {}): () => void { return this.bed(cue, opts).stop; }
  bed(cue: CueId, opts: PlayOpts & { fade?: number } = {}): Bed {
    const l: Loop = { cue, opts, level: opts.gain ?? 1, node: null, stop: null, dead: false };
    this.loops.add(l);
    const over = PASSING[cue];
    if (over) this.score.passing(over);
    this.onLoop?.(cue, true);
    if (this.ctx) void this.startLoop(l);
    return {
      stop: () => {
        if (l.dead) return;
        l.dead = true;
        this.loops.delete(l);
        if (over) this.score.passing(null);
        this.onLoop?.(cue, false);
        l.stop?.();
      },
      gain: (x, seconds) => {
        l.level = x;
        if (l.node && !l.dead) l.node.gain.setTargetAtTime(x * (this.cues[cue]?.gain ?? 1), this.ctx!.currentTime, Math.max(0.01, seconds / 3));
      },
    };
  }
  private async startLoop(l: Loop): Promise<void> {
    const def = this.cues[l.cue];
    if (!def) { this.complain(`no cue called ${l.cue}`); return; }
    const s = await this.source(l.cue, def, l.opts, true);
    if (!s || l.dead) return;
    const c = this.ctx!;
    const fade = l.opts.fade ?? 0.8;
    s.gain.gain.setValueAtTime(0, c.currentTime);
    s.gain.gain.setTargetAtTime(l.level * (def.gain ?? 1), c.currentTime, fade / 2.5);
    // A bed that comes back does not begin at the same place every time.
    s.src.start(0, def.bus === 'world' ? Math.random() * s.src.buffer!.duration : 0);
    l.node = s.gain;
    l.stop = () => {
      const t = c.currentTime;
      s.gain.gain.cancelScheduledValues(t);
      s.gain.gain.setTargetAtTime(0, t, fade / 3);
      s.src.stop(t + fade * 1.7 + 0.05);
      s.src.onended = () => s.gain.disconnect();
    };
  }

  // ---- music ----------------------------------------------------------------------------------
  music(state: MusicState): void { this.score.set(state); }
  /** No music at all, at once, until a scene asks for it again: for a silence that is part of the story. */
  silence(): void { this.score.silence(); }
}

/** Where the radio drops out: [start, length] in seconds. At most about a seventh of the time, and never in the first moment. */
export function holes(seconds: number, trouble: number, random: () => number = Math.random): [number, number][] {
  const out: [number, number][] = [];
  const k = Math.min(1, Math.max(0, trouble));
  for (let t = 0.25 + random() * 0.4; t < seconds - 0.15;) {
    const len = 0.025 + 0.05 * k * random();
    out.push([t, len]);
    t += len + 0.22 + (1.3 - 0.9 * k) * random();
  }
  return out;
}
