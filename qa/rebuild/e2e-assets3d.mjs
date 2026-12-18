// Rebuild Phase 2A E2E: the #assets3d art-review page in a real (headed) Chromium on this machine's GPU.
//
//   node qa/rebuild/e2e-assets3d.mjs            # builds web/dist (prod) + web/dist-e2e (--mode test), then tests
//   SKIP_BUILD=1 node qa/rebuild/e2e-assets3d.mjs
//   HEADLESS=1 node qa/rebuild/e2e-assets3d.mjs  # CI-style; frame/draw numbers are then not evidence
//   PW_CHROMIUM=<path to chrome> node qa/rebuild/e2e-assets3d.mjs
//
// Production build under a GitHub Pages-like subpath (/stormproof/), 1440x900 and 390x844, EN and AR:
// all 3 frames + 21 parts load from same-origin relative URLs (one GLB per family) and the accessible list
// mirrors them; every id has an on-canvas label; the deploy test plays the panels and radio clips and stows
// again; reduced motion jumps straight to the end pose; hide/show shell; a GLB that fails to load shows the
// basic stand-ins and error.model; zero console errors and zero external requests.
// Test build (dev hooks, A11): draw calls, triangles and textures with everything on screen.
// Output: qa/rebuild/phase2a/e2e-assets3d.json, review JPEGs in qa/rebuild/phase2a/, the rest in shots/.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const web = path.join(root, 'web');
const require = createRequire(path.join(web, 'package.json'));
const { chromium } = require('@playwright/test');
const out = path.join(here, 'phase2a');
const shots = path.join(out, 'shots');
fs.mkdirSync(shots, { recursive: true });

const SUB = '/stormproof/';
const PROD_PORT = 4195;
const TEST_PORT = 4196;
const vite = path.join(web, 'node_modules/vite/bin/vite.js');
const partsVisual = JSON.parse(fs.readFileSync(path.join(root, 'content/assembly/parts-visual.json'), 'utf8'));
const IDS = ['frame-1u', 'frame-3u', 'frame-6u', ...partsVisual.parts.map((p) => p.partId)];
const DEPLOYABLE = partsVisual.parts.filter((p) => p.deployClip).map((p) => p.partId);

// ---------------------------------------------------------------------------- build + serve
if (!process.env.SKIP_BUILD) {
  const sh = process.platform === 'win32';
  console.log('building prod (web/dist) and test (web/dist-e2e) bundles …');
  execFileSync('pnpm', ['--filter', '@stormproof/web', 'build'], { cwd: root, stdio: 'ignore', shell: sh });
  execFileSync(process.execPath, [vite, 'build', '--mode', 'test', '--outDir', 'dist-e2e', '--emptyOutDir'], { cwd: web, stdio: 'ignore' });
}
const servers = [];
process.on('exit', () => servers.forEach((s) => s.kill()));
async function serve(port, outDir) {
  const p = spawn(process.execPath, [vite, 'preview', '--port', String(port), '--strictPort', '--outDir', outDir, '--base', SUB], { cwd: web, stdio: 'pipe' });
  servers.push(p);
  await new Promise((res, rej) => {
    p.stdout.on('data', (d) => String(d).includes(String(port)) && res());
    p.on('exit', (c) => rej(new Error(`preview ${outDir} exited ${c}`)));
    setTimeout(() => rej(new Error('preview timeout')), 20000);
  });
}
await serve(PROD_PORT, 'dist');
await serve(TEST_PORT, 'dist-e2e');
const PROD = `http://localhost:${PROD_PORT}${SUB}`;
const TEST = `http://localhost:${TEST_PORT}${SUB}`;

const browser = await chromium.launch({ headless: process.env.HEADLESS === '1', executablePath: process.env.PW_CHROMIUM || undefined });

// ---------------------------------------------------------------------------- helpers
const results = [];
const problems = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  if (!ok) problems.push(`${name}${detail ? `: ${detail}` : ''}`);
  console.log(`${ok ? '  ok ' : 'FAIL '} ${name}${detail ? ` — ${detail}` : ''}`);
};

