// Frame time and the longest blocks of the main thread for each scene. node qa/play/pace.mjs [scene,...] [quality] [port]
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const [ids = 'title,briefing,hangar,planning,launch,orbit,debrief,archive', q = 'high', port = '3011'] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
for (const id of ids.split(',')) {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
  await p.addInitScript(() => { window.__long = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ type: 'longtask', buffered: true }); });
  await p.goto(`http://localhost:${port}/#scene=${id}&quality=${q}`);
  await p.waitForFunction((x) => document.documentElement.dataset.arrived === x, id, { timeout: 60000 }).catch(() => console.log(id, 'did not arrive'));
  const at = await p.evaluate(() => Math.round(performance.now())); await p.waitForTimeout(4000);
  const f = await p.evaluate(() => new Promise((r) => { const t = []; let l = performance.now(); const go = (n) => { t.push(n - l); l = n; if (t.length < 245) requestAnimationFrame(go); else r(t.slice(5).sort((a, c) => a - c)); }; requestAnimationFrame(go); }));
  const long = await p.evaluate(() => window.__long);
  console.log(id.padEnd(9), q, `arrived ${at} ms, frame ${f[120].toFixed(1)} ms (95th ${f[228].toFixed(1)}, worst ${f.at(-1).toFixed(0)}), blocks: ${long.sort((a, c) => c[1] - a[1]).slice(0, 5).map(([s, d]) => `${d}@${s}`).join(' ')}`);
  await p.close();
}
await b.close();
