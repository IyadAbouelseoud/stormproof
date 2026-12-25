// The title and what it does when touched, on one sheet.  node qa/play/title.mjs [port=3032] [size=1440x900] [out=title] [q="lang=ar"]
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const o = { port: '3032', size: '1440x900', out: 'title', q: '', ...Object.fromEntries(process.argv.slice(2).map((x) => [x.slice(0, x.indexOf('=')), x.slice(x.indexOf('=') + 1)])) };
const [width, height] = o.size.split('x').map(Number);
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await b.newPage({ viewport: { width, height }, hasTouch: width < 600, isMobile: width < 600 }); const bad = new Set(); p.on('pageerror', (e) => bad.add(String(e).slice(0, 300))); p.on('console', (m) => m.type() === 'error' && bad.add(m.text().slice(0, 300)));
// through the archive, so that earlier flights are there
await p.goto(`http://localhost:${o.port}/#scene=archive&mission=angola&quality=high&${o.q}`); await p.waitForFunction(() => document.documentElement.dataset.arrived === 'archive', null, { timeout: 40000 });
await p.evaluate(() => window.__stage.director.go('title')); await p.waitForFunction(() => document.documentElement.dataset.arrived === 'title', null, { timeout: 40000 }); await p.waitForTimeout(5200);
const shots = []; const snap = async () => shots.push((await p.screenshot({ type: 'jpeg', quality: 90 })).toString('base64'));
const at = (name) => p.evaluate((n) => { const s = window.__stage, { camera, size } = s.get(); const v = camera.position.clone(); if (n === 'lamp') v.set(...s.look.bulb); else if (n === 'table') v.set(-2, 1.2, 0); else v.set(-1.9, 0.95, 0.37); v.project(camera); return [((v.x + 1) / 2) * size.width, ((1 - v.y) / 2) * size.height]; }, name);
await snap();
let [x, y] = await at('table'); await p.mouse.move(x, y); await p.mouse.down(); for (let i = 1; i < 9; i++) { await p.mouse.move(x - i * 16, y); await p.waitForTimeout(16); } await p.mouse.up(); await p.waitForTimeout(700);
[x, y] = await at('button'); await p.mouse.click(x, y); await p.waitForTimeout(700); await snap();
[x, y] = await at('lamp'); await p.mouse.click(x, y); await p.waitForTimeout(2600); await snap(); await p.mouse.click(x, y); await p.waitForTimeout(2600); await snap();
const p2 = await b.newPage({ viewport: { width: 1840, height: 600 } }); await p2.setContent(`<body style="margin:0;background:#444;display:grid;gap:4px;grid-template-columns:repeat(${width < 600 ? 4 : 2},1fr)">${shots.map((s) => `<img style="width:100%" src="data:image/jpeg;base64,${s}">`).join('')}`);
await p2.screenshot({ path: `qa/play/shots/${o.out}.jpg`, type: 'jpeg', quality: 88, fullPage: true }); console.log([...bad].join('\n') || 'no errors'); await b.close();
