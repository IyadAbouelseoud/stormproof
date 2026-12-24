// Plays parts of a flight and hangs what it saw on one sheet.
// node qa/play/orbit.mjs <design> "<step>" ... [--day=180] [--size=390x844] [--mode=engineer] [--lang=ar] [--crew=1] [--motion=reduced] [--quality=high] [--port=3024] [--out=orbit] [--cols=3] [--keep=1]
// keep: every frame also as shots/orbit/<out>-<n>.jpg
// design: an id from content/demo (angola-fail, angola-fix, optical-fails, lean-radar-recovery ...) or a challenge id. steps: a test id to press, wait:ms, shot,
// at:<beat|mode> (waits for it), key:Name, js:code, day:<n> (waits until the clock has reached it), burst:<count>x<ms>
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const all = process.argv.slice(2);
const flag = (n, d) => all.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const [design, ...steps] = all.filter((a) => !a.startsWith('--'));
const [w, h] = flag('size', '1440x900').split('x').map(Number);
const read = (f) => JSON.parse(readFileSync(new URL(`../../content/demo/${f}.json`, import.meta.url), 'utf8'));
const code = [...read('angola-demo').missions, ...read('jeddah-demo').missions].find((m) => m.id === design)?.code
  ?? read('challenges').challenges.flatMap((c) => [[c.id, c.start], [`${c.id}+`, c.solution]]).find(([id]) => id === design)?.[1] ?? design;
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11'] });
const touch = w < 700;
const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 });
const bad = new Set();
page.on('console', (m) => { if (m.type() === 'error' || /missing key|^\[/.test(m.text())) bad.add(m.text().slice(0, 300)); });
page.on('pageerror', (e) => bad.add(`! ${String(e.stack).slice(0, 600)}`));
const q = ['mode', 'lang', 'crew', 'motion', 'quality'].map((k) => [k, flag(k, k === 'quality' ? 'high' : null)]).filter(([, v]) => v).map(([k, v]) => `&${k}=${v}`).join('');
await page.goto(`http://localhost:${flag('port', '3024')}/#scene=briefing${q}`);
await page.waitForFunction(() => window.__flight && document.documentElement.dataset.arrived, null, { timeout: 45000 });
await page.evaluate(([c, d]) => { delete document.documentElement.dataset.arrived; if (!window.__flight.fly(c, d)) throw new Error('no such design'); }, [code, Number(flag('day', 0))]);
await page.waitForFunction(() => document.documentElement.dataset.arrived === 'orbit', null, { timeout: 45000 });
await page.waitForTimeout(1800);
const shots = [];
const shoot = async (name) => shots.push([name, (await page.screenshot({ type: 'jpeg', quality: 88 })).toString('base64')]);
const now = () => page.evaluate(() => { const s = window.__ops.getState(); return `${s.mode}/${s.beat ?? '-'} ${s.stop?.id ?? ''} day ${window.__flight.clock.getState().day.toFixed(1)}`; });
const t0 = Date.now();
for (const s of steps) {
  const [k, v] = [s.slice(0, s.indexOf(':')), s.slice(s.indexOf(':') + 1)];
  let ok = true;
  if (k === 'wait') await page.waitForTimeout(Number(v));
  else if (s === 'shot') await shoot(await now());
  else if (k === 'at') ok = await page.waitForFunction((x) => { const o = window.__ops.getState(); return o.beat === x || o.mode === x || o.stop?.kind === x && o.mode === 'stopped'; }, v, { timeout: 60000 }).then(() => true, () => false);
  else if (k === 'day') ok = await page.waitForFunction((x) => window.__flight.clock.getState().day >= x, Number(v), { timeout: 90000 }).then(() => true, () => false);
  else if (k === 'key') await page.keyboard.press(v);
  else if (k === 'js') console.log(JSON.stringify(await page.evaluate(v)));
  else if (k === 'burst') { const [n, ms] = v.split('x').map(Number); for (let i = 0; i < n; i++) { await shoot(await now()); await page.waitForTimeout(ms); } }
  else ok = await page.waitForFunction((x) => { const e = document.querySelector(`[data-testid="${x}"]`); if (!e || e.disabled || e.closest('[inert]')) return false; e.click(); return true; }, s, { timeout: 30000, polling: 100 }).then(() => true, () => false);
  if (!ok) { bad.add(`stuck at ${s}: ${await now()}`); await shoot(`STUCK ${s}`); break; }
}
console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s, ${await now()}`);
if (flag('keep')) { mkdirSync(new URL('shots/orbit/', import.meta.url), { recursive: true }); shots.forEach(([, b], i) => writeFileSync(new URL(`shots/orbit/${flag('out', 'orbit')}-${i + 1}.jpg`, import.meta.url), Buffer.from(b, 'base64'))); }
const cols = Number(flag('cols', touch ? 6 : 3));
const sheet = await browser.newPage({ viewport: { width: 1800, height: 600 } });
await sheet.setContent(`<body style="margin:0;background:#333;color:#fff;font:13px sans-serif;display:grid;gap:4px;grid-template-columns:repeat(${cols},1fr)">${shots.map(([n, b]) => `<div>${n}<img style="width:100%;display:block" src="data:image/jpeg;base64,${b}"></div>`).join('')}`);
await sheet.screenshot({ path: new URL(`shots/${flag('out', 'orbit')}.png`, import.meta.url).pathname.slice(1), fullPage: true });
console.log([...bad].join('\n') || 'no errors');
await browser.close();
