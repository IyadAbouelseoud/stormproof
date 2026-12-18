// Assembly rules for the 3D hangar (rebuild Phase 2B). Pure functions over an AssemblyDoc. The rules
// and their status are listed in content/assembly/RULES.md; all are game-balanced visual-assembly rules,
// not flight-certified engineering, and none changes an engine value (brief §4.5, §6.3).
//   R1 socket compatibility: a socket accepts only the part families in its `accepts` list.
//   R2 occupancy: one part per slot; a filled socket must be emptied first.
//   R3 deployment clearance: a wing's or antenna's swept envelope must not overlap another
//      externally mounted part's stowed bounds. Internal bay parts sit inside the structure and are
//      bounded by the engine's volume check instead. Some orientation always clears (asserted in
//      tests), so the rule never makes a catalogue design unbuildable.
import type { FormFactor, PartSlot } from '@stormproof/engine';
import { CATALOG, SLOTS, partVisual, socketById, socketsFor, stepsOf, type Box, type Catalog } from './catalog';
import { overlaps, placeBox } from './geometry';
import type { AssemblyDoc, Install } from '../state/assemblyStore';

export type Rejection =
  | { ok: false; code: 'socket_wrong' }
  | { ok: false; code: 'socket_blocked'; occupant: string }
  | { ok: false; code: 'deploy_blocked'; deployer: string; blocker: string };
export type Verdict = { ok: true; slot: PartSlot } | Rejection;
export type OrientVerdict = { ok: true } | Rejection;

export interface Clash {
  deployer: string;
  deployerSlot: PartSlot;
  blocker: string;
  blockerSlot: PartSlot;
}

interface Placement {
  slot: PartSlot;
  partId: string;
  stowed: Box;
  sweep: Box | null;
  /** Mounted in an internal bay (inside the structure): never a deployment blocker. */
  internal: boolean;
}

function placements(doc: AssemblyDoc, cat: Catalog): Placement[] {
  const out: Placement[] = [];
  for (const slot of SLOTS) {
    const ins = doc.installed[slot];
    if (!ins) continue;
    const v = partVisual(ins.partId, cat);
    if (!v) continue;
    const deg = stepsOf(v)[ins.step] ?? 0;
    for (const s of socketsFor(doc.formFactor, slot, cat)) {
      out.push({
        slot,
        partId: ins.partId,
        stowed: placeBox(v.boundsM.stowed, s, deg, ins.flip),
        sweep: v.clearanceEnvelope ? placeBox(v.clearanceEnvelope, s, deg, ins.flip) : null,
        internal: s.face === 'internal',
      });
    }
  }
  return out;
}

