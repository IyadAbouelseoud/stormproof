// The same scene at several picture levels, side by side at a phone's size.   sh qa/play/turn.sh gpu timeout 80 node qa/play/levels.mjs [port=3033] [scene=orbit] [levels=lite,low,medium] [crop=x,y,w,h in CSS px] [size=360x720] [wait=6000] [out=levels] [js=...]
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const o = { port: '3033', scene: 'orbit', levels: 'lite,low,medium', size: '360x720', wait: '6000', out: 'levels', mission: 'angola', ...Object.fromEntries(process.argv.slice(2).map((x) => [x.slice(0, x.indexOf('=')), x.slice(x.indexOf('=') + 1)])) };
const [width, height] = o.size.split('x').map(Number); const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
const shots = []; const bad = new Set();
for (const scene of o.scene.split(',')) shots.push(...await Promise.all(o.levels.split(',').map(async (q) => {
  const p = await b.newPage({ viewport: { width, height }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }); p.on('console', (m) => /error|warn/.test(m.type()) && bad.add(`${q}: ${m.text().slice(0, 300)}`)); p.on('pageerror', (e) => bad.add(`${q}: ${String(e).slice(0, 300)}`));
  await p.goto(`http://localhost:${o.port}/#scene=${scene}&mission=${o.mission}&flown=1&quality=${q}`); await p.waitForFunction(() => document.documentElement.dataset.arrived, null, { timeout: 60000 }); await p.waitForTimeout(Number(o.wait)); if (o.js) { await p.evaluate(o.js); await p.waitForTimeout(1500); }
  const c = o.crop?.split(',').map(Number); const x = (await p.screenshot({ type: 'jpeg', quality: 90, ...(c && { clip: { x: c[0], y: c[1], width: c[2], height: c[3] } }) })).toString('base64'); await p.close(); return [`${scene} ${q}`, x];
})));
const n = shots.length; const s = await b.newPage({ viewport: { width: Math.min(1900, n * 640), height: 500 } }); await s.setContent(`<body style="margin:0;background:#444;color:#fff;font:14px sans-serif;display:grid;gap:4px;grid-template-columns:repeat(${n <= 4 ? n : o.levels.split(',').length * Math.ceil(6 / o.levels.split(',').length)},1fr)">${shots.map(([t, x]) => `<div>${t}<img style="width:100%;display:block" src="data:image/jpeg;base64,${x}"></div>`).join('')}`);
await s.screenshot({ path: `qa/play/shots/${o.out}.jpg`, type: 'jpeg', quality: 90, fullPage: true }); await b.close(); console.log([...bad].join('\n') || 'no complaints');
