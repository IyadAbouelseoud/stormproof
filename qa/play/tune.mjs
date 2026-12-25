// One scene, several settings, one picture each, without building again. For finding a value by eye.
//   sh qa/play/turn.sh gpu node qa/play/tune.mjs port=3032 q="scene=hangar&mission=angola" out=hall [wait=6000] [cols=2] [size=1440x900] "name=code" "name=code" ...
// The code sees m (moods), look, cam (the camera rig), post, scene. Pictures: qa/play/shots/beside/tune-<out>.jpg
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const KEYS = ['port', 'q', 'out', 'wait', 'cols', 'size', 'quality', 'settle', 'hud', 'each']; const o = { port: '3032', q: 'scene=hangar&mission=angola', out: 'x', wait: '6000', settle: '2500', cols: '2', size: '1440x900', quality: 'high', hud: '1' }; const list = [];
for (const a of process.argv.slice(2)) { const i = a.indexOf('='); const k = a.slice(0, i); if (KEYS.includes(k)) o[k] = a.slice(i + 1); else list.push([k, a.slice(i + 1)]); }
const [width, height] = o.size.split('x').map(Number); mkdirSync('qa/play/shots/beside', { recursive: true });
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await b.newPage({ viewport: { width, height }, hasTouch: width < 600, isMobile: width < 600 }); const bad = new Set(); p.on('pageerror', (e) => bad.add(String(e).slice(0, 300))); p.on('console', (m) => { if (m.type() === 'error' || /look\]|WebGL/.test(m.text())) bad.add(m.text().slice(0, 900)); });
await p.goto(`http://localhost:${o.port}/#${o.q}&quality=${o.quality}`); await p.waitForFunction(() => document.documentElement.dataset.arrived, null, { timeout: 60000 }); await p.waitForTimeout(Number(o.wait));
if (o.hud === '0') await p.addStyleTag({ content: '.sp-layer,.sp-top,.sp-subtitles{visibility:hidden!important}' });
const shots = [];
for (const [name, code] of list) { await p.evaluate((c) => { const { moods, look, camera, get } = window.__stage; return new Function('m', 'look', 'cam', 'post', 'scene', c)(moods, look, camera, window.__three.post, get().scene); }, code); await p.waitForTimeout(Number(o.settle));
  shots.push([name, (await p.screenshot({ type: 'jpeg', quality: 90, ...(o.each && { path: `qa/play/shots/beside/${o.out}-${name}.jpg` }) })).toString('base64')]); }
const s = await b.newPage({ viewport: { width: 1920, height: 600 } });
await s.setContent(`<body style="margin:0;background:#333;color:#fff;font:13px sans-serif;display:grid;gap:4px;grid-template-columns:repeat(${o.cols},1fr)">${shots.map(([n, x]) => `<div>${n}<img style="width:100%;display:block" src="data:image/jpeg;base64,${x}"></div>`).join('')}`);
await s.screenshot({ path: `qa/play/shots/beside/tune-${o.out}.jpg`, type: 'jpeg', quality: 88, fullPage: true }); console.log([...bad].join('\n') || 'no errors'); await b.close();
