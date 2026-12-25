// Prints the card of a finished flight from the pause menu.  node qa/play/card.mjs [port=3032] [q="scene=archive&mission=angola"] [out=card] [size=1440x900]
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const o = { port: '3032', q: 'scene=archive&mission=angola', out: 'card', size: '1440x900', ...Object.fromEntries(process.argv.slice(2).map((x) => [x.slice(0, x.indexOf('=')), x.slice(x.indexOf('=') + 1)])) };
const [width, height] = o.size.split('x').map(Number);
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await b.newPage({ viewport: { width, height } }); const bad = new Set(); p.on('pageerror', (e) => bad.add(String(e).slice(0, 300))); p.on('console', (m) => m.type() === 'error' && bad.add(m.text().slice(0, 300)));
await p.goto(`http://localhost:${o.port}/#${o.q}&quality=low`); await p.waitForFunction(() => document.documentElement.dataset.arrived, null, { timeout: 40000 });
await p.click('[data-testid=menu]'); await p.click('[data-testid=pause-card]', { timeout: 8000 }); await p.waitForSelector('[data-testid=print] img', { timeout: 15000 }); await p.waitForTimeout(900);
const url = await p.evaluate(async () => { const r = await fetch(document.querySelector('.sp-photoprint img').src); const f = new FileReader(); f.readAsDataURL(await r.blob()); return new Promise((ok) => { f.onload = () => ok(f.result); }); });
writeFileSync(`qa/play/shots/${o.out}.png`, Buffer.from(url.split(',')[1], 'base64')); console.log([...bad].join('\n') || 'no errors'); await b.close();
