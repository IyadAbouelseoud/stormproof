// Looks at the pad from fixed places, both rockets, on one sheet, with draws and triangles of each view.
//   node qa/play/pad.mjs views=window,stand,... [rocket=big|light|both] [size=1440x900] [quality=high] [port=3021] [out=pad] [cols=3] [keep=1] [dawn=0.6] [season=0.5]
// A view may also be numbers: x:y:z:tx:ty:tz:fov
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const o = { views: 'window,stand,base,above', rocket: 'big', size: '1440x900', quality: 'high', port: '3021', out: 'pad', cols: '3', dawn: '', season: '', wide: '1950', ...Object.fromEntries(process.argv.slice(2).map((x) => [x.slice(0, x.indexOf('=')), x.slice(x.indexOf('=') + 1)])) };
const V = {
  big: { stand: [155, 2.6, 1.2, 500, 33, 7, 15], ref: [330, 2.6, 0.5, 500, 24, 6, 36], camera: [379, 2.4, 101, 500, 30, 0, 40], base: [489, 6.5, 14, 500, 5, 0, 38], engines: [500.6, -3.2, 9.5, 500, 3.2, 0, 46], mid: [478, 38, 24, 500, 39, 0, 34], nose: [482, 62, 20, 500, 62, 0, 32], above: [470, 170, 60, 503, 0, 0, 44], high: [440, 520, 120, 505, 0, 0, 44], north: [440, 6, -95, 500, 26, 0, 45], under: [443, 11, -72, 500, 60, 0, 45], beach: [640, 1.8, 120, 520, 20, 0, 45], hall: [60, 6, 30, 5, 5, -4, 45], trench: [503, 7, 62, 500, 1, 0, 34], skim: [420, 1.7, 14, 500, 6, 0, 30] },
  light: { stand: [285, 2.6, 1.2, 500, 12.7, 3, 9.1], ref: [430, 2.4, 0.5, 500, 10, 2, 34], camera: [457, 2.4, 36.5, 500, 10, 0, 40], base: [494, 4.5, 7, 500, 4, 0, 38], engines: [500.4, -0.6, 5.2, 500, 3.2, 0, 30], mid: [491, 12, 9, 500, 13, 0, 34], nose: [493, 19, 8, 500, 19.5, 0, 32], above: [480, 70, 30, 503, 0, 0, 44], high: [440, 520, 120, 505, 0, 0, 44], north: [470, 4, -40, 500, 10, 0, 45], under: [480, 6, -25, 500, 20, 0, 45], beach: [640, 1.8, 120, 520, 10, 0, 45], hall: [60, 6, 30, 5, 5, -4, 45], trench: [503, 7, 62, 500, 1, 0, 34], skim: [450, 1.7, 10, 500, 6, 0, 30] },
};
const [width, height] = o.size.split('x').map(Number);
const dir = 'qa/play/shots/pad'; mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await b.newPage({ viewport: { width, height }, hasTouch: width < 600, isMobile: width < 600 });
const bad = new Set(); p.on('console', (m) => { if (m.type() === 'error' || /^\[|missing|WebGL/.test(m.text())) bad.add(m.text().slice(0, 900)); }); p.on('pageerror', (e) => bad.add(`! ${String(e.stack).slice(0, 500)}`));
await p.goto(`http://localhost:${o.port}/#scene=launch&mission=angola&quality=${o.quality}`);
await p.waitForFunction(() => document.documentElement.dataset.arrived, null, { timeout: 60000 });
const shots = [];
for (const rocket of o.rocket === 'both' ? ['big', 'light'] : [o.rocket]) {
  await p.evaluate((id) => window.__launch.setRocket(id), rocket === 'big' ? 'spacex-rideshare' : 'electron');
  await p.waitForTimeout(3500);
  for (const v of o.views.split(',')) {
    const own = V[rocket][v] ?? (v.includes(':') ? v.split(':').map(Number) : null);
    if (own) await p.evaluate(([c, dawn]) => {
      const { camera, director, useDawn } = window.__pad;
      director.stage({ mood: 'dawn', space: 'site' }); window.__launch.look.exposure = 1; useDawn.setState({ goal: dawn });
      camera.hold({ position: c.slice(0, 3), target: c.slice(3, 6), fov: c[6], look: { yaw: 0, pitch: 0 } });
    }, [own, Number(o.dawn || 0.5)]);
    if (o.season) await p.evaluate((x) => window.__pad.usePad.setState({ season: x }), Number(o.season));
    if (own) { await p.addStyleTag({ content: '#root>*:not(:has(canvas)),.sp-layer,.sp-top,.sp-subtitles{visibility:hidden!important} canvas{visibility:visible!important}' }); }
    await p.waitForTimeout(own ? 4200 : 2500);
    const n = await p.evaluate(() => new Promise((r) => { const { gl } = window.__pad; const was = gl.info.autoReset; gl.info.autoReset = false; requestAnimationFrame(() => { gl.info.reset(); requestAnimationFrame(() => { r([gl.info.render.calls, gl.info.render.triangles]); gl.info.autoReset = was; }); }); }));
    const s = await p.screenshot({ type: 'jpeg', quality: 90 }); shots.push([`${rocket} ${v.slice(0, 24)} ${n[0]} draws ${(n[1] / 1000) | 0}k`, s.toString('base64')]);
    if (o.keep) writeFileSync(`${dir}/${o.out}-${rocket}-${v.replace(/:/g, '_')}.jpg`, s);
  }
}
const s2 = await b.newPage({ viewport: { width: Number(o.wide), height: 600 } });
await s2.setContent(`<body style="margin:0;background:#333;display:grid;gap:3px;font:12px sans-serif;color:#fff;grid-template-columns:repeat(${o.cols},1fr)">${shots.map(([n, x]) => `<div style="position:relative"><b style="position:absolute;background:#000a;padding:1px 4px">${n}</b><img style="width:100%;display:block" src="data:image/jpeg;base64,${x}"></div>`).join('')}`);
await s2.screenshot({ path: `${dir}/${o.out}.jpg`, type: 'jpeg', quality: 86, fullPage: true });
console.log(`${dir}/${o.out}.jpg`, shots.map((s) => s[0]).join(' | '), [...bad].join('\n') || 'no errors'); await b.close();
