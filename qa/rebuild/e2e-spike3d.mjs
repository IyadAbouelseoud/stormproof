// Rebuild Phase 1 E2E: the #spike3d 3D test bench in a real (headed) Chromium on this machine's GPU.
//
//   node qa/rebuild/e2e-spike3d.mjs            # builds web/dist (prod) + web/dist-e2e (--mode test), then tests
//   SKIP_BUILD=1 node qa/rebuild/e2e-spike3d.mjs
//   HEADLESS=1 node qa/rebuild/e2e-spike3d.mjs  # CI-style; frame times are then not evidence
//   PW_CHROMIUM=<path to chrome> node qa/rebuild/e2e-spike3d.mjs
//
// Production build, served under a GitHub Pages-like subpath (/stormproof/), at 1440x900 and 390x844 in EN
// and AR: the GLB loads from a same-origin relative URL; mouse rotate/zoom/pan and touch rotate/pinch/pan move
// the view without scrolling the page; list selection and canvas click selection; the deploy clip; context loss
// (WEBGL_lose_context) -> recoverable message -> restore (event and button); reduced motion; no-WebGL fallback;
// zero console errors and zero external requests.
// Test build (dev hooks, A11; never in production): click and list selection highlight the same node; model
// mount/unmount x20 and route mount/unmount x20 return renderer.info.memory to its starting counts; frame times.
// Output: qa/rebuild/phase1/e2e-spike3d.json, 4-6 JPEGs in qa/rebuild/phase1/, the rest in qa/rebuild/phase1/shots/.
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
const out = path.join(here, 'phase1');
const shots = path.join(out, 'shots');
fs.mkdirSync(shots, { recursive: true });

const SUB = '/stormproof/';
const PROD_PORT = 4191;
const TEST_PORT = 4192;
const vite = path.join(web, 'node_modules/vite/bin/vite.js');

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

const browser = await chromium.launch({
  headless: process.env.HEADLESS === '1',
  executablePath: process.env.PW_CHROMIUM || undefined,
  args: ['--js-flags=--expose-gc'],
});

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
  if (opts.noWebGL) {
    await ctx.addInitScript(() => {
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
        if (/webgl/.test(String(type))) return null;
        return orig.call(this, type, ...rest);
      };
    });
  }
  const page = await ctx.newPage();
  const log = { errors: [], external: [], requests: [] };
  page.on('console', (m) => m.type() === 'error' && log.errors.push(m.text()));
  page.on('pageerror', (e) => log.errors.push(String(e)));
  page.on('request', (r) => {
    const u = new URL(r.url());
    log.requests.push(r.url());
    if (!['localhost', '127.0.0.1'].includes(u.hostname) && !u.protocol.startsWith('data') && !u.protocol.startsWith('blob')) log.external.push(r.url());
  });
  return { ctx, page, log };
}

const SPIKE = '[data-testid=spike3d]';
const loaded = (page) =>
  page.waitForFunction((sel) => (document.querySelector(sel)?.getAttribute('data-model-nodes') ?? '').split(' ').length === 6, SPIKE, { timeout: 20000 });
const attr = (page, name) => page.locator(SPIKE).getAttribute(name);
const canvasBox = async (page) => page.locator('[data-testid=game-canvas] canvas').boundingBox();
const canvasShot = async (page) => page.screenshot({ clip: await canvasBox(page), type: 'png' });
const settle = (page) => page.waitForTimeout(250);
const scrollY = (page) => page.evaluate(() => window.scrollY);

async function touchGesture(page, from, to, steps = 8) {
  // from/to: arrays of [x, y] (one or two fingers); one CDP session keeps the touch sequence together
  const s = await page.context().newCDPSession(page);
  const pts = (list) => list.map(([x, y], id) => ({ x, y, id }));
  await s.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts(from) });
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    await s.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts(from.map(([x, y], k) => [x + (to[k][0] - x) * t, y + (to[k][1] - y) * t])) });
  }
  await s.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await s.detach();
  await settle(page);
}

const jpg = async (page, name) => page.screenshot({ path: path.join(out, name), type: 'jpeg', quality: 70 });
const png = async (page, name) => page.screenshot({ path: path.join(shots, name) });

