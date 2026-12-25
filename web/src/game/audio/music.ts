// Plays the score: asks the composer for the next phrase shortly before it is needed and sets each note to the sample clock.
// Every state has its own level, so one can go quietly while the next begins.
import type { CueTable, MusicState } from '../core/contracts';
import { answer, Composer, voicing, type Moment, type Note } from './score';

export interface MusicHost {
  readonly now: number;
  readonly ctx: AudioContext | null;
  readonly out: AudioNode | null;
  load(file: string): Promise<AudioBuffer | null>;
}
/** Seconds: how far ahead notes are set, how long a state takes to go, how a bowed note comes and goes. */
const AHEAD = 1.6, LEAVE = 3.2, SWELL = 2.8, SINK = 3.6;

interface Part { state: MusicState; gain: GainNode; composer: Composer; until: number; done: boolean }

export class MusicPlayer {
  private part: Part | null = null;
  private wanted: MusicState = 'none';
  /** Something passing, such as a storm: heard instead of what is wanted for as long as it lasts. */
  private over: MusicState | null = null;
  /** The end has been begun already, in the last minutes: the room afterwards goes on from there. */
  private ended = false;
  constructor(private host: MusicHost, private cues: CueTable, private seed: () => number = Math.random) {}

  get state(): MusicState { return this.over ?? this.wanted; }
  set(state: MusicState): void { if (state !== this.wanted) { this.wanted = state; if (state === 'launch' || state === 'orbit') this.ended = false; } this.follow(); }
  passing(state: MusicState | null): void { this.over = state; this.follow(); }
  /** Stops within a breath, and stays silent until a scene asks for music again. */
  silence(): void { this.over = null; this.wanted = 'none'; this.leave(0.35); }
  /** Fetch the instruments ahead, so the first note is on time. */
  prepare(): void { if (this.host.ctx) for (const [id, def] of Object.entries(this.cues)) if (id.startsWith('note.')) void this.host.load(def.files[0]!); }

  private leave(seconds: number): void {
    const { ctx } = this.host;
    const p = this.part;
    this.part = null;
    if (!p || !ctx) return;
    p.done = true;
    p.gain.gain.cancelScheduledValues(ctx.currentTime);
    p.gain.gain.setTargetAtTime(0, ctx.currentTime, seconds / 3);
    setTimeout(() => p.gain.disconnect(), seconds * 2500 + 200);
  }
  follow(): void {
    const { ctx, out } = this.host;
    const s = this.state;
    if (!ctx || !out || this.part?.state === s) return;
    this.leave(LEAVE);
    if (s === 'none') return;
    const gain = ctx.createGain();
    gain.connect(out);
    this.part = { state: s, gain, composer: new Composer(s, this.seed, s === 'end' && this.ended ? 1 : 0), until: ctx.currentTime + 0.15, done: false };
    if (s === 'end') this.ended = true;
    this.tick();
  }
  /** Called a few times a second. */
  tick(): void {
    const p = this.part;
    const { ctx } = this.host;
    if (!p || p.done || !ctx) return;
    // After a long pause it does not hurry to catch up.
    p.until = Math.max(p.until, ctx.currentTime);
    while (!p.done && p.until < ctx.currentTime + AHEAD) {
      const phrase = p.composer.next();
      if (!phrase) { p.done = true; return; }
      for (const n of phrase.notes) this.note(n, p.until, p.gain);
      p.until += phrase.seconds;
    }
  }
  /** Something happened in the story, at this moment of the sample clock. */
  moment(m: Moment, when: number): void {
    // The cut to space takes all sound away, music too. What happens there brings it back.
    if (this.wanted === 'none') this.wanted = 'launch';
    if (this.wanted !== 'launch' || !this.host.ctx) return;
    this.follow();
    if (this.part) for (const n of answer(m)) this.note(n, when, this.part.gain);
  }
  private note(n: Note, from: number, out: GainNode): void {
    const { ctx } = this.host;
    const { cue, rate } = voicing(n.on, n.key);
    const def = this.cues[cue];
    if (!ctx || !def) return;
    const at = from + Math.max(0, n.at);
    void this.host.load(def.files[0]!).then((buffer) => {
      // Too late to be in time: leave it out.
      if (!buffer || ctx.currentTime > at + 0.25) return;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.playbackRate.value = rate;
      const g = ctx.createGain();
      const level = n.gain * (def.gain ?? 1);
      const start = Math.max(at, ctx.currentTime);
      src.connect(g).connect(out);
      src.onended = () => g.disconnect();
      if (n.for === undefined) { g.gain.value = level; src.start(start); return; }
      // A bowed note comes from nowhere and goes back there. It starts anywhere in its loop, so no two are alike.
      const len = Math.max(n.for, SWELL + SINK);
      src.loop = true;
      g.gain.setValueAtTime(0, start);
      g.gain.setValueCurveAtTime(CURVE_IN.map((x) => x * level), start, SWELL);
      g.gain.setValueCurveAtTime(CURVE_OUT.map((x) => x * level), start + len - SINK, SINK);
      src.start(start, Math.random() * buffer.duration);
      src.stop(start + len + 0.05);
    });
  }
}
const CURVE_IN = Float32Array.from({ length: 33 }, (_, i) => Math.sin((i / 32) * (Math.PI / 2)) ** 2);
const CURVE_OUT = CURVE_IN.slice().reverse();
