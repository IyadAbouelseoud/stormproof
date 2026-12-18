// Phase 0 baseline capture (game rebuild). Walks the CURRENT 7-screen flow for the full
// 16-combination matrix: viewport (1440x900, 390x844) x language (en, ar) x presentation
// (cadet, engineer) x play mode (solo, crew). Screenshots every screen, records console
// errors, failed/external requests, horizontal overflow and an inventory of the interactive
// controls on each screen. Optional flow video for one combination.
//
// Usage (from repo root, after `pnpm --filter @stormproof/web build`):
//   node qa/rebuild/phase0-capture.mjs                 # local `vite preview` of web/dist
//   BASE=https://iyadabouelseoud.github.io/stormproof/ node qa/rebuild/phase0-capture.mjs   # live site
//   ONLY=1440-en-cadet-solo VIDEO=1 node qa/rebuild/phase0-capture.mjs
//   HASH=#classic node qa/rebuild/phase0-capture.mjs   # once the game shell is the default (Phase 3+)
// Output: qa/rebuild/phase0/shots/<combo>/<nn-screen>.png (git-ignored),
//         qa/rebuild/phase0/<label>-capture.json (summary, committed).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../web/package.json'));
const { chromium } = require('@playwright/test');

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const outDir = path.join(here, 'phase0');
const PORT = 4181;
const LOCAL = `http://localhost:${PORT}/`;
const BASE = process.env.BASE || LOCAL;
const label = process.env.LABEL || (BASE === LOCAL ? 'local' : 'live');
const shotsDir = path.join(outDir, 'shots', label);
fs.mkdirSync(shotsDir, { recursive: true });

let server = null;
if (BASE === LOCAL) {
  server = spawn(process.execPath, [path.join(root, 'web/node_modules/vite/bin/vite.js'), 'preview', '--port', String(PORT), '--strictPort'], {
    cwd: path.join(root, 'web'),
    stdio: 'pipe',
  });
  await new Promise((res, rej) => {
    server.stdout.on('data', (d) => String(d).includes(String(PORT)) && res());
    server.on('exit', (c) => rej(new Error(`preview exited ${c}`)));
    setTimeout(() => rej(new Error('preview timeout')), 20000);
  });
}

const VIEWPORTS = [[1440, 900], [390, 844]];
const combos = [];
for (const [w, h] of VIEWPORTS)
  for (const lang of ['en', 'ar'])
    for (const pres of ['cadet', 'engineer'])
      for (const play of ['solo', 'crew']) combos.push({ w, h, lang, pres, play, id: `${w}-${lang}-${pres}-${play}` });

const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const summary = { base: BASE, label, startedAt: new Date().toISOString(), combos: [] };
// PW_CHROMIUM lets a container with a different pinned browser build reuse its own Chromium.
const browser = await chromium.launch(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM, args: ['--no-sandbox'] } : {});

async function inventory(page) {
  return page.evaluate(() => {
    const main = document.querySelector('main') || document.body;
    const els = [...main.querySelectorAll('button, a[href], input, select, [role="slider"], [role="tab"], [tabindex="0"]')];
    const name = (e) => (e.getAttribute('aria-label') || e.innerText || e.getAttribute('title') || e.getAttribute('placeholder') || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 60);
    const shell = [...document.querySelectorAll('header button, header a, footer a, footer button')].map(name);
    return { controls: els.length, names: [...new Set(els.map(name))].slice(0, 80), shell: [...new Set(shell)] };
  });
}

