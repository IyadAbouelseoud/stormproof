// Hangar assembly presentation state (rebuild Phase 2B, brief §6.2). Separate from useMission:
// - MissionDesign owns the part IDs and the form factor (risk register §11). This store owns what
//   only the hangar knows: which sockets hold a part, each part's orientation step and flip, the
//   selection, the held (ghost) part, view flags and an undo/redo stack of COMPLETED actions.
// - Transforms during a drag live in refs inside the scene, never here.
// - A draft is kept in guarded localStorage; blocked or corrupt storage starts clean and the hangar
//   shows error.save once.
// No three.js imports: the main chunk (Launch gating) reads missingSlots().
import { create } from 'zustand';
import type { FormFactor, PartSlot } from '@stormproof/engine';
import { FORM_FACTORS, SLOTS, isPartId, partVisual, stepsOf } from '../assembly/catalog';
import { deployClashes, initialDoc } from '../assembly/AssemblyValidator';

export interface Install {
  partId: string;
  /** Index into the part's orientation steps (parts-visual.json). Visual only. */
  step: number;
  /** Turned over. Visual only. */
  flip: boolean;
}

export interface AssemblyDoc {
  formFactor: FormFactor;
  /** null = empty socket: the design keeps its previous ID, launch is blocked (game rule G1). */
  installed: Record<PartSlot, Install | null>;
}

export interface Draft {
  schema: 1;
  scenarioId: string;
  doc: AssemblyDoc;
}

export type ActionKind = 'install' | 'remove' | 'rotate' | 'flip' | 'frame' | 'reset';
export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;
export const DRAFT_KEY = 'sp-hangar-draft';
const HISTORY_CAP = 100;

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

function validDoc(d: unknown): d is AssemblyDoc {
  if (!d || typeof d !== 'object') return false;
  const doc = d as { formFactor?: unknown; installed?: unknown };
  if (!FORM_FACTORS.includes(doc.formFactor as FormFactor)) return false;
  if (!doc.installed || typeof doc.installed !== 'object') return false;
  const inst = doc.installed as Record<string, unknown>;
  return SLOTS.every((s) => {
    const v = inst[s];
    if (v === null) return true;
    if (!v || typeof v !== 'object') return false;
    const i = v as Partial<Install>;
    if (!isPartId(i.partId)) return false;
    const pv = partVisual(i.partId);
    return pv?.slot === s && Number.isInteger(i.step) && i.step! >= 0 && i.step! < stepsOf(pv).length && typeof i.flip === 'boolean';
  });
}

export function loadDraft(storage: Pick<Storage, 'getItem'> | undefined): { draft: Draft | null; error: 'blocked' | 'corrupt' | null } {
  let raw: string | null;
  try {
    raw = storage ? storage.getItem(DRAFT_KEY) : null;
  } catch {
    return { draft: null, error: 'blocked' };
  }
  if (raw === null) return { draft: null, error: null };
  try {
    const d = JSON.parse(raw) as Partial<Draft>;
    if (d && d.schema === 1 && typeof d.scenarioId === 'string' && validDoc(d.doc)) return { draft: { schema: 1, scenarioId: d.scenarioId, doc: d.doc }, error: null };
  } catch {
    /* fall through */
  }
  return { draft: null, error: 'corrupt' };
}

