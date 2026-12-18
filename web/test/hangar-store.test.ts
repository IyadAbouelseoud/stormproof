// Rebuild Phase 2B: assembly presentation store. Undo/redo of completed actions only, guarded draft
// persistence (blocked or corrupt storage starts clean and reports error.save once), and the
// reconcile rule that keeps MissionDesign the single source of truth for part IDs.
import { describe, expect, it } from 'vitest';
import type { PartSlot } from '@stormproof/engine';
import {
  DRAFT_KEY,
  createAssemblyStore,
  loadDraft,
  reconcileDraft,
  saveDraft,
  type AssemblyDoc,
} from '../src/game/state/assemblyStore';
import { initialDoc } from '../src/game/assembly/AssemblyValidator';

const parts: Record<PartSlot, string> = {
  camera: 'camera-standard',
  panels: 'panels-medium',
  battery: 'battery-medium',
  radio: 'radio-standard',
  computer: 'computer-standard',
  pointing: 'pointing-standard',
  fuel: 'fuel-small',
};

class MemStorage {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.has(k) ? this.data.get(k)! : null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
}
const blocked = {
  getItem: () => {
    throw new Error('SecurityError');
  },
  setItem: () => {
    throw new Error('QuotaExceededError');
  },
};

const withCamera = (d: AssemblyDoc, id: string | null): AssemblyDoc => ({
  ...d,
  installed: { ...d.installed, camera: id ? { partId: id, step: 0, flip: false } : null },
});

describe('undo / redo of completed actions', () => {
  it('commit pushes history; undo and redo walk it exactly', () => {
    const s = createAssemblyStore(new MemStorage());
    const d0 = initialDoc(parts, '3U');
    s.getState().init(d0, 'angola');
    const d1 = withCamera(d0, null);
    const d2 = withCamera(d1, 'camera-sharp');
    s.getState().commit(d1, 'remove');
    s.getState().commit(d2, 'install');
    expect(s.getState().doc).toEqual(d2);
    expect(s.getState().undo()).toEqual(d1);
    expect(s.getState().undo()).toEqual(d0);
    expect(s.getState().undo()).toBeNull(); // nothing left: no-op
    expect(s.getState().doc).toEqual(d0);
    expect(s.getState().redo()).toEqual(d1);
    expect(s.getState().canRedo).toBe(true);
    expect(s.getState().canUndo).toBe(true);
  });

  it('a new action after undo clears the redo stack', () => {
    const s = createAssemblyStore(new MemStorage());
    const d0 = initialDoc(parts, '3U');
    s.getState().init(d0, 'angola');
    s.getState().commit(withCamera(d0, null), 'remove');
    s.getState().undo();
    s.getState().commit({ ...d0, formFactor: '6U' }, 'frame');
    expect(s.getState().canRedo).toBe(false);
    expect(s.getState().redo()).toBeNull();
  });

  it('init (a sync from the design) is not an undoable action and clears history', () => {
    const s = createAssemblyStore(new MemStorage());
    const d0 = initialDoc(parts, '3U');
    s.getState().init(d0, 'angola');
    s.getState().commit(withCamera(d0, null), 'remove');
    s.getState().init(d0, 'angola');
    expect(s.getState().canUndo).toBe(false);
  });

  it('a commit equal to the current doc records nothing', () => {
    const s = createAssemblyStore(new MemStorage());
    const d0 = initialDoc(parts, '3U');
    s.getState().init(d0, 'angola');
    s.getState().commit(structuredClone(d0), 'rotate');
    expect(s.getState().canUndo).toBe(false);
  });

  it('missingSlots lists empty sockets (launch blocked)', () => {
    const s = createAssemblyStore(new MemStorage());
    const d0 = initialDoc(parts, '3U');
    s.getState().init(d0, 'angola');
    expect(s.getState().missingSlots()).toEqual([]);
    s.getState().commit(withCamera(d0, null), 'remove');
    expect(s.getState().missingSlots()).toEqual(['camera']);
  });
});

