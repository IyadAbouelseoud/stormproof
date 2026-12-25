// How long until a scene is really on screen, and does it stay: brightness of the picture every second after arriving.
//   sh qa/play/turn.sh gpu node qa/play/arrive.mjs port=3032 [secs=14] "scene=hangar&mission=angola" "scene=launch&mission=angola"
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const o = { port: '3032', secs: '14' }; const list = [];
for (const a of process.argv.slice(2)) { const m = /^(port|secs)=(.*)$/.exec(a); if (m) o[m[1]] = m[2]; else list.push(a); }
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
for (const q of list) {
  const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); const bad = new Set(); const at = Date.now(); const secs = () => ((Date.now() - at) / 1000).toFixed(1);
  p.on('pageerror', (e) => bad.add(String(e).slice(0, 300))); p.on('console', (m) => { if (m.type() === 'error' || /look\]|WebGL/.test(m.text())) bad.add(m.text().slice(0, 600)); });
  await p.goto(`http://localhost:${o.port}/#${q}&quality=high`); await p.waitForFunction(() => document.documentElement.dataset.arrived, null, { timeout: 60000 }).catch(() => bad.add('never arrived'));
  const row = [`arrived ${secs()}s`];
  for (let i = 0; i < Number(o.secs); i++) { await p.waitForTimeout(1000);
    const png = (await p.screenshot({ type: 'jpeg', quality: 60, clip: { x: 60, y: 120, width: 800, height: 600 } })).toString('base64');
    const l = await p.evaluate(async (d) => { const im = new Image(); im.src = `data:image/jpeg;base64,${d}`; await im.decode(); const c = new OffscreenCanvas(40, 30), g = c.getContext('2d'); g.drawImage(im, 0, 0, 40, 30); const x = g.getImageData(0, 0, 40, 30).data; let s = 0; for (let k = 0; k < x.length; k += 4) s += x[k] + x[k + 1] + x[k + 2]; return s / 3600; }, png);
    row.push(`${secs()}:${l.toFixed(0)}`); }
  console.log(q, '\n ', row.join(' '), '\n ', [...bad].join('\n  ') || 'no errors'); await p.close();
}
await b.close();
