// Hangar actions (rebuild Phase 2B). The one place where a completed assembly action becomes:
// 1) a validated AssemblyDoc change (assemblyStore, undoable), 2) the existing MissionDesign store
// actions (setPart / setFormFactor / setBuild, so the engine re-runs), 3) player feedback (toast,
// aria-live line, sound cue, install/remove animation cue). No three.js here: the scene reads the
// stores, and drag transforms stay in the scene's refs.
import { create } from 'zustand';
import type { FormFactor, PartSlot } from '@stormproof/engine';
import { useMission } from '../../store';
import { useHangarStatus } from '../state/hangarStatus';
import { defaultDesign, knockOnTrail, type TrailStep } from '../../engineAdapter';
import { playPartLatch, playPartLift, playPartReject } from '../../sound';
import { useAssembly, reconcileDraft, type ActionKind, type AssemblyDoc, type Held, type ViewPreset } from '../state/assemblyStore';
import { SLOTS, partVisual, socketsFor, stepsOf } from './catalog';
import { clearSteps, initialDoc, planFrameChange, validateInstall, validateOrientation, type Rejection } from './AssemblyValidator';

/** Message params resolved by the UI in the player's language: plain text, a part ID or a slot. */
export type Param = string | number | { part: string } | { slot: PartSlot } | { slots: PartSlot[] } | { parts: string[] } | { frame: FormFactor };

export interface Toast {
  id: number;
  tone: 'ok' | 'warn' | 'info';
  key: string;
  params?: Record<string, Param>;
  /** A second line (deploy clash detail). */
  detailKey?: string;
  detailParams?: Record<string, Param>;
  /** One-click recovery. */
  /** One-click recovery; `then` is the part the player was fitting, shown next with its Install button. */
  action?: { kind: 'remove'; slot: PartSlot; then?: string };
  /** Engine consequence of the change (gauge deltas), shown under the message. */
  consequence?: TrailStep[];
}

export interface Cue {
  seq: number;
  kind: 'install' | 'remove' | 'reject' | 'lift';
  slot: PartSlot | null;
  /** Frame-space point the part travels from when it seats (drop point); null = from above. */
  from: [number, number, number] | null;
}

interface FeedState {
  toast: Toast | null;
  /** aria-live text keys, same as the toast but also for quiet events. */
  cue: Cue;
  /** Rendered model node per slot (written by the scene once a model is on screen). */
  rendered: Partial<Record<PartSlot | 'frame', string>>;
}

export const useHangarFeed = create<FeedState>(() => ({ toast: null, cue: { seq: 0, kind: 'install', slot: null, from: null }, rendered: {} }));

let toastSeq = 0;
function toast(t: Omit<Toast, 'id'>): void {
  useHangarFeed.setState({ toast: { ...t, id: ++toastSeq } });
}
export function dismissToast(): void {
  useHangarFeed.setState({ toast: null });
}
function cue(kind: Cue['kind'], slot: PartSlot | null, from: Cue['from'] = null): void {
  const c = useHangarFeed.getState().cue;
  useHangarFeed.setState({ cue: { seq: c.seq + 1, kind, slot, from } });
}

const asm = () => useAssembly.getState();
const mission = () => useMission.getState();
const ui = () => asm().ui;
const setUi = (p: Parameters<ReturnType<typeof asm>['setUi']>[0]) => asm().setUi(p);

/** Push the doc's part IDs and frame into MissionDesign. Empty sockets keep the previous ID. */
function pushDesign(doc: AssemblyDoc): TrailStep[] {
  const m = mission();
  const before = m.result;
  const changes: Partial<Record<PartSlot, string>> = {};
  for (const s of SLOTS) {
    const i = doc.installed[s];
    if (i && i.partId !== m.design.parts[s]) changes[s] = i.partId;
  }
  const keys = Object.keys(changes) as PartSlot[];
  const ffChanged = doc.formFactor !== m.design.formFactor;
  if (keys.length === 1 && !ffChanged) m.setPart(keys[0]!, changes[keys[0]!]!);
  else if (keys.length === 0 && ffChanged) m.setFormFactor(doc.formFactor);
  else if (keys.length || ffChanged) m.setBuild(changes, doc.formFactor);
  const after = mission().result;
  return after === before ? [] : knockOnTrail(before, after);
}