describe('draft persistence (guarded localStorage)', () => {
  it('round-trips a draft', () => {
    const st = new MemStorage();
    const doc = withCamera(initialDoc(parts, '6U'), null);
    expect(saveDraft(st, { schema: 1, scenarioId: 'angola', doc })).toBe(true);
    expect(loadDraft(st)).toEqual({ draft: { schema: 1, scenarioId: 'angola', doc }, error: null });
  });

  it('blocked storage: no draft, error reported, never throws', () => {
    expect(loadDraft(blocked)).toEqual({ draft: null, error: 'blocked' });
    expect(saveDraft(blocked, { schema: 1, scenarioId: 'angola', doc: initialDoc(parts, '3U') })).toBe(false);
  });

  it('corrupt or foreign data: start clean with error corrupt', () => {
    const st = new MemStorage();
    st.setItem(DRAFT_KEY, '{not json');
    expect(loadDraft(st)).toEqual({ draft: null, error: 'corrupt' });
    st.setItem(DRAFT_KEY, JSON.stringify({ schema: 99, doc: {} }));
    expect(loadDraft(st).draft).toBeNull();
    st.setItem(DRAFT_KEY, JSON.stringify({ schema: 1, scenarioId: 'angola', doc: { formFactor: '9U', installed: {} } }));
    expect(loadDraft(st)).toEqual({ draft: null, error: 'corrupt' });
    st.setItem(DRAFT_KEY, JSON.stringify({ schema: 1, scenarioId: 'angola', doc: { formFactor: '3U', installed: { camera: { partId: 'camera-banana', step: 0, flip: false } } } }));
    expect(loadDraft(st)).toEqual({ draft: null, error: 'corrupt' });
  });

  it('no saved draft is not an error', () => {
    expect(loadDraft(new MemStorage())).toEqual({ draft: null, error: null });
  });

  it('the store shows error.save once, however many saves fail', () => {
    const s = createAssemblyStore(blocked);
    const d0 = initialDoc(parts, '3U');
    s.getState().init(d0, 'angola');
    s.getState().commit(withCamera(d0, null), 'remove');
    s.getState().commit(d0, 'install');
    expect(s.getState().saveNotice).toBe('error.save');
    s.getState().dismissSaveNotice();
    s.getState().commit(withCamera(d0, null), 'remove');
    expect(s.getState().saveNotice).toBeNull();
  });

  it('a corrupt draft on start reports error.save once and starts clean', () => {
    const st = new MemStorage();
    st.setItem(DRAFT_KEY, 'garbage');
    const s = createAssemblyStore(st);
    expect(s.getState().saveNotice).toBe('error.save');
    expect(s.getState().draft).toBeNull();
  });
});

describe('reconcile: MissionDesign owns the part IDs', () => {
  const design = { scenarioId: 'angola', formFactor: '3U' as const, parts };

  it('no draft: the doc mirrors the design, fully installed', () => {
    const r = reconcileDraft(design, true, null);
    expect(r.apply).toBeNull();
    expect(Object.values(r.doc.installed).map((i) => i?.partId)).toEqual(Object.values(parts));
    expect(r.doc.formFactor).toBe('3U');
  });

  it('untouched starting design + draft for the same scenario: the draft is restored and pushed to the design', () => {
    const draftDoc = withCamera(initialDoc({ ...parts, radio: 'radio-fast' }, '6U'), null);
    const r = reconcileDraft(design, true, { schema: 1, scenarioId: 'angola', doc: draftDoc });
    expect(r.doc).toEqual(draftDoc);
    expect(r.apply).toEqual({ formFactor: '6U', parts: { ...parts, radio: 'radio-fast' } });
  });

  it('a design loaded from a code (not the starting design) wins over the draft', () => {
    const draftDoc = initialDoc({ ...parts, radio: 'radio-fast' }, '6U');
    const r = reconcileDraft(design, false, { schema: 1, scenarioId: 'angola', doc: draftDoc });
    expect(r.apply).toBeNull();
    expect(r.doc.installed.radio?.partId).toBe('radio-standard');
    expect(r.doc.formFactor).toBe('3U');
  });

  it('a draft for another scenario is ignored', () => {
    const r = reconcileDraft(design, true, { schema: 1, scenarioId: 'jeddah', doc: initialDoc({ ...parts, camera: 'camera-sharp' }, '1U') });
    expect(r.apply).toBeNull();
    expect(r.doc.installed.camera?.partId).toBe('camera-standard');
  });

  it('keeps the draft orientation and empty sockets where they still match the design', () => {
    const base = initialDoc(parts, '3U');
    const draftDoc: AssemblyDoc = { ...base, installed: { ...base.installed, camera: null, fuel: { partId: 'fuel-small', step: 2, flip: false } } };
    const r = reconcileDraft(design, false, { schema: 1, scenarioId: 'angola', doc: draftDoc });
    expect(r.doc.installed.camera).toBeNull();
    expect(r.doc.installed.fuel).toEqual({ partId: 'fuel-small', step: 2, flip: false });
  });
});
