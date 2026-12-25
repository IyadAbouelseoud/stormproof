// The new card is pinned to the wall: ends a flight, opens the black box from the menu and films the wall for a few seconds.
// node qa/play/pinned.mjs [port=3032] [lang=ar] [motion=reduced]  -> shots/moments/pinned.jpg
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const o = { port: 3032, ...Object.fromEntries(process.argv.slice(2).map((a) => a.split('='))) };
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); const bad = new Set();
p.on('console', (m) => m.type() === 'error' && bad.add(m.text().slice(0, 300))); p.on('pageerror', (e) => bad.add(String(e.stack).slice(0, 400)));
await p.goto(`http://localhost:${o.port}/#scene=debrief&mission=angola&quality=high${o.lang ? `&lang=${o.lang}` : ''}${o.motion ? `&motion=${o.motion}` : ''}`);
await p.waitForFunction(() => document.documentElement.dataset.arrived === 'debrief', null, { timeout: 60000 }); await p.waitForTimeout(3000);
await p.keyboard.press('Escape'); await p.waitForTimeout(700); await p.getByTestId('open-archive').click({ timeout: 8000 });
const shots = []; const t0 = Date.now(); let there = 0;
while (shots.length < 15 && Date.now() - t0 < 30000) { const a = await p.evaluate(() => document.documentElement.dataset.arrived); if (a === 'archive' && !there) there = Date.now(); shots.push([there ? `${Date.now() - there} ms after arriving` : 'on the way', (await p.screenshot({ type: 'jpeg', quality: 85 })).toString('base64')]); await p.waitForTimeout(there ? 90 : 500); if (there && Date.now() - there > 3200) break; }
const s = await b.newPage({ viewport: { width: 1920, height: 700 } });
await s.setContent(`<body style="margin:0;background:#333;color:#fff;font:13px sans-serif;display:grid;gap:4px;grid-template-columns:repeat(4,1fr)">${shots.map(([n, x]) => `<div>${n}<img style="width:100%;display:block" src="data:image/jpeg;base64,${x}"></div>`).join('')}`);
await s.screenshot({ path: 'qa/play/shots/moments/pinned.jpg', type: 'jpeg', quality: 88, fullPage: true });
console.log([...bad].join('\n') || 'no errors', shots.length); await b.close();