function commit(doc: AssemblyDoc, kind: ActionKind): TrailStep[] {
  asm().commit(doc, kind);
  return pushDesign(doc);
}

const isStartingDesign = (): boolean => {
  const d = mission().design;
  const s = defaultDesign(d.scenarioId);
  return d.formFactor === s.formFactor && SLOTS.every((k) => d.parts[k] === s.parts[k]);
};

/** True when the store's doc no longer matches the design (a code was loaded, scenario changed). */
export function docOutOfSync(): boolean {
  const { doc, active, scenarioId } = asm();
  const d = mission().design;
  if (!active || scenarioId !== d.scenarioId || doc.formFactor !== d.formFactor) return true;
  if (SLOTS.some((s) => doc.installed[s] && doc.installed[s]!.partId !== d.parts[s])) return true;
  // the design changed while the hangar was closed (2D bay, mission code): an empty mount alone
  // cannot show that, so compare with the design the hangar last saw
  const { stamp } = useHangarStatus.getState();
  return !!stamp && stamp.scenarioId === d.scenarioId && SLOTS.some((s) => !doc.installed[s] && stamp.parts[s] !== d.parts[s]);
}

/** Set the hangar up from the design (and a matching draft). Called when the hangar mounts. */
export function startHangar(): void {
  if (!docOutOfSync()) return;
  const d = mission().design;
  const { draft, active } = asm();
  const r = reconcileDraft({ scenarioId: d.scenarioId, formFactor: d.formFactor, parts: d.parts }, isStartingDesign() && !active, active ? null : draft);
  asm().init(r.doc, d.scenarioId);
  if (r.apply) mission().setBuild(r.apply.parts, r.apply.formFactor);
  setUi({ held: null, selected: null, inspectPart: null, deployed: false });
}

function rejectToast(r: Rejection, partId: string): void {
  playPartReject();
  cue('reject', null);
  if (r.code === 'socket_wrong') toast({ tone: 'warn', key: 'hangar.socket_wrong' });
  else if (r.code === 'socket_blocked') {
    const slot = SLOTS.find((s) => asm().doc.installed[s]?.partId === r.occupant) ?? null;
    toast({ tone: 'warn', key: 'hangar.socket_blocked', action: slot ? { kind: 'remove', slot, then: partId } : undefined, params: { part: { part: r.occupant } } });
  } else {
    // "<deployer> would hit <blocker> when it deploys", whichever of the two was moved
    void partId;
    toast({ tone: 'warn', key: 'hangar.deploy_blocked', detailKey: 'hangar.deploy_clash', detailParams: { moving: { part: r.deployer }, part: { part: r.blocker } } });
  }
}

// ---- picking ------------------------------------------------------------------------------------

/** Take a part from the rack. Tap/keyboard park it over the craft; drag follows the pointer. */
export function pickFromRack(partId: string, via: Held['via']): void {
  const v = partVisual(partId);
  if (!v) return;
  playPartLift();
  cue('lift', null);
  setUi({ held: { partId, from: 'rack', step: 0, flip: false, via }, activeSlot: v.slot as PartSlot, inspectPart: partId, selected: null });
}

/** Lift an installed part off its socket (drag, or keyboard move). The doc does not change yet. */
export function liftInstalled(slot: PartSlot, via: Held['via']): void {
  const ins = asm().doc.installed[slot];
  if (!ins) return;
  playPartLift();
  cue('lift', slot);
  setUi({ held: { partId: ins.partId, from: slot, step: ins.step, flip: ins.flip, via }, activeSlot: slot, selected: slot, inspectPart: null });
}

