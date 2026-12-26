// What the script does in a frame of each scene. Build without minifying first: npx vite build --minify false (see serve.sh).
//   sh qa/play/turn.sh measure timeout 90 node qa/play/script.mjs [port=3034] [quality=low] [only=title,launch] [top=16]
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const o = { port: '3034', quality: 'low', only: 'title,hangar,launch,orbit,debrief', top: '16', wait: '5000', ...Object.fromEntries(process.argv.slice(2).map((x) => [x.slice(0, x.indexOf('=')), x.slice(x.indexOf('=') + 1)])) };
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
for (const id of o.only.split(',')) {
  const p = await b.newPage({ viewport: { width: 360, height: 720 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  await p.goto(`http://localhost:${o.port}/#scene=${id}&mission=angola&flown=1&quality=${o.quality}`); await p.waitForFunction(() => document.documentElement.dataset.arrived, null, { timeout: 60000 }); await p.waitForTimeout(Number(o.wait));
  const c = await p.context().newCDPSession(p); await c.send('Profiler.enable'); await c.send('Profiler.setSamplingInterval', { interval: 200 }); await c.send('Profiler.start');
  const n = await p.evaluate(() => new Promise((r) => { let k = 0; const t = performance.now(); const f = () => { k++; if (performance.now() - t > 2500) r(k); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
  const { profile } = await c.send('Profiler.stop'); const node = new Map(profile.nodes.map((x) => [x.id, x])); const up = new Map(); for (const x of profile.nodes) for (const k of x.children ?? []) up.set(k, x.id);
  const own = new Map(); const all = new Map(); const nm = (x) => `${x.callFrame.functionName || '(anon)'} ${x.callFrame.url.split('/').pop().replace(/-.*/, '')}:${x.callFrame.lineNumber + 1}`; let busy = 0;
  profile.samples.forEach((s, i) => { const w = profile.timeDeltas[i] / 1000; let x = node.get(s); const f = x.callFrame.functionName; if (f === '(idle)' || f === '(program)') return; busy += w; own.set(nm(x), (own.get(nm(x)) ?? 0) + w); const seen = new Set(); while (x) { const k = nm(x); if (!seen.has(k)) { seen.add(k); all.set(k, (all.get(k) ?? 0) + w); } x = node.get(up.get(x.id)); } });
  const show = (m, t) => [...m].sort((x, y) => y[1] - x[1]).slice(0, t).map(([k, v]) => `${(v / n).toFixed(2)} ${k}`).join(' | ');
  console.log(`\n== ${id}: ${(busy / n).toFixed(2)} ms script a frame\n own: ${show(own, Number(o.top))}\n all: ${show(all, Number(o.top) * 2)}`); await p.close();
}
await b.close();
