// The bench as the player left it: one reducer (corner.ts) in one store, kept while we walk from room to room and across a
// reload. The design in useMission is what the engine flies: every change on the bench is written there at once.
import { create } from 'zustand';
import type { PartSlot } from '../../core/contracts';
import { crew, samePlayer, stationOf, useCrew } from '../../core/crew';
import { useGame } from '../../core/mission';
import { partsFor } from '../../../engineAdapter';
import { useMission } from '../../../store';
import { initialDoc } from '../../assembly/AssemblyValidator';
import { loadDraft, saveDraft, type AssemblyDoc, type StorageLike } from '../../state/assemblyStore';
import { controlOf, corner, emptyDoc, missing, ORDER, start, type Act, type Corner } from './corner';
import { consequence, troubles, type Said } from './numbers';

/** Our own place beside the old hangar's draft, so neither overwrites the other. Scenes opened by a link keep nothing. */
const KEY = 'sp-v2-bench';
const box: StorageLike | undefined = (() => {
  try {
    if (typeof localStorage === 'undefined' || /[#&]scene=/.test(location.hash)) return undefined;
    return { getItem: () => localStorage.getItem(KEY), setItem: (_k: string, v: string) => localStorage.setItem(KEY, v) };
  } catch { return undefined; }
})();

interface Bench {
  s: Corner;
  key: string;
  /** What the last part did, from the engine's checks. */
  said: Said | null;
  /** The last build in which a mount now empty was filled: a swap is judged against it. */
  was: Partial<Record<PartSlot, AssemblyDoc>>;
  /** Part the player is looking at (a finger or the keyboard on its key). */
  look: string | null;
}
export const useCorner = create<Bench>(() => ({ s: start(emptyDoc('3U')), key: '', said: null, was: {}, look: null }));

const designParts = (doc: AssemblyDoc): Partial<Record<PartSlot, string>> => Object.fromEntries(ORDER.flatMap((s) => (doc.installed[s] ? [[s, doc.installed[s]!.partId]] : [])));
/** What is on the bench is what the engine has. An empty mount leaves the design's last id (rule G1) and blocks the power-on test. */
export const inStep = (doc: AssemblyDoc): boolean => {
  const d = useMission.getState().design;
  return doc.formFactor === d.formFactor && ORDER.every((s) => !doc.installed[s] || doc.installed[s]!.partId === d.parts[s]);
};
function write(doc: AssemblyDoc): void {
  const m = useMission.getState();
  if (!inStep(doc)) m.setBuild(designParts(doc), doc.formFactor);
  saveDraft(box, { schema: 1, scenarioId: m.design.scenarioId, doc });
}

export function act(a: Act): void {
  const b = useCorner.getState();
  const s = corner(b.s, a);
  if (s === b.s) return;
  const next: Partial<Bench> = { s };
  if (s.doc !== b.s.doc) {
    write(s.doc);
    const was = { ...b.was };
    for (const x of ORDER) if (b.s.doc.installed[x] && !s.doc.installed[x]) was[x] = b.s.doc;
    if (a.do === 'seated') {
      const slot = s.note.slot!;
      next.said = consequence(was[slot] ?? b.s.doc, s.doc, slot, useMission.getState().design);
      delete was[slot];
    } else next.said = null;
    next.was = was;
  } else if (a.do === 'pick') next.said = null;
  useCorner.setState(next);
  // Every part is in: the device lies on the table, everybody watches the test, and the Lead signs.
  if (a.do === 'home' && !missing(s.doc).length) crew.toTable();
}

// ---- whose hand ------------------------------------------------------------------------------
export const mayUse = (control: string): boolean => {
  if (!useMission.getState().teamMode) return true;
  const h = useCrew.getState().holder;
  return h === 'table' || samePlayer(h, stationOf(control));
};
export const askFor = (control: string): void => { void crew.handTo(stationOf(control), { key: 'handover.control', params: {}, en: '' }); };
/** The player's own acts go through here: in a crew, a control that is somebody else's asks for that person instead. */
export function hand(a: Act): boolean {
  const c = controlOf(useCorner.getState().s, a);
  if (c && !mayUse(c)) { askFor(c); return false; }
  act(a);
  return true;
}
/** The switch: names what to change first when the engine says this design cannot fly. */
export function pressPower(): void {
  const { s } = useCorner.getState();
  const stop = missing(s.doc).length ? undefined : troubles(s.doc, useMission.getState().design, partsFor).find((t) => t.stops);
  hand({ do: 'power', refuse: stop?.slot ?? null });
}

// ---- a build begins --------------------------------------------------------------------------
/** A mission has been pinned on the board but not begun: whatever lay on the bench belongs to an earlier one. */
const wipe = (g: { picked: boolean; accepted: boolean }): void => {
  if (!g.picked || g.accepted || useCorner.getState().key === 'new') return;
  useCorner.setState({ key: 'new' });
};
useGame.subscribe(wipe);
wipe(useGame.getState());

/**
 * First flight of a mission: the frame stands empty. After a flight, or with a design that came as a code, the satellite is
 * whole. A bench that still agrees with the design is left as it was, empty mounts and all.
 */
export function dressBench(built: boolean): void {
  const g = useGame.getState();
  const d = useMission.getState().design;
  if (!g.picked) return;
  const c = useCorner.getState();
  const key = `${d.scenarioId}|${g.past.length}`;
  if (c.key === key && inStep(c.s.doc)) return;
  // With nothing saved, loadDraft answers with a whole example: that is not this player's bench.
  const draft = c.key === '' && box?.getItem(KEY) ? loadDraft(box).draft : null;
  const kept = c.key !== 'new' && c.key !== '' ? c.s.doc : draft?.scenarioId === d.scenarioId ? draft.doc : null;
  const whole = built || (g.fixedSeed && !g.challengeId);
  // A flown satellite comes back complete, even if the kept bench had gaps.
  const back = c.key !== '' && c.key !== 'new' && c.key !== key;
  const doc = kept && inStep(kept) && !(back && missing(kept).length) ? kept : whole ? initialDoc(d.parts, d.formFactor) : emptyDoc(d.formFactor);
  useCorner.setState({ s: corner(c.s, { do: 'reset', doc }), key, said: null, was: {}, look: null });
  write(doc);
}