/** Escape / drop outside: the part goes back where it came from. Nothing is ever lost. */
export function cancelHeld(): void {
  const h = ui().held;
  if (!h) return;
  setUi({ held: null });
  toast({ tone: 'info', key: h.from === 'rack' ? 'hangar.returned' : 'hangar.put_back', params: { part: { part: h.partId } } });
}

/** Release the held part over a socket (or null = over nothing, onRack = over the rack panel). */
export function dropHeld(socketId: string | null, opts: { onRack?: boolean; from?: [number, number, number] } = {}): boolean {
  const h = ui().held;
  if (!h) return false;
  if (h.from !== 'rack' && opts.onRack) {
    setUi({ held: null });
    removeSlot(h.from);
    return true;
  }
  if (!socketId) {
    cancelHeld();
    return false;
  }
  const doc = asm().doc;
  const base: AssemblyDoc = h.from === 'rack' ? doc : { ...doc, installed: { ...doc.installed, [h.from]: null } };
  const r = validateInstall(base, { partId: h.partId, socketId, step: h.step, flip: h.flip });
  if (!r.ok) {
    rejectToast(r, h.partId);
    // a refused part goes back where it came from (rack or its own mount); the build is unchanged
    setUi({ held: null });
    return false;
  }
  if (h.from !== 'rack' && h.from === r.slot) {
    setUi({ held: null });
    toast({ tone: 'info', key: 'hangar.put_back', params: { part: { part: h.partId } } });
    return true;
  }
  const v = partVisual(h.partId)!;
  const next: AssemblyDoc = { ...base, installed: { ...base.installed, [r.slot]: { partId: h.partId, step: Math.min(h.step, stepsOf(v).length - 1), flip: v.flip ? h.flip : false } } };
  setUi({ held: null, selected: r.slot, inspectPart: null, activeSlot: r.slot, deployed: false });
  const consequence = commit(next, 'install');
  playPartLatch();
  cue('install', r.slot, opts.from ?? null);
  toast({ tone: 'ok', key: 'hangar.installed_on', params: { part: { part: h.partId }, slot: { slot: r.slot } }, consequence });
  return true;
}

/** Inspector "Install part": the selected rack part goes to its slot's mount (tap alternative). */
export function installPart(partId: string): boolean {
  const v = partVisual(partId);
  if (!v) return false;
  const socket = socketsFor(asm().doc.formFactor, v.slot)[0];
  const h = ui().held;
  if (!h || h.partId !== partId) setUi({ held: { partId, from: 'rack', step: 0, flip: false, via: 'tap' } });
  return dropHeld(socket?.id ?? null);
}

// ---- installed-part actions --------------------------------------------------------------------

/** Empty a mount. `then`: the part to inspect next (the one the player wanted to fit), else the removed one. */
export function removeSlot(slot: PartSlot, then?: string): void {
  const doc = asm().doc;
  const ins = doc.installed[slot];
  if (!ins) return;
  if (ui().held?.from === slot) setUi({ held: null });
  commit({ ...doc, installed: { ...doc.installed, [slot]: null } }, 'remove');
  playPartLift();
  cue('remove', slot);
  setUi({ selected: null, inspectPart: then && then !== ins.partId ? then : ins.partId, activeSlot: slot, deployed: false });
  toast({ tone: 'info', key: 'hangar.removed', params: { part: { part: ins.partId }, slot: { slot } } });
}

/** The target of rotate/flip: the held part, else the selected installed part. */
function target(): { kind: 'held'; partId: string } | { kind: 'installed'; slot: PartSlot; partId: string } | null {
  const u = ui();
  if (u.held) return { kind: 'held', partId: u.held.partId };
  if (u.selected && asm().doc.installed[u.selected]) return { kind: 'installed', slot: u.selected, partId: asm().doc.installed[u.selected]!.partId };
  return null;
}

