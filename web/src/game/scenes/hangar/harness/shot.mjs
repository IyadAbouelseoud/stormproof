// node shot.mjs name=query ... ; captures of the harness on the real GPU. Prints renderer, faults and frame times.
import { chromium } from '@playwright/test';
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.findIndex((a) => a.startsWith(`--${k}=`)); return i < 0 ? d : args.splice(i, 1)[0].split('=')[1]; };
const [w, h] = opt('size', '1440x900').split('x').map(Number);
const wait = Number(opt('wait', '2500'));
const url = opt('url', 'http://localhost:3000/src/game/scenes/hangar/harness/index.html?');
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: w, height: h } });
const seen = new Set();
p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) { const t = m.text().slice(0, 900); if (!seen.has(t)) { seen.add(t); console.log(m.type(), t); } } });
p.on('pageerror', (e) => console.log('pageerror', String(e).slice(0, 600)));
for (const a of args) {
  const i = a.indexOf('=');
  await p.goto(url + a.slice(i + 1));
  await p.waitForFunction(() => window.__look?.captured > 0 || /space/.test(location.search), null, { timeout: 40000 }).catch(() => console.log('no room capture'));
  await p.waitForTimeout(wait);
  await p.screenshot({ path: `../qa/play/shots/corner/${a.slice(0, i)}.jpg`, quality: 90, type: 'jpeg' });
  const r = await p.evaluate(() => new Promise((res) => {
    const t = []; let last = performance.now();
    const gl = window.__three.gl; gl.info.autoReset = false; let calls = 0, tris = 0;
    const f = () => { const n = performance.now(); t.push(n - last); last = n; calls = gl.info.render.calls; tris = gl.info.render.triangles; gl.info.reset(); if (t.length < 90) requestAnimationFrame(f); else {
      t.sort((x, y) => x - y); const ext = gl.getContext().getExtension('WEBGL_debug_renderer_info');
      res(`${ext ? gl.getContext().getParameter(ext.UNMASKED_RENDERER_WEBGL).slice(0, 60) : '?'} p50 ${t[45].toFixed(1)} p95 ${t[85].toFixed(1)} calls ${calls} tris ${tris} tex ${gl.info.memory.textures}`); } };
    requestAnimationFrame(f);
  }));
  console.log(a.slice(0, i), r);
}
await b.close();
