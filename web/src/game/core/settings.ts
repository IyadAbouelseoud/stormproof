// Player settings that belong to the device, not to a mission. One guarded localStorage entry.
// Quality lives in state/settingsStore (the look reads it there); language and Cadet/Engineer are
// mirrored into i18n for the engine's own words.
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { useI18nStore, type Language } from '../../i18n';
import { useSettings, type Level } from '../state/settingsStore';
import type { Bus, Presentation } from './contracts';

export { useSettings as useQualitySettings, QUALITIES, LEVELS, type Level, type Quality } from '../state/settingsStore';

export type VolumeId = 'master' | Bus;
export const VOLUMES: readonly VolumeId[] = ['master', 'music', 'world', 'effects', 'voice', 'interface'];
export const TEXT_SCALES = [1, 1.15, 1.3, 1.6, 2] as const;

export interface GameSettings {
  language: Language;
  presentation: Presentation;
  /** 'system' follows the operating system's reduced-motion switch. */
  motion: 'system' | 'reduced' | 'full';
  shake: boolean;
  flashes: boolean;
  /** Timed moments wait for the player. Same results either way. */
  takeYourTime: boolean;
  textScale: number;
  muted: boolean;
  volumes: Record<VolumeId, number>;
  subtitles: boolean;
  /** Keys of one letter, digit or sign (P, 1 2 3, + and -). Off for speech input. */
  shortcuts: boolean;
  /** The first-run questions have been answered. */
  setupDone: boolean;
  /** Prompts that have been followed once: from then on they wait for a pause before they speak. */
  taught: string[];
}

export const DEFAULTS: GameSettings = {
  language: 'en',
  presentation: 'cadet',
  motion: 'system',
  shake: true,
  flashes: true,
  takeYourTime: false,
  textScale: 1,
  muted: false,
  volumes: { master: 0.8, music: 0.7, world: 0.8, effects: 0.9, voice: 1, interface: 0.6 },
  subtitles: true,
  shortcuts: true,
  setupDone: false,
  taught: [],
};

const KEY = 'sp-v2-settings';
export type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
export function safeStorage(): Store | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

/** Reads what it can and falls back field by field, so one bad value never resets the rest. */
export function parseSettings(raw: string | null, base: GameSettings = DEFAULTS): GameSettings {
  let o: Record<string, unknown> = {};
  try {
    const v: unknown = raw ? JSON.parse(raw) : null;
    if (v && typeof v === 'object') o = v as Record<string, unknown>;
  } catch {
    /* broken entry: defaults */
  }
  const bool = (k: keyof GameSettings): boolean => (typeof o[k] === 'boolean' ? (o[k] as boolean) : (base[k] as boolean));
  const vol = (o.volumes ?? {}) as Record<string, unknown>;
  const volumes = { ...base.volumes };
  for (const id of VOLUMES) if (typeof vol[id] === 'number' && Number.isFinite(vol[id])) volumes[id] = Math.min(1, Math.max(0, vol[id] as number));
  return {
    language: o.language === 'ar' || o.language === 'en' ? o.language : base.language,
    presentation: o.presentation === 'engineer' || o.presentation === 'cadet' ? o.presentation : base.presentation,
    motion: o.motion === 'reduced' || o.motion === 'full' || o.motion === 'system' ? o.motion : base.motion,
    shake: bool('shake'),
    flashes: bool('flashes'),
    takeYourTime: bool('takeYourTime'),
    textScale: TEXT_SCALES.includes(o.textScale as 1) ? (o.textScale as number) : base.textScale,
    muted: bool('muted'),
    volumes,
    subtitles: bool('subtitles'),
    shortcuts: bool('shortcuts'),
    setupDone: bool('setupDone'),
    taught: Array.isArray(o.taught) ? o.taught.filter((x): x is string => typeof x === 'string').slice(0, 60) : base.taught,
  };
}

function firstLanguage(): Language {
  return typeof navigator !== 'undefined' && /^ar\b/i.test(navigator.language ?? '') ? 'ar' : 'en';
}

/** Values given in the link (#scene=...&lang=ar) apply to this visit and are not saved. */
let visitOnly = false;

export const useGameSettings = create<GameSettings & { set: (p: Partial<GameSettings>) => void }>((set, get) => {
  let raw: string | null = null;
  try {
    raw = safeStorage()?.getItem(KEY) ?? null;
  } catch {
    /* storage blocked */
  }
  return {
    ...parseSettings(raw, { ...DEFAULTS, language: firstLanguage() }),
    set: (p) => {
      set(p);
      mirror();
      if (visitOnly) return;
      const { set: _set, ...data } = get();
      try {
        safeStorage()?.setItem(KEY, JSON.stringify(data));
      } catch {
        /* storage blocked: the setting still applies for this visit */
      }
    },
  };
});

function mirror(): void {
  const s = useGameSettings.getState();
  if (useI18nStore.getState().lang !== s.language) useI18nStore.getState().setLanguage(s.language);
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.setProperty('--text-scale', String(s.textScale));
  root.dataset.motion = reducedMotion() ? 'reduced' : 'full';
}

export function startSettings(visit?: Partial<GameSettings> & { quality?: Level }): void {
  if (visit) {
    visitOnly = true;
    const { quality, ...rest } = visit;
    useGameSettings.setState(rest);
    if (quality) useSettings.setState({ quality: quality === 'ultra' ? 'high' : quality === 'lite' ? 'low' : quality, level: quality, chosen: true });
  }
  mirror();
  if (typeof window !== 'undefined') window.matchMedia?.('(prefers-reduced-motion: reduce)').addEventListener?.('change', mirror);
}

/** Asked several times a frame, so the question is put to the browser once and its live answer read. */
let calm: MediaQueryList | undefined;
const systemReduced = (): boolean => typeof window !== 'undefined' && Boolean((calm ??= window.matchMedia?.('(prefers-reduced-motion: reduce)'))?.matches);
export function reducedMotion(): boolean {
  const m = useGameSettings.getState().motion;
  return m === 'reduced' || (m === 'system' && systemReduced());
}
export function useReducedMotion(): boolean {
  const m = useGameSettings((s) => s.motion);
  const [sys, setSys] = useState(systemReduced);
  useEffect(() => {
    const q = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const on = (): void => setSys(q.matches);
    q?.addEventListener?.('change', on);
    return () => q?.removeEventListener?.('change', on);
  }, []);
  return m === 'reduced' || (m === 'system' && sys);
}

/** Cadet or Engineer. Switching re-renders text and instruments and nothing else. */
export const usePresentation = (): Presentation => useGameSettings((s) => s.presentation);
export const setPresentation = (presentation: Presentation): void => useGameSettings.getState().set({ presentation });