export type OrientAvailability = { rotate: boolean; flip: boolean; partId: string | null };
export function orientAvailability(): OrientAvailability {
  const tg = target();
  const v = tg ? partVisual(tg.partId) : undefined;
  return { rotate: !!v && stepsOf(v).length > 1, flip: !!v?.flip, partId: tg?.partId ?? null };
}

export function rotate(dir: 1 | -1): void {
  const tg = target();
  if (!tg) return;
  const v = partVisual(tg.partId)!;
  const steps = stepsOf(v);
  if (steps.length < 2) {
    toast({ tone: 'info', key: 'hangar.rotate_fixed' });
    return;
  }
  if (tg.kind === 'held') {
    const h = ui().held!;
    const step = (h.step + dir + steps.length) % steps.length;
    setUi({ held: { ...h, step } });
    toast({ tone: 'info', key: 'hangar.rotated', params: { part: { part: h.partId }, deg: steps[step]! } });
    return;
  }
  const doc = asm().doc;
  const ins = doc.installed[tg.slot]!;
  const step = (ins.step + dir + steps.length) % steps.length;
  const r = validateOrientation(doc, tg.slot, step, ins.flip);
  if (!r.ok) {
    rejectToast(r, ins.partId);
    return;
  }
  commit({ ...doc, installed: { ...doc.installed, [tg.slot]: { ...ins, step } } }, 'rotate');
  toast({ tone: 'info', key: 'hangar.rotated', params: { part: { part: ins.partId }, deg: steps[step]! } });
}

export function flip(): void {
  const tg = target();
  if (!tg) return;
  const v = partVisual(tg.partId)!;
  if (!v.flip) {
    toast({ tone: 'info', key: 'hangar.flip_fixed' });
    return;
  }
  if (tg.kind === 'held') {
    const h = ui().held!;
    setUi({ held: { ...h, flip: !h.flip } });
    toast({ tone: 'info', key: 'hangar.flipped', params: { part: { part: h.partId } } });
    return;
  }
  const doc = asm().doc;
  const ins = doc.installed[tg.slot]!;
  const r = validateOrientation(doc, tg.slot, ins.step, !ins.flip);
  if (!r.ok) {
    rejectToast(r, ins.partId);
    return;
  }
  commit({ ...doc, installed: { ...doc.installed, [tg.slot]: { ...ins, flip: !ins.flip } } }, 'flip');
  toast({ tone: 'info', key: 'hangar.flipped', params: { part: { part: ins.partId } } });
}

// ---- frame, history, reset ---------------------------------------------------------------------

export function setFrame(ff: FormFactor): void {
  const doc = asm().doc;
  if (doc.formFactor === ff) return;
  const plan = planFrameChange(doc, ff);
  setUi({ held: null, deployed: false });
  const consequence = commit(plan.doc, 'frame');
  if (plan.returned.length) {
    toast({ tone: 'warn', key: 'hangar.frame_returned', params: { frame: { frame: ff }, parts: { parts: plan.returned.map((s) => doc.installed[s]!.partId) } }, consequence });
  } else if (plan.rotated.length) {
    toast({ tone: 'info', key: 'hangar.frame_turned', params: { frame: { frame: ff }, parts: { parts: plan.rotated.map((s) => doc.installed[s]!.partId) } }, consequence });
  } else {
    toast({ tone: 'ok', key: 'hangar.frame_kept', params: { frame: { frame: ff } }, consequence });
  }
}

function afterHistory(doc: AssemblyDoc | null, key: 'hangar.undone' | 'hangar.redone', what: ActionKind | null): void {
  if (!doc) {
    toast({ tone: 'info', key: key === 'hangar.undone' ? 'hangar.nothing_undo' : 'hangar.nothing_redo' });
    return;
  }
  setUi({ held: null, deployed: false, selected: ui().selected && doc.installed[ui().selected!] ? ui().selected : null });
  const consequence = pushDesign(doc);
  cue('install', null);
  toast({ tone: 'info', key, params: { what: what ? `hangar.action.${what}` : '' }, consequence });
}

