// What can happen at the bench, as pure data: no three.js, no timers, no sound. The World plays each step out and
// reports back ('seated', 'home', 'framed', 'powered', 'locked'); nothing here depends on how long that takes.
// Which part may go where is decided by assembly/AssemblyValidator.ts; this file only keeps the order of things.
import type { FormFactor, PartSlot } from '../../core/contracts';
import { partVisual, stepsOf } from '../../assembly/catalog';
import { planFrameChange, validateInstall } from '../../assembly/AssemblyValidator';
import type { AssemblyDoc } from '../../state/assemblyStore';

export type By = 'drag' | 'tap' | 'key';
export type Power = 'off' | 'starting' | 'opening' | 'on';
/** What just happened, for sound, words and screen reader. `n` rises every time, so the same thing twice is two events. */
export type NoteKind =
  | 'opened' | 'lifted' | 'turned' | 'near' | 'against' | 'away' | 'returned' | 'wrong' | 'seating' | 'latched' | 'home' | 'removed' | 'undone' | 'redone'
  | 'frame' | 'framed' | 'power-early' | 'power-refused' | 'power' | 'opening' | 'locked' | 'power-off';
export interface Note { kind: NoteKind; slot: PartSlot | null; id: string | null; n: number }

export interface Corner {
  /** What is really on the bench. Every part in it is in the design; an empty mount keeps the design's last id. */
  doc: AssemblyDoc;
  /** The slot whose parts lie in the tray. */
  slot: PartSlot;
  /** Part in the player's hand. `over` = the mount it is held against, right or wrong. `step` = quarter turns. */
  hand: { id: string; slot: PartSlot; by: By; over: PartSlot | null; step: number } | null;
  /** Part on its way in: it can no longer be dropped, only finished. */
  seating: { id: string; slot: PartSlot; step: number } | null;
  /** Seated and latched, its screws still being driven: not finished until the World says they are home. */
  securing: PartSlot | null;
  /** The frame is being changed. */
  framing: { from: FormFactor; to: FormFactor; returned: readonly PartSlot[] } | null;
  power: Power;
  past: readonly AssemblyDoc[];
  future: readonly AssemblyDoc[];
  /** Parts fitted in this sitting: the hands get quicker. */
  made: number;
  note: Note;
}

export type Act =
  | { do: 'reset'; doc: AssemblyDoc; alive?: boolean }
  /** Bring this slot's parts to the tray. */
  | { do: 'open'; slot: PartSlot }
  | { do: 'pick'; id: string; by: By }
  | { do: 'turn' }
  | { do: 'aim'; mount: PartSlot | null }
  | { do: 'drop' }
  /** Tap a mount, or Enter: lines up and lets go in one step. */
  | { do: 'place'; mount: PartSlot }
  | { do: 'seated' }
  /** The last screw is tight. */
  | { do: 'home' }
  | { do: 'remove'; slot: PartSlot }
  | { do: 'frame'; ff: FormFactor }
  | { do: 'framed' }
  | { do: 'undo' }
  | { do: 'redo' }
  /** `refuse` = the slot to change first, when the engine says this design cannot fly. */
  | { do: 'power'; refuse?: PartSlot | null }
  | { do: 'powered' }
  | { do: 'locked' };

/** The order in which the bench offers its slots. In a crew it also keeps each station's work together. */
export const ORDER: readonly PartSlot[] = ['panels', 'battery', 'computer', 'pointing', 'fuel', 'camera', 'radio'];
const HISTORY = 100;

/**
 * Frames the bench offers. In a 1U or a 3U no choice of parts ever passes the volume check (content/evidence/jeddah-win.md),
 * so only the 6U is offered; a design that came in a small frame, from an old code, may keep it or leave it.
 */
export const framesFor = (ff: FormFactor): readonly FormFactor[] => (ff === '6U' ? ['6U'] : [ff, '6U']);
export const emptyDoc = (ff: FormFactor): AssemblyDoc => ({ formFactor: ff, installed: Object.fromEntries(ORDER.map((s) => [s, null])) as AssemblyDoc['installed'] });
export const missing = (d: AssemblyDoc): PartSlot[] => ORDER.filter((s) => !d.installed[s]);
export const start = (doc: AssemblyDoc): Corner => ({
  doc, slot: missing(doc)[0] ?? 'camera', hand: null, seating: null, securing: null, framing: null, power: 'off', past: [], future: [], made: 0,
  note: { kind: 'returned', slot: null, id: null, n: 0 },
});

