// The sky by itself, at chosen places and hours, as one contact sheet.  node qa/play/sky.mjs [--port=3023] [--size=1440x900] [--quality=high] [--bare] [--pace: frame times, run it through turn.sh measure] [--out=sky] [view ...]
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const all = process.argv.slice(2); const flag = (n, d) => all.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const port = flag('port', '3023'), out = flag('out', 'sky'), quality = flag('quality', 'high'), bare = all.includes('--bare'), each = all.includes('--each');
const size = flag('size', '1440x900').split('x').map(Number);
const POSE = { position: [1.08, 0.36, -0.84], target: [0, 0.03, 0], fov: 38 };
const AHEAD = { position: [0, 0.3, 1.6], target: [0, -0.22, 0], fov: 50 };
const sunUp = (deg) => deg; // the Sun's angle along the orbit from overhead
// lat, lon under the satellite; sun = degrees from overhead along the way ahead (negative: behind)
const VIEWS = {
  day: { lat: 20, lon: 10, sun: 30, pose: POSE }, angola: { lat: -16, lon: 13.5, sun: 25, pose: AHEAD }, jeddah: { lat: 21.5, lon: 39.2, sun: 30, pose: AHEAD }, redsea: { lat: 24, lon: 37, sun: 30, pose: AHEAD },
  glint: { lat: 5, lon: -30, sun: 48, pose: AHEAD }, terminator: { lat: 10, lon: 60, sun: 88, pose: AHEAD }, dusk: { lat: -5, lon: 100, sun: -84, pose: POSE },
  sunrise: { lat: 30, lon: -60, sun: 118.5, pose: AHEAD }, rise2: { lat: 30, lon: -60, sun: 114, pose: { ...AHEAD, fov: 38 } }, night: { lat: 48, lon: 8, sun: 175, pose: AHEAD }, nile: { lat: 29, lon: 33, sun: 180, pose: AHEAD },
  kp5: { lat: 60, lon: -95, sun: 180, kp: 5, pose: AHEAD }, kp7: { lat: 50, lon: -90, sun: 180, kp: 7, pose: AHEAD }, kp9: { lat: 54, lon: -92, sun: 180, kp: 9, pose: AHEAD }, kp9side: { lat: 33, lon: -92, sun: 180, kp: 9, pose: { ...AHEAD, fov: 34 } },
  down: { lat: -16, lon: 13.5, sun: 25, pose: { position: [0, -0.6, 0], target: [0, -40, -1.2], fov: 34 } }, downred: { lat: 21.5, lon: 39.2, sun: 30, pose: { position: [0, -0.6, 0], target: [0, -40, -1.2], fov: 34 } },
  outside: { lat: 5, lon: 15, sun: 20, out: 1, pose: { position: [13, 9, -22], target: [0, 0, 0], fov: 38 } }, outstorm: { lat: 40, lon: -80, sun: 100, kp: 8, out: 1, pose: { position: [6, 22, 12], target: [0, 0, 0], fov: 38 } },
};
Object.assign(VIEWS, { start: { lat: -28, lon: 2, sun: 34, pose: POSE }, front: { lat: -36, lon: -28, sun: 40, pose: AHEAD }, cyclone: { lat: 44, lon: -20, sun: 40, pose: AHEAD }, trades: { lat: -14, lon: -118, sun: 45, pose: AHEAD } });
// Wave 3: the Moon's date is given, so that the same night comes back. SIDE looks across the way she flies, BACK the way she came.
const at = (az, down, fov = 46) => { const a = az * Math.PI / 180, e = down * Math.PI / 180; const d = [Math.sin(a) * Math.cos(e), -Math.sin(e), -Math.cos(a) * Math.cos(e)]; return { position: d.map((x) => -x * 1.5), target: [0, 0, 0], fov }; };
Object.assign(VIEWS, { kp9side: { lat: 41, lon: -92, sun: 180, kp: 9, pose: at(-100, 14, 50) }, kp9in: { lat: 47, lon: -92, sun: 180, kp: 9, pose: at(20, 8, 56) }, kp9back: { lat: 33, lon: -92, sun: 180, kp: 9, pose: at(180, 12, 46) },
  glow: { lat: 12, lon: 80, sun: 121, pose: at(-40, 19, 40) }, rising: { lat: 12, lon: 80, sun: 118.4, pose: at(-40, 18, 40) }, risen: { lat: 12, lon: 80, sun: 116.5, pose: at(-40, 16, 40) }, gold: { lat: 6, lon: 100, sun: 96, pose: at(-40, 24, 44) }, down80: { lat: 8, lon: 100, sun: 72, pose: { position: [0, -0.6, 0], target: [0, -40, -1.2], fov: 34 } },
  glint: { lat: 5, lon: -30, sun: 72, pose: at(-42, 26, 46) }, tropics: { lat: 14, lon: 104, sun: 178, moon: '2024-02-24', pose: at(10, 24, 50) }, night: { lat: 52, lon: 10, sun: 165, moon: '2024-02-22', pose: at(0, 26, 50) }, nile: { lat: 38, lon: 36, sun: 170, moon: '2024-02-24', pose: at(10, 28, 50) }, newmoon: { lat: 52, lon: 10, sun: 165, moon: '2024-02-10', pose: at(0, 26, 50) }, moonrise: { lat: 10, lon: -40, sun: 150, moon: '2024-02-24', pose: at(180, 10, 40) }, asia: { lat: 42, lon: 128, sun: 175, moon: '2024-02-20', pose: at(20, 30, 46) } });