// ---------------------------------------------------------------------------- machine
const machine = await (async () => {
  const { ctx, page } = await newPage();
  await page.goto(`${PROD}#spike3d`);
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
  await page.goto(`${PROD}#spike3d`);
  await loaded(page);
  const glb = log.requests.find((u) => u.endsWith('.glb'));
  check(`${c.id} GLB from same-origin subpath`, glb === `${PROD}models/spike/satellite-3u.glb`, glb);
  if (c.lang === 'ar') {
    await page.locator('.lang-toggle-btn').click();
    await page.waitForFunction(() => document.documentElement.dir === 'rtl');
  }
  await page.locator('[data-testid=game-canvas]').scrollIntoViewIfNeeded();
  await settle(page);
  await png(page, `${c.id}-01-loaded.png`);
  if (c.id === '1440-en') await jpg(page, 'spike-1440-en.jpg');

  // click selection on the initial view: the chassis is at the centre of the canvas
  let box = await canvasBox(page);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await settle(page);
  check(`${c.id} canvas click selects the chassis`, (await attr(page, 'data-selected')) === 'chassis', await attr(page, 'data-selected'));
  check(
    `${c.id} list mirrors the click`,
    (await page.locator('[data-node=chassis]').getAttribute('aria-pressed')) === 'true',
  );
  // list selection
  await page.locator('[data-node=wing_right]').click();
  check(`${c.id} list selects wing_right`, (await attr(page, 'data-selected')) === 'wing_right');

  // rotate / zoom / pan
  await page.locator('[data-testid=game-canvas]').scrollIntoViewIfNeeded();
  box = await canvasBox(page);
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const y0 = await scrollY(page);
  let before = await canvasShot(page);
  if (c.mobile) {
    await touchGesture(page, [[cx - 80, cy + 60]], [[cx + 40, cy + 20]]);
    check(`${c.id} one-finger drag rotates`, !before.equals(await canvasShot(page)));
    before = await canvasShot(page);
    await touchGesture(page, [[cx - 30, cy], [cx + 30, cy]], [[cx - 110, cy], [cx + 110, cy]]);
    check(`${c.id} pinch zooms`, !before.equals(await canvasShot(page)));
    before = await canvasShot(page);
    await touchGesture(page, [[cx - 40, cy], [cx + 40, cy]], [[cx - 40, cy - 70], [cx + 40, cy - 70]]);
    check(`${c.id} two-finger drag pans`, !before.equals(await canvasShot(page)));
    check(`${c.id} page did not scroll during touch`, (await scrollY(page)) === y0, `${y0} -> ${await scrollY(page)}`);
  } else {
    await page.mouse.move(cx - 150, cy + 100);
    await page.mouse.down();
    await page.mouse.move(cx + 50, cy + 40, { steps: 10 });
    await page.mouse.up();
    await settle(page);
    check(`${c.id} mouse drag rotates`, !before.equals(await canvasShot(page)));
    before = await canvasShot(page);
    await page.mouse.move(cx, cy);
    await page.mouse.wheel(0, -400);
    await settle(page);
    check(`${c.id} wheel zooms`, !before.equals(await canvasShot(page)));
    check(`${c.id} wheel did not scroll the page`, (await scrollY(page)) === y0, `${y0} -> ${await scrollY(page)}`);
    before = await canvasShot(page);
    await page.mouse.move(cx, cy);
    await page.mouse.down({ button: 'right' });
    await page.mouse.move(cx + 80, cy - 60, { steps: 8 });
    await page.mouse.up({ button: 'right' });
    await settle(page);
    check(`${c.id} right-drag pans`, !before.equals(await canvasShot(page)));
  }

  // deploy clip
  let sawDeploying = false;
  await page.locator('[data-testid=deploy]').click();
  sawDeploying = (await attr(page, 'data-pose')) === 'deploying';
  await page.waitForFunction((sel) => document.querySelector(sel)?.getAttribute('data-pose') === 'deployed', SPIKE, { timeout: 6000 });
  check(`${c.id} deploy clip plays to the deployed pose`, sawDeploying);
  await settle(page);
  await png(page, `${c.id}-02-deployed.png`);
  if (c.id === '390-ar') await jpg(page, 'spike-390-ar-deployed.jpg');
  if (c.id === '1440-ar') await jpg(page, 'spike-1440-ar-deployed.jpg');

  // context loss via WEBGL_lose_context, recovered by the browser event
  await page.evaluate(() => {
    const gl = document.querySelector('[data-testid=game-canvas] canvas').getContext('webgl2');
    window.__lose = gl.getExtension('WEBGL_lose_context');
    window.__lose.loseContext();
  });
  await page.locator('[data-testid=webgl-lost]').waitFor({ timeout: 5000 });
  check(`${c.id} context loss shows the recoverable message`, await page.locator('[data-testid=webgl-lost]').isVisible());
  check(
    `${c.id} focus moves to Restore when the view pauses`,
    (await page.evaluate(() => document.activeElement?.closest('[data-testid=webgl-lost]') !== null && document.activeElement?.tagName === 'BUTTON')),
  );
  await png(page, `${c.id}-03-context-lost.png`);
  if (c.id === '1440-en') await jpg(page, 'spike-context-lost.jpg');
  await page.evaluate(() => window.__lose.restoreContext());
  await page.locator('[data-testid=webgl-lost]').waitFor({ state: 'detached', timeout: 5000 });
  await loaded(page);
  check(`${c.id} restoreContext re-mounts the scene`, (await page.locator('[data-testid=game-canvas]').getAttribute('data-lost')) === 'false');
  // context loss, recovered with the Restore button
  await page.evaluate(() => {
    const gl = document.querySelector('[data-testid=game-canvas] canvas').getContext('webgl2');
    gl.getExtension('WEBGL_lose_context').loseContext();
  });
  await page.locator('[data-testid=webgl-lost] button').first().click();
  await page.locator('[data-testid=webgl-lost]').waitFor({ state: 'detached', timeout: 5000 });
  await loaded(page);
  check(`${c.id} Restore button recovers the view`, true);
  await settle(page);
  await png(page, `${c.id}-04-restored.png`);

  check(`${c.id} zero console errors`, log.errors.length === 0, log.errors.slice(0, 3).join(' | '));
  check(`${c.id} zero external requests`, log.external.length === 0, log.external.slice(0, 3).join(' | '));
  await ctx.close();
}

// ---------------------------------------------------------------------------- reduced motion
{
  console.log('\n== prod reduced motion');
  const { ctx, page, log } = await newPage({ reducedMotion: 'reduce' });
  await page.goto(`${PROD}#spike3d`);
  await loaded(page);
  const t0 = Date.now();
  await page.locator('[data-testid=deploy]').click();
  await page.waitForFunction((sel) => document.querySelector(sel)?.getAttribute('data-pose') === 'deployed', SPIKE, { timeout: 2000 });
  check('reduced motion: deploy jumps to the final pose', Date.now() - t0 < 600, `${Date.now() - t0} ms`);
  check('reduced motion: zero console errors', log.errors.length === 0, log.errors.join(' | '));
  await ctx.close();
}

// ---------------------------------------------------------------------------- no WebGL
{
  console.log('\n== prod no-WebGL (stubbed getContext)');
  const { ctx, page, log } = await newPage({ noWebGL: true });
  await page.goto(`${PROD}#spike3d`);
  await page.locator('[data-testid=webgl-fallback]').waitFor({ timeout: 5000 });
  const text = await page.locator('[data-testid=webgl-fallback]').innerText();
  check('no-WebGL shows error.webgl', text.includes('3D view is unavailable on this device'));
  check('no-WebGL never requests the 3D chunk', !log.requests.some((u) => /SpikeRoute-.*\.js$/.test(u)));
  await jpg(page, 'spike-no-webgl.jpg');
  await page.locator('[data-testid=webgl-fallback] button').click();
  await page.locator('.mission-flow-container').waitFor({ timeout: 5000 });
  check('no-WebGL button opens the 2D flow', (await page.evaluate(() => location.hash)) === '');
  check('no-WebGL zero console errors', log.errors.length === 0, log.errors.join(' | '));
  await ctx.close();
}
{
  console.log('\n== --disable-gpu --disable-software-rasterizer (informational)');
  const b2 = await chromium.launch({ headless: process.env.HEADLESS === '1', executablePath: process.env.PW_CHROMIUM || undefined, args: ['--disable-gpu', '--disable-software-rasterizer'] });
  const p2 = await (await b2.newContext()).newPage();
  await p2.goto(`${PROD}#spike3d`);
  await p2.waitForTimeout(3000);
  const fallback = await p2.locator('[data-testid=webgl-fallback]').count();
  const nodes = await p2.locator(SPIKE).getAttribute('data-model-nodes').catch(() => null);
  results.push({ name: 'disable-gpu flags (informational)', ok: true, detail: fallback ? 'fallback shown' : `3D still ran (nodes: ${nodes})` });
  console.log(`  info disable-gpu flags: ${fallback ? 'fallback shown' : `3D still ran (nodes: ${nodes})`}`);
  await b2.close();
}

// ---------------------------------------------------------------------------- test build: hooks
const memory = {};
const timing = {};
{
  console.log('\n== test build (dev hooks)');
  const { ctx, page, log } = await newPage();
  await page.goto(`${TEST}#spike3d`);
  await loaded(page);
  await settle(page);
  const stats = () => page.evaluate(() => window.__spDebug.stats());

  // click and list selection highlight the same node
  for (const id of ['wing_right', 'chassis']) {
    for (const b of await page.locator('[data-node][aria-pressed=true]').all()) await b.click(); // start with nothing selected
    const pt = await page.evaluate((n) => window.__spProbe.project(n), id);
    const box = await canvasBox(page);
    await page.mouse.click(box.x + pt.x, box.y + pt.y);
    await settle(page);
    const viaClick = await page.evaluate(() => window.__spProbe.highlighted());
    const pressed = await page.locator('[data-node][aria-pressed=true]').evaluateAll((els) => els.map((e) => e.dataset.node));
    await page.locator(`[data-node=${id}]`).click(); // deselect
    await page.locator(`[data-node=${id}]`).click(); // select via list
    await settle(page);
    const viaList = await page.evaluate(() => window.__spProbe.highlighted());
    check(
      `click and list highlight the same node (${id})`,
      JSON.stringify(viaClick) === JSON.stringify([id]) && JSON.stringify(viaList) === JSON.stringify([id]) && JSON.stringify(pressed) === JSON.stringify([id]),
      `click ${JSON.stringify(viaClick)}, list ${JSON.stringify(viaList)}, pressed ${JSON.stringify(pressed)}`,
    );
  }
  await page.locator('[data-node=chassis]').click(); // clear selection
  await settle(page);

  // quality switch: low drops antialias (a new WebGL context), then back to high
  const before = await stats();
  for (const q of ['low', 'high']) {
    await page.locator('[data-testid=quality]').selectOption(q);
    await page.waitForFunction((sel) => document.querySelector(sel)?.getAttribute('data-quality'), SPIKE);
    await loaded(page);
    await page.waitForTimeout(400);
  }
  const afterQ = await stats();
  await page.locator('[data-node=wing_right]').click();
  await settle(page);
  const litAfterQ = await page.evaluate(() => window.__spProbe.highlighted());
  await page.locator('[data-node=wing_right]').click();
  check(
    'quality high -> low -> high: same counts, selection still highlights',
    JSON.stringify(before) === JSON.stringify(afterQ) && JSON.stringify(litAfterQ) === '["wing_right"]',
    `${JSON.stringify(before)} -> ${JSON.stringify(afterQ)}, lit ${JSON.stringify(litAfterQ)}`,
  );

  // frame times while the deploy clip runs (frameloop "always" only during the clip)
  const idleFramesBefore = await page.evaluate(() => window.__spProbe.frames());
  await page.waitForTimeout(1000);
  const idleFramesAfter = await page.evaluate(() => window.__spProbe.frames());
  timing.idleFramesPerSecond = idleFramesAfter - idleFramesBefore;
  const sample = page.evaluate(
    () =>
      new Promise((res) => {
        const t = [];
        const f0 = window.__spProbe.frames();
        const tick = (now) => {
          t.push(now);
          if (t.length < 90) requestAnimationFrame(tick);
          else res({ t, rendered: window.__spProbe.frames() - f0 });
        };
        requestAnimationFrame(tick);
      }),
  );
  await page.locator('[data-testid=deploy]').click();
  const { t, rendered } = await sample;
  const d = t.slice(1).map((v, i) => v - t[i]).sort((a, b) => a - b);
  timing.deploy = {
    framesSampled: d.length,
    renderedDuringSample: rendered,
    meanMs: +(d.reduce((s, v) => s + v, 0) / d.length).toFixed(2),
    p95Ms: +d[Math.floor(d.length * 0.95)].toFixed(2),
    maxMs: +d[d.length - 1].toFixed(2),
  };
  check('no frames rendered while idle (demand frameloop)', timing.idleFramesPerSecond <= 1, `${timing.idleFramesPerSecond} frames in 1 s idle`);
  await page.waitForFunction((sel) => document.querySelector(sel)?.getAttribute('data-pose') === 'deployed', SPIKE, { timeout: 6000 });
  await settle(page);
  timing.renderedAfterDeploy = await page.evaluate(async () => {
    const f = window.__spProbe.frames();
    await new Promise((r) => setTimeout(r, 1000));
    return window.__spProbe.frames() - f;
  });
  check('frameloop returns to demand after the clip', timing.renderedAfterDeploy <= 1, `${timing.renderedAfterDeploy} frames in 1 s after`);

  // model mount/unmount x20 inside the same canvas
  const waitStats = async (pred, label) => {
    for (let i = 0; i < 60; i++) {
      const s = await stats();
      if (s && pred(s)) return s;
      await page.waitForTimeout(100);
    }
    throw new Error(`stats never reached ${label}`);
  };
  const start = await stats();
  await page.evaluate(() => window.__spDebug.setModelMounted(false));
  const empty = await waitStats((s) => s.geometries < start.geometries, 'unmounted');
  const cycles = [];
  for (let i = 0; i < 20; i++) {
    await page.evaluate(() => window.__spDebug.setModelMounted(true));
    await loaded(page);
    const on = await waitStats((s) => s.geometries >= start.geometries, 'mounted');
    await page.evaluate(() => window.__spDebug.setModelMounted(false));
    await page.waitForFunction((sel) => document.querySelector(sel)?.getAttribute('data-model-nodes') === '', SPIKE);
    const off = await waitStats((s) => s.geometries === empty.geometries && s.textures === empty.textures, 'unmounted again');
    cycles.push({ on: { g: on.geometries, t: on.textures }, off: { g: off.geometries, t: off.textures } });
  }
  await page.evaluate(() => window.__spDebug.setModelMounted(true));
  await loaded(page);
  const end = await waitStats((s) => s.geometries >= start.geometries, 'final mount');
  memory.model = { start, unmounted: empty, end, cycles: cycles.length, everyCycle: [...new Set(cycles.map((c) => JSON.stringify(c)))] };
  check(
    'model mount/unmount x20: geometries and textures return to the start',
    end.geometries === start.geometries && end.textures === start.textures && memory.model.everyCycle.length === 1,
    `start g${start.geometries}/t${start.textures}, unmounted g${empty.geometries}/t${empty.textures}, end g${end.geometries}/t${end.textures}, distinct cycles ${memory.model.everyCycle.length}`,
  );

  // route mount/unmount x20 (#spike3d <-> 2D flow): every new renderer starts from the same counts
  const heap = () => page.evaluate(() => (window.gc?.(), performance.memory?.usedJSHeapSize ?? null));
  const routeStats = [];
  const heap0 = await heap();
  for (let i = 0; i < 20; i++) {
    await page.evaluate(() => (location.hash = ''));
    await page.locator('.mission-flow-container').waitFor();
    await page.evaluate(() => (location.hash = '#spike3d'));
    await loaded(page);
    await settle(page);
    routeStats.push(JSON.stringify(await stats()));
  }
  await page.evaluate(() => (location.hash = ''));
  await page.locator('.mission-flow-container').waitFor();
  await page.waitForTimeout(500);
  const heap20 = await heap();
  memory.route = { distinctStatsOnMount: [...new Set(routeStats)].map((s) => JSON.parse(s)), heapBytesBefore: heap0, heapBytesAfter20: heap20 };
  check('route mount/unmount x20: same renderer counts on every mount', memory.route.distinctStatsOnMount.length === 1, JSON.stringify(memory.route.distinctStatsOnMount));
  check('route x20 JS heap (after gc) within +10%', heap0 && heap20 ? heap20 <= heap0 * 1.1 : true, `${heap0} -> ${heap20} bytes`);
  check('test build zero console errors', log.errors.length === 0, log.errors.slice(0, 3).join(' | '));
  check('test build zero external requests', log.external.length === 0);
  await ctx.close();
}

// ---------------------------------------------------------------------------- prod bundle hygiene
{
  const assets = path.join(web, 'dist/assets');
  const all = fs.readdirSync(assets).filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(path.join(assets, f), 'utf8')).join('\n');
  check('production bundle has no __spDebug / __spProbe hooks', !/__spDebug|__spProbe/.test(all));
}

await browser.close();
servers.forEach((s) => s.kill());

const summary = { date: new Date().toISOString().slice(0, 10), machine, memory, timing, problems, results };
fs.writeFileSync(path.join(out, 'e2e-spike3d.json'), `${JSON.stringify(summary, null, 2)}\n`);
console.log(`\n${results.filter((r) => r.ok).length}/${results.length} checks passed; ${problems.length} problem(s). Summary: qa/rebuild/phase1/e2e-spike3d.json`);
process.exit(problems.length ? 1 : 0);