async function newPage(opts = {}) {
  const ctx = await browser.newContext({
    viewport: opts.viewport ?? { width: 1440, height: 900 },
    deviceScaleFactor: opts.mobile ? 3 : 1,
    isMobile: Boolean(opts.mobile),
    hasTouch: Boolean(opts.mobile),
    reducedMotion: opts.reducedMotion ?? 'no-preference',
  });
  const page = await ctx.newPage();
  const log = { errors: [], external: [], requests: [] };
  page.on('console', (m) => m.type() === 'error' && log.errors.push(m.text()));
  page.on('pageerror', (e) => log.errors.push(String(e)));
  page.on('request', (r) => {
    const u = new URL(r.url());
    log.requests.push(r.url());
    if (!['localhost', '127.0.0.1'].includes(u.hostname) && !['data:', 'blob:'].includes(u.protocol)) log.external.push(r.url());
  });
  return { ctx, page, log };
}

const PAGE = '[data-testid=assets3d]';
const settled = (page) => page.waitForFunction((sel) => document.querySelector(sel)?.getAttribute('data-settled') === 'true', PAGE, { timeout: 30000 });
const attr = (page, name) => page.locator(PAGE).getAttribute(name);
const stage = (page) => page.locator('.assets3d__stage');
const statusOf = (page) => page.$$eval('[data-status]', (els) => Object.fromEntries(els.map((e) => [e.getAttribute('data-id'), e.getAttribute('data-status')])));
const settle = (page, ms = 300) => page.waitForTimeout(ms);
const jpgStage = async (page, name) => stage(page).screenshot({ path: path.join(out, name), type: 'jpeg', quality: 80 });
const jpgPage = async (page, name) => page.screenshot({ path: path.join(out, name), type: 'jpeg', quality: 72, fullPage: true });

async function toArabic(page) {
  await page.locator('.lang-toggle-btn').click();
  await page.waitForFunction(() => document.documentElement.dir === 'rtl');
}
async function deploy(page, expectPose) {
  await page.locator('[data-testid=deploy]').click();
  await page.waitForFunction(([sel, p]) => document.querySelector(sel)?.getAttribute('data-pose') === p, [PAGE, expectPose], { timeout: 10000 });
  await settle(page, 400);
}

// ---------------------------------------------------------------------------- machine
const machine = await (async () => {
  const { ctx, page } = await newPage();
  await page.goto(`${PROD}#assets3d`);
  const gpu = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'unknown';
  });
  await ctx.close();
  return { os: `${os.type()} ${os.release()} ${os.arch()}`, cpu: os.cpus()[0]?.model.trim(), gpu, browser: `Chromium ${browser.version()}`, headless: process.env.HEADLESS === '1' };
})();
console.log('machine:', machine);

// ---------------------------------------------------------------------------- prod matrix
const combos = [
  { id: '1440-en', viewport: { width: 1440, height: 900 }, lang: 'en' },
  { id: '1440-ar', viewport: { width: 1440, height: 900 }, lang: 'ar' },
  { id: '390-en', viewport: { width: 390, height: 844 }, lang: 'en', mobile: true },
  { id: '390-ar', viewport: { width: 390, height: 844 }, lang: 'ar', mobile: true },
];
for (const c of combos) {
  console.log(`\n== prod ${c.id}`);
  const { ctx, page, log } = await newPage(c);
  await page.goto(`${PROD}#assets3d`);
  await settled(page);
  if (c.lang === 'ar') await toArabic(page);
  const st = await statusOf(page);
  check(`${c.id} all 24 models loaded (3 frames + 21 parts)`, IDS.every((id) => st[id] === 'loaded'), JSON.stringify(Object.entries(st).filter(([, v]) => v !== 'loaded')));
  check(`${c.id} rendered ids == catalogue ids`, (await attr(page, 'data-loaded')).split(' ').sort().join() === [...IDS].sort().join());
  const glbs = [...new Set(log.requests.filter((u) => u.endsWith('.glb')))];
  check(`${c.id} 10 GLBs, same-origin subpath`, glbs.length === 10 && glbs.every((u) => u.startsWith(`${PROD}models/satellite/`)), glbs.map((u) => u.slice(PROD.length)).join(' '));
  const labels = await page.$$eval('[data-label]', (els) => els.map((e) => e.getAttribute('data-label')));
  check(`${c.id} every id has an on-canvas label`, IDS.every((id) => labels.includes(id)), `${labels.length} labels`);
  await stage(page).scrollIntoViewIfNeeded();
  await settle(page);
  if (c.id === '1440-en') await jpgStage(page, 'assets3d-1440-en-stowed.jpg');

  await deploy(page, 'deployed');
  check(`${c.id} deploy test reaches deployed`, (await attr(page, 'data-pose')) === 'deployed');
  check(`${c.id} deployed message is announced`, (await page.locator('[data-testid=pose]').textContent()).trim().length > 0);
  await stage(page).scrollIntoViewIfNeeded();
  await settle(page);
  if (c.viewport.width === 1440) await jpgStage(page, `assets3d-${c.id}-deployed.jpg`);
  else await jpgPage(page, `assets3d-${c.id}-deployed.jpg`);

  if (c.id === '1440-en') {
    await page.locator('[data-testid=shell]').click();
    check(`${c.id} hide shell`, (await attr(page, 'data-shell')) === 'hidden');
    await settle(page);
    await jpgStage(page, 'assets3d-1440-en-shell-hidden.jpg');
    await page.locator('[data-testid=shell]').click();
    check(`${c.id} show shell`, (await attr(page, 'data-shell')) === 'shown');
  }
  await deploy(page, 'stowed');
  check(`${c.id} stow again`, (await attr(page, 'data-pose')) === 'stowed');
  check(`${c.id} zero console errors`, log.errors.length === 0, log.errors.slice(0, 3).join(' | '));
  check(`${c.id} zero external requests`, log.external.length === 0, log.external.slice(0, 3).join(' '));
  await ctx.close();
}