const names = all.filter((a) => !a.startsWith('--')); const pick = names.length ? names : Object.keys(VIEWS);
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
const page = await b.newPage({ viewport: { width: size[0], height: size[1] } });
const bad = new Set(); page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') bad.add(m.text().slice(0, 1500)); }); page.on('pageerror', (e) => bad.add(`! ${String(e.stack).slice(0, 500)}`));
await page.goto(`http://localhost:${port}/#scene=orbit&day=400&quality=${quality}`);
await page.waitForFunction(() => document.documentElement.dataset.arrived, null, { timeout: 60000 }).catch(() => bad.add('did not arrive'));
await page.addStyleTag({ content: '.sp-layer, .sp-layer *, .sp-top, .sp-top *, .sp-subtitles { visibility: hidden !important }' });
await page.waitForTimeout(2500);
const shots = [];
for (const n of pick) {
  await page.evaluate(({ v, bare }) => {
    const { orbitView: o, camera, get, look } = window.__stage; const R = Math.PI / 180;
    if (!o.__pinned) { o.__pinned = { kp: 0 }; Object.defineProperty(o.view, 'kp', { get: () => o.__pinned.kp, set: () => {} }); const st = o.step.bind(o); o.step = (dt) => st(o.__run ? dt : 0); camera.hold = ((h) => (p) => { if (p.__mine) h(p); })(camera.hold.bind(camera)); }
    o.__pinned.kp = v.kp ?? 1; o.moonDate = v.moon ?? '2024-02-24'; o.aim = null; o.noonAim = null;
    o.incl = 97.5 * R; const s = Math.max(-1, Math.min(1, Math.sin(v.lat * R) / Math.sin(o.incl))); o.u = Math.PI - Math.asin(s);
    o.node = v.lon * R - Math.atan2(Math.cos(o.incl) * Math.sin(o.u), Math.cos(o.u)); const sun = o.u + v.sun * R;
    // The flight turns the Sun to her good side by itself: here the view decides.
    Object.defineProperty(o, 'noon', { get: () => sun, set: () => {}, configurable: true });
    if (camera.frame) camera.frame = null;
    camera.move = null; camera.shown = { yaw: 0, pitch: 0 }; camera.look = { yaw: 0, pitch: 0 };
    o.__out = Boolean(v.out);
    if (!('__from' in o)) { let f = 'near'; o.__from = 1; Object.defineProperty(o, 'from', { get: () => (o.__out ? 'outside' : f), set: (x) => { f = x; } }); }
    camera.hold({ ...v.pose, __mine: 1 });
    const scene = get().scene; scene.traverse((x) => { if ((x.isLine || x.isLine2 || x.isLineSegments2) && bare) x.visible = false; if (/satellite|ghost/i.test(x.name)) x.visible = !bare && !v.out; });
  }, { v: VIEWS[n], bare });
  await page.waitForTimeout(2600);
  if (all.includes('--pace')) console.log(n.padEnd(11), await page.evaluate(() => new Promise((r) => { const t = []; let l = performance.now(); const go = (q) => { t.push(q - l); l = q; if (t.length < 190) requestAnimationFrame(go); else { const z = t.slice(10).sort((x, y) => x - y); r(`frame ${z[90].toFixed(1)} ms, p95 ${z[171].toFixed(1)}, worst ${z.at(-1).toFixed(0)}`); } }; requestAnimationFrame(go); })));
  const buf = await page.screenshot({ type: 'jpeg', quality: 92, timeout: 90000 });
  if (each) fs.writeFileSync(`qa/play/shots/${out}-${n}.jpg`, buf);
  shots.push([n, buf.toString('base64')]);
}
const narrow = size[0] < 700, cols = narrow ? 6 : 3; const p2 = await b.newPage({ viewport: { width: 2100, height: 600 } });
await p2.setContent(`<body style="margin:0;background:#222;display:grid;grid-template-columns:repeat(${cols},1fr);gap:4px;font:15px sans-serif;color:#fff">${shots.map(([n, d]) => `<div>${n}<img style="width:100%;display:block" src="data:image/jpeg;base64,${d}"></div>`).join('')}`);
await p2.waitForTimeout(300); await p2.screenshot({ path: `qa/play/shots/${out}.jpg`, fullPage: true, type: 'jpeg', quality: 88 });
console.log('errors', bad.size, [...bad].join('\n').slice(0, 4000)); await b.close();