export function undo(): void {
  const prev = asm().past[asm().past.length - 1] ?? null;
  const kind = prev ? inferKind(prev, asm().doc) : null;
  afterHistory(asm().undo(), 'hangar.undone', kind);
}
export function redo(): void {
  const next = asm().future[0] ?? null;
  const kind = next ? inferKind(asm().doc, next) : null;
  afterHistory(asm().redo(), 'hangar.redone', kind);
}

/** Which kind of action turns doc a into doc b (for the undo/redo message). */
function inferKind(a: AssemblyDoc | null, b: AssemblyDoc): ActionKind | null {
  if (!a) return null;
  if (a.formFactor !== b.formFactor) return 'frame';
  const diff = SLOTS.filter((s) => JSON.stringify(a.installed[s]) !== JSON.stringify(b.installed[s]));
  if (diff.length > 1) return 'reset';
  const s = diff[0];
  if (!s) return null;
  const x = a.installed[s];
  const y = b.installed[s];
  if (!x || !y) return y ? 'install' : 'remove';
  if (x.partId !== y.partId) return 'install';
  return x.flip !== y.flip ? 'flip' : 'rotate';
}

/** Reset build (after the confirm dialog): every part back on the rack, same frame. */
export function resetBuild(): void {
  const doc = asm().doc;
  const empty: AssemblyDoc = { formFactor: doc.formFactor, installed: Object.fromEntries(SLOTS.map((s) => [s, null])) as AssemblyDoc['installed'] };
  setUi({ held: null, selected: null, inspectPart: null, deployed: false, exploded: false });
  commit(empty, 'reset');
  cue('remove', null);
  toast({ tone: 'info', key: 'hangar.reset_done' });
}

// ---- selection and view ------------------------------------------------------------------------

export function selectSlot(slot: PartSlot): void {
  setUi({ activeSlot: slot, inspectPart: null, selected: asm().doc.installed[slot] ? slot : null });
}
export function selectInstalled(slot: PartSlot | null): void {
  if (slot && !asm().doc.installed[slot]) return;
  setUi({ selected: slot, inspectPart: null, ...(slot ? { activeSlot: slot } : {}) });
}
export function inspectRackPart(partId: string | null): void {
  setUi({ inspectPart: partId, selected: null });
}
export function clearSelection(): void {
  setUi({ selected: null, inspectPart: null });
}
export function setView(view: ViewPreset): void {
  setUi({ view, selected: null, viewSeq: ui().viewSeq + 1 });
}
export function resetView(): void {
  setUi({ view: 'orbit', selected: null, viewSeq: ui().viewSeq + 1 });
}
export function toggleExploded(): void {
  setUi({ exploded: !ui().exploded, deployed: false });
}
export function toggleShell(): void {
  setUi({ hideShell: !ui().hideShell });
}
export function hasDeployables(): boolean {
  const doc = asm().doc;
  return SLOTS.some((s) => {
    const i = doc.installed[s];
    return !!i && !!partVisual(i.partId)?.deployClip;
  });
}
/** Deploy test: wings and antenna swing out; again = stow. Clearance is guaranteed by R3. */
export function toggleDeploy(): void {
  if (!hasDeployables()) {
    toast({ tone: 'info', key: 'hangar.deploy_none' });
    return;
  }
  const deployed = !ui().deployed;
  setUi({ deployed, deploySeq: ui().deploySeq + 1, exploded: false });
  toast({ tone: deployed ? 'ok' : 'info', key: deployed ? 'hangar.deployed_ok' : 'hangar.stowed' });
}

/** Clear orientation steps of an installed part (inspector hint). */
export const clearStepsOf = (slot: PartSlot): number[] => clearSteps(asm().doc, slot);

/** For tests: a fully installed doc for the current design. */
export const freshDoc = (): AssemblyDoc => {
  const d = mission().design;
  return initialDoc(d.parts, d.formFactor);
};
