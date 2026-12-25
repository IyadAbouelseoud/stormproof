// The first look from outside, frame by frame: is there ever nothing to see?   sh qa/play/turn.sh gpu timeout 90 node qa/play/outside.mjs [port=3033] [quality=high]
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const o = { port: '3033', quality: 'high', ...Object.fromEntries(process.argv.slice(2).map((x) => x.split('='))) };
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); const shots = [];
await p.goto(`http://localhost:${o.port}/#scene=orbit&mission=angola&quality=${o.quality}`); await p.waitForFunction(() => document.documentElement.dataset.arrived, null, { timeout: 45000 }); await p.waitForTimeout(6000);
await p.getByTestId('start-clock').click(); await p.waitForTimeout(3000);
const t0 = Date.now(); await p.getByTestId('view-outside').click();
for (let i = 0; i < 12; i++) { const at = Date.now() - t0; shots.push([at, (await p.screenshot({ type: 'jpeg', quality: 70 })).toString('base64')]); await p.waitForTimeout(120); }
const s = await b.newPage({ viewport: { width: 1920, height: 600 } });
await s.setContent(`<body style="margin:0;background:#333;color:#fff;font:14px sans-serif;display:grid;gap:4px;grid-template-columns:repeat(4,1fr)">${shots.map(([t, x]) => `<div>${t} ms<img style="width:100%" src="data:image/jpeg;base64,${x}"></div>`).join('')}`);
await s.screenshot({ path: 'qa/play/shots/outside.jpg', type: 'jpeg', quality: 84, fullPage: true }); await b.close(); console.log('done');
