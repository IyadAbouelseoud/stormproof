// Opens scenes alone and saves a picture of each: node qa/play/look.mjs "scene=title&lang=ar" ... [--size=390x844] [--wait=2500] [--port=3011]
// Prints console errors, outside requests and the time to arrival for each.
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const args = process.argv.slice(2);
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const [w, h] = opt('size', '1440x900').split('x').map(Number);
const port = opt('port', '3011');
const out = new URL('./shots/', import.meta.url);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11'] });
const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: w < 700, deviceScaleFactor: 1 });
for (const hash of args.filter((a) => !a.startsWith('--'))) {
  const page = await ctx.newPage();
  const bad = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') bad.push(m.text().slice(0, 260)); });
  page.on('pageerror', (e) => bad.push(`! ${String(e.stack).slice(0, 500)}`));
  page.on('request', (r) => { const u = new URL(r.url()); if (/^http/.test(u.protocol) && !['localhost', '127.0.0.1'].includes(u.hostname)) bad.push(`OUTSIDE ${r.url()}`); });
  const t0 = Date.now();
  await page.goto(`http://localhost:${port}/#${hash}`);
  if (hash !== 'kit' && !hash.startsWith('classic')) await page.waitForFunction(() => document.documentElement.dataset.arrived, null, { timeout: 45000 }).catch(() => bad.push('never arrived'));
  const ms = Date.now() - t0;
  await page.waitForTimeout(Number(opt('wait', '2500')));
  for (const step of opt('do', '').split(';').filter(Boolean)) {
    if (step.startsWith('wait:')) await page.waitForTimeout(Number(step.slice(5)));
    else await page.locator(step).first().click({ timeout: 5000 }).catch((e) => bad.push(`click ${step}: ${String(e).slice(0, 120)}`));
    await page.waitForTimeout(400);
  }
  const name = opt('name', hash.replace(/[^\w]+/g, '-')) + (w < 700 ? '-phone' : '');
  await page.screenshot({ path: new URL(`${name}.png`, out).pathname.slice(1), fullPage: hash === 'kit' });
  console.log(`${name}: ${ms} ms`, [...new Set(bad)].slice(0, 12));
  await page.close();
}
await browser.close();
