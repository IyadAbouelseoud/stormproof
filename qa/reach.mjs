// Files under web/src that nothing in the game reaches, and the tests that still use them.  node qa/reach.mjs [entry to leave out, e.g. src/classic.tsx]
import { fileURLToPath } from 'node:url'; import fs from 'node:fs'; import path from 'node:path';
process.chdir(fileURLToPath(new URL('../web/', import.meta.url))); const out = process.argv.slice(2).map((x) => path.normalize(x));
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const all = [...walk('src'), ...walk('test')]; const set = new Set(all);
const find = (from, s) => { const b = path.normalize(path.join(path.dirname(from), s.replace(/\?.*$/, ''))); return [b, ...['.ts', '.tsx', '.css', '.json', '.js', '.d.ts'].map((x) => b + x), path.join(b, 'index.ts'), path.join(b, 'index.tsx')].find((x) => set.has(x)); };
const rx = (g) => new RegExp('^' + g.replace(/[.+^$()|[\]\\]/g, '\\$&').replace(/\*\*\//g, '(.*/)?').replace(/(?<!\.)\*/g, '[^/]*').replace(/\{([^}]*)\}/g, (_, x) => `(${x.split(',').join('|')})`) + '$');
const uses = (f) => { if (!/\.(tsx?|css|mjs)$/.test(f)) return []; const t = fs.readFileSync(f, 'utf8'); const r = [];
  for (const m of t.matchAll(/(?:from|import|import\(|url\(|@import|mock\(|importActual(?:<[^>]*>)?\(|URL\()\s*['"]([^'"]+)['"]/g)) if (m[1].startsWith('.')) { const x = find(f, m[1]); if (x) r.push(x); }
  for (const m of t.matchAll(/import\.meta\.glob[^(]*\(\s*(\[[^\]]*\]|['"][^'"]+['"])/g)) for (const g of m[1].matchAll(/['"]([^'"]+)['"]/g)) { const q = path.posix.normalize(path.posix.join(path.dirname(f).replaceAll('\\', '/'), g[1])); const e = rx(q); r.push(...all.filter((x) => e.test(x.replaceAll('\\', '/')))); } return r; };
const reach = (start) => { const seen = new Set(); const go = (f) => { if (!f || seen.has(f) || out.includes(f)) return; seen.add(f); uses(f).forEach(go); }; start.forEach(go); return seen; };
const live = reach([path.normalize('src/main.tsx'), ...all.filter((f) => /vite-env|\.d\.ts$/.test(f))]);
const dead = all.filter((f) => f.startsWith('src') && !live.has(f)); console.log(`dead ${dead.length} of ${all.filter((f) => f.startsWith('src')).length}\n${dead.join('\n')}`);
console.log('\ntests that use dead files:'); for (const f of all.filter((x) => /^test.*\.test\.tsx?$/.test(x))) { const d = [...reach([f])].filter((x) => dead.includes(x)); if (d.length) console.log(f, '->', uses(f).filter((x) => dead.includes(x)).join(' ') || `(through) ${d[0]}`); }
