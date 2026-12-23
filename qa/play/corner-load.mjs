// Cold start in a fresh browser: node qa/play/corner-load.mjs <base url> [scene=title,hangar]. Needs a build made with VITE_QA=1.
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const base = process.argv[2] ?? 'http://localhost:4179';
for (const scene of (process.argv[3] ?? 'title,hangar').split(',')) {
  const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--disable-gpu-shader-disk-cache'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  let bytes = 0;
  p.on('response', (r) => { void r.body().then((x) => { bytes += x.length; }).catch(() => undefined); });
  await p.addInitScript(() => {
    const m = { hud: 0, canvas: 0, room: 0, lit: 0, load: '', worst: 0 }; window.__marks = m; let last = 0;
    const f = () => {
      const t = performance.now(); if (last) m.worst = Math.max(m.worst, t - last); last = t;
      const l = window.__stage?.look;
      const words = document.body?.innerText.trim();
      if (!m.load && words) m.load = `${Math.round(t)}: ${words.slice(0, 60).replace(/\n/g, ' ')}`;
      if (!m.hud && document.querySelector('[data-testid=start], [data-testid=pick-camera]')) m.hud = t;
      if (!m.canvas && l) m.canvas = t;
      if (!m.room && l?.captured > 0) m.room = t;
      if (!m.lit && l?.captured > 0 && l.now.groups.y > 0.9) m.lit = t;
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  await p.goto(`${base}/#scene=${scene}&quality=high`);
  await p.waitForSelector('[data-testid=waiting]', { timeout: 20000 }).then(() => p.waitForTimeout(400)).then(() => p.screenshot({ path: `qa/play/shots/corner/wait-${scene}.jpg`, type: 'jpeg', quality: 85, timeout: 15000 })).catch(() => console.log('no waiting line seen'));
  await p.waitForFunction(() => window.__marks.room > 0, null, { timeout: 60000 }).catch(() => undefined);
  const first = bytes;
  await p.waitForFunction(() => window.__marks.lit > 0, null, { timeout: 60000 }).catch(() => console.log('never lit'));
  console.log(scene, JSON.stringify(await p.evaluate(() => window.__marks), (k, v) => (typeof v === 'number' ? Math.round(v) : v)), `${(first / 1048576).toFixed(1)} MB by the first picture, ${(bytes / 1048576).toFixed(1)} MB in all`);
  await b.close();
}
