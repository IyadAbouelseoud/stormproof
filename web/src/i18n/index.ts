// The chosen language, and the engine's own messages in Arabic. The game's text is in i18n/game (core/text.ts reads it).
import { create } from 'zustand';
import engineAr from './engine-ar.json';

export type Language = 'en' | 'ar';
export type Direction = 'ltr' | 'rtl';

const directionOf = (lang: Language): Direction => (lang === 'ar' ? 'rtl' : 'ltr');
function applyToPage(lang: Language): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = lang;
  document.documentElement.dir = directionOf(lang);
}
applyToPage('en');

export const useI18nStore = create<{ lang: Language; dir: Direction; setLanguage: (lang: Language) => void }>((set) => ({
  lang: 'en',
  dir: 'ltr',
  setLanguage: (lang) => { applyToPage(lang); set({ lang, dir: directionOf(lang) }); },
}));

export interface TranslatableMsg { key: string; params?: Record<string, string | number>; en?: string }
const ENGINE_AR = engineAr as Record<string, string>;

/** Engine message: the Arabic template when every placeholder has its value; otherwise the engine's own English, which has the numbers in it. */
export function translateMsg(lang: Language, msg: TranslatableMsg): string {
  const tpl = lang === 'ar' ? ENGINE_AR[msg.key] : undefined;
  if (tpl !== undefined && [...tpl.matchAll(/\{(\w+)\}/g)].every((m) => msg.params?.[m[1]!] !== undefined)) return tpl.replace(/\{(\w+)\}/g, (_, k: string) => String(msg.params![k]));
  return msg.en ?? msg.key;
}
