// Rebuild Phase 2B E2E: the 3D hangar on the Build screen, in a real (headed) Chromium on this machine's GPU.
//
//   node qa/rebuild/e2e-hangar.mjs            # builds web/dist (prod) + web/dist-e2e (--mode test), then tests
//   SKIP_BUILD=1 node qa/rebuild/e2e-hangar.mjs
//   HEADLESS=1 node qa/rebuild/e2e-hangar.mjs # CI-style; draw-call numbers are then not evidence
//   ONLY=1440-en node qa/rebuild/e2e-hangar.mjs
//
// Production build under a GitHub Pages-like subpath, 1440x900 and 390x844 (touch), EN and AR. For each:
// the hangar starts built from the design; install by tap-tap, by drag and by keyboard; a wrong mount and an
// occupied mount are refused without touching the design, with one-click Remove; rotate and flip are visual
// only; undo/redo (buttons and Ctrl+Z / Ctrl+Shift+Z); exploded view, hide shell, deploy test; frame swap;
// reset with confirm (and undo of it); Launch is blocked while a mount is empty. After every step the
// accessible mirror (A11) must agree three ways: installed (assembly) == design (MissionDesign) == rendered
// (scene graph). Zero console errors, zero external requests. Also: #classic and no-WebGL2 show the 2D bay.
// Output: qa/rebuild/phase2b/e2e-hangar.json, review JPEGs in qa/rebuild/phase2b/, the rest in shots/.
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
const out = path.join(here, 'phase2b');
const shots = path.join(out, 'shots');
fs.mkdirSync(shots, { recursive: true });

const SUB = '/stormproof/';
const PROD_PORT = 4197;
const TEST_PORT = 4198;
const vite = path.join(web, 'node_modules/vite/bin/vite.js');
const sockets = JSON.parse(fs.readFileSync(path.join(root, 'content/assembly/sockets.json'), 'utf8'));
/** The scene reports the frame by its GLB node (frame_6u); parts by their part id. */
const FRAME_NODE = Object.fromEntries(Object.entries(sockets.formFactors).map(([ff, f]) => [ff, f.node]));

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
const hasTestBuild = fs.existsSync(path.join(web, 'dist-e2e', 'index.html'));
if (hasTestBuild) await serve(TEST_PORT, 'dist-e2e');
const PROD = `http://localhost:${PROD_PORT}${SUB}`;
const TEST = `http://localhost:${TEST_PORT}${SUB}`;

const browser = await chromium.launch({ headless: process.env.HEADLESS === '1', executablePath: process.env.PW_CHROMIUM || undefined });

// ---------------------------------------------------------------------------- helpers
const results = [];
const problems = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail });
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
  if (opts.noWebGL)
    await ctx.addInitScript(() => {
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (id, ...rest) {
        return id === 'webgl2' ? null : orig.call(this, id, ...rest);
      };
    });
  const page = await ctx.newPage();
  const log = { errors: [], external: [] };
  page.on('console', (m) => m.type() === 'error' && log.errors.push(m.text()));
  page.on('pageerror', (e) => log.errors.push(String(e)));
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (!['localhost', '127.0.0.1'].includes(u.hostname) && !['data:', 'blob:'].includes(u.protocol)) log.external.push(r.url());
  });
  return { ctx, page, log };
}

const H = '[data-testid=hangar]';
const settle = (page, ms = 350) => page.waitForTimeout(ms);
const hAttr = (page, name) => page.locator(H).getAttribute(name);
const mirror = (page) =>
  page.$$eval('[data-testid=hangar-mirror] li', (els) =>
    Object.fromEntries(els.map((e) => [e.dataset.slot, { installed: e.dataset.installed, design: e.dataset.design, rendered: e.dataset.rendered, step: e.dataset.step, flip: e.dataset.flip }])),
  );
const frames = (page) =>
  page.$eval('[data-testid=hangar-mirror]', (e) => ({ frame: e.dataset.frame, design: e.dataset.designFrame, rendered: e.dataset.renderedFrame }));
