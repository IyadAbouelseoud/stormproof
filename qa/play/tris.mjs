// Who owns the triangles on stage: drawn in the last frame, by name.   sh qa/play/turn.sh gpu timeout 60 node qa/play/tris.mjs [port=3033] [quality=lite] [only=title,hangar]
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const o = { port: '3033', quality: 'lite', only: 'title,hangar,planning,launch,orbit', top: '16', ...Object.fromEntries(process.argv.slice(2).map((x) => [x.slice(0, x.indexOf('=')), x.slice(x.indexOf('=') + 1)])) };
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
await Promise.all(o.only.split(',').map(async (id) => {
  const p = await b.newPage({ viewport: { width: 360, height: 720 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  await p.goto(`http://localhost:${o.port}/#scene=${id}&mission=angola&flown=1&quality=${o.quality}`); await p.waitForFunction(() => document.documentElement.dataset.arrived && window.__three, null, { timeout: 60000 }); await p.waitForTimeout(5000);
  const r = await p.evaluate((top) => { const { get, gl } = window.__three; const { scene, camera } = get(); const own = gl.renderBufferDirect; const by = {}; let all = 0; let n = 0;
    return new Promise((ok) => { requestAnimationFrame(() => { gl.renderBufferDirect = function (cam, sc, g, m, ob, gr) { const k = (g.index?.count ?? g.attributes.position?.count ?? 0) / 3 * (ob.isInstancedMesh ? ob.count : 1); let q = ob; const path = []; while (q && path.length < 3) { if (q.name) path.push(q.name); q = q.parent; } const s = cam !== camera ? 'SHADOW/other ' : ''; const key = `${s}${m.name || m.type} < ${path.join(' < ')}`; const e = (by[key] ??= [0, 0]); e[0] += k; e[1]++; all += k; n++; return own.call(this, cam, sc, g, m, ob, gr); }; let f = 3; const go = () => { if (f--) requestAnimationFrame(go); else { gl.renderBufferDirect = own; ok([Math.round(all / 3000), Math.round(n / 3), Object.entries(by).sort((a, x) => x[1][0] - a[1][0]).slice(0, top).map(([k, v]) => `${(v[0] / 3000).toFixed(1)}k x${(v[1] / 3).toFixed(1)} ${k}`)]); } }; requestAnimationFrame(go); }); void scene; }); }, Number(o.top));
  console.log(`== ${id}: ${r[0]}k triangles, ${r[1]} draws a frame\n  ${r[2].join('\n  ')}`); await p.close();
}));
await b.close();
