// Every scene's styles stay loaded once it has been visited, so a class name styled by two files changes looks as the player goes on.
import { expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

it('styles each plain class name in one place only', () => {
  const root = join(__dirname, '../src/game');
  const homes = new Map<string, Set<string>>();
  for (const f of readdirSync(root, { recursive: true }) as string[]) {
    if (!f.endsWith('.css')) continue;
    const css = readFileSync(join(root, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, sel] of css.matchAll(/([^{}]+)\{/g)) for (const one of sel!.split(',')) {
      // a class alone, or a class and the plain tags inside it (.sp-photo img)
      const m = /^\s*\.([a-z][\w-]*)(?:\[[^\]]*\]|:[\w-]+(?:\([^)]*\))?)*(?:\s+[a-z]+\d?)*\s*$/.exec(one);
      if (m && !one.includes(':has(')) homes.set(m[1]!, (homes.get(m[1]!) ?? new Set()).add(f.replace(/\\/g, '/')));
    }
  }
  expect([...homes].filter(([, fs]) => fs.size > 1).map(([c, fs]) => `${c}: ${[...fs].join(', ')}`)).toEqual([]);
});
