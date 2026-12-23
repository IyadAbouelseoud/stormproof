// Plays title and bench in the real game on the real GPU. node qa/play/corner.mjs [--size=WxH] [--q=high] [--link=lang=ar] [--only=title,hangar] [--tag=x]
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const o = Object.fromEntries(process.argv.slice(2).map((a) => { const i = a.indexOf('='); return [a.slice(2, i), a.slice(i + 1)]; }));
const [w, h] = (o.size ?? '1440x900').split('x').map(Number);
const tag = o.tag ? `${o.tag}-` : '';
const only = (o.only ?? 'title,hangar').split(',');
const link = `${o.link ? `&${o.link}` : ''}&quality=${o.q ?? 'high'}`;
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: w, height: h }, hasTouch: w < 700 });
// Counts what the page puts in textures and render targets, in bytes on the card (estimated from size and format).
await p.addInitScript(() => {
  const G = WebGL2RenderingContext.prototype; const size = new Map(); const bound = {}; let rb = null, unit = 0;
  const B = { 0x8058: 4, 0x8C43: 4, 0x8C3A: 4, 0x8C3D: 4, 0x881A: 8, 0x8814: 16, 0x81A6: 4, 0x88F0: 4, 0x8CAC: 4, 0x8CAD: 8, 0x81A5: 2, 0x8229: 1, 0x822B: 2, 0x822D: 2, 0x822F: 4, 0x822E: 4, 0x8230: 8 };
  const wrap = (n, f) => { const o = G[n]; G[n] = function (...a) { const r = o.apply(this, a); try { f.call(this, ...a); } catch { /* only counting */ } return r; }; };
  const add = (t, lv, fmt, w, h, d = 1) => { if (!t) return; const m = size.get(t) ?? new Map(); m.set(lv, w * h * d * (B[fmt] ?? 4)); size.set(t, m); };
  const face = (t) => (t >= 0x8515 && t <= 0x851A ? 0x8513 : t);
  wrap('activeTexture', (u) => { unit = u; });
  wrap('bindTexture', (t, x) => { bound[`${unit}:${face(t)}`] = x; });
  const cur = (t) => bound[`${unit}:${face(t)}`];
  wrap('texStorage2D', (t, lv, f, w, h) => { let n = 0; for (let i = 0; i < lv; i++) n += Math.max(1, w >> i) * Math.max(1, h >> i); add(cur(t), 's', f, n, t === 0x8513 ? 6 : 1); });
  wrap('texImage2D', (t, lv, f, ...r) => { if (r.length >= 6) add(cur(t), `${t}:${lv}`, f, r[0], r[1]); else add(cur(t), `${t}:${lv}`, f, r[2].width, r[2].height); });
  wrap('deleteTexture', (x) => size.delete(x));
  wrap('bindRenderbuffer', (t, x) => { rb = x; });
  wrap('renderbufferStorage', (t, f, w, h) => add(rb, 0, f, w, h));
  wrap('renderbufferStorageMultisample', (t, n, f, w, h) => add(rb, 0, f, w, h, Math.max(1, n)));
  wrap('deleteRenderbuffer', (x) => size.delete(x));
  window.__texMB = () => { let n = 0; for (const m of size.values()) for (const v of m.values()) n += v; return Math.round(n / 1048576); };
});
const seen = new Set();
p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) { const t = `${m.text()} ${m.location().url}`.slice(0, 500); if (!seen.has(t)) { seen.add(t); console.log(m.type(), t); } } });
p.on('pageerror', (e) => console.log('pageerror', String(e.stack).slice(0, 600)));
const shot = (n) => p.screenshot({ path: `qa/play/shots/corner/${tag}${n}.jpg`, quality: 88, type: 'jpeg' });
const measure = async (name) => console.log(name, await p.evaluate(() => new Promise((res) => {
  const { gl } = window.__three; const t = []; let last = performance.now(); gl.info.autoReset = false; let c = 0, n = 0;
  const f = () => { const x = performance.now(); t.push(x - last); last = x; c = gl.info.render.calls; n = gl.info.render.triangles; gl.info.reset(); if (t.length < 120) requestAnimationFrame(f); else { t.sort((a, z) => a - z); const e = gl.getContext().getExtension('WEBGL_debug_renderer_info'); res(`${gl.getContext().getParameter(e.UNMASKED_RENDERER_WEBGL).slice(0, 45)} p50 ${t[60].toFixed(1)} p95 ${t[114].toFixed(1)} calls ${c} tris ${n} tex ${gl.info.memory.textures} ${window.__texMB()} MB buf ${gl.domElement.width}x${gl.domElement.height}`); } };
  requestAnimationFrame(f);
})));
const state = () => p.evaluate(async () => { const l = (await import('/src/game/look/state.ts')).look; return JSON.stringify({ corner: (await import('/src/game/scenes/hangar/store.ts')).useCorner.getState().s, now: l.now, lamp: l.lamp, exp: l.exposure, cap: l.captured, bulb: l.bulb, aim: l.aim, cd: l.lampLight, pd: l.panelLight, panels: l.panels }); });
// waitForFunction does not wait for an async answer, so ask again ourselves.
const until = async (what, fn, arg, ms = 40000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await p.evaluate(fn, arg).catch(() => false)) return true; await p.waitForTimeout(12); } console.log('never came:', what); return false; };
const ready = () => until('ready', async () => window.__three && (await import('/src/game/look/state.ts')).look.captured > 0);
if (only.includes('title')) {
  await p.goto(`http://localhost:3000/#scene=title${link}`);
  await ready();
  await p.waitForTimeout(700); await shot('title-1-dark');
  const lamp = (min) => until('lamp', async (m) => (await import('/src/game/look/state.ts')).look.now.groups.y >= m, min);
  await lamp(0.2); await shot('title-2-switch');
  await p.waitForTimeout(3500); await shot('title-3-lit'); console.log(await state());
  await measure('title');
}
if (only.includes('hangar')) {
  await p.goto('about:blank'); await p.goto(`http://localhost:3000/#scene=hangar${link}`);
  await ready(); await p.waitForTimeout(3500); await shot('bench-1-arrive'); await measure('bench');
  const at = (what) => p.evaluate(async (k) => {
    const { hallNodes } = await import('/src/game/places/Hall.tsx'); const { camera, size } = window.__three.get(); const v = camera.position.clone();
    if (k === 'tray') { const n = hallNodes.get('tray_camera'); if (n) n.getWorldPosition(v); else v.set(-1.62, 0.985, 0.16); } else v.set(-2, 1.41, 0);
    v.project(camera); return [((v.x + 1) / 2) * size.width, ((1 - v.y) / 2) * size.height];
  }, what);
  const note = (k) => until(k, async (kk) => (await import('/src/game/scenes/hangar/store.ts')).useCorner.getState().s.note.kind === kk, k);
  const [x, y] = await at('tray'); const [mx, my] = await at('mount');
  await p.mouse.move(x, y); await p.mouse.down();
  for (let i = 1; i <= 24; i++) { await p.mouse.move(x + ((mx - x) * 0.55 * i) / 24, y + ((my - y) * 0.55 * i) / 24 - 30 * Math.sin((i / 24) * 3.1), { steps: 1 }); await p.waitForTimeout(16); }
  await shot('bench-2-hand');
  for (let i = 1; i <= 16; i++) { await p.mouse.move(x + (mx - x) * (0.55 + (0.45 * i) / 16), y + (my - y) * (0.55 + (0.45 * i) / 16)); await p.waitForTimeout(16); }
  await p.waitForTimeout(500); await shot('bench-3-near');
  await p.mouse.up(); await p.waitForTimeout(620); await shot('bench-4-seating');
  await note('latched'); await p.waitForTimeout(500); await shot('bench-5-latched');
  await p.waitForTimeout(3200); await shot('bench-6-ready');
  await p.getByTestId('power-on').click(); await note('opening'); await p.waitForTimeout(1500); await shot('bench-7-half');
  await note('locked'); console.log(await state()); await p.waitForTimeout(1500); await shot('bench-8-open'); await measure('open');
}
await b.close();
