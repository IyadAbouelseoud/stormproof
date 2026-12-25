// Player graphics settings for the 3D game (rebuild Phase 1). Tiny on purpose: quality only.
// No three.js import here, so the main chunk can read it without pulling the 3D code.
import { create } from 'zustand';

export type Quality = 'low' | 'medium' | 'high';
export const QUALITIES: readonly Quality[] = ['low', 'medium', 'high'];
/** What the player chooses. Ultra is High for everything that asks for a quality, with a finer picture on top. */
export type Level = Quality | 'ultra';
export const LEVELS: readonly Level[] = ['low', 'medium', 'high', 'ultra'];
const qualityOf = (l: Level): Quality => (l === 'ultra' ? 'high' : l);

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
export function qualityProfile(q: Level, h: DeviceHints): QualityProfile {
  // Ultra draws more dots than the screen has, and lets them melt together.
  if (q === 'ultra') { const n = Math.min(isSmall(h) ? 2 : 2.5, Math.max(1, h.dpr) * 1.4); return { antialias: true, dpr: [n, n] }; }
  const cap = isSmall(h) ? 1.5 : 2;
  const max = q === 'low' ? 1 : q === 'medium' ? Math.min(1.5, cap) : cap;
  return { antialias: q !== 'low', dpr: [1, Math.min(max, Math.max(1, h.dpr))] };
}

/** Most dots the whole picture may have, in millions. A very large screen gets a softer picture, never a lost one. */
const MOST: Record<Level, number> = { low: 2.5, medium: 3.2, high: 5.2, ultra: 8.3 };

/** Dots per CSS pixel for a window of this size. */
export function dotsFor(q: Level, h: DeviceHints, width: number, height: number): number {
  const { dpr: [least, most] } = qualityProfile(q, h);
  return Math.min(q === 'ultra' ? most : Math.max(least, Math.min(most, h.dpr)), Math.sqrt((MOST[q] * 1e6) / Math.max(width * height, 1)));
}

function load(storage: Pick<Storage, 'getItem'> | undefined, fallback: Level): Level {
  try {
    const v = storage?.getItem(KEY);
    if (LEVELS.includes(v as Level)) return v as Level;
  } catch {
    /* storage blocked (private mode, sandboxed iframe) */
  }
  return fallback;
}

function save(storage: Pick<Storage, 'setItem'> | undefined, q: Level): void {
  try {
    storage?.setItem(KEY, q);
  } catch {
    /* storage blocked: the setting still applies for this visit */
  }
}

export interface SettingsState {
  quality: Quality;
  level: Level;
  setQuality: (q: Level) => void;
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
  const first = load(store, suggestQuality(hints));
  return create<SettingsState>((set) => ({
    quality: qualityOf(first),
    level: first,
    setQuality: (level) => {
      save(store, level);
      set({ quality: qualityOf(level), level });
    },
  }));
}

export const useSettings = createSettingsStore(storage(), readDeviceHints());
