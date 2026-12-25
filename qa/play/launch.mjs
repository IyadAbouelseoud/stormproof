// Looks at the launch in motion and lays the frames on one sheet.
//   node qa/play/launch.mjs at=24.2,25,27.5 [rocket=light|big] [mission=angola|jeddah-flood] [size=1440x900] [quality=high] [out=name] [q="mode=engineer&lang=ar"]
//   node qa/play/launch.mjs film=23:34 n=16        plays that stretch for real and takes n frames as it goes
//   sh qa/play/turn.sh measure node qa/play/launch.mjs at=26,29,36,53,70 time=1    frame times, without waiting for the screen
//   ... time=1 screen=1    the same at the screen's own pace: what the player gets
// at = moments of ascent.t: each is run into for `lead` seconds (default 1.2), so that light and camera have settled.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const o = { mission: 'angola', size: '1440x900', quality: 'high', port: '3022', out: 'launch', q: '', lead: '1.2', hud: '1', cols: '', ...Object.fromEntries(process.argv.slice(2).map((x) => [x.slice(0, x.indexOf('=')), x.slice(x.indexOf('=') + 1)])) };
const [width, height] = o.size.split('x').map(Number);
const dir = 'qa/play/shots/launch'; mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', args: [...(o.time && !o.screen ? ['--disable-gpu-vsync', '--disable-frame-rate-limit'] : []), '--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await b.newPage({ viewport: { width, height }, hasTouch: width < 600, isMobile: width < 600 });
const bad = new Set(); p.on('console', (m) => { if (m.type() === 'error' || /^\[|missing|WebGL/.test(m.text())) bad.add(m.text().slice(0, 900)); }); p.on('pageerror', (e) => bad.add(`! ${String(e.stack).slice(0, 500)}`));
await p.goto(`http://localhost:${o.port}/${o.page ? '?' + o.page : ''}#scene=launch&mission=${o.mission}&quality=${o.quality}&${o.q}`);
await p.waitForFunction(() => document.documentElement.dataset.arrived, null, { timeout: 60000 });
if (o.rocket) await p.evaluate((id) => window.__launch.setRocket(id), o.rocket === 'big' ? 'spacex-rideshare' : 'electron');
await p.waitForTimeout(1500);
if (o.place) await p.evaluate((v) => { window.__launch.qa.place = v; }, o.place.split(',').map(Number));
await p.evaluate(() => window.__launch.go());
if (o.hud === '0') await p.addStyleTag({ content: '.sp-layer,.sp-top,.sp-subtitles{display:none!important}' });
await p.waitForTimeout(800);
const shots = []; const t = () => p.evaluate(() => window.__launch.ascent.t);
const snap = async (name) => { const s = await p.screenshot({ type: 'jpeg', quality: 88 }); shots.push([name ?? (await t()).toFixed(1), s.toString('base64')]); return s; };
if (o.film) {
  const [from, to] = o.film.split(':').map(Number); const n = Number(o.n ?? 16);
  await p.evaluate((x) => { window.__launch.ascent.t = x; }, from);
  for (let i = 0; i < n; i++) { const want = from + ((to - from) * i) / (n - 1); await p.waitForFunction((x) => window.__launch.ascent.t >= x, want, { timeout: 60000, polling: 'raf' }).catch(() => bad.add(`never reached ${want}`)); await snap(); }
} else for (const x of o.at.split(',').map(Number)) {
  await p.evaluate(([a, l]) => { window.__launch.ascent.t = a - l; }, [x, Number(o.lead)]);
  await p.waitForFunction((a) => window.__launch.ascent.t >= a, x, { timeout: 30000, polling: 'raf' }).catch(() => bad.add(`never reached ${x}`));
  if (x >= 95) { await p.evaluate(() => { const a = window.__launch.ascent; if (!a.released) a.released = 0.001; }); await p.waitForTimeout(2500); }
  const frames = () => p.evaluate(() => new Promise((ok) => { const d = []; let l = performance.now(); const f = (n) => { d.push(n - l); l = n; if (d.length < 185) requestAnimationFrame(f); else { d.splice(0, 5); d.sort((a, b) => a - b); ok(`mean ${(d.reduce((x, y) => x + y, 0) / d.length).toFixed(1)} ms, median ${d[90].toFixed(1)} ms, worst twentieth ${d[171].toFixed(1)} ms`); } }; requestAnimationFrame(f); }));
  if (o.time === '1') console.log(x, await frames());
  if (o.time === 'ab') { const set = (q) => p.evaluate((v) => Object.assign(window.__launch.qa, v), q); // moving against standing still, twice
    for (let k = 0; k < 2; k++) { await p.evaluate((a) => { window.__launch.ascent.t = a - 0.4; }, x); await set({ still: false }); await p.waitForTimeout(400); console.log(x, 'moving', await frames()); await set({ still: true }); await p.evaluate((a) => { window.__launch.ascent.t = a; }, x); await p.waitForTimeout(500); console.log(x, 'still', await frames()); } await set({ still: false }); }
  if (o.time === 'parts') { // time stands still, one part is left out at a time
    const set = (q) => p.evaluate((v) => Object.assign(window.__launch.qa, v), q);
    await set({ still: true }); await p.waitForTimeout(600); console.log(x, 'all', await frames());
    for (const k of ['smoke', 'flame']) { await set({ [k]: false }); await p.waitForTimeout(400); console.log(x, `without ${k}`, await frames()); await set({ [k]: true }); }
    await set({ smoke: false, flame: false }); await p.waitForTimeout(400); console.log(x, 'without both', await frames()); await set({ smoke: true, flame: true, still: false });
  }
  if (o.info) console.log(x, JSON.stringify(await p.evaluate(() => { const { look, orbitView: v } = window.__launch; return { exposure: +look.exposure.toFixed(2), sunGain: +look.sunGain.toFixed(2), sun: look.sunFrom?.map((k) => +k.toFixed(2)), km: Math.round(v.view.altitudeKm) }; })));
  const s = await snap(String(x)); if (o.keep) writeFileSync(`${dir}/${o.out}-${x}.jpg`, s);
}
const cols = Number(o.cols) || (width < 700 ? 8 : 4); const s2 = await b.newPage({ viewport: { width: Number(o.wide ?? 1900), height: 600 } });
await s2.setContent(`<body style="margin:0;background:#333;display:grid;gap:3px;font:12px sans-serif;color:#fff;grid-template-columns:repeat(${cols},1fr)">${shots.map(([n, x]) => `<div style="position:relative"><b style="position:absolute;background:#000a;padding:1px 4px">${n}</b><img style="width:100%;display:block" src="data:image/jpeg;base64,${x}"></div>`).join('')}`);
await s2.screenshot({ path: `${dir}/${o.out}.jpg`, type: 'jpeg', quality: 84, fullPage: true });
console.log(`${dir}/${o.out}.jpg`, [...bad].join('\n') || 'no errors'); await b.close();