/** Every deployment sweep that overlaps another installed part (one entry per deployer/blocker pair). */
export function deployClashes(doc: AssemblyDoc, cat: Catalog = CATALOG): Clash[] {
  const ps = placements(doc, cat);
  const out: Clash[] = [];
  const seen = new Set<string>();
  for (const d of ps) {
    if (!d.sweep) continue;
    for (const x of ps) {
      if (x.slot === d.slot || x.internal) continue;
      if (!overlaps(d.sweep, x.stowed)) continue;
      const key = `${d.slot}>${x.slot}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ deployer: d.partId, deployerSlot: d.slot, blocker: x.partId, blockerSlot: x.slot });
    }
  }
  return out;
}

const withInstall = (doc: AssemblyDoc, slot: PartSlot, ins: Install | null): AssemblyDoc => ({ ...doc, installed: { ...doc.installed, [slot]: ins } });

function clashFor(doc: AssemblyDoc, slot: PartSlot, cat: Catalog): Rejection | null {
  const c = deployClashes(doc, cat).find((x) => x.deployerSlot === slot || x.blockerSlot === slot);
  return c ? { ok: false, code: 'deploy_blocked', deployer: c.deployer, blocker: c.blocker } : null;
}

export interface InstallRequest {
  partId: string;
  socketId: string;
  /** Index into the part's orientation steps. */
  step: number;
  flip: boolean;
}

/** May this part go into this socket now? Rejections carry the reason the player is shown. */
export function validateInstall(doc: AssemblyDoc, req: InstallRequest, cat: Catalog = CATALOG): Verdict {
  const socket = socketById(doc.formFactor, req.socketId, cat);
  const v = partVisual(req.partId, cat);
  if (!socket || !v || !socket.accepts.includes(v.slot)) return { ok: false, code: 'socket_wrong' };
  const slot = socket.slot as PartSlot;
  const occupant = doc.installed[slot];
  if (occupant) return { ok: false, code: 'socket_blocked', occupant: occupant.partId };
  const flip = v.flip ? req.flip : false;
  const step = Math.min(Math.max(0, req.step), stepsOf(v).length - 1);
  const clash = clashFor(withInstall(doc, slot, { partId: req.partId, step, flip }), slot, cat);
  return clash ?? { ok: true, slot };
}

/** May the installed part in `slot` take this orientation? */
export function validateOrientation(doc: AssemblyDoc, slot: PartSlot, step: number, flip: boolean, cat: Catalog = CATALOG): OrientVerdict {
  const ins = doc.installed[slot];
  if (!ins) return { ok: true };
  return clashFor(withInstall(doc, slot, { ...ins, step, flip }), slot, cat) ?? { ok: true };
}

/** Orientation step indexes of the part in `slot` that clear every deployment. */
export function clearSteps(doc: AssemblyDoc, slot: PartSlot, cat: Catalog = CATALOG): number[] {
  const ins = doc.installed[slot];
  if (!ins) return [];
  return stepsOf(partVisual(ins.partId, cat))
    .map((_, i) => i)
    .filter((i) => validateOrientation(doc, slot, i, ins.flip, cat).ok);
}

/**
 * Finds orientations for the `free` slots (current step tried first) so the doc has no clash, keeping
 * every other slot as it is. Depth-first over at most 4 steps per slot; null when nothing clears.
 */
function solve(doc: AssemblyDoc, free: PartSlot[], cat: Catalog): AssemblyDoc | null {
  const base: AssemblyDoc = { ...doc, installed: { ...doc.installed } };
  for (const s of free) base.installed[s] = null;
  if (deployClashes(base, cat).length) return null;
  const order = free.filter((s) => doc.installed[s]);
  const go = (i: number, cur: AssemblyDoc): AssemblyDoc | null => {
    if (i === order.length) return cur;
    const slot = order[i]!;
    const ins = doc.installed[slot]!;
    const n = stepsOf(partVisual(ins.partId, cat)).length;
    for (let k = 0; k < n; k++) {
      const step = (ins.step + k) % n;
      const next = withInstall(cur, slot, { ...ins, step });
      if (deployClashes(next, cat).length) continue;
      const done = go(i + 1, next);
      if (done) return done;
    }
    return null;
  };
  return go(0, base);
}

const emptyInstalled = (): AssemblyDoc['installed'] => Object.fromEntries(SLOTS.map((s) => [s, null])) as AssemblyDoc['installed'];

/** A fully installed doc for a design (the hangar's start state), in the first clear orientation. */
export function initialDoc(parts: Record<PartSlot, string>, formFactor: FormFactor, cat: Catalog = CATALOG): AssemblyDoc {
  const doc: AssemblyDoc = { formFactor, installed: emptyInstalled() };
  for (const s of SLOTS) doc.installed[s] = { partId: parts[s], step: 0, flip: false };
  return solve(doc, [...SLOTS], cat) ?? doc;
}

export interface FramePlan {
  doc: AssemblyDoc;
  /** Slots whose part could not clear in the new frame and went back to the rack. */
  returned: PartSlot[];
  /** Slots turned to another step so their deployment clears. */
  rotated: PartSlot[];
}

/** Changing the frame keeps compatible installs, re-orients clashing ones, returns the rest. */
export function planFrameChange(doc: AssemblyDoc, formFactor: FormFactor, cat: Catalog = CATALOG): FramePlan {
  let next: AssemblyDoc = { formFactor, installed: { ...doc.installed } };
  const returned: PartSlot[] = [];
  // a part with no socket for its slot in the new frame goes back to the rack
  for (const s of SLOTS) {
    if (next.installed[s] && socketsFor(formFactor, s, cat).length === 0) {
      next.installed[s] = null;
      returned.push(s);
    }
  }
  for (let guard = 0; guard < SLOTS.length; guard++) {
    const clashes = deployClashes(next, cat);
    if (!clashes.length) break;
    const involved = [...new Set(clashes.flatMap((c) => [c.deployerSlot, c.blockerSlot]))];
    const solved = solve(next, involved, cat);
    if (solved) {
      next = solved;
      break;
    }
    // nothing clears: return the first deployer to the rack and try again
    const out = clashes[0]!.deployerSlot;
    next = withInstall(next, out, null);
    returned.push(out);
  }
  const rotated = SLOTS.filter((s) => next.installed[s] && doc.installed[s] && next.installed[s]!.step !== doc.installed[s]!.step);
  return { doc: next, returned, rotated };
}