const toastKey = (page) => page.locator('[data-testid=hangar-toast]').getAttribute('data-key').catch(() => null);

/** A11: installed == design == rendered for every installed slot; empty slots render nothing. */
async function agree(page, label) {
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll('[data-testid=hangar-mirror] li')].every((e) =>
        e.dataset.installed ? e.dataset.installed === e.dataset.design && e.dataset.installed === e.dataset.rendered : e.dataset.rendered === '',
      ),
    null,
    { timeout: 6000 },
  ).catch(() => {});
  const m = await mirror(page);
  const bad = Object.entries(m).filter(([, v]) => (v.installed ? !(v.installed === v.design && v.installed === v.rendered) : v.rendered !== ''));
  const f = await frames(page);
  const frameOk = f.frame === f.design && f.rendered === FRAME_NODE[f.frame];
  check(`${label}: mirror agrees (installed = design = rendered)`, bad.length === 0 && frameOk, bad.length || !frameOk ? JSON.stringify({ bad, f }) : '');
  return m;
}

async function tapOrClick(page, locator, mobile) {
  if (mobile) await locator.tap();
  else await locator.click();
}

async function toBuild(page, lang) {
  await page.goto(PROD);
  await page.waitForFunction(() => !document.querySelector('.engine-status'), null, { timeout: 30000 });
  if (lang === 'ar') {
    await page.locator('.lang-toggle-btn').click();
    await page.waitForFunction(() => document.documentElement.dir === 'rtl');
  }
  const coach = page.locator('[data-testid="coach"] .sp-btn--quiet');
  if (await coach.count()) await coach.first().click().catch(() => {});
  await page.click('.nav-controls-bar .sp-btn-nav >> nth=1');
  await page.waitForSelector('#screen-heading-build', { timeout: 10000 });
  if (await coach.count()) await coach.first().click().catch(() => {});
}

async function hangarReady(page) {
  await page.waitForSelector(H, { timeout: 20000 });
  await page.waitForFunction((sel) => document.querySelector(sel)?.getAttribute('data-loading') === 'false', H, { timeout: 30000 });
  await page.locator(H).scrollIntoViewIfNeeded();
  await page.evaluate((sel) => {
    const el = document.querySelector(sel);
    window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - (window.innerWidth < 700 ? 8 : 90));
  }, H);
  await settle(page, 900);
}

const shotStage = (page, name) => page.locator(H).screenshot({ path: path.join(out, name), type: 'jpeg', quality: 82 });
const shotView = (page, name) => page.screenshot({ path: path.join(out, name), type: 'jpeg', quality: 80 });
const keepShot = (page, name) => page.locator(H).screenshot({ path: path.join(shots, name), type: 'jpeg', quality: 70 });

async function socket(page, id) {
  const s = page.locator(`.hangar-socket[data-socket="${id}"]`);
  await s.waitFor({ state: 'attached', timeout: 5000 });
  return s;
}
async function pickSlot(page, slot, mobile) {
  await tapOrClick(page, page.locator(`.hangar-slot[data-slot="${slot}"]`), mobile);
  await settle(page, 200);
}
async function otherPart(page, slot, current) {
  const ids = await page.$$eval('.hangar-cell[data-part]', (els) => els.map((e) => e.dataset.part));
  return ids.find((x) => x !== current && x.startsWith(slot === 'panels' ? 'panels' : slot));
}
async function removeVia(page, slot) {
  // the accessible mirror's remove button is the keyboard/AT path; it is visually hidden until focused
  const btn = page.locator(`[data-testid=hangar-mirror] li[data-slot="${slot}"] button`).last();
  await btn.focus();
  await page.keyboard.press('Enter');
  await settle(page, 300);
}

