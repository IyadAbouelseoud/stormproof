// What the address says. Players never see these; lanes, tests and captures use them:
// #scene=orbit&mission=jeddah-flood&mode=engineer&crew=1&lang=ar&quality=low&motion=reduced&day=400&flown=1
import { SCENE_IDS, type Presentation, type SceneId } from './contracts';
import type { Language } from '../../i18n';

export interface DeepLink {
  scene: SceneId;
  mission: string;
  challenge?: string;
  mode?: Presentation;
  crew?: boolean;
  lang?: Language;
  quality?: 'low' | 'medium' | 'high' | 'ultra';
  motion?: 'reduced' | 'full';
  day?: number;
  /** The mission has been flown before (planning and briefing may show the real Sun). */
  flown?: boolean;
}
export type Route = { kind: 'game'; link: DeepLink | null } | { kind: 'kit' } | { kind: 'classic' };

const CLASSIC = new Set(['classic', 'gallery', 'tokens', 'swatches']);
/** Development pages of the old build that no longer exist; they open the scene that replaced them. */
const REDIRECT: Record<string, SceneId> = { hangar: 'hangar', spike3d: 'hangar', assets3d: 'hangar' };

export function parseRoute(hash: string): Route {
  const h = hash.replace(/^#/, '');
  if (CLASSIC.has(h)) return { kind: 'classic' };
  if (h === 'kit') return { kind: 'kit' };
  if (REDIRECT[h]) return { kind: 'game', link: { scene: REDIRECT[h]!, mission: 'angola' } };
  if (!h.includes('scene=')) return { kind: 'game', link: null };
  const q = new URLSearchParams(h);
  const scene = q.get('scene') as SceneId;
  if (!SCENE_IDS.includes(scene)) return { kind: 'game', link: null };
  const one = <T extends string>(k: string, ok: readonly T[]): T | undefined => (ok.includes(q.get(k) as T) ? (q.get(k) as T) : undefined);
  const day = q.get('day');
  return {
    kind: 'game',
    link: {
      scene,
      mission: q.get('mission') ?? 'angola',
      challenge: q.get('challenge') ?? undefined,
      mode: one('mode', ['cadet', 'engineer']),
      crew: q.has('crew') ? q.get('crew') === '1' : undefined,
      lang: one('lang', ['en', 'ar']),
      quality: one('quality', ['low', 'medium', 'high', 'ultra']),
      motion: one('motion', ['reduced', 'full']),
      day: day !== null && Number.isFinite(Number(day)) ? Number(day) : undefined,
      flown: q.get('flown') === '1',
    },
  };
}
