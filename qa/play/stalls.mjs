// Plays the launch straight through and says what the page was doing in every frame longer than `over` ms.
//   sh qa/play/turn.sh measure node qa/play/stalls.mjs port=3031 [to=66] [from=0] [rocket=light|big] [quality=high] [over=60] [real=1] [mission=angola]
// Per stretch of 5 s: median, 95th and worst frame. Per long frame: when, how long, and the functions the time went to.
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const o = { mission: 'angola', port: '3031', from: '0', to: '66', over: '60', quality: 'high', ...Object.fromEntries(process.argv.slice(2).map((x) => x.split('='))) };
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto(`http://localhost:${o.port}/#scene=launch&mission=${o.mission}&quality=${o.quality}`);
await p.waitForFunction(() => document.documentElement.dataset.arrived, null, { timeout: 60000 });
if (o.rocket) await p.evaluate((id) => window.__launch.setRocket(id), o.rocket === 'big' ? 'spacex-rideshare' : 'electron');
await p.waitForTimeout(4000);
const cdp = await p.context().newCDPSession(p);
await cdp.send('Profiler.enable');
await cdp.send('Profiler.setSamplingInterval', { interval: 1000 });
if (o.real) { // as a player does it: the stations, the order, the held key, the calendar
  const at = (id) => p.locator(`[data-testid="${id}"]:not([disabled])`);
  await at('poll-start').click(); await at('poll-next').click({ timeout: 60000 }); await p.waitForTimeout(1500);
  const box = await at('commit').boundingBox(); await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.mouse.down(); await at('rollout').waitFor({ timeout: 30000 }).catch(() => undefined); await p.mouse.up();
  await p.waitForTimeout(2000); await at('rollout').click({ timeout: 30000 });
} else await p.evaluate(() => window.__launch.go());
await p.waitForTimeout(o.real ? 0 : 500);
if (Number(o.from)) await p.evaluate((x) => { window.__launch.ascent.t = x; }, Number(o.from));
await cdp.send('Profiler.start');
await p.evaluate(() => { const f = (window.__f = []); let l = performance.now(); const go = (n) => { f.push([window.__launch.ascent.t, n - l, n]); l = n; requestAnimationFrame(go); }; requestAnimationFrame(go); });
await p.waitForFunction((x) => window.__launch.ascent.t >= x, Number(o.to), { timeout: 240000, polling: 200 });
const zero = await p.evaluate(() => performance.now());
const { profile } = await cdp.send('Profiler.stop');
const frames = await p.evaluate(() => window.__f);
for (let s = Number(o.from); s < Number(o.to); s += 5) {
  const d = frames.filter(([t]) => t >= s && t < s + 5).map((x) => x[1]).sort((x, y) => x - y);
  if (d.length) console.log(`${s}-${s + 5} s: median ${d[d.length >> 1].toFixed(1)}  95th ${d[Math.floor(d.length * 0.95)].toFixed(1)}  worst ${d.at(-1).toFixed(0)}`);
}
// The profile's clock is matched to the page's at the moment it was stopped.
const node = new Map(profile.nodes.map((n) => [n.id, n]));
const up = new Map(); for (const n of profile.nodes) for (const c of n.children ?? []) up.set(c, n.id);
let at = profile.startTime; const when = profile.timeDeltas.map((d) => (at += d));
const page = (us) => zero - (profile.endTime - us) / 1000;
for (const [t, ms, end] of frames.filter((f) => f[1] > Number(o.over))) {
  const sum = new Map();
  profile.samples.forEach((id, i) => {
    const w = page(when[i]); if (w < end - ms || w > end) return;
    const names = []; for (let k = id; k && names.length < 7; k = up.get(k)) { const c = node.get(k).callFrame; names.push(`${c.functionName || '?'}:${c.lineNumber}:${c.columnNumber}`); }
    const key = names.join(' < '); sum.set(key, (sum.get(key) ?? 0) + profile.timeDeltas[i] / 1000);
  });
  console.log(`\nt ${t.toFixed(2)}  ${ms.toFixed(0)} ms`);
  for (const [k, v] of [...sum].sort((x, y) => y[1] - x[1]).slice(0, 4)) if (v > 3) console.log(`   ${v.toFixed(0)} ms  ${k}`);
}
await b.close();
