// The same views of any build, for putting two builds side by side.
//   node qa/play/beside.mjs port=3031 out=before [only=title,climb] [size=1440x900] [quality=high]     one jpg per view in qa/play/shots/beside/<out>/
//   node qa/play/beside.mjs pair=before,after [only=...]      each view of both, next to each other: qa/play/shots/beside/<view>.jpg
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const o = { port: '3032', out: 'after', size: '1440x900', quality: 'high', ...Object.fromEntries(process.argv.slice(2).map((x) => [x.slice(0, x.indexOf('=')), x.slice(x.indexOf('=') + 1)])) };
const root = 'qa/play/shots/beside'; const [width, height] = o.size.split('x').map(Number); const only = o.only?.split(',');
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
if (o.pair) {
  const [x, y] = o.pair.split(','); const p = await b.newPage({ viewport: { width: 1900, height: 620 } });
  for (const f of readdirSync(`${root}/${y}`)) { const id = f.replace('.jpg', ''); if ((only && !only.includes(id)) || !existsSync(`${root}/${x}/${f}`)) continue;
    const img = (d) => `<div style="flex:1">${d}<img style="width:100%;display:block" src="data:image/jpeg;base64,${readFileSync(`${root}/${d}/${f}`).toString('base64')}"></div>`;
    await p.setContent(`<body style="margin:0;background:#333;color:#fff;font:13px sans-serif;display:flex;gap:4px">${img(x)}${img(y)}`); await p.screenshot({ path: `${root}/${id}.jpg`, type: 'jpeg', quality: 88, fullPage: true }); }
  await b.close(); process.exit();
}
const dir = `${root}/${o.out}`; mkdirSync(dir, { recursive: true });
// name: [hash, wait after arrival in ms, code to run first]
const VIEWS = { orbit: ['scene=orbit&mission=angola', 5000, 'start-clock', 7000], 'orbit-ready': ['scene=orbit&mission=angola', 7000], 'orbit-later': ['scene=orbit&mission=angola', 5000, 'start-clock', 9500, 'strip-take', 4500, 'strip-hold', 5000], 'orbit-outside': ['scene=orbit&mission=angola', 5000, 'start-clock', 600, 'view-outside', 2600], title: ['scene=title', 9000], briefing: ['scene=briefing', 4000], 'briefing-jeddah': ['scene=briefing&mission=jeddah-flood', 4000], hangar: ['scene=hangar&mission=angola', 5000], planning: ['scene=planning&mission=angola', 5000], 'planning-jeddah': ['scene=planning&mission=jeddah-flood&mode=engineer', 5000], 'launch-room': ['scene=launch&mission=angola', 5000], debrief: ['scene=debrief&mission=angola',  14000], 'debrief-jeddah': ['scene=debrief&mission=jeddah-flood', 16000], archive: ['scene=archive&mission=angola&flown=1', 5000] };
const T = [1.5, 4, 7, 10, 13, 16, 19, 21, 23, 24.5, 26, 28, 31, 34, 37, 40, 43, 46, 49, 52, 55, 58, 61, 64, 68, 72];
const bad = new Set(); const watch = (p) => { p.on('console', (m) => m.type() === 'error' && bad.add(m.text().slice(0, 300))); p.on('pageerror', (e) => bad.add(String(e.stack).slice(0, 400))); };
const open = async (hash) => { const p = await b.newPage({ viewport: { width, height }, hasTouch: width < 600, isMobile: width < 600 }); watch(p); await p.goto(`http://localhost:${o.port}/#${hash}&quality=${o.quality}`); await p.waitForFunction(() => document.documentElement.dataset.arrived, null, { timeout: 60000 }).catch(() => bad.add(`${hash} never arrived`)); return p; };
for (const [id, [hash, ms, ...then]] of Object.entries(VIEWS)) { if (only && !only.includes(id)) continue; const p = await open(hash); if (!hash.includes('scene=orbit')) await p.waitForFunction(() => window.__stage?.look.captured > 0, null, { timeout: 20000 }).catch(() => undefined); await p.waitForTimeout(ms); for (let k = 0; k < then.length; k += 2) { await p.getByTestId(then[k]).click({ timeout: 8000 }).catch(() => bad.add(`${id}: no ${then[k]}`)); await p.waitForTimeout(then[k + 1]); }; await p.screenshot({ path: `${dir}/${id}.jpg`, type: 'jpeg', quality: 90 }); await p.close(); }
if (!only || only.includes('climb')) for (const rocket of ['light', 'big']) {
  const p = await open('scene=launch&mission=angola'); await p.evaluate((r) => window.__launch.setRocket(r === 'big' ? 'spacex-rideshare' : 'electron'), rocket); await p.waitForTimeout(1500); await p.evaluate(() => window.__launch.go()); await p.waitForTimeout(500);
  for (const t of T) { await p.waitForFunction((x) => window.__launch.ascent.t >= x, t, { timeout: 60000, polling: 30 }); await p.screenshot({ path: `${dir}/climb-${rocket}-${String(t).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 88 }); }
  await p.close();
}
console.log([...bad].join('\n') || 'no errors', dir); await b.close();
