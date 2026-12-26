// Can this browser draw, and how well should it.
import { describe, expect, it } from 'vitest';
import { detectWebGL2 } from '../src/game/core/webgl';
import { createSettingsStore, qualityProfile, suggestLevel, suggestQuality, type DeviceHints } from '../src/game/state/settingsStore';

describe('detectWebGL2', () => {
  it('is true when a webgl2 context is created, and releases the probe context', () => {
    let released = 0;
    const ok = detectWebGL2(() => ({
      getContext: (id: string) =>
        id === 'webgl2' ? { getExtension: () => ({ loseContext: () => (released += 1) }) } : null,
    }));
    expect(ok).toBe(true);
    expect(released).toBe(1);
  });
  it('is false when getContext returns null or throws', () => {
    expect(detectWebGL2(() => ({ getContext: () => null }))).toBe(false);
    expect(
      detectWebGL2(() => ({
        getContext: () => {
          throw new Error('blocked');
        },
      })),
    ).toBe(false);
  });
});

describe('settings store and quality profile', () => {
  const desktop: DeviceHints = { coarse: false, minSide: 900, dpr: 2 };
  const phone: DeviceHints = { coarse: true, minSide: 390, dpr: 3 };

  it('clamps DPR to 2 on desktop and 1.5 on coarse/small screens; low renders at 1', () => {
    expect(qualityProfile('high', desktop)).toEqual({ antialias: true, dpr: [1, 2] });
    expect(qualityProfile('high', phone)).toEqual({ antialias: true, dpr: [1, 1.5] });
    expect(qualityProfile('medium', desktop)).toEqual({ antialias: true, dpr: [1, 1.5] });
    expect(qualityProfile('low', phone)).toEqual({ antialias: false, dpr: [1, 1] });
    expect(qualityProfile('high', { ...desktop, dpr: 1 }).dpr).toEqual([1, 1]);
  });

  it('knows the small chips of low-cost phones by name', () => {
    const on = (chip: string) => suggestLevel({ ...phone, chip });
    for (const c of ['ANGLE (ARM, Mali-G52 MC2, OpenGL ES 3.2)', 'Mali-G57 MC2', 'Adreno (TM) 610', 'Adreno (TM) 506', 'PowerVR Rogue GE8320']) expect(on(c), c).toBe('lite');
    for (const c of ['Mali-G68 MC4', 'Adreno (TM) 619', 'Adreno (TM) 642L']) expect(['lite', 'low'], c).toContain(on(c));
    for (const c of ['Apple GPU', 'Adreno (TM) 740', 'Mali-G715', '']) expect(on(c), c).toBe('medium');
    expect(suggestLevel({ ...desktop, chip: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 Laptop GPU Direct3D11)' })).toBe('high');
    expect(suggestLevel({ ...desktop, chip: 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics)' })).toBe('high');
  });
  it('steps down by itself, but never over the player\'s own choice', () => {
    const mem = new Map<string, string>();
    const store = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); } };
    const a = createSettingsStore(store, phone);
    expect(a.getState().stepDown(true)).toBe(true);
    expect(a.getState().level).toBe('low');
    expect(createSettingsStore(store, phone).getState().level).toBe('low'); // the next visit starts there
    a.getState().meet('Mali-G52 MC2');
    expect(a.getState().level).toBe('lite');
    expect(a.getState().stepDown(true)).toBe(false);
    a.getState().setQuality('high');
    a.getState().meet('Mali-G52 MC2');
    expect(a.getState().stepDown(true)).toBe(false);
    expect(createSettingsStore(store, phone).getState().level).toBe('high');
  });
  it('suggests medium on phones and high on desktop', () => {
    expect(suggestQuality(phone)).toBe('medium');
    expect(suggestQuality(desktop)).toBe('high');
  });

  it('survives blocked storage and keeps the choice in memory', () => {
    const throwing = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceeded');
      },
    };
    const s = createSettingsStore(throwing, phone);
    expect(s.getState().quality).toBe('medium');
    s.getState().setQuality('low');
    expect(s.getState().quality).toBe('low');
  });

  it('reads and writes a saved quality, ignoring junk values', () => {
    const mem = new Map<string, string>();
    const fake = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) };
    createSettingsStore(fake, desktop).getState().setQuality('low');
    expect(createSettingsStore(fake, desktop).getState().quality).toBe('low');
    mem.set('sp-quality', 'ultra');
    expect(createSettingsStore(fake, desktop).getState().quality).toBe('high');
  });
});
