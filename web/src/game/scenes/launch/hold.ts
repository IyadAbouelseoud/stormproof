// Hold to launch: a press that has to be meant. Pointer, touch and keyboard run the same small machine; letting go
// before the end takes nothing with it. Pure, so that it can be tested without a page.
import { create } from 'zustand';

export const HOLD_SECONDS = 1.7;
/** Progress 0..1, for the button and for the picture behind it. */
export const useHold = create<{ k: number; done: boolean }>(() => ({ k: 0, done: false }));

export class Hold {
  private by: string | null = null;
  private fired = false;
  k = 0;
  constructor(private readonly seconds = HOLD_SECONDS) {}
  get down(): boolean { return this.by !== null; }
  /** `by` names the finger or key: a second one neither helps nor lets go for the first. Returns true if this press counts. */
  press(by: string): boolean { if (this.fired || this.by) return false; this.by = by; return true; }
  letGo(by?: string): void { if (by === undefined || by === this.by) this.by = null; }
  /** Moves on by real seconds. True exactly once: when it is done. */
  step(dt: number): boolean {
    if (this.fired) return false;
    this.k = this.by ? Math.min(1, this.k + dt / this.seconds) : Math.max(0, this.k - dt / 0.35);
    if (this.k < 1) return false;
    this.fired = true;
    this.by = null;
    return true;
  }
  /** One tap is enough: the calm version, and helpers that press a button without a finger. */
  tap(): boolean { if (this.fired) return false; this.fired = true; this.k = 1; this.by = null; return true; }
}