export function saveDraft(storage: Pick<Storage, 'setItem'> | undefined, draft: Draft): boolean {
  try {
    if (!storage) return false;
    storage.setItem(DRAFT_KEY, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export interface DesignView {
  scenarioId: string;
  formFactor: FormFactor;
  parts: Record<PartSlot, string>;
}

/**
 * The hangar's start doc. MissionDesign wins, with two exceptions that never contradict it:
 * - the design is the scenario's untouched starting design and a draft exists for that scenario:
 *   the draft is restored and its IDs are pushed to the design (`apply`), so a reload keeps the build;
 * - the draft describes this same build: its empty sockets and orientations are kept.
 */
export function reconcileDraft(design: DesignView, isStartingDesign: boolean, draft: Draft | null): { doc: AssemblyDoc; apply: { formFactor: FormFactor; parts: Record<PartSlot, string> } | null } {
  const fresh = initialDoc(design.parts, design.formFactor);
  if (!draft || draft.scenarioId !== design.scenarioId) return { doc: fresh, apply: null };
  if (isStartingDesign) {
    const parts = { ...design.parts };
    for (const s of SLOTS) {
      const i = draft.doc.installed[s];
      if (i) parts[s] = i.partId;
    }
    const changed = draft.doc.formFactor !== design.formFactor || SLOTS.some((s) => parts[s] !== design.parts[s]);
    return { doc: draft.doc, apply: changed ? { formFactor: draft.doc.formFactor, parts } : null };
  }
  const matches = draft.doc.formFactor === design.formFactor && SLOTS.every((s) => !draft.doc.installed[s] || draft.doc.installed[s]!.partId === design.parts[s]);
  if (!matches || deployClashes(draft.doc).length) return { doc: fresh, apply: null };
  return { doc: draft.doc, apply: null };
}

export type ViewPreset = 'front' | 'top' | 'side' | 'orbit';

/** A part in the player's hand: from the rack, or lifted off its socket. */
export interface Held {
  partId: string;
  from: 'rack' | PartSlot;
  step: number;
  flip: boolean;
  /** How it was picked: drag follows the pointer; tap/keys park it over the craft. */
  via: 'drag' | 'tap' | 'key';
}

export interface HangarUi {
  /** The slot whose parts the rack shows. */
  activeSlot: PartSlot;
  /** Installed part selected for the inspector / close-up. */
  selected: PartSlot | null;
  /** Rack part shown in the inspector (not installed). */
  inspectPart: string | null;
  held: Held | null;
  view: ViewPreset;
  /** Bumped to re-run a camera move even when the preset is unchanged (Reset view). */
  viewSeq: number;
  exploded: boolean;
  hideShell: boolean;
  deployed: boolean;
  deploySeq: number;
}

const UI0: HangarUi = {
  activeSlot: 'camera',
  selected: null,
  inspectPart: null,
  held: null,
  view: 'front',
  viewSeq: 0,
  exploded: false,
  hideShell: false,
  deployed: false,
  deploySeq: 0,
};

export interface AssemblyState {
  doc: AssemblyDoc;
  scenarioId: string;
  past: AssemblyDoc[];
  future: AssemblyDoc[];
  canUndo: boolean;
  canRedo: boolean;
  lastAction: ActionKind | 'undo' | 'redo' | null;
  /** True once the hangar has set this store up from a design (false in the #classic flow). */
  active: boolean;
  /** The draft found in storage when the store was created. */
  draft: Draft | null;
  /** error.save, shown once per visit when storage is blocked or the saved draft was corrupt. */
  saveNotice: 'error.save' | null;
  ui: HangarUi;

  init: (doc: AssemblyDoc, scenarioId: string) => void;
  commit: (doc: AssemblyDoc, kind: ActionKind) => void;
  undo: () => AssemblyDoc | null;
  redo: () => AssemblyDoc | null;
  missingSlots: () => PartSlot[];
  dismissSaveNotice: () => void;
  setUi: (patch: Partial<HangarUi>) => void;
}

export function createAssemblyStore(storage: StorageLike | undefined) {
  const loaded = loadDraft(storage);
  let noticeShown = false;
  return create<AssemblyState>((set, get) => {
    const persist = (doc: AssemblyDoc, scenarioId: string): Partial<AssemblyState> => {
      if (saveDraft(storage, { schema: 1, scenarioId, doc }) || noticeShown) return {};
      noticeShown = true;
      return { saveNotice: 'error.save' };
    };
    const start: Partial<AssemblyState> = {};
    if (loaded.error) {
      noticeShown = true;
      start.saveNotice = 'error.save';
    }
    return {
      doc: { formFactor: '3U', installed: Object.fromEntries(SLOTS.map((s) => [s, null])) as AssemblyDoc['installed'] },
      scenarioId: '',
      past: [],
      future: [],
      canUndo: false,
      canRedo: false,
      lastAction: null,
      active: false,
      draft: loaded.draft,
      saveNotice: null,
      ui: UI0,
      ...start,

      init: (doc, scenarioId) => {
        set({ doc, scenarioId, past: [], future: [], canUndo: false, canRedo: false, lastAction: null, active: true, ...persist(doc, scenarioId) });
      },
      commit: (doc, kind) => {
        const { doc: cur, past, scenarioId } = get();
        if (same(doc, cur)) return;
        const nextPast = [...past, cur].slice(-HISTORY_CAP);
        set({ doc, past: nextPast, future: [], canUndo: true, canRedo: false, lastAction: kind, ...persist(doc, scenarioId) });
      },
      undo: () => {
        const { past, future, doc, scenarioId } = get();
        const prev = past[past.length - 1];
        if (!prev) return null;
        const nextPast = past.slice(0, -1);
        set({ doc: prev, past: nextPast, future: [doc, ...future], canUndo: nextPast.length > 0, canRedo: true, lastAction: 'undo', ...persist(prev, scenarioId) });
        return prev;
      },
      redo: () => {
        const { past, future, doc, scenarioId } = get();
        const next = future[0];
        if (!next) return null;
        const nextFuture = future.slice(1);
        set({ doc: next, past: [...past, doc], future: nextFuture, canUndo: true, canRedo: nextFuture.length > 0, lastAction: 'redo', ...persist(next, scenarioId) });
        return next;
      },
      missingSlots: () => {
        const { active, doc } = get();
        return active ? SLOTS.filter((s) => !doc.installed[s]) : [];
      },
      dismissSaveNotice: () => set({ saveNotice: null }),
      setUi: (patch) => set({ ui: { ...get().ui, ...patch } }),
    };
  });
}

const browserStorage = (): StorageLike | undefined => {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
};

export const useAssembly = createAssemblyStore(browserStorage());
