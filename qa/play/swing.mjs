// Pictures out of the middle of a camera move, and a part in the hand: for ghosts and motion blur.
//   sh qa/play/turn.sh gpu node qa/play/swing.mjs [port=3032]
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const port = /port=(\d+)/.exec(process.argv.join(' '))?.[1] ?? '3032';
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } }); const bad = new Set(); p.on('pageerror', (e) => bad.add(String(e))); p.on('console', (m) => { if (m.type() === 'error' || /WebGL|look\]/.test(m.text())) bad.add(m.text().slice(0, 900)); });
await p.goto(`http://localhost:${port}/#scene=hangar&mission=angola&quality=high`); await p.waitForFunction(() => document.documentElement.dataset.arrived, null, { timeout: 60000 }); await p.waitForTimeout(11000);
// the camera is moved by the frame, so a picture always falls into the movement
await p.evaluate(() => { const { camera } = window.__stage; const a = performance.now(); window.__swing = () => { const t = (performance.now() - a) / 1000; camera.hold({ position: [-1.2 + Math.sin(t * 1.6) * 0.9, 1.5, 1.7], target: [-2, 1.15, 0], fov: 38 }); requestAnimationFrame(window.__swing); }; window.__swing(); });
for (let i = 0; i < 2; i++) { await p.waitForTimeout(700); await p.screenshot({ path: `qa/play/shots/beside/swing-${i}.jpg`, type: 'jpeg', quality: 92 }); }
console.log([...bad].join('\n') || 'no errors'); await b.close();
