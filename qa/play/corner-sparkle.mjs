// Turns the table on the bench and counts lone bright pixels in each picture: node qa/play/corner-sparkle.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
await p.goto('http://localhost:3000/#scene=hangar&quality=high');
await p.waitForFunction(() => window.__stage?.look.captured > 0 && window.__stage.look.now.groups.z > 0.65, null, { timeout: 60000 });
await p.waitForTimeout(2500);
const out = [];
for (let i = 0; i < 8; i++) {
  await p.evaluate(async (k) => { const { table } = await import('/src/game/scenes/hangar/Bench.tsx'); table.speed = 0; table.goal = null; table.angle = -0.9 + k * 0.23; }, i);
  await p.waitForTimeout(250);
  const png = (await p.screenshot({ clip: { x: 260, y: 100, width: 420, height: 560 }, ...(i === 3 && { path: 'qa/play/shots/corner/sparkle.png' }) })).toString('base64');
  out.push(await p.evaluate(async (s) => {
    const im = new Image(); im.src = `data:image/png;base64,${s}`; await im.decode();
    const c = new OffscreenCanvas(im.width, im.height).getContext('2d'); c.drawImage(im, 0, 0);
    const d = c.getImageData(0, 0, im.width, im.height).data; const L = (x, y) => { const j = (y * im.width + x) * 4; return 0.2126 * d[j] + 0.7152 * d[j + 1] + 0.0722 * d[j + 2]; };
    let n = 0;
    for (let y = 1; y < im.height - 1; y++) for (let x = 1; x < im.width - 1; x++) { const l = L(x, y); if (l < 170) continue; let m = 0; for (let a = -1; a < 2; a++) for (let e = -1; e < 2; e++) if (a || e) m = Math.max(m, L(x + a, y + e)); if (l > m * 1.25) n++; }
    return n;
  }, png));
}
console.log('lone bright pixels per picture:', out.join(' '));
await b.close();
