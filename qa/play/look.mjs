// Quick looks at any scenes: node qa/play/look.mjs [--port 3000] [--size 1440x900] [--wait 6] name=hashquery ...
// e.g. node qa/play/look.mjs title=scene=title hangar="scene=hangar&mission=angola". Captures go to qa/play/shots/lead/.
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { chromium } = createRequire(path.join(root, 'web/package.json'))('@playwright/test');
const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(`--${n}`); return i < 0 ? d : argv.splice(i, 2)[1]; };
const port = opt('port', '3000'), [w, h] = opt('size', '1440x900').split('x').map(Number), wait = Number(opt('wait', '6'));
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11'] });
const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 600, isMobile: w < 600 });
for (const a of argv) {
  const i = a.indexOf('='), name = a.slice(0, i), hash = a.slice(i + 1);
  const page = await ctx.newPage(); const errors = []; let external = 0;
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 200)));
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
  page.on('request', (r) => { const u = new URL(r.url()); if (/^http/.test(u.protocol) && u.hostname !== 'localhost') external++; });
  await page.goto(`http://localhost:${port}/#${hash}`); await page.waitForTimeout(wait * 1000);
  await page.screenshot({ path: path.join(root, `qa/play/shots/lead/${name}-${w}.png`) });
  console.log(name, 'errors', errors.length, errors[0] ?? '', 'external', external);
  await page.close();
}
await browser.close();
