// Does the picture shrink by itself when frames come too slowly? A very large window, watched for some seconds.
//   sh qa/play/turn.sh gpu node qa/play/steady.mjs [port=3032]
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const port = /port=(\d+)/.exec(process.argv.join(' '))?.[1] ?? '3032';
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2 }); const bad = new Set(); p.on('pageerror', (e) => bad.add(String(e))); p.on('console', (m) => { if (m.type() === 'error' || /WebGL|look\]/.test(m.text())) bad.add(m.text().slice(0, 400)); });
await p.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => false }));
await p.goto(`http://localhost:${port}/#scene=hangar&mission=angola&quality=high`); await p.waitForFunction(() => document.documentElement.dataset.arrived, null, { timeout: 60000 });
for (let i = 0; i < 9; i++) { const r = await p.evaluate(() => new Promise((ok) => { const t = []; let l = performance.now(); const f = (n) => { t.push(n - l); l = n; if (t.length < 40) requestAnimationFrame(f); else { t.sort((a, c) => a - c); ok({ w: document.querySelector('canvas').width, ms: +t[20].toFixed(1), share: window.__stage.steady.getState().share, pace: JSON.stringify(window.__stage.pace).slice(0, 90), hid: document.hidden, wd: navigator.webdriver }); } }; requestAnimationFrame(f); })); console.log(JSON.stringify(r)); await p.waitForTimeout(1200); }
await p.screenshot({ path: 'qa/play/shots/beside/steady.jpg', type: 'jpeg', quality: 80 }); console.log([...bad].join('\n') || 'no errors'); await b.close();
