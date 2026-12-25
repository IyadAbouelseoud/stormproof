// The control room from any place: node qa/play/room.mjs <out> [port=3044] [q="scene=planning&mission=angola"] "x,y,z>x,y,z[>fov]" ... Pictures: qa/play/shots/beside/room-<out>-<n>.jpg
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const [out, ...rest] = process.argv.slice(2); const get = (k, d) => rest.find((a) => a.startsWith(`${k}=`))?.slice(k.length + 1) ?? d;
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); p.on('pageerror', (e) => console.log(String(e).slice(0, 300)));
await p.goto(`http://localhost:${get('port', '3044')}/#${get('q', 'scene=planning&mission=angola')}&quality=high`); await p.waitForFunction(() => document.documentElement.dataset.arrived && window.__room, null, { timeout: 60000 }); await p.waitForTimeout(4500);
await p.addStyleTag({ content: '.sp-layer,.sp-top,.sp-subtitles{visibility:hidden!important}' }); let n = 0;
for (const v of rest.filter((a) => /^[\d.-]+,/.test(a))) { const [f, t, fov] = v.split('>'); const [x, y, z] = f.split(',').map(Number), [a, c, d] = t.split(',').map(Number);
  await p.evaluate(({ pos, tar, f2 }) => { const r = window.__room.camera; r.hold ? r.hold({ position: pos, target: tar, fov: f2 }) : r.go({ position: pos, target: tar, fov: f2 }, { seconds: 0.01 }); }, { pos: [x, y, z], tar: [a, c, d], f2: Number(fov ?? 45) });
  await p.waitForTimeout(3000); await p.screenshot({ path: `qa/play/shots/beside/room-${out}-${++n}.jpg`, type: 'jpeg', quality: 88 }); }
await b.close();