// ---------------------------------------------------------------------------- machine
const machine = await (async () => {
  const { ctx, page } = await newPage();
  await page.goto(PROD);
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
].filter((c) => !process.env.ONLY || process.env.ONLY.split(',').includes(c.id));

for (const c of combos) {
  console.log(`\n== prod ${c.id}`);
  const { ctx, page, log } = await newPage(c);
  const m = c.mobile;
  try {
    await toBuild(page, c.lang);
    await hangarReady(page);
    check(`${c.id} hangar replaces the bay (WebGL2)`, (await page.locator(H).count()) === 1 && (await page.locator('.bay-cards').count()) === 0);
    const start = await agree(page, `${c.id} start`);
    check(`${c.id} starts built: 7 of 7 mounts filled`, Object.values(start).every((v) => v.installed), '');
    if (c.id === '1440-en') await shotStage(page, 'hangar-1440-en-start.jpg');
    if (c.id === '1440-ar') await shotStage(page, 'hangar-1440-ar-start.jpg');
    if (c.id === '390-en') await shotView(page, 'hangar-390-en-start.jpg');
    if (m) {
      // a sideways swipe on the rack strip scrolls it and lifts nothing (touch-action: pan-x)
      const strip = await page.locator('.hangar-cells').boundingBox();
      const cdp = await ctx.newCDPSession(page);
      const rtl = c.lang === 'ar'; // the strip starts at the right in Arabic: swipe towards its end
      const x0 = Math.round(strip.x + strip.width * (rtl ? 0.3 : 0.7));
      const y0 = Math.round(strip.y + strip.height / 2);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0 }] });
      for (let i = 1; i <= 12; i++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (rtl ? 1 : -1) * i * 18, y: y0 }] });
        await page.waitForTimeout(16);
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await settle(page, 400);
      const sl = await page.$eval('.hangar-cells', (e) => Math.abs(e.scrollLeft));
      check(`${c.id} rack strip scrolls under a swipe`, sl > 20, `scrollLeft ${sl}`);
      check(`${c.id} a swipe lifts no part`, (await hAttr(page, 'data-held')) === '');
      await page.$eval('.hangar-cells', (e) => (e.scrollLeft = 0));
    }

    // -- wrong mount: a radio held over the camera mount is refused, nothing changes
    await pickSlot(page, 'radio', m);
    const radioId = await otherPart(page, 'radio', start.radio.installed);
    await tapOrClick(page, page.locator(`.hangar-cell[data-part="${radioId}"]`), m);
    check(`${c.id} tap picks a part`, (await hAttr(page, 'data-held')) === radioId);
    const wrong = await socket(page, 'socket_camera_1');
    check(`${c.id} other mounts show as wrong while holding`, (await wrong.getAttribute('data-state')) === 'wrong');
    await tapOrClick(page, wrong, m);
    await settle(page);
    check(`${c.id} wrong mount refused`, (await toastKey(page)) === 'hangar.socket_wrong');
    check(`${c.id} refusal leaves the design alone`, JSON.stringify(await mirror(page)) === JSON.stringify(start));

    // -- occupied mount: blocked, with one-click Remove; then the wanted part installs
    const camId = await (async () => {
      await pickSlot(page, 'camera', m);
      return otherPart(page, 'camera', start.camera.installed);
    })();
    await tapOrClick(page, page.locator(`.hangar-cell[data-part="${camId}"]`), m);
    const occ = await socket(page, 'socket_camera_1');
    check(`${c.id} occupied mount shows as occupied`, (await occ.getAttribute('data-state')) === 'occupied');
    await tapOrClick(page, occ, m);
    await settle(page);
    check(`${c.id} occupied mount refused`, (await toastKey(page)) === 'hangar.socket_blocked');
    if (c.id === '1440-en') await shotStage(page, 'hangar-1440-en-blocked.jpg');
    await tapOrClick(page, page.locator('[data-testid=toast-remove]'), m);
    await settle(page, 500);
    let mm = await agree(page, `${c.id} after Remove`);
    check(`${c.id} Remove empties the camera mount`, mm.camera.installed === '');
    check(`${c.id} Launch gate sees the empty mount`, (await page.locator('[data-testid=build-check]').getAttribute('data-ready')) === 'false');
    check(`${c.id} inspector offers the wanted part`, (await page.locator('[data-testid=hangar-inspector]').getAttribute('data-part')) === camId);
    // tap-tap install onto the now-empty mount
    await tapOrClick(page, page.locator(`.hangar-cell[data-part="${camId}"]`), m);
    const empty = await socket(page, 'socket_camera_1');
    check(`${c.id} empty matching mount shows as valid`, (await empty.getAttribute('data-state')) === 'valid');
    if (c.id === '390-en') await shotView(page, 'hangar-390-en-holding.jpg');
    await tapOrClick(page, empty, m);
    await settle(page, 900);
    mm = await agree(page, `${c.id} tap-tap install`);
    check(`${c.id} tap-tap installs the camera`, mm.camera.installed === camId && (await toastKey(page)) === 'hangar.installed_on');

    // -- drag install: remove the radio, drag one from the rack onto its mount
    await removeVia(page, 'radio');
    await pickSlot(page, 'radio', m);
    await page.keyboard.press('Escape');
    const cell = page.locator(`.hangar-cell[data-part="${radioId}"]`);
    const cb = await cell.boundingBox();
    await page.mouse.move(cb.x + cb.width * 0.2, cb.y + cb.height / 2);
    await page.mouse.down();
    await page.mouse.move(cb.x + cb.width * 0.2 + 12, cb.y + cb.height / 2 - 10, { steps: 3 });
    await settle(page, 150);
    check(`${c.id} drag lifts the part`, (await hAttr(page, 'data-held')) === radioId);
    const target = await socket(page, 'socket_radio_1');
    const tb = await target.boundingBox();
    await page.mouse.move(tb.x + tb.width / 2, tb.y + tb.height / 2, { steps: 14 });
    await settle(page, 150);
    if (c.id === '1440-en') await shotStage(page, 'hangar-1440-en-drag.jpg');
    await page.mouse.up();
    await settle(page, 900);
    mm = await agree(page, `${c.id} drag install`);
    check(`${c.id} drag installs the radio`, mm.radio.installed === radioId);

    // -- keyboard install: battery out, Enter on a rack cell, Enter on its (internal) mount
    await removeVia(page, 'battery');
    await pickSlot(page, 'battery', m);
    await page.keyboard.press('Escape');
    const batId = await otherPart(page, 'battery', '__none__');
    await page.locator(`.hangar-cell[data-part="${batId}"]`).focus();
    await page.keyboard.press('Enter');
    check(`${c.id} keyboard picks a part`, (await hAttr(page, 'data-held')) === batId);
    const bs = await socket(page, 'socket_battery_1');
    await bs.focus();
    await page.keyboard.press('Enter');
    await settle(page, 900);
    mm = await agree(page, `${c.id} keyboard install`);
    check(`${c.id} keyboard installs the battery`, mm.battery.installed === batId);

    // -- rotate and flip are visual only (selected installed part)
    const before = JSON.stringify(Object.fromEntries(Object.entries(mm).map(([k, v]) => [k, v.design])));
    await page.locator('[data-testid=hangar-mirror] li[data-slot="battery"] button').first().focus();
    await page.keyboard.press('Enter');
    await settle(page, 300);
    check(`${c.id} battery selected`, (await hAttr(page, 'data-selected')) === 'battery');
    // keys work on the selected part (focus may be anywhere in the hangar or on the page body)
    await page.keyboard.press('ArrowRight');
    await settle(page, 200);
    check(`${c.id} ArrowRight rotates the selected part`, (await mirror(page)).battery.step === '1');
    await page.keyboard.press('ArrowLeft');
    await settle(page, 200);
    // the focused mirror is a panel of its own on phones; leave it before using the inspector buttons
    await page.evaluate(() => document.activeElement?.blur());
    await page.locator('[data-testid=rotate-cw]').click();
    await settle(page, 300);
    let after = await mirror(page);
    check(`${c.id} rotate changes the step only`, after.battery.step === '1' && JSON.stringify(Object.fromEntries(Object.entries(after).map(([k, v]) => [k, v.design]))) === before, `step ${after.battery.step}`);
    await page.locator('[data-testid=flip]').click();
    await settle(page, 300);
    after = await mirror(page);
    check(`${c.id} flip changes the flip only`, after.battery.flip === 'true');
    if (c.id === '1440-en') await shotStage(page, 'hangar-1440-en-inspector.jpg');

    // -- undo / redo: buttons and keys
    await page.locator('[data-testid=undo]').click();
    await settle(page, 200);
    check(`${c.id} undo (button) reverts the flip`, (await mirror(page)).battery.flip === 'false');
    await page.locator('[data-testid=redo]').click();
    await settle(page, 200);
    check(`${c.id} redo (button) re-applies it`, (await mirror(page)).battery.flip === 'true');
    await page.locator('[data-testid=redo]').focus();
    await page.keyboard.press('Control+z');
    await settle(page, 200);
    check(`${c.id} Ctrl+Z undoes`, (await mirror(page)).battery.flip === 'false');
    await page.keyboard.press('Control+Shift+z');
    await settle(page, 200);
    check(`${c.id} Ctrl+Shift+Z redoes`, (await mirror(page)).battery.flip === 'true');
    await page.keyboard.press('Escape');

    // -- exploded, shell, deploy
    await tapOrClick(page, page.locator('[data-testid=explode]'), m);
    await settle(page, 900);
    check(`${c.id} exploded view on`, (await hAttr(page, 'data-exploded')) === 'true');
    if (c.id === '1440-en') await shotStage(page, 'hangar-1440-en-exploded.jpg');
    await tapOrClick(page, page.locator('[data-testid=explode]'), m);
    await tapOrClick(page, page.locator('[data-testid=shell]'), m);
    await settle(page, 400);
    check(`${c.id} shell hidden`, (await hAttr(page, 'data-shell')) === 'hidden');
    if (c.id === '1440-ar') await shotStage(page, 'hangar-1440-ar-shell-hidden.jpg');
    await tapOrClick(page, page.locator('[data-testid=shell]'), m);
    await tapOrClick(page, page.locator('[data-testid=deploy]'), m);
    await settle(page, 2200);
    check(`${c.id} deploy test on`, (await hAttr(page, 'data-deployed')) === 'true');
    if (c.id === '1440-en') await shotStage(page, 'hangar-1440-en-deployed.jpg');
    if (c.id === '390-ar') await shotView(page, 'hangar-390-ar-deployed.jpg');
    await tapOrClick(page, page.locator('[data-testid=deploy]'), m);
    await settle(page, 1500);
    check(`${c.id} stowed again`, (await hAttr(page, 'data-deployed')) === 'false');

    // -- camera presets
    for (const v of ['top', 'side', 'front', 'orbit']) {
      if (m) await tapOrClick(page, page.locator('.hangar-views-toggle'), m);
      await tapOrClick(page, page.locator(`[data-testid=view-${v}]`), m);
      await settle(page, 200);
    }
    check(`${c.id} camera presets switch`, (await hAttr(page, 'data-view')) === 'orbit');

    // -- frame swap and back (undo)
    const ff0 = (await frames(page)).frame;
    const ff1 = ff0 === '3U' ? '6U' : '3U';
    await tapOrClick(page, page.locator(`.hangar-frame[data-frame="${ff1}"]`), m);
    await settle(page, 1200);
    const fsw = await frames(page);
    check(`${c.id} frame swap reaches the design and the scene`, fsw.frame === ff1 && fsw.design === ff1, JSON.stringify(fsw));
    await agree(page, `${c.id} after frame swap`);
    if (c.id === '1440-en') await shotStage(page, `hangar-1440-en-frame-${ff1.toLowerCase()}.jpg`);
    await tapOrClick(page, page.locator('[data-testid=undo]'), m);
    await settle(page, 1200);
    check(`${c.id} undo restores the frame`, (await frames(page)).frame === ff0);

    // -- reset with confirm, Launch blocked, undo
    await tapOrClick(page, page.locator('[data-testid=reset-build]'), m);
    check(`${c.id} reset asks first`, await page.locator('[data-testid=reset-dialog]').isVisible());
    await tapOrClick(page, page.locator('[data-testid=reset-confirm]'), m);
    await settle(page, 900);
    mm = await agree(page, `${c.id} after reset`);
    check(`${c.id} reset empties every mount`, Object.values(mm).every((v) => v.installed === ''));
    check(`${c.id} build check lists 7+ issues`, Number(await page.locator('[data-testid=build-check]').getAttribute('data-issues')) >= 7);
    if (c.id === '1440-en') await shotStage(page, 'hangar-1440-en-reset.jpg');
    // Launch is gated while mounts are empty
    for (let i = 0; i < 3 && !(await page.locator('.launch-btn').count()); i++) {
      const coach2 = page.locator('[data-testid="coach"] .sp-btn--quiet');
      if (await coach2.count()) await coach2.first().click().catch(() => {});
      await page.click('.nav-controls-bar .sp-btn-nav >> nth=1');
      await settle(page, 600);
    }
    const blocked = await page.locator('[data-testid=launch-hangar-blocked]').count();
    const disabled = await page.locator('.launch-btn').isDisabled().catch(() => false);
    check(`${c.id} Launch blocked while mounts are empty`, blocked === 1 && disabled);
    for (let i = 0; i < 3 && !(await page.locator('#screen-heading-build').count()); i++) {
      await page.click('.nav-controls-bar .sp-btn-nav >> nth=0');
      await settle(page, 600);
    }
    await hangarReady(page);
    await tapOrClick(page, page.locator('[data-testid=undo]'), m);
    await settle(page, 900);
    mm = await agree(page, `${c.id} undo reset`);
    check(`${c.id} undo brings the parts back`, Object.values(mm).every((v) => v.installed));

    check(`${c.id} zero console errors`, log.errors.length === 0, log.errors.slice(0, 3).join(' | '));
    check(`${c.id} zero external requests`, log.external.length === 0, log.external.slice(0, 3).join(' '));
  } catch (e) {
    check(`${c.id} ran to the end`, false, String(e).split('\n')[0]);
    await keepShot(page, `fail-${c.id}.jpg`).catch(() => {});
  }
  await ctx.close();
}

