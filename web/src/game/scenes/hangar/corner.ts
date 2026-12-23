// What can happen at the bench, as pure data: no three.js, no timers, no sound. The World plays each step out and
// reports back ('seated', 'home', 'powered', 'locked'); nothing here depends on how long that takes.
//
// Wave 2 grows from this: put more slots in the tray, and give `accepts` real rules.
import type { PartSlot } from '../../core/contracts';

export type By = 'drag' | 'tap' | 'key';
export type Power = 'off' | 'starting' | 'opening' | 'on';
/** What just happened, for sound, subtitle and screen reader. `n` rises every time, so the same thing twice is two events. */
export type NoteKind =
  | 'lifted' | 'near' | 'away' | 'returned' | 'wrong' | 'seating' | 'latched' | 'home' | 'removed'
  | 'power-early' | 'power' | 'opening' | 'locked' | 'power-off';
export interface Note { kind: NoteKind; slot: PartSlot | null; n: number }

export interface Corner {
  /** Slots whose part still lies in its tray. */
  tray: readonly PartSlot[];
  fitted: readonly PartSlot[];
  /** Part in the player's hand. `over` = the mount it is close enough to line up with. */
  hand: { slot: PartSlot; by: By; over: PartSlot | null } | null;
  /** Part on its way in: it can no longer be dropped, only finished. */
  seating: PartSlot | null;
  /** Seated and latched, its screws still being driven: not finished until the World says they are home. */
  securing: PartSlot | null;
  power: Power;
  note: Note;
}

export type Act =
  | { do: 'reset'; tray: readonly PartSlot[]; fitted: readonly PartSlot[]; alive?: boolean }
  | { do: 'pick'; slot: PartSlot; by: By }
  | { do: 'aim'; mount: PartSlot | null }
  | { do: 'drop' }
  /** Tap a mount, or Enter: lines up and lets go in one step. */
  | { do: 'place'; mount: PartSlot }
  | { do: 'seated' }
  /** The last screw is tight. */
  | { do: 'home' }
  | { do: 'undo' }
  | { do: 'power' }
  | { do: 'powered' }
  | { do: 'locked' };

export const start = (tray: readonly PartSlot[], fitted: readonly PartSlot[] = []): Corner => ({
  tray, fitted, hand: null, seating: null, securing: null, power: 'off', note: { kind: 'returned', slot: null, n: 0 },
});

/** Which mounts take which part. One mount per slot today. */
export const accepts = (mount: PartSlot, slot: PartSlot): boolean => mount === slot;
export const complete = (s: Corner): boolean => s.tray.length === 0 && !s.hand && !s.seating && !s.securing;
export const canPower = (s: Corner): boolean => complete(s) && s.power === 'off';
/** Only what the player did here can be undone: `mine` = slots that came out of a tray in this scene. */
export const canUndo = (s: Corner, mine: readonly PartSlot[] = s.fitted): boolean =>
  !s.seating && !s.securing && (s.hand !== null || s.power !== 'off' || (s.fitted.length > 0 && mine.includes(s.fitted.at(-1)!)));
/** The next useful thing, for the prompt and Cadet's soft glow. */
export type Next = 'pick' | 'place' | 'wait' | 'power' | 'done';
export const nextStep = (s: Corner): Next =>
  s.seating || s.securing ? 'wait' : s.hand ? 'place' : s.tray.length ? 'pick' : s.power === 'off' ? 'power' : s.power === 'on' ? 'done' : 'wait';

const say = (s: Corner, kind: NoteKind, slot: PartSlot | null, over: Partial<Corner> = {}): Corner => ({ ...s, ...over, note: { kind, slot, n: s.note.n + 1 } });

export function corner(s: Corner, a: Act): Corner {
  switch (a.do) {
    case 'reset':
      return { ...start(a.tray, a.fitted), power: a.alive ? 'on' : 'off', note: { ...s.note } };
    case 'pick': {
      if (s.seating || s.securing || s.power !== 'off' || !s.tray.includes(a.slot)) return s;
      if (s.hand?.slot === a.slot) return s;
      return say(s, 'lifted', a.slot, { hand: { slot: a.slot, by: a.by, over: null } });
    }
    case 'aim': {
      if (!s.hand || s.hand.over === a.mount) return s;
      // Only a mount that takes the part pulls it into line; the others stay quiet until the player lets go.
      const fits = a.mount !== null && accepts(a.mount, s.hand.slot);
      const was = s.hand.over !== null && accepts(s.hand.over, s.hand.slot);
      const hand = { ...s.hand, over: a.mount };
      if (fits) return say(s, 'near', s.hand.slot, { hand });
      return was ? say(s, 'away', s.hand.slot, { hand }) : { ...s, hand };
    }
    case 'drop': {
      if (!s.hand) return s;
      const { slot, over } = s.hand;
      if (over === null) return say(s, 'returned', slot, { hand: null });
      if (!accepts(over, slot)) return say(s, 'wrong', slot, { hand: null });
      return say(s, 'seating', slot, { hand: null, seating: slot, tray: s.tray.filter((x) => x !== slot) });
    }
    case 'place':
      return s.hand ? corner({ ...s, hand: { ...s.hand, over: a.mount } }, { do: 'drop' }) : s;
    case 'seated':
      return s.seating ? say(s, 'latched', s.seating, { seating: null, securing: s.seating, fitted: [...s.fitted, s.seating] }) : s;
    case 'home':
      return s.securing ? say(s, 'home', s.securing, { securing: null }) : s;
    case 'undo': {
      if (s.seating || s.securing) return s;
      if (s.hand) return say(s, 'returned', s.hand.slot, { hand: null });
      if (s.power !== 'off') return say(s, 'power-off', null, { power: 'off' });
      const slot = s.fitted.at(-1);
      return slot ? say(s, 'removed', slot, { fitted: s.fitted.slice(0, -1), tray: [slot, ...s.tray] }) : s;
    }
    case 'power':
      if (s.power !== 'off' || s.seating || s.securing || s.hand) return s;
      return s.tray.length ? say(s, 'power-early', s.tray[0]!) : say(s, 'power', null, { power: 'starting' });
    case 'powered':
      return s.power === 'starting' ? say(s, 'opening', null, { power: 'opening' }) : s;
    case 'locked':
      return s.power === 'opening' ? say(s, 'locked', null, { power: 'on' }) : s;
  }
}
