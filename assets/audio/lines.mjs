// Every call on the loop as the subtitle shows it, in both languages: what assets/audio/voices.py has to say.
//   node assets/audio/lines.mjs > lines.json
// Which calls, with which numbers: calls.mjs.
import { CALLS } from './calls.mjs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
const web = new URL('../../web/', import.meta.url);
const vite = await import(pathToFileURL(createRequire(new URL('package.json', web)).resolve('vite')).href);
const s = await vite.createServer({ root: fileURLToPath(web), logLevel: 'silent', server: { middlewareMode: true, hmr: false, watch: null, ws: false }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
try {
  const { makeText } = await s.ssrLoadModule('/src/game/core/text.ts');
  const out = [];
  for (const lang of ['en', 'ar']) for (const mode of ['cadet', 'engineer']) {
    const { t } = makeText(lang, mode);
    for (const [scene, key, from, values = [undefined]] of CALLS) for (const p of values) {
      const text = t(key, p);
      if (/[{}]/.test(text) || out.some((x) => x.lang === lang && x.text === text && x.from === from)) continue;
      out.push({ lang, scene, key, from, text });
    }
  }
  process.stdout.write(JSON.stringify(out, null, 1));
} finally { await s.close(); }