// ---------------------------------------------------------------------------- 2D paths (A10)
{
  console.log('\n== #classic');
  const { ctx, page, log } = await newPage();
  await page.goto(`${PROD}#classic`);
  await page.waitForFunction(() => !document.querySelector('.engine-status'), null, { timeout: 30000 });
  const coach = page.locator('[data-testid="coach"] .sp-btn--quiet');
  if (await coach.count()) await coach.first().click().catch(() => {});
  await page.click('.nav-controls-bar .sp-btn-nav >> nth=1');
  await page.waitForSelector('#screen-heading-build');
  check('#classic shows the 2D equipment bay', (await page.locator('.bay-cards').count()) === 1 && (await page.locator(H).count()) === 0);
  await page.locator('[data-testid=use-3d]').click();
  await page.waitForSelector(H, { timeout: 20000 });
  check('#classic: switch to the 3D hangar', (await page.locator(H).count()) === 1);
  await page.locator('[data-testid=use-2d]').click();
  check('switch back to the 2D bay', (await page.locator('.bay-cards').count()) === 1);
  check('#classic zero console errors', log.errors.length === 0, log.errors.slice(0, 3).join(' | '));
  await ctx.close();
}
{
  console.log('\n== no WebGL2');
  const { ctx, page, log } = await newPage({ noWebGL: true });
  await page.goto(PROD);
  await page.waitForFunction(() => !document.querySelector('.engine-status'), null, { timeout: 30000 });
  const coach = page.locator('[data-testid="coach"] .sp-btn--quiet');
  if (await coach.count()) await coach.first().click().catch(() => {});
  await page.click('.nav-controls-bar .sp-btn-nav >> nth=1');
  await page.waitForSelector('#screen-heading-build');
  check('no WebGL2: the 2D bay, no 3D chunk', (await page.locator('.bay-cards').count()) === 1 && (await page.locator(H).count()) === 0 && (await page.locator('[data-testid=use-3d]').count()) === 0);
  check('no WebGL2 zero console errors', log.errors.length === 0, log.errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ---------------------------------------------------------------------------- reduced motion
{
  console.log('\n== reduced motion');
  const { ctx, page, log } = await newPage({ reducedMotion: 'reduce' });
  await toBuild(page, 'en');
  await hangarReady(page);
  const t0 = Date.now();
  await page.locator('[data-testid=deploy]').click();
  await page.waitForFunction((sel) => document.querySelector(sel)?.getAttribute('data-deployed') === 'true', H, { timeout: 3000 });
  check('reduced motion: deploy toggles at once', Date.now() - t0 < 1500, `${Date.now() - t0} ms`);
  check('reduced motion zero console errors', log.errors.length === 0, log.errors.slice(0, 3).join(' | '));
  await ctx.close();
}

// ---------------------------------------------------------------------------- render cost (test build hooks)
let render = null;
if (hasTestBuild) {
  render = {};
  for (const q of ['medium', 'high']) {
    console.log(`\n== render cost (test build, ${q})`);
    const { ctx, page } = await newPage();
    await ctx.addInitScript((qq) => localStorage.setItem('sp-quality', qq), q);
    await page.goto(TEST);
    await page.waitForFunction(() => !document.querySelector('.engine-status'), null, { timeout: 30000 });
    const coach = page.locator('[data-testid="coach"] .sp-btn--quiet');
    if (await coach.count()) await coach.first().click().catch(() => {});
    await page.click('.nav-controls-bar .sp-btn-nav >> nth=1');
    await hangarReady(page);
    const stats = await page.evaluate(() => window.__spHangar?.stats() ?? null);
    check(`${q}: render cost readable (draw calls, triangles)`, stats && stats.calls > 0, JSON.stringify(stats));
    // frame time while orbiting the camera (every frame renders): rAF intervals while dragging
    const box = await page.locator('[data-stage-hole]').boundingBox();
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    await page.evaluate(() => {
      window.__ft = [];
      let last = performance.now();
      const tick = (t) => {
        window.__ft.push(t - last);
        last = t;
        if (window.__ft.length < 600) window.__ftId = requestAnimationFrame(tick);
      };
      window.__ftId = requestAnimationFrame(tick);
    });
    await page.mouse.move(cx - 120, cy);
    await page.mouse.down();
    for (let i = 0; i < 160; i++) await page.mouse.move(cx - 120 + (i % 60) * 4, cy + Math.sin(i / 9) * 30);
    await page.mouse.up();
    const ft = await page.evaluate(() => {
      cancelAnimationFrame(window.__ftId);
      const a = window.__ft.slice(5).sort((x, y) => x - y);
      const avg = a.reduce((p, v) => p + v, 0) / a.length;
      return { frames: a.length, avgMs: +avg.toFixed(2), p95Ms: +a[Math.floor(a.length * 0.95)].toFixed(2), fps: +(1000 / avg).toFixed(1) };
    });
    render[q] = { ...stats, orbit: ft };
    if (q === 'medium') check('medium quality holds 60 fps while orbiting (avg frame <= 16.7 ms + 5%)', ft.avgMs <= 17.5, JSON.stringify(ft));
    else console.log(`  info high quality orbit: ${JSON.stringify(ft)}`);
    await ctx.close();
  }
}

await browser.close();
const summary = { when: new Date().toISOString(), machine, render, passed: results.filter((r) => r.ok).length, failed: problems.length, results };
fs.writeFileSync(path.join(out, 'e2e-hangar.json'), JSON.stringify(summary, null, 2) + '\n');
console.log(`\n${summary.passed} passed, ${summary.failed} failed`);
if (problems.length) {
  console.log(problems.map((p) => ` - ${p}`).join('\n'));
  process.exitCode = 1;
}
process.exit();
