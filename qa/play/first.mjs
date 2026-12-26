// A first visit, nothing cached: when is the name there, the first button, the lit picture, and what came down the line until then.
//   sh qa/play/turn.sh gpu timeout 75 node qa/play/first.mjs [port=3032] [phone=1] [mbps=10] [ping=60] [cpu=4] [quality=] [out=first] [site=https://…/]
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const o = { port: '3032', mbps: '10', ping: '60', cpu: '1', out: 'first', ...Object.fromEntries(process.argv.slice(2).map((x) => [x.slice(0, x.indexOf('=')), x.slice(x.indexOf('=') + 1)])) };
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio', '--disable-gpu-shader-disk-cache'] });
const p = await b.newPage(o.phone ? { viewport: { width: 360, height: 720 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } : { viewport: { width: 1440, height: 900 } });
const err = []; p.on('pageerror', (e) => err.push(String(e).slice(0, 200)));
if (o.quality) await p.addInitScript((q) => localStorage.setItem('sp-quality', q), o.quality);
const c = await p.context().newCDPSession(p); await c.send('Network.enable');
if (Number(o.mbps)) await c.send('Network.emulateNetworkConditions', { offline: false, latency: Number(o.ping), downloadThroughput: Number(o.mbps) * 125000, uploadThroughput: 250000 });
if (Number(o.cpu) > 1) await c.send('Emulation.setCPUThrottlingRate', { rate: Number(o.cpu) });
let bytes = 0; let files = 0; const by = new Map(); const url = new Map();
c.on('Network.requestWillBeSent', (e) => url.set(e.requestId, e.request.url)); c.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength; files++; by.set((url.get(e.requestId) ?? '').split('/').slice(-2).join('/'), e.encodedDataLength); });
const t0 = Date.now(); const at = () => ((Date.now() - t0) / 1000).toFixed(1); const line = []; const mark = (n) => line.push(`${n} ${at()} s (${(bytes / 1e6).toFixed(1)} MB, ${files} files)`);
const shots = []; let open = true; const film = (async () => { for (const s of [1, 2, 3, 4, 6, 8, 11, 15, 20]) { while (open && Date.now() - t0 < s * 1000) await new Promise((r) => { setTimeout(r, 40); }); if (!open) return; const w = at(); shots.push([w, (await p.screenshot({ type: 'jpeg', quality: 70 }).catch(() => Buffer.alloc(0))).toString('base64')]); } })();
await p.goto(o.site ?? `http://localhost:${o.port}/`, { waitUntil: 'commit' });
await p.waitForFunction(() => document.querySelector('[data-testid=start]')?.getBoundingClientRect().width > 0, null, { timeout: 60000 }); mark('button');
await p.waitForFunction(() => document.documentElement.dataset.lamp === 'on', null, { timeout: 60000 }).catch(() => line.push('no lamp')); mark('lamp'); const top = [...by].sort((x, y) => y[1] - x[1]).slice(0, 16);
await p.waitForTimeout(1200); shots.push([`${at()} lit`, (await p.screenshot({ type: 'jpeg', quality: 80 })).toString('base64')]); open = false; await film;
const s = await b.newPage({ viewport: { width: 1800, height: 500 } }); await s.setContent(`<body style="margin:0;background:#555;color:#fff;font:14px sans-serif;display:grid;gap:4px;grid-template-columns:repeat(${o.phone ? 10 : 5},1fr)">${shots.map(([n, x]) => `<div>${n}<img style="width:100%;display:block" src="data:image/jpeg;base64,${x}"></div>`).join('')}`);
await s.screenshot({ path: `qa/play/shots/${o.out}.jpg`, type: 'jpeg', quality: 85, fullPage: true }); await b.close();
console.log(line.join('\n')); console.log(top.map(([n, x]) => `${(x / 1000).toFixed(0)} kB ${n}`).join('\n')); if (err.length) console.log('ERRORS', err.join('\n'));
