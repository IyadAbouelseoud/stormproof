// Player graphics settings for the 3D game (rebuild Phase 1). Tiny on purpose: quality only.
// No three.js import here, so the main chunk can read it without pulling the 3D code.
import { create } from 'zustand';

export type Quality = 'low' | 'medium' | 'high';
export const QUALITIES: readonly Quality[] = ['low', 'medium', 'high'];

const KEY = 'sp-quality';

export interface DeviceHints {
  /** `(pointer: coarse)` matches: phones and tablets. */
  coarse: boolean;
  /** Shorter viewport side in CSS px. */
  minSide: number;
  /** window.devicePixelRatio */
  dpr: number;
}

export function readDeviceHints(): DeviceHints {
  if (typeof window === 'undefined') return { coarse: false, minSide: 1080, dpr: 1 };
  return {
    coarse: Boolean(window.matchMedia?.('(pointer: coarse)').matches),
    minSide: Math.min(window.innerWidth, window.innerHeight),
    dpr: window.devicePixelRatio || 1,
  };
}

const isSmall = (h: DeviceHints): boolean => h.coarse || h.minSide < 600;

/** Suggested starting quality. The player can always change it (brief §3.5). */
export function suggestQuality(h: DeviceHints): Quality {
  return isSmall(h) ? 'medium' : 'high';
}

export interface QualityProfile {
  antialias: boolean;
  /** [min, max] device pixel ratio passed to the R3F Canvas. */
  dpr: [number, number];
}

/** DPR clamp: 1.5 on coarse-pointer/small screens, 2 on desktop; low quality renders at 1. */
export function qualityProfile(q: Quality, h: DeviceHints): QualityProfile {
  const cap = isSmall(h) ? 1.5 : 2;
  const max = q === 'low' ? 1 : q === 'medium' ? Math.min(1.5, cap) : cap;
  return { antialias: q !== 'low', dpr: [1, Math.min(max, Math.max(1, h.dpr))] };
}

function load(storage: Pick<Storage, 'getItem'> | undefined, fallback: Quality): Quality {
  try {
    const v = storage?.getItem(KEY);
    if (v === 'low' || v === 'medium' || v === 'high') return v;
  } catch {
    /* storage blocked (private mode, sandboxed iframe) */
  }
  return fallback;
}

function save(storage: Pick<Storage, 'setItem'> | undefined, q: Quality): void {
  try {
    storage?.setItem(KEY, q);
  } catch {
    /* storage blocked: the setting still applies for this visit */
  }
}

export interface SettingsState {
  quality: Quality;
  setQuality: (q: Quality) => void;
}

const storage = (): Storage | undefined => {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
};

/** Builds a store over any storage (tests pass a throwing or fake one). */
export function createSettingsStore(store: Pick<Storage, 'getItem' | 'setItem'> | undefined, hints: DeviceHints) {
  return create<SettingsState>((set) => ({
    quality: load(store, suggestQuality(hints)),
    setQuality: (quality) => {
      save(store, quality);
      set({ quality });
    },
  }));
}

export const useSettings = createSettingsStore(storage(), readDeviceHints());