// ---------------------------------------------------------------------------- reduced motion
{
  console.log('\n== reduced motion');
  const { ctx, page, log } = await newPage({ reducedMotion: 'reduce' });
  await page.goto(`${PROD}#assets3d`);
  await settled(page);
  const t0 = Date.now();
  await page.locator('[data-testid=deploy]').click();
  await page.waitForFunction((sel) => document.querySelector(sel)?.getAttribute('data-pose') === 'deployed', PAGE, { timeout: 5000 });
  check('reduced motion: deploy jumps to the end pose', Date.now() - t0 < 1500, `${Date.now() - t0} ms`);
  check('reduced motion: zero console errors', log.errors.length === 0, log.errors.slice(0, 2).join(' | '));
  await ctx.close();
}

// ---------------------------------------------------------------------------- GLB failure -> stand-ins
{
  console.log('\n== GLB failure');
  const { ctx, page, log } = await newPage();
  await page.route('**/models/satellite/components/radio.glb', (r) => r.abort());
  await page.goto(`${PROD}#assets3d`);
  await settled(page);
  const st = await statusOf(page);
  const radio = ['radio-slow', 'radio-standard', 'radio-fast'];
  check('failed GLB: radio items show the basic model', radio.every((id) => st[id] === 'fallback'), JSON.stringify(radio.map((id) => st[id])));
  check('failed GLB: other families still load', IDS.filter((id) => !radio.includes(id)).every((id) => st[id] === 'loaded'));
  check('failed GLB: error.model line shown', await page.locator('.assets3d__error').isVisible());
  await stage(page).scrollIntoViewIfNeeded();
  await settle(page);
  await page.screenshot({ path: path.join(shots, 'glb-failure.png') });
  check('failed GLB: no uncaught page errors', !log.errors.some((e) => /Uncaught|TypeError|ReferenceError/.test(e)), log.errors.slice(0, 2).join(' | '));
  await ctx.close();
}

// ---------------------------------------------------------------------------- test build: renderer numbers
let renderer = null;
{
  console.log('\n== test build: renderer stats');
  const { ctx, page } = await newPage();
  await page.goto(`${TEST}#assets3d`);
  await settled(page);
  await stage(page).scrollIntoViewIfNeeded();
  await settle(page, 600);
  const stowed = await page.evaluate(() => window.__spAssets?.stats() ?? null);
  await deploy(page, 'deployed');
  const deployed = await page.evaluate(() => window.__spAssets?.stats() ?? null);
  renderer = { stowed, deployed };
  check('test build exposes renderer stats', Boolean(stowed && deployed), JSON.stringify(renderer));
  const prodHook = await (async () => {
    const p2 = await newPage();
    await p2.page.goto(`${PROD}#assets3d`);
    await settled(p2.page);
    const has = await p2.page.evaluate(() => 'stats' in (window.__spAssets ?? {}));
    await p2.ctx.close();
    return has;
  })();
  check('production build has no debug hook (A11)', prodHook === false);
  await ctx.close();
}

await browser.close();
const report = { date: new Date().toISOString(), machine, renderer, passed: results.filter((r) => r.ok).length, total: results.length, results };
fs.writeFileSync(path.join(out, 'e2e-assets3d.json'), `${JSON.stringify(report, null, 2)}\n`);
console.log(`\n${report.passed}/${report.total} checks passed`);
if (problems.length) {
  console.log(problems.join('\n'));
  process.exit(1);
}
process.exit(0);
