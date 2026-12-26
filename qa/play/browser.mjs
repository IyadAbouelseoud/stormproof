// What the browser itself does per frame beside the game's scripts: style, layout, paint, layers. Main thread and compositor, in ms per frame.
//   sh qa/play/turn.sh measure timeout 60 node qa/play/browser.mjs [port=3033] [quality=lite] [only=hangar,planning] [phone=1]
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const o = { port: '3033', quality: 'lite', only: 'hangar,planning', ...Object.fromEntries(process.argv.slice(2).map((x) => x.split('='))) };
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
for (const id of o.only.split(',')) {
  const p = await b.newPage({ viewport: { width: 360, height: 720 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }); await p.goto(`http://localhost:${o.port}/#scene=${id}&mission=angola&flown=1&quality=${o.quality}`); await p.waitForFunction(() => document.documentElement.dataset.arrived, null, { timeout: 40000 }); await p.waitForTimeout(6000);
  const c = await p.context().newCDPSession(p); const ev = []; c.on('Tracing.dataCollected', (e) => ev.push(...e.value)); await c.send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline', 'cc', 'disabled-by-default-devtools.timeline'] } });
  await p.waitForTimeout(3000); const end = new Promise((r) => c.once('Tracing.tracingComplete', r)); await c.send('Tracing.end'); await end;
  const main = ev.find((e) => e.name === 'FunctionCall' || e.name === 'FireAnimationFrame'); const mine = ev.filter((e) => e.ph === 'X' && e.pid === main.pid && e.tid === main.tid).sort((x, y) => x.ts - y.ts || y.dur - x.dur); const frames = mine.filter((e) => e.name === 'FireAnimationFrame').length || 1; const own = {}; const stack = [];
  for (const e of mine) { while (stack.length && stack.at(-1).ts + stack.at(-1).dur <= e.ts) stack.pop(); if (stack.length) own[stack.at(-1).name] -= e.dur; own[e.name] = (own[e.name] ?? 0) + e.dur; stack.push(e); }
  console.log(`${id}: ${frames} frames in 3 s\n  main: ${Object.entries(own).sort((x, y) => y[1] - x[1]).slice(0, 14).map(([k, v]) => `${k} ${(v / frames / 1000).toFixed(2)}`).join(' | ')}`);
  console.log('  dom nodes', await p.evaluate(() => document.querySelectorAll('*').length), 'animations', await p.evaluate(() => JSON.stringify(document.getAnimations().map((a) => `${a.animationName ?? a.transitionProperty}@${a.effect.target?.className?.toString().slice(0, 24)}`).slice(0, 8)))); await p.close(); }
await b.close();