for (const c of combos) {
  if (only && !only.includes(c.id)) continue;
  const dir = path.join(shotsDir, c.id);
  fs.mkdirSync(dir, { recursive: true });
  const ctx = await browser.newContext({
    viewport: { width: c.w, height: c.h },
    recordVideo: process.env.VIDEO === '1' ? { dir: path.join(outDir, 'video', label), size: { width: c.w, height: c.h } } : undefined,
  });
  const page = await ctx.newPage();
  const rec = { id: c.id, problems: [], screens: [], steps: [] };
  const origin = new URL(BASE).origin;
  page.on('console', (m) => m.type() === 'error' && rec.problems.push(`console: ${m.text().slice(0, 200)}`));
  page.on('pageerror', (e) => rec.problems.push(`pageerror: ${e.message.slice(0, 200)}`));
  page.on('requestfailed', (r) => rec.problems.push(`requestfailed: ${r.url()}`));
  page.on('request', (r) => !r.url().startsWith(origin) && !r.url().startsWith('data:') && !r.url().startsWith('blob:') && rec.problems.push(`EXTERNAL: ${r.url()}`));
  let n = 0;
  const shot = async (name, full = false) => {
    await page.waitForTimeout(500);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow > 1) rec.problems.push(`${name}: horizontal overflow ${overflow}px`);
    const file = `${String(++n).padStart(2, '0')}-${name}.png`;
    await page.screenshot({ path: path.join(dir, file), fullPage: full });
    rec.screens.push({ name, file, overflow, ...(await inventory(page)) });
  };
  const step = (s) => rec.steps.push(s);
  const next = () => page.click('.nav-controls-bar .sp-btn-nav >> nth=1');
  const handover = async (where) => {
    if (await page.locator('.handover').count()) {
      await shot(`handover-${where}`);
      await page.click('.handover .sp-btn');
      step(`handover before ${where}`);
    }
  };
  const coach = async () => {
    if (await page.locator('[data-testid="coach"]').count()) {
      await page.locator('[data-testid="coach"] .sp-btn--quiet').click().catch(() => {});
      step('coach tips skipped');
    }
  };
  try {
    const t0 = Date.now();
    await page.goto(BASE + (process.env.HASH || ''));
    await page.waitForFunction(() => !document.querySelector('.engine-status'), null, { timeout: 30000 });
    rec.engineReadyMs = Date.now() - t0;
    if (c.lang === 'ar') await page.click('.lang-toggle-btn');
    await page.click(`.mode-toggle-btn[data-mode="${c.pres}"]`);
    rec.dir = await page.evaluate(() => document.documentElement.dir);
    await shot('brief-top');
    await shot('brief-full', true);
    if (c.play === 'crew') {
      await page.locator('.team-setup .sp-btn').nth(1).click();
      step('crew mode on (Brief team-setup)');
      await shot('brief-crew-setup');
    }
    await coach();
    await next();
    await handover('build');
    await page.waitForSelector('#screen-heading-build', { timeout: 10000 });
    await coach();
    await shot('build');
    const card = page.locator('.bay-cards .sp-part').nth(1);
    if (await card.count()) {
      await card.click();
      step('build: equipped second option of active slot');
      await page.waitForTimeout(800);
      await shot('build-after-equip');
    }
    await next();
    await handover('orbit');
    await page.waitForSelector('#screen-heading-orbit', { timeout: 10000 });
    await page.waitForTimeout(1500);
    await coach();
    await shot('orbit');
    await next();
    await handover('launch');
    await page.waitForSelector('#screen-heading-launch', { timeout: 10000 });
    await coach();
    await shot('launch');
    await page.waitForSelector('.launch-btn:not([disabled])', { timeout: 15000 });
    await page.click('.launch-btn');
    step('launch pressed');
    await page.waitForTimeout(400);
    await shot('launch-countdown');
    await page.waitForSelector('.screen--flight', { timeout: 20000 });
    await handover('flight');
    await shot('flight-start');
    // Play at the fastest speed until the storm card appears (the current "Skip" jumps past it).
    await page.locator('.flight-controls .btn-row .sp-btn').last().click().catch(() => {});
    await page.click('.flight-controls .sp-btn >> nth=0').catch(() => {});
    await page.waitForTimeout(1200);
    await shot('flight-playing');
    await page.waitForSelector('.storm-card', { timeout: 25000 }).catch(() => step('no storm card within 25 s of fastest playback'));
    let storm = false;
    for (let i = 0; i < 60 && !(await page.locator('.reentry').count()); i++) {
      if (await page.locator('.storm-card').count()) {
        if (!storm) await shot('flight-storm');
        storm = true;
        if (c.play === 'crew' && (await page.locator('.storm-vote-row').count())) {
          const rows = page.locator('.storm-vote-row');
          for (let r = 0; r < (await rows.count()); r++) await rows.nth(r).locator('.sp-btn').nth(r % 2).click();
          step('storm: 4 crew votes cast (2 ride-out, 2 safe-mode => tie)');
          await shot('flight-storm-votes');
        }
        await page.locator('.storm-card .sp-btn').last().click().catch(() => {});
      }
      await page.click('.flight-controls .sp-btn--quiet', { timeout: 1000 }).catch(() => {});
      await page.waitForTimeout(300);
    }
    rec.stormShown = storm;
    if (await page.locator('.reentry').count()) await shot('flight-end');
    if (await page.locator('.reentry .sp-btn').count()) await page.click('.reentry .sp-btn');
    else await next();
    await handover('report');
    await page.waitForSelector('.screen--report', { timeout: 20000 });
    await page.waitForTimeout(1500);
    await shot('report');
    await shot('report-full', true);
    rec.reportScore = await page.locator('.report-score-value').innerText().catch(() => null);
    await page.evaluate(() => window.scrollTo(0, 0));
    await next().catch(() => {});
    await handover('refly');
    await page.waitForSelector('.screen--refly', { timeout: 10000 }).catch(() => {});
    await shot('refly');
  } catch (e) {
    rec.problems.push(`WALK FAILED: ${e.message.split('\n')[0]}`);
    await page.screenshot({ path: path.join(dir, 'zz-failure.png') }).catch(() => {});
  }
  await ctx.close();
  rec.problems = [...new Set(rec.problems)];
  summary.combos.push(rec);
  console.log(`${c.id}: ${rec.screens.length} shots, storm=${rec.stormShown}, score=${rec.reportScore}, problems=${rec.problems.length}`);
}

await browser.close();
server?.kill();
summary.finishedAt = new Date().toISOString();
fs.writeFileSync(path.join(outDir, `${label}-capture.json`), JSON.stringify(summary, null, 2));
const bad = summary.combos.filter((r) => r.problems.length);
console.log(bad.length ? `COMBOS WITH PROBLEMS: ${bad.length}\n` + bad.map((r) => `${r.id}: ${r.problems.join(' | ')}`).join('\n') : 'ALL COMBOS CLEAN');
