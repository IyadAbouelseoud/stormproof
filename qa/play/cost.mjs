// Where the graphics chip's milliseconds go: every pass of the picture, then what each group of things on stage costs.
//   sh qa/play/turn.sh measure node qa/play/cost.mjs port=3032 q="scene=hangar&mission=angola" [quality=high] [size=1440x900] [wait=5000] [js="code before measuring"] [by=material|none]
// Uses the chip's own timer. "without X" = the scene pass with all meshes of that material hidden: the difference is what X costs.
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const o = { port: '3032', q: 'scene=hangar&mission=angola', quality: 'high', size: '1440x900', wait: '5000', by: 'material', top: '14', ...Object.fromEntries(process.argv.slice(2).map((x) => [x.slice(0, x.indexOf('=')), x.slice(x.indexOf('=') + 1)])) };
const [width, height] = o.size.split('x').map(Number);
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio', '--enable-webgl-developer-extensions'] });
const p = await b.newPage({ viewport: { width, height } }); p.on('pageerror', (e) => console.log(String(e).slice(0, 300)));
await p.goto(`http://localhost:${o.port}/#${o.q}&quality=${o.quality}`);
await p.waitForFunction(() => document.documentElement.dataset.arrived && window.__three, null, { timeout: 60000 }); await p.waitForTimeout(Number(o.wait));
if (o.js) { console.log(JSON.stringify(await p.evaluate(o.js)) ?? ''); await p.waitForTimeout(1500); }
const out = await p.evaluate(async ({ by, top }) => {
  const { gl, get, post } = window.__three; const c = gl.getContext(); const ext = c.getExtension('EXT_disjoint_timer_query_webgl2'); if (!ext) return { none: true };
  const rec = {}; const open = [];
  const timed = (name, run) => { const q = c.createQuery(); c.beginQuery(ext.TIME_ELAPSED_EXT, q); try { run(); } finally { c.endQuery(ext.TIME_ELAPSED_EXT); } open.push([name, q]); };
  const names = new Map(); post.composer.passes.forEach((x, i) => { const n = `${i} ${x.name || x.constructor.name}`; names.set(x, n); const r = x.render.bind(x);
    x.render = (...a) => { if (i === 0) { // shadows are drawn inside the first render: time them apart
      const sm = gl.shadowMap; const sr = sm.render; if (!sm.__t) { sm.__t = true; } timed(n, () => r(...a)); } else timed(n, () => r(...a)); }; });
  const frames = (n) => new Promise((res) => { const go = () => { for (let i = open.length - 1; i >= 0; i--) { const [name, q] = open[i]; if (c.getQueryParameter(q, c.QUERY_RESULT_AVAILABLE)) { (rec[name] ??= []).push(c.getQueryParameter(q, c.QUERY_RESULT) / 1e6); c.deleteQuery(q); open.splice(i, 1); } } if (n-- > 0) requestAnimationFrame(go); else res(); }; requestAnimationFrame(go); });
  const med = (a) => (a?.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : 0);
  const measure = async (n = 40) => { await frames(8); for (const k in rec) delete rec[k]; await frames(n); return Object.fromEntries(Object.entries(rec).map(([k, v]) => [k, +med(v).toFixed(2)])); };
  const base = await measure(90); const scene = get().scene; const res = { base, total: +Object.values(base).reduce((a, x) => a + x, 0).toFixed(2), info: { ...gl.info.render }, size: [gl.domElement.width, gl.domElement.height], without: {} };
  const first = Object.keys(base).find((k) => k.startsWith('0'));
  const look = window.__stage.look; const shad = []; scene.traverse((x) => { if (x.isLight && x.castShadow) shad.push(x); });
  const was = shad.map((l) => l.shadow.autoUpdate); const sc = get().scene; const keep = look.still; Object.defineProperty(look, 'still', { get: () => true, set: () => {}, configurable: true }); res.still = (await measure())[first]; delete look.still; look.still = keep; void was; void sc;
  if (by === 'material') {
    const groups = new Map(); scene.traverseVisible((x) => { if (x.isMesh || x.isPoints || x.isLine) { const m = Array.isArray(x.material) ? x.material[0] : x.material; const k = m.name || m.type + (x.name ? ':' + x.name : ''); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(x); } });
    for (const [k, list] of groups) { const ms = list.map((x) => x.layers.mask); list.forEach((x) => { x.layers.mask = 0; }); const t = (await measure(14))[first]; list.forEach((x, i) => { x.layers.mask = ms[i]; }); res.without[k] = [+(base[first] - t).toFixed(2), list.length]; }
    res.without = Object.fromEntries(Object.entries(res.without).sort((a, x) => x[1][0] - a[1][0]).slice(0, top));
  }
  return res;
}, { by: o.by, top: Number(o.top) });
console.log(JSON.stringify(out, null, 1).replace(/\[\n\s+([^\]]+?)\n\s+\]/g, (m, x) => `[${x.replace(/\n\s+/g, ' ')}]`)); await b.close();
