// The people on the loop. A call is spoken when its subtitle appears, by the words on the screen: the clip is looked up by the
// text, so a line without a clip, or one whose words have changed, is simply silent. One call at a time. What matters more cuts
// in; what comes a moment too early waits; what has waited too long is not said at all.
import type { RoleId } from '../core/contracts';
import type { Language } from '../../i18n';
import type { Speech } from './mixer';

export type Speaker = RoleId | 'ground';
export interface Call { id: number; key: string; from: Speaker; text: string }
export interface Clip { file: string; seconds: number; scene: string }
/** Says a file from a point on. `trouble`: how badly the storm has hold of the radio. */
export type Say = (file: string, from: number, trouble: number, ended: () => void) => Promise<Speech | null>;

/** 3: cannot wait. 2: the story. 1: small talk between the stations. */
export function weight(key: string): 1 | 2 | 3 {
  if (/^(radio\.(storm|falling|record_ends|cutoff|count)|launch\.)/.test(key)) return 3;
  return /^(ev|mem)\./.test(key) ? 1 : 2;
}
/** Seconds a call may be late and still be worth saying. */
export const PATIENCE = 2.6;

interface Turn { call: Call; clip: Clip; asked: number }
interface Now extends Turn { speech: Speech | null; dead: boolean; from: number; /** Which attempt to speak it: a held call is spoken again from where it was. */ go: number }

export class VoiceLoop {
  private now: Now | null = null;
  private next: Turn | null = null;
  private held = false;
  constructor(private say: Say, private find: (text: string, from: Speaker) => Clip | undefined, private clock: () => number, private trouble: () => number = () => 0) {}

  get speaking(): Call | null { return this.now?.call ?? null; }
  /** A subtitle has appeared. */
  call(c: Call): void {
    const clip = this.find(c.text, c.from);
    const w = weight(c.key);
    if (!clip) {
      // Nothing to say, but small talk must not run on under a more important line.
      if (this.now && w > weight(this.now.call.key)) this.stop();
      return;
    }
    const turn: Turn = { call: c, clip, asked: this.clock() };
    if (!this.now) { this.begin(turn); return; }
    if (w > weight(this.now.call.key)) { this.stop(); this.begin(turn); return; }
    if (!this.next || w >= weight(this.next.call.key)) this.next = turn;
  }
  /** These subtitles are still on the screen. A call that has lost its words is not begun; one that is being said is finished. */
  showing(ids: readonly number[]): void {
    if (this.next && !ids.includes(this.next.call.id)) this.next = null;
  }
  /** The language or the wording changed: what is being said is said again in the new words, from its beginning. */
  reword(text: (c: Call) => string, showing: readonly number[]): void {
    const calls = [this.now, this.next].filter((t): t is Now => t !== null && showing.includes(t.call.id)).map((t) => t.call);
    this.stop();
    for (const c of calls) this.call({ ...c, text: text(c) });
  }
  /** The game is held: the call stops in mid word and goes on from there. */
  hold(on: boolean): void {
    if (on === this.held) return;
    this.held = on;
    const n = this.now;
    if (!n) return;
    if (on) { n.go++; n.from = Math.max(0, (n.speech?.said ?? n.from) - 0.12); n.speech?.stop(); n.speech = null; }
    else this.speak(n);
  }
  /** Silence, at once. */
  stop(): void {
    const n = this.now;
    this.now = this.next = null;
    if (n) { n.dead = true; n.speech?.stop(); }
  }
  private begin(t: Turn): void {
    this.now = { ...t, speech: null, dead: false, from: 0, go: 0 };
    if (!this.held) this.speak(this.now);
  }
  private speak(n: Now): void {
    const go = ++n.go;
    const mine = (): boolean => this.now === n && !n.dead && n.go === go;
    void this.say(n.clip.file, n.from, this.trouble(), () => { if (mine()) this.over(); }).then((s) => {
      // While the file came in, the call may have been stopped, held or replaced.
      if (!mine()) { s?.stop(); return; }
      if (s) n.speech = s; else this.over();
    });
  }
  private over(): void {
    const t = this.next;
    this.now = this.next = null;
    if (t && this.clock() - t.asked <= PATIENCE) this.begin(t);
  }
}

type Index = Record<Language, [text: string, from: Speaker, file: string, seconds: number, scene: string][]>;
export class VoiceBook {
  private clips: Record<Language, Map<string, Clip>> = { en: new Map(), ar: new Map() };
  read(index: Partial<Index>): void {
    for (const lang of ['en', 'ar'] as const) for (const [text, from, file, seconds, scene] of index[lang] ?? []) this.clips[lang].set(`${from}|${text}`, { file: `audio/voice/${file}`, seconds, scene });
  }
  find(lang: Language, text: string, from: Speaker): Clip | undefined { return this.clips[lang].get(`${from}|${text}`); }
  /** The calls every visit to a scene has. Those with a number in them are fetched when they are due. */
  common(lang: Language, scene: string): string[] {
    return [...this.clips[lang]].filter(([k, c]) => c.scene === scene && !/\d/.test(k)).map(([, c]) => c.file);
  }
}
