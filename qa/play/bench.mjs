// Plays a whole build and lays the frames on one sheet. node qa/play/bench.mjs [--port 3028] [--size 1440x900] [--way drag|tap|key|mix] [--name x] [--link "mission=angola&mode=engineer"] [--steps all|panels,frame,...]
// Sheet: qa/play/shots/bench/<name>.png. Prints timings, draw calls and faults.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const { chromium } = createRequire(path.join(root, 'web/package.json'))('@playwright/test');
const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(`--${n}`); return i < 0 ? d : argv[i + 1]; };
const [W, H] = opt('size', '1440x900').split('x').map(Number);
const way = opt('way', 'mix'), link = opt('link', 'mission=angola&mode=engineer'), name = opt('name', 'bench'), port = opt('port', '3028');
const radar = link.includes('jeddah');
const BUILD = radar ? { panels: 'panels-medium', battery: 'battery-small', computer: 'computer-basic', pointing: 'pointing-standard', fuel: 'fuel-small', camera: 'camera-radar', radio: 'radio-fast' }
  : { panels: 'panels-large', battery: 'battery-medium', computer: 'computer-standard', pointing: 'pointing-precise', fuel: 'fuel-small', camera: 'camera-standard', radio: 'radio-fast' };
const steps = opt('steps', 'all') === 'all' ? [...Object.keys(BUILD), 'frame', 'power'] : opt('steps', '').split(',');
const out = path.join(root, 'qa/play/shots/bench'); fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const phone = W < 600;
const c = await b.newContext({ viewport: { width: W, height: H }, hasTouch: phone, isMobile: phone, reducedMotion: link.includes('motion=reduced') ? 'reduce' : 'no-preference' });
const p = await c.newPage(); const faults = []; let external = 0;
p.on('pageerror', (e) => faults.push(String(e.stack).slice(0, 400)));
p.on('console', (m) => m.type() === 'error' && faults.push(m.text().slice(0, 200)));
p.on('request', (r) => { const u = new URL(r.url()); if (/^http/.test(u.protocol) && u.hostname !== 'localhost') external++; });
await p.goto(`http://localhost:${port}/#scene=hangar&${link}`);
await p.waitForFunction(() => window.__bench && window.__bench.still(), null, { timeout: 60000 });
await p.waitForTimeout(1500);
const shots = [];
const shot = async (label) => { const f = path.join(out, `_${name}-${shots.length}.jpg`); await p.screenshot({ path: f, type: 'jpeg', quality: 82 }); shots.push([f, label]); };
const s = () => p.evaluate(() => window.__bench.s());
const at = (k) => p.evaluate((x) => window.__bench.at(x), k);
const till = async (f, what, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { const x = await s(); if (f(x)) return x; await p.waitForTimeout(25); } faults.push(`never: ${what} ${JSON.stringify((await s()).note)}`); throw new Error(what); };
const tap = async (x, y) => (phone ? p.touchscreen.tap(x, y) : p.mouse.click(x, y));
const drag = async (id, to, look) => {
  const [x0, y0] = await at(id); await p.mouse.move(x0, y0); await p.mouse.down();
  for (let i = 1; i <= 14; i++) { const [x1, y1] = await at(to); await p.mouse.move(x0 + ((x1 - x0) * i) / 14, y0 + ((y1 - y0) * i) / 14); await p.waitForTimeout(28); if (i === 8 && look) await shot(`${id} carried`); }
  await p.waitForTimeout(350); if (look) await shot(`${id} at ${to}`); await p.mouse.up();
};
const crewOk = async () => { const k = p.getByTestId('handover-ok'); if (await k.count()) { await shot('handover'); await k.first().click(); await p.waitForTimeout(400); } else { const q = p.locator('.sp-handover .sp-key'); if (await q.count()) { await shot('handover'); await q.first().click(); await p.waitForTimeout(500); } } };
try {
  await shot('start');
  let n = 0;
  for (const step of steps) {
    if (step === 'frame') {
      await p.getByTestId('frame-3U').click(); for (const ms of [450, 500, 500, 600]) { await p.waitForTimeout(ms); await shot('frame'); }
      const t = Date.now(); await till((x) => !x.framing, 'framed'); console.log('frame change', 2050 + Date.now() - t, 'ms'); await p.waitForTimeout(300); await shot('3U');
      await p.getByTestId('bench-undo').click(); await p.waitForTimeout(120); await p.mouse.click(30, 400); await till((x) => !x.framing, 'frame undone'); continue;
    }
    if (step === 'early') { await p.getByTestId('power-on').count() ? await p.getByTestId('power-on').click() : 0; await p.waitForTimeout(300); await shot('early'); continue; }
    if (step === 'refuse') { await p.waitForTimeout(1500); await p.getByTestId('frame-3U').click(); await till((x) => !x.framing, 'framed'); await p.waitForTimeout(400); await p.getByTestId('power-on').click(); await crewOk(); await p.waitForTimeout(500); await shot(`refused ${(await s()).note.kind}`); await p.getByTestId('bench-undo').click(); await till((x) => !x.framing, 'undone'); continue; }
    if (step === 'reload') { const was = JSON.stringify((await s()).doc.installed); await p.reload(); await p.waitForFunction(() => window.__bench && window.__bench.still(), null, { timeout: 60000 }); console.log('reload keeps the bench', JSON.stringify((await s()).doc.installed) === was); continue; }
    if (step === 'power') {
      await p.waitForTimeout(1500); await shot('before power'); await p.getByTestId('power-on').click(); await crewOk(); await till((x) => x.power !== 'off', 'power'); await p.waitForTimeout(3600); await shot('opening'); await till((x) => x.power === 'on', 'on'); await p.waitForTimeout(3300); await shot('awake'); continue;
    }
    if ((await s()).slot !== step) await p.getByTestId(`slot-${step}`).click();
    await p.waitForFunction((q) => window.__bench.s().slot === q && window.__bench.still(), step, { timeout: 15000 });
    await p.waitForTimeout(step === 'radio' ? 1500 : 900);
    const id = BUILD[step], how = way === 'mix' ? ['drag', 'tap', 'key'][n % 3] : way;
    await shot(`${step} tray`);
    if (n === 1 && how !== 'key' && !phone) { await drag(id, 'camera', true); await p.waitForTimeout(900); }
    const go = async () => {
      if (how === 'drag') await drag(id, step, true);
      else if (how === 'tap') { const [x, y] = await at(id); await tap(x, y); await p.waitForTimeout(700); await crewOk(); await shot(`${id} in hand`); const [x1, y1] = await at(step); if (!phone) await p.mouse.move(x1, y1, { steps: 6 }); await p.waitForTimeout(phone ? 100 : 400); await tap(x1, y1); }
      else { await p.getByTestId(`pick-${id}`).focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(700); await crewOk(); if (!(await s()).hand) { await p.getByTestId(`pick-${id}`).focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(500); } await shot(`${id} in hand`); await p.keyboard.press('Enter'); }
    };
    await go(); await crewOk();
    if (!(await s()).seating && !(await s()).securing) { await p.waitForTimeout(700); if (!(await s()).seating) await go(); }
    const t = Date.now();
    await p.waitForTimeout(step === 'camera' && radar ? 1100 : 380); await shot(`${id} going in`);
    await till((x) => x.securing || x.note.kind === 'home', `${id} latched`); await p.waitForTimeout(350); await shot(`${id} screws`);
    await till((x) => x.doc.installed[step] && !x.securing, `${id} home`);
    console.log(step, how, Date.now() - t, 'ms, draws', await p.evaluate(() => window.__bench.calls()), await p.evaluate(() => window.__bench.said()?.key)); await p.waitForTimeout(250); await shot(`${id} home`);
    n++;
  }
} catch (e) { faults.push(`stopped: ${String(e).slice(0, 300)}`); await shot('stopped'); }
const cols = phone ? 9 : 5, cw = phone ? 200 : 380;
const sheet = await b.newPage({ viewport: { width: cols * cw, height: 600 } });
await sheet.setContent(`<body style="margin:0;background:#111;display:grid;grid-template-columns:repeat(${cols},${cw}px);font:13px sans-serif;color:#fc8">${shots.map(([f, l]) => `<div><img width=${cw} src="data:image/jpeg;base64,${fs.readFileSync(f).toString('base64')}"><br>${l}</div>`).join('')}`);
await sheet.screenshot({ path: path.join(out, `${name}.png`), fullPage: true });
console.log('faults', faults.length, faults.slice(0, 4).join('\n'), 'external', external);
await b.close();
