// Player graphics settings for the 3D game (rebuild Phase 1). Tiny on purpose: quality only.
// No three.js import here, so the main chunk can read it without pulling the 3D code.
import { create } from 'zustand';

export type Quality = 'low' | 'medium' | 'high';
export const QUALITIES: readonly Quality[] = ['low', 'medium', 'high'];
/** What the player chooses. Ultra is High for everything that asks for a quality, with a finer picture on top;
 *  lite is Low with plain light, for phones whose graphics chip is small (look/lite.ts). */
export type Level = Quality | 'ultra' | 'lite';
export const LEVELS: readonly Level[] = ['lite', 'low', 'medium', 'high', 'ultra'];
const qualityOf = (l: Level): Quality => (l === 'ultra' ? 'high' : l === 'lite' ? 'low' : l);

const KEY = 'sp-quality';
/** Where the game itself has stepped down to on this device. The player's own choice always goes before it. */
const AUTO = 'sp-quality-auto';

export interface DeviceHints {
  /** `(pointer: coarse)` matches: phones and tablets. */
  coarse: boolean;
  /** Shorter viewport side in CSS px. */
  minSide: number;
  /** window.devicePixelRatio */
  dpr: number;
  /** What the browser calls the graphics chip. Asking wakes the chip, which can take a second: see `meet`. */
  chip?: string;
}

export function readDeviceHints(): DeviceHints {
  if (typeof window === 'undefined') return { coarse: false, minSide: 1080, dpr: 1 };
  return {
    coarse: Boolean(window.matchMedia?.('(pointer: coarse)').matches),
    minSide: Math.min(window.innerWidth, window.innerHeight),
    dpr: window.devicePixelRatio || 1,
  };
}

/** The small chips of low-cost phones, and drawing without a chip at all. */
const SMALL_CHIP = /Mali-(?:4\d\d|T\d+|G3\d\b|G5[127]\b)|Adreno\D{0,6}(?:[345]\d\d|6[01]\d)(?!\d)|PowerVR|VideoCore|SwiftShader|llvmpipe|Basic Render/i;
/** The middle: they manage plain Low. */
const MIDDLE_CHIP = /Mali-(?:G68|G7[126]|G61\d)\b|Adreno\D{0,6}(?:6[234]\d|7[012]\d)(?!\d)/i;

const isSmall = (h: DeviceHints): boolean => h.coarse || h.minSide < 600;

/** Suggested starting quality. The player can always change it (brief §3.5). */
export function suggestQuality(h: DeviceHints): Quality {
  return isSmall(h) ? 'medium' : 'high';
}
/** The same with the chip in mind: a phone that cannot carry Medium never starts there. */
export function suggestLevel(h: DeviceHints): Level {
  const chip = h.chip ?? '';
  return SMALL_CHIP.test(chip) ? 'lite' : MIDDLE_CHIP.test(chip) ? 'low' : suggestQuality(h);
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
  if (q === 'lite') return { antialias: false, dpr: [0.5, Math.min(1.25, Math.max(1, h.dpr))] };
  const cap = isSmall(h) ? 1.5 : 2;
  const max = q === 'low' ? 1 : q === 'medium' ? Math.min(1.5, cap) : cap;
  return { antialias: q !== 'low', dpr: [1, Math.min(max, Math.max(1, h.dpr))] };
}

/** Most dots the whole picture may have, in millions. A very large screen gets a softer picture, never a lost one. */
const MOST: Record<Level, number> = { lite: 0.32, low: 2.5, medium: 3.2, high: 5.2, ultra: 8.3 };

/** Dots per CSS pixel for a window of this size. */
export function dotsFor(q: Level, h: DeviceHints, width: number, height: number): number {
  const { dpr: [least, most] } = qualityProfile(q, h);
  return Math.min(q === 'ultra' ? most : Math.max(least, Math.min(most, h.dpr)), Math.sqrt((MOST[q] * 1e6) / Math.max(width * height, 1)));
}

function load(storage: Pick<Storage, 'getItem'> | undefined, key: string): Level | null {
  try {
    const v = storage?.getItem(key);
    if (LEVELS.includes(v as Level)) return v as Level;
  } catch {
    /* storage blocked (private mode, sandboxed iframe) */
  }
  return null;
}

function save(storage: Pick<Storage, 'setItem'> | undefined, key: string, q: Level): void {
  try {
    storage?.setItem(key, q);
  } catch {
    /* storage blocked: the setting still applies for this visit */
  }
}

export interface SettingsState {
  quality: Quality;
  level: Level;
  /** The player has chosen: the game leaves the level alone. */
  chosen: boolean;
  setQuality: (q: Level) => void;
  /** The graphics chip's name has become known: a phone that cannot carry the suggested level gets a lower one. */
  meet: (chip: string) => void;
  /** One level down, because this device cannot keep up; `keep` remembers it for the next visit (phones: a computer may
   *  only have been busy). False when the player has chosen or there is none below. */
  stepDown: (keep?: boolean) => boolean;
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
  const own = load(store, KEY);
  const start = suggestLevel(hints);
  const auto = load(store, AUTO);
  const first = own ?? (auto && LEVELS.indexOf(auto) < LEVELS.indexOf(start) ? auto : start);
  return create<SettingsState>((set, get) => ({
    quality: qualityOf(first),
    level: first,
    chosen: own !== null,
    setQuality: (level) => {
      save(store, KEY, level);
      set({ quality: qualityOf(level), level, chosen: true });
    },
    meet: (chip) => {
      const level = suggestLevel({ ...hints, chip });
      if (!get().chosen && LEVELS.indexOf(level) < LEVELS.indexOf(get().level)) set({ quality: qualityOf(level), level });
    },
    stepDown: (keep = false) => {
      const at = LEVELS.indexOf(get().level);
      if (get().chosen || at <= 0) return false;
      const level = LEVELS[at - 1]!;
      if (keep) save(store, AUTO, level);
      set({ quality: qualityOf(level), level });
      return true;
    },
  }));
}

export const useSettings = createSettingsStore(storage(), readDeviceHints());