/** Something is moving by itself; the player waits a moment. */
export const busy = (s: Corner): boolean => Boolean(s.seating || s.securing || s.framing);
export const complete = (s: Corner): boolean => missing(s.doc).length === 0 && !s.hand && !busy(s);
export const canPower = (s: Corner): boolean => complete(s) && s.power === 'off';
export const canUndo = (s: Corner): boolean => !busy(s) && (s.hand !== null || s.power !== 'off' || s.past.length > 0);
export const canRedo = (s: Corner): boolean => !busy(s) && !s.hand && s.power === 'off' && s.future.length > 0;
/** The next useful thing, for the prompt and Cadet's soft glow. */
export type Next = 'pick' | 'place' | 'wait' | 'power' | 'done';
export const nextStep = (s: Corner): Next =>
  busy(s) || s.power === 'starting' || s.power === 'opening' ? 'wait' : s.power === 'on' ? 'done' : s.hand ? 'place' : missing(s.doc).length ? 'pick' : 'power';

/** Parts that look the same from four sides may be turned. The others are keyed: rails, plugs or the bay leave one way in. */
export const mayTurn = (id: string): boolean => {
  const v = partVisual(id);
  return stepsOf(v).length > 1 && (v!.slot === 'camera' || v!.slot === 'radio') && id !== 'camera-radar';
};
const slotOf = (id: string): PartSlot | null => (partVisual(id)?.slot as PartSlot | undefined) ?? null;
const socket = (mount: PartSlot): string => `socket_${mount}_1`;
/** Whether the mount takes the part, by the rules in content/assembly/RULES.md. */
export const accepts = (doc: AssemblyDoc, mount: PartSlot, id: string, step = 0): boolean => validateInstall(doc, { partId: id, socketId: socket(mount), step, flip: false }).ok;

/** Whose control an act is, for the crew. Null = anybody's: looking, pointing, and what the World reports. */
export function controlOf(s: Corner, a: Act): string | null {
  const changed = (d: AssemblyDoc | undefined): string => {
    if (!d || d.formFactor !== s.doc.formFactor) return 'frame';
    const slot = ORDER.find((x) => d.installed[x]?.partId !== s.doc.installed[x]?.partId);
    return slot ? `part.${slot}` : 'build.undo';
  };
  switch (a.do) {
    case 'pick': return `part.${slotOf(a.id) ?? s.slot}`;
    case 'turn': case 'place': return s.hand ? `part.${s.hand.slot}` : null;
    case 'remove': return `part.${a.slot}`;
    case 'frame': return 'frame';
    case 'undo': return s.hand ? `part.${s.hand.slot}` : s.power !== 'off' ? 'build.poweron' : changed(s.past.at(-1));
    case 'redo': return changed(s.future[0]);
    case 'power': return 'build.poweron';
    default: return null;
  }
}

const say = (s: Corner, kind: NoteKind, slot: PartSlot | null, id: string | null, over: Partial<Corner> = {}): Corner => ({ ...s, ...over, note: { kind, slot, id, n: s.note.n + 1 } });
const step = (s: Corner, doc: AssemblyDoc): Partial<Corner> => ({ doc, past: [...s.past, s.doc].slice(-HISTORY), future: [] });
const without = (d: AssemblyDoc, slot: PartSlot): AssemblyDoc => ({ ...d, installed: { ...d.installed, [slot]: null } });

