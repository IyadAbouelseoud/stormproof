// Does the game help itself on a device that is too slow? Prints picture size and level as they change, then goes on to the next scene.
//   sh qa/play/turn.sh measure timeout 60 node qa/play/slow.mjs [port=3034] [cpu=16] [scene=hangar] [next=planning] [phone=1]     (needs a VITE_QA=1 build)
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const o = { port: '3034', cpu: '16', scene: 'hangar', next: 'planning', phone: '1', ...Object.fromEntries(process.argv.slice(2).map((x) => x.split('='))) };
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await b.newPage(o.phone === '1' ? { viewport: { width: 360, height: 720 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { viewport: { width: 1440, height: 900 } }); p.on('pageerror', (e) => console.log('FAULT', String(e).slice(0, 300)));
await p.goto(`http://localhost:${o.port}/?pace#scene=${o.scene}&mission=angola`); await p.waitForFunction(() => document.documentElement.dataset.arrived && window.__stage, null, { timeout: 40000 });
const c = await p.context().newCDPSession(p); await c.send('Emulation.setCPUThrottlingRate', { rate: Number(o.cpu) }); const t0 = Date.now(); let last = ''; let went = false;
while (Date.now() - t0 < 32000) { const s = await p.evaluate(() => { const { pace, steady } = window.__stage; const k = document.querySelector('canvas'); return `share ${steady.getState().share} dots ${k.width}x${k.height} lower ${pace.lower} hopeless ${pace.hopeless} auto ${localStorage.getItem('sp-quality-auto')} scene ${document.documentElement.dataset.arrived}`; });
  if (s !== last) { console.log(((Date.now() - t0) / 1000).toFixed(1), s); last = s; } if (!went && Date.now() - t0 > 14000) { went = true; void p.evaluate((n) => { void window.__stage.director.go(n); }, o.next); } await p.waitForTimeout(250); }
console.log('saved choice:', await p.evaluate(() => localStorage.getItem('sp-quality'))); await b.close();
