// Where the time goes before the first picture: files, shaders, reflections. A fresh browser, so nothing is cached.
//   sh qa/play/turn.sh gpu node qa/play/load.mjs [port=3032] [quality=high] "scene=hangar&mission=angola"
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const o = { port: '3032', quality: 'high' }; let q = 'scene=hangar&mission=angola';
for (const a of process.argv.slice(2)) { const m = /^(port|quality)=(.*)$/.exec(a); if (m) o[m[1]] = m[2]; else q = a; }
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.addInitScript(() => {
  const log = (window.__load = { links: [], long: [], read: [] }); const G = WebGL2RenderingContext.prototype; const born = new WeakMap();
  const link = G.linkProgram; G.linkProgram = function (x) { born.set(x, performance.now()); const s = G.getAttachedShaders.call(this, x) ?? []; const n = s.map((z) => (G.getShaderSource.call(this, z) ?? '').length).reduce((a, c) => a + c, 0); const text = s.map((z) => G.getShaderSource.call(this, z)).join('\n'); const name = (/#define SHADER_NAME (.+)/.exec(text)?.[1] ?? '') + ' ' + (/#define SHADER_TYPE (.+)/.exec(text)?.[1] ?? '') + ' ' + [...text.matchAll(/uniform \w+ (\w+)/g)].map((m) => m[1]).filter((m) => !/Matrix|camera|isOrtho/.test(m)).slice(-5).join(','); log.links.push({ at: performance.now(), size: n, name, x }); return link.call(this, x); };
  const par = G.getProgramParameter; G.getProgramParameter = function (x, k) { const a = performance.now(); const r = par.call(this, x, k); const d = performance.now() - a; const l = log.links.find((e) => e.x === x); if (l) { if (k === 0x91b1 && r && !l.done) l.done = performance.now(); if (d > 5) { l.wait = (l.wait ?? 0) + d; l.done ??= performance.now(); } } return r; };
  new PerformanceObserver((l) => { for (const e of l.getEntries()) log.long.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ entryTypes: ['longtask'] });
});
const cdp = await p.context().newCDPSession(p); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 2000 }); await cdp.send('Profiler.start');
await p.goto(`http://localhost:${o.port}/#${q}&quality=${o.quality}`); await p.waitForFunction(() => document.documentElement.dataset.arrived, null, { timeout: 60000 });
const seen = await p.evaluate(() => new Promise((ok) => { const t0 = performance.now(); const f = () => { const s = window.__stage; if ((s && s.look.captured > 0) || performance.now() - t0 > 40000) ok(performance.now()); else requestAnimationFrame(f); }; f(); }));
await p.waitForTimeout(1500);
const r = await p.evaluate(() => { const l = window.__load; const res = performance.getEntriesByType('resource'); return { files: res.length, mb: +(res.reduce((a, e) => a + (e.encodedBodySize || 0), 0) / 1e6).toFixed(1), lastFile: Math.round(Math.max(...res.map((e) => e.responseEnd))), slow: res.sort((a, c) => c.responseEnd - a.responseEnd).slice(0, 6).map((e) => `${e.name.split('/').pop()} ${Math.round(e.startTime)}-${Math.round(e.responseEnd)}`), links: l.links.map((e) => ({ at: Math.round(e.at), took: Math.round((e.done ?? 0) - e.at), wait: Math.round(e.wait ?? 0), kb: Math.round(e.size / 1000), name: e.name })), long: l.long.filter((e) => e[1] > 100) }; });
console.log('room seen', Math.round(seen), 'ms; files', r.files, r.mb, 'MB, last at', r.lastFile, r.slow.join(' | '));
console.log('programs', r.links.length, 'first link', r.links[0]?.at, 'last done', Math.max(...r.links.map((e) => e.at + e.took)), 'blocked in total', r.links.reduce((a, e) => a + e.wait, 0));
for (const e of r.links.sort((a, c) => c.took - a.took).slice(0, 14)) console.log(' ', JSON.stringify(e));
console.log('waited for one by one:'); for (const e of r.links.filter((x) => x.wait > 5).sort((x, y) => y.wait - x.wait)) console.log(' ', JSON.stringify(e));
console.log('long tasks', JSON.stringify(r.long));
const { profile } = await cdp.send('Profiler.stop'); const byId = new Map(profile.nodes.map((n) => [n.id, n])); const up = new Map(); for (const n of profile.nodes) for (const c of n.children ?? []) up.set(c, n.id);
// the profile's clock starts with navigation, give or take: line it up with the longest pause in each long task
const t0 = profile.startTime; let t = t0; const at = profile.timeDeltas.map((d) => (t += d));
const nav = await p.evaluate(() => performance.timeOrigin); void nav;
const zero = Number(process.env.SHIFT ?? 0);
for (const [a, d] of r.long.filter((e) => e[1] > 800)) { const own = new Map(), all = new Map();
  profile.samples.forEach((id, i) => { const ms = (at[i] - t0) / 1000 - zero; if (ms < a || ms > a + d) return; const w = profile.timeDeltas[i] / 1000; let n = byId.get(id); const nm = (x) => `${x.callFrame.functionName || '(anon)'} ${x.callFrame.url.split('/').pop()}:${x.callFrame.lineNumber + 1}:${x.callFrame.columnNumber}`; own.set(nm(n), (own.get(nm(n)) ?? 0) + w); const seen = new Set(); while (n) { const k = nm(n); if (!seen.has(k)) { seen.add(k); all.set(k, (all.get(k) ?? 0) + w); } n = byId.get(up.get(n.id)); } });
  const top = (m, k) => [...m].sort((x, y) => y[1] - x[1]).slice(0, k).map(([n, v]) => `${Math.round(v)} ${n}`).join('\n    '); console.log(`\n== ${a}+${d}\n  own\n    ${top(own, 8)}\n  with callees\n    ${top(all, 26)}`); }
await b.close();
