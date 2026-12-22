// The cue table: every lane's file in this folder, merged. A lane exports one CueTable (any name).
import type { CueTable } from '../../core/contracts';

const FILES = import.meta.glob<Record<string, unknown>>('./*.ts', { eager: true });
export const CUES: CueTable = {};
export const DUPLICATE_CUES: string[] = [];
for (const [path, mod] of Object.entries(FILES)) {
  if (path.endsWith('/index.ts')) continue;
  for (const table of Object.values(mod)) {
    if (!table || typeof table !== 'object') continue;
    for (const [id, def] of Object.entries(table as CueTable)) {
      if (!def || !Array.isArray(def.files)) continue;
      if (CUES[id]) DUPLICATE_CUES.push(id);
      CUES[id] = def;
    }
  }
}
