// The README's pictures, from a real build, without the interface.   sh qa/play/turn.sh gpu timeout 200 node qa/play/captures.mjs [port=3032]     writes docs/look/*.jpg
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const o = { port: '3032', ...Object.fromEntries(process.argv.slice(2).map((x) => x.split('='))) };
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
const open = async (hash) => { const p = await b.newPage({ viewport: { width: 1600, height: 900 } }); await p.goto(`http://localhost:${o.port}/#${hash}&quality=high`); await p.waitForFunction(() => document.documentElement.dataset.arrived, null, { timeout: 60000 }); return p; };
// The camera's own way of hiding the interface.
const take = async (p, name) => { await p.evaluate(() => { document.documentElement.dataset.photo = ''; }); await p.waitForTimeout(60); await p.screenshot({ path: `docs/look/${name}.jpg`, type: 'jpeg', quality: 86 }); await p.evaluate(() => { delete document.documentElement.dataset.photo; }); console.log(name); };
{ const p = await open('scene=hangar&mission=angola'); await p.waitForTimeout(9000); await take(p, 'bench'); await p.close(); }
{ const p = await open('scene=title'); await p.waitForFunction(() => window.__stage?.look.captured > 0, null, { timeout: 30000 }).catch(() => undefined); await p.waitForTimeout(9000); await take(p, 'title'); await p.close(); }
{ const p = await open('scene=planning&mission=jeddah-flood'); await p.waitForTimeout(9000); await take(p, 'plan'); await p.close(); }
{ const p = await open('scene=orbit&mission=angola'); await p.waitForTimeout(8000); await take(p, 'orbit'); await p.close(); }
{ const p = await open('scene=launch&mission=angola'); await p.waitForTimeout(3000); await p.evaluate(() => window.__launch.go());
  for (const [name, t] of [['launch', 31], ['fairing', 80.6]]) { await p.waitForFunction((x) => window.__launch.ascent.t >= x, t, { timeout: 90000, polling: 20 }); await take(p, name); } await p.close(); }
await b.close();
