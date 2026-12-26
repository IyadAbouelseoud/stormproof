// A walk from the title to the planning room on a slow phone: every frame's time, and how much of the walk was spent in stalls.
//   sh qa/play/turn.sh measure timeout 75 node qa/play/walk.mjs [port=3033] [cpu=5] [quality=] [phone=1] [out=walk]
// Per place: frames a second, the middle and worst frame, and the seconds spent in frames longer than 100 ms.
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const o = { port: '3033', cpu: '5', quality: '', phone: '1', ...Object.fromEntries(process.argv.slice(2).map((x) => x.split('='))) };
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await b.newPage(o.phone === '1' ? { viewport: { width: 360, height: 720 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { viewport: { width: 1440, height: 900 } });
p.on('pageerror', (e) => console.log('FAULT', String(e).slice(0, 300))); p.on('console', (m) => m.type() === 'error' && console.log('ERROR', m.text().slice(0, 200)));
await p.addInitScript((q) => { if (q) localStorage.setItem('sp-quality', q); window.__f = []; let l = performance.now(); const go = () => { const n = performance.now(); window.__f.push(n - l); l = n; requestAnimationFrame(go); }; requestAnimationFrame(go); }, o.quality);
const c = await p.context().newCDPSession(p); await c.send('Emulation.setCPUThrottlingRate', { rate: Number(o.cpu) });
const t0 = Date.now(); const say = async (name) => { const f = (await p.evaluate(() => window.__f.splice(0))).slice(1); const s = f.reduce((x, y) => x + y, 0) / 1000; const srt = [...f].sort((x, y) => x - y); const long = f.filter((x) => x > 100); console.log(`${name.padEnd(26)} ${s.toFixed(1).padStart(5)} s  ${(f.length / s).toFixed(0).padStart(3)} fps  middle ${srt[f.length >> 1].toFixed(0)} ms  worst ${srt.at(-1).toFixed(0)} ms  stalls ${long.length}, ${(long.reduce((x, y) => x + y, 0) / 1000).toFixed(1)} s`); };
const at = (id) => p.locator(`[data-testid="${id}"]:not([disabled])`).first(); const there = (id) => p.waitForFunction((x) => document.documentElement.dataset.arrived === x, id, { timeout: 40000 });
await p.goto(`http://localhost:${o.port}/`); await p.waitForFunction(() => document.documentElement.dataset.lamp, null, { timeout: 40000 }); await say('first load to the lamp'); await p.waitForTimeout(5000); await say('title, 5 s');
for (const id of ['briefing', 'hangar', 'planning']) {
  await p.evaluate((x) => { const s = window.__stage; if (s) void s.director.go(x); }, id); await there(id).catch(() => console.log('did not arrive', id)); await say(`way to ${id}`); await p.waitForTimeout(5000); await say(`${id}, 5 s`); }
console.log('whole walk', ((Date.now() - t0) / 1000).toFixed(1), 's'); await b.close();