export function corner(s: Corner, a: Act): Corner {
  switch (a.do) {
    case 'reset':
      return { ...start(a.doc), power: a.alive ? 'on' : 'off', note: { ...s.note } };
    case 'open': {
      if (busy(s) || s.hand || s.power === 'starting' || s.power === 'opening') return s;
      return s.slot === a.slot && s.power === 'off' && s.note.kind === 'opened' ? s : say(s, 'opened', a.slot, null, { slot: a.slot, power: 'off' });
    }
    case 'pick': {
      const slot = slotOf(a.id);
      if (busy(s) || s.hand || s.power !== 'off' || slot !== s.slot) return s;
      const old = s.doc.installed[slot];
      if (old?.partId === a.id) return s;
      // R2: a filled mount is emptied first. That is a step of its own, so one undo brings the old part back.
      return say(s, 'lifted', slot, a.id, { ...(old ? step(s, without(s.doc, slot)) : {}), hand: { id: a.id, slot, by: a.by, over: null, step: 0 } });
    }
    case 'turn':
      return s.hand && mayTurn(s.hand.id) ? say(s, 'turned', s.hand.slot, s.hand.id, { hand: { ...s.hand, step: (s.hand.step + 1) % stepsOf(partVisual(s.hand.id)).length } }) : s;
    case 'aim': {
      if (!s.hand || s.hand.over === a.mount) return s;
      const { id, slot } = s.hand;
      const hand = { ...s.hand, over: a.mount };
      if (a.mount === null) return say(s, 'away', slot, id, { hand });
      return say(s, accepts(s.doc, a.mount, id, hand.step) ? 'near' : 'against', a.mount, id, { hand });
    }
    case 'drop': {
      if (!s.hand) return s;
      const { id, slot, over, step: turn } = s.hand;
      if (over === null) return say(s, 'returned', slot, id, { hand: null });
      if (!accepts(s.doc, over, id, turn)) return say(s, 'wrong', over, id, { hand: null });
      return say(s, 'seating', slot, id, { hand: null, seating: { id, slot, step: turn } });
    }
    case 'place':
      return s.hand ? corner({ ...s, hand: { ...s.hand, over: a.mount } }, { do: 'drop' }) : s;
    case 'seated': {
      if (!s.seating) return s;
      const { id, slot, step: turn } = s.seating;
      const doc: AssemblyDoc = { ...s.doc, installed: { ...s.doc.installed, [slot]: { partId: id, step: turn, flip: false } } };
      return say(s, 'latched', slot, id, { ...step(s, doc), seating: null, securing: slot, made: s.made + 1 });
    }
    case 'home':
      return s.securing ? say(s, 'home', s.securing, s.doc.installed[s.securing]?.partId ?? null, { securing: null }) : s;
    case 'remove': {
      const old = s.doc.installed[a.slot];
      if (busy(s) || s.hand || s.power !== 'off' || !old) return s;
      return say(s, 'removed', a.slot, old.partId, { ...step(s, without(s.doc, a.slot)), slot: a.slot });
    }
    case 'frame': {
      if (busy(s) || s.hand || s.power === 'starting' || s.power === 'opening' || a.ff === s.doc.formFactor || !framesFor(s.doc.formFactor).includes(a.ff)) return s;
      const plan = planFrameChange(s.doc, a.ff);
      return say(s, 'frame', null, null, { ...step(s, plan.doc), power: 'off', framing: { from: s.doc.formFactor, to: a.ff, returned: plan.returned }, slot: plan.returned[0] ?? s.slot });
    }
    case 'framed':
      return s.framing ? say(s, 'framed', s.framing.returned[0] ?? null, null, { framing: null }) : s;
    case 'undo': {
      if (busy(s)) return s;
      if (s.hand) return say(s, 'returned', s.hand.slot, s.hand.id, { hand: null });
      if (s.power !== 'off') return say(s, 'power-off', null, null, { power: 'off' });
      const doc = s.past.at(-1);
      return doc ? travel(s, doc, 'undone', { past: s.past.slice(0, -1), future: [s.doc, ...s.future] }) : s;
    }
    case 'redo': {
      if (!canRedo(s)) return s;
      return travel(s, s.future[0]!, 'redone', { past: [...s.past, s.doc], future: s.future.slice(1) });
    }
    case 'power': {
      if (s.power !== 'off' || busy(s) || s.hand) return s;
      const gap = missing(s.doc)[0];
      if (gap) return say(s, 'power-early', gap, null, { slot: gap });
      if (a.refuse) return say(s, 'power-refused', a.refuse, null, { slot: a.refuse });
      return say(s, 'power', null, null, { power: 'starting' });
    }
    case 'powered':
      return s.power === 'starting' ? say(s, 'opening', null, null, { power: 'opening' }) : s;
    case 'locked':
      return s.power === 'opening' ? say(s, 'locked', null, null, { power: 'on' }) : s;
  }
}
/** Undo and redo: a whole step at once, and the tray shows what it was about. */
function travel(s: Corner, doc: AssemblyDoc, kind: 'undone' | 'redone', over: Partial<Corner>): Corner {
  const slot = ORDER.find((x) => doc.installed[x]?.partId !== s.doc.installed[x]?.partId) ?? s.slot;
  const framing = doc.formFactor === s.doc.formFactor ? null : { from: s.doc.formFactor, to: doc.formFactor, returned: [] };
  return say(s, kind, slot, (doc.installed[slot] ?? s.doc.installed[slot])?.partId ?? null, { ...over, doc, slot, framing });
}
