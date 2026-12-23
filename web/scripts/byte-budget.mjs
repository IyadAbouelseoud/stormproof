// What the player downloads, scene by scene, against docs/ART.md "Budgets": the title within 10 MB, each further scene within 25 MB.
//   pnpm --filter @stormproof/web build && node web/scripts/byte-budget.mjs [dist folder] [--list]
// Serves the build itself, opens the scenes in the order they are played and counts every file once, for the first scene that
// asks for it (a scene also fetches what the next one needs, and that counts for it). For the title only what it needs until its lamp is
// on counts (the picture is complete and Start works); what it fetches after that (the engine's tables, the far end of the hall) counts for the briefing. Text files count gzipped, as a host sends
// them. Exit 1 when over budget or when anything is asked for from another host.
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { chromium } from '@playwright/test';

const dist = resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) ?? new URL('../dist', import.meta.url).pathname.replace(/^\/(\w:)/, '$1'));
if (!existsSync(join(dist, 'index.html'))) { console.error(`No build at ${dist}. Run: pnpm --filter @stormproof/web build`); process.exit(2); }
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };
const server = createServer((q, r) => {
  const f = join(dist, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  const file = existsSync(f) && statSync(f).isFile() ? f : q.url === '/' ? join(dist, 'index.html') : null;
  if (!file) { r.writeHead(404).end(); return; }
  r.writeHead(200, { 'content-type': TYPE[extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
});
await new Promise((r) => { server.listen(0, '127.0.0.1', r); });
const base = `http://127.0.0.1:${server.address().port}`;
const size = (path) => { const f = join(dist, path === '/' ? 'index.html' : path); if (!existsSync(f)) return 0; const b = readFileSync(f); return /\.(html|js|css|json|svg|wasm)$/.test(f) ? gzipSync(b).length : b.length; };

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.addInitScript(() => {
  performance.setResourceTimingBufferSize(2000);
  new MutationObserver(() => { if (document.documentElement.dataset.lamp) window.__arrived ??= performance.now(); }).observe(document, { attributes: true, subtree: true, attributeFilter: ['data-lamp'] });
});
const seen = new Map(); const outside = new Set(); let scene = 'title';
page.on('request', (q) => {
  const u = new URL(q.url());
  if (!/^http/.test(u.protocol)) return;
  if (u.origin !== base) outside.add(u.href);
  else if (!seen.has(u.pathname)) seen.set(u.pathname, { scene, bytes: size(decodeURIComponent(u.pathname)) });
});
const MB = 1024 * 1024; let bad = false;
for (scene of ['title', 'briefing', 'hangar', 'planning', 'launch', 'orbit', 'debrief', 'archive']) {
  await page.goto('about:blank');
  await page.goto(`${base}/#scene=${scene}&quality=high`);
  await page.waitForFunction((s) => document.documentElement.dataset.arrived === s, scene, { timeout: 60000 });
  if (scene === 'title') await page.waitForFunction(() => document.documentElement.dataset.lamp === 'on', null, { timeout: 60000 });
  await page.waitForLoadState('networkidle'); await page.waitForTimeout(3000); await page.waitForLoadState('networkidle');
  if (scene === 'title') {
    const later = await page.evaluate(() => performance.getEntriesByType('resource').filter((e) => e.startTime > window.__arrived).map((e) => new URL(e.name).pathname));
    for (const p of later) { const v = seen.get(p); if (v) v.scene = 'briefing'; }
  }
  const mine = [...seen].filter(([, v]) => v.scene === scene); const sum = mine.reduce((a, [, v]) => a + v.bytes, 0); const limit = (scene === 'title' ? 10 : 25) * MB;
  if (sum > limit) bad = true;
  console.log(`${sum > limit ? 'OVER' : 'ok  '} ${scene.padEnd(9)} ${(sum / MB).toFixed(1).padStart(5)} of ${limit / MB} MB in ${mine.length} files`);
  // Sound starts with the first touch, after the title can be played: it counts for the scene after.
  if (scene === 'title') { scene = 'briefing'; await page.mouse.click(5, 400); await page.waitForTimeout(1500); await page.waitForLoadState('networkidle'); scene = 'title'; }
  if (process.argv.includes('--list') || sum > limit) for (const [p, v] of mine.sort((x, y) => y[1].bytes - x[1].bytes).slice(0, scene === 'title' ? 14 : 8)) console.log(`       ${(v.bytes / MB).toFixed(2)} ${p}`);
}
await browser.close(); server.close();
for (const u of outside) console.log('OUTSIDE', u);
process.exitCode = bad || outside.size ? 1 : 0;
