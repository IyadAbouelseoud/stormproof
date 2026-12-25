// Text of the game. Each lane keeps its own pair of files, i18n/game/<lane>.{en,ar}.json; this merges them.
// A `cadet.<key>` entry replaces `<key>` in Cadet. A key missing in Arabic shows English; a key missing
// everywhere shows itself and is reported once in development. The old screens keep their own dictionary.
import { useMemo } from 'react';
import { translateMsg, type Language } from '../../i18n';
import { messageTemplate } from '../../content';
import { fmtDate, fmtMonth, fmtNum, fmtUsd } from '../../format';
import type { ISODate, Msg, Presentation } from './contracts';
import { useGameSettings } from './settings';

type Dict = Record<string, string>;
export type Params = Record<string, string | number>;
const FILES = import.meta.glob<Dict>('../../i18n/game/*.json', { eager: true, import: 'default' });

export const DICT: Record<Language, Dict> = { en: {}, ar: {} };
/** key -> file, to catch two lanes using one key. */
export const KEY_OWNER: Record<string, string> = {};
export const DUPLICATE_KEYS: string[] = [];
for (const [path, dict] of Object.entries(FILES)) {
  const m = /([\w-]+)\.(en|ar)\.json$/.exec(path);
  if (!m) continue;
  for (const [k, v] of Object.entries(dict)) {
    if (m[2] === 'en') {
      if (KEY_OWNER[k] && KEY_OWNER[k] !== m[1]) DUPLICATE_KEYS.push(k);
      KEY_OWNER[k] = m[1]!;
    }
    DICT[m[2] as Language][k] = v;
  }
}

const reported = new Set<string>();
/** Counted words: `{days:day}` writes the number with the right form of the word. Order: one, two, few, many, other. */
const COUNTED: Record<string, Record<Language, [string, string, string, string, string]>> = {
  day: { en: ['# day', '# days', '# days', '# days', '# days'], ar: ['يوم واحد', 'يومين', '# أيام', '# يومًا', '# يوم'] },
  month: { en: ['# month', '# months', '# months', '# months', '# months'], ar: ['شهرًا واحدًا', 'شهرين', '# أشهر', '# شهرًا', '# شهر'] },
  year: { en: ['# year', '# years', '# years', '# years', '# years'], ar: ['سنة واحدة', 'سنتين', '# سنوات', '# سنة', '# سنة'] },
  // The one who does something, not the one it is done to: two years "have passed".
  years_gone: { en: ['# year', '# years', '# years', '# years', '# years'], ar: ['سنة واحدة', 'سنتان', '# سنوات', '# سنة', '# سنة'] },
  time: { en: ['once', 'twice', '# times', '# times', '# times'], ar: ['مرة واحدة', 'مرتين', '# مرات', '# مرة', '# مرة'] },
  more_job: { en: ['# more job done', '# more jobs done', '# more jobs done', '# more jobs done', '# more jobs done'], ar: ['مهمة إضافية', 'مهمتان إضافيتان', '# مهام إضافية', '# مهمة إضافية', '# مهمة إضافية'] },
  strip: { en: ['# strip', '# strips', '# strips', '# strips', '# strips'], ar: ['شريط واحد', 'شريطين', '# أشرطة', '# شريطًا', '# شريط'] },
  more_point: { en: ['# more point', '# more points', '# more points', '# more points', '# more points'], ar: ['نقطة واحدة', 'نقطتين', '# نقاط', '# نقطة', '# نقطة'] },
};
const RULES: Record<Language, Intl.PluralRules> = { en: new Intl.PluralRules('en'), ar: new Intl.PluralRules('ar') };
const FORMS = ['one', 'two', 'few', 'many', 'other'];
function counted(lang: Language, word: string, v: string | number): string {
  const n = typeof v === 'number' ? v : Number(v.replace(/[^\d.]/g, ''));
  const forms = COUNTED[word]?.[lang];
  const i = lang === 'en' && n === 2 ? 1 : FORMS.indexOf(RULES[lang].select(n));
  return forms ? forms[i < 0 ? 4 : i]!.replace('#', String(v)) : String(v);
}
const fill = (lang: Language, s: string, p?: Params): string => (p ? s.replace(/\{(\w+)(?::(\w+))?\}/g, (all, k: string, word?: string) => (p[k] === undefined ? all : word ? counted(lang, word, p[k]) : String(p[k]))) : s);

export function lookup(lang: Language, mode: Presentation, key: string, params?: Params): string {
  const one = (k: string): string | undefined => DICT[lang][k] ?? DICT.en[k];
  const s = (mode === 'cadet' ? one(`cadet.${key}`) : undefined) ?? one(key);
  if (s === undefined) {
    if (import.meta.env?.DEV && !reported.has(key)) {
      reported.add(key);
      console.warn(`[text] missing key: ${key}`);
    }
    return key;
  }
  return fill(lang, s, params);
}
export const hasKey = (key: string): boolean => DICT.en[key] !== undefined;

export interface Text {
  t: (key: string, params?: Params) => string;
  /** The Engineer wording whatever the depth: for opening a Cadet term. */
  exact: (key: string, params?: Params) => string;
  msg: (m: Msg) => string;
  num: (v: number, maxFrac?: number) => string;
  date: (iso: ISODate) => string;
  month: (ym: string) => string;
  usd: (v: number) => string;
  lang: Language;
  dir: 'ltr' | 'rtl';
  cadet: boolean;
}

export function makeText(lang: Language, mode: Presentation): Text {
  return {
    t: (k, p) => lookup(lang, mode, k, p),
    exact: (k, p) => lookup(lang, 'engineer', k, p),
    // The engine writes its days as 2022-11-25; the player reads them like every other date.
    msg: (m) => ((): string => {
      if (hasKey(m.key)) return lookup(lang, mode, m.key, m.params);
      const tpl = lang === 'ar' ? messageTemplate(m.key, 'ar') : undefined;
      const viaOld = translateMsg(lang, m);
      return viaOld === m.en && tpl && ![...tpl.matchAll(/\{(\w+)\}/g)].some((x) => m.params[x[1]!] === undefined) ? fill(lang, tpl, m.params) : viaOld;
    })().replace(/\b\d{4}-\d{2}-\d{2}\b/g, (d) => fmtDate(lang, d)),
    num: (v, f = 0) => fmtNum(lang, v, f),
    date: (d) => fmtDate(lang, d),
    month: (d) => fmtMonth(lang, d),
    usd: (v) => fmtUsd(lang, v),
    lang,
    dir: lang === 'ar' ? 'rtl' : 'ltr',
    cadet: mode === 'cadet',
  };
}
export function useText(): Text {
  const lang = useGameSettings((s) => s.language);
  const mode = useGameSettings((s) => s.presentation);
  return useMemo(() => makeText(lang, mode), [lang, mode]);
}
/** Outside React (radio lines, announcements). */
export const text = (): Text => makeText(useGameSettings.getState().language, useGameSettings.getState().presentation);
