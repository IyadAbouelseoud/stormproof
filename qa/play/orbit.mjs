// Plays parts of a flight and hangs what it saw on one sheet.
// node qa/play/orbit.mjs <design> "<step>" ... [--day=180] [--size=390x844] [--mode=engineer] [--lang=ar] [--crew=1] [--motion=reduced] [--quality=high] [--port=3024] [--out=orbit] [--cols=3] [--keep=1]
// keep: every frame also as shots/orbit/<out>-<n>.jpg
// design: short, fell-early, too-late, an id from content/demo (angola-fail, angola-fix, optical-fails, lean-radar-recovery ...) or a challenge id. steps: a test id to press, wait:ms, shot,
// play:<speed> (plays to the end by itself, at 0.25 1 3 or 8, answering every card after about 2.5 s; keys:<speed> does it with the keyboard only) and says how long it took and the longest stretch in which nothing was asked, said or shown,
// at:<beat|mode> (waits for it), key:Name, reload, js:code, day:<n> (waits until the clock has reached it), burst:<count>x<ms>
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const all = process.argv.slice(2);
const flag = (n, d) => all.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const [design, ...steps] = all.filter((a) => !a.startsWith('--'));
const [w, h] = flag('size', '1440x900').split('x').map(Number);
const EDGES = { short: 'SP1-YW5nb2xhfmNhbWVyYS1zdGFuZGFyZH5wYW5lbHMtbGFyZ2V-YmF0dGVyeS1tZWRpdW1-cmFkaW8tZmFzdH5jb21wdXRlci1zdGFuZGFyZH5wb2ludGluZy1wcmVjaXNlfmZ1ZWwtc21hbGx-NlV-U34zNTB-ZWxlY3Ryb25-MjAyMy0wNS0xNX50fjIwMjMwNDE1fn4', 'fell-early': 'SP1-amVkZGFoLWZsb29kfmNhbWVyYS1idWRnZXR-cGFuZWxzLWxhcmdlfmJhdHRlcnktbWVkaXVtfnJhZGlvLWZhc3R-Y29tcHV0ZXItc3RhbmRhcmR-cG9pbnRpbmctcHJlY2lzZX5mdWVsLXNtYWxsfjZVflN-MzUwfmVsZWN0cm9ufjIwMjEtMTEtMTV-dH4xfn4', 'too-late': 'SP1-amVkZGFoLWZsb29kfmNhbWVyYS1idWRnZXR-cGFuZWxzLWxhcmdlfmJhdHRlcnktbWVkaXVtfnJhZGlvLWZhc3R-Y29tcHV0ZXItc3RhbmRhcmR-cG9pbnRpbmctcHJlY2lzZX5mdWVsLXNtYWxsfjZVflN-NTAwfmVsZWN0cm9ufjIwMjMtMDMtMTV-dH4xfn4' };
const read = (f) => JSON.parse(readFileSync(new URL(`../../content/demo/${f}.json`, import.meta.url), 'utf8'));
const code = EDGES[design] ?? [...read('angola-demo').missions, ...read('jeddah-demo').missions].find((m) => m.id === design)?.code
  ?? [...read('challenges').challenges, ...read('challenges').angola_more, ...read('challenges').jeddah].flatMap((c) => [[c.id, c.start], [`${c.id}+`, c.solution]]).find(([id]) => id === design)?.[1] ?? design;
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11'] });
const touch = w < 700;
const page = await browser.newPage({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, deviceScaleFactor: 1 });
const bad = new Set();
page.on('console', (m) => { if (m.type() === 'error' || /missing key|^\[/.test(m.text())) bad.add(m.text().slice(0, 300)); });
page.on('pageerror', (e) => bad.add(`! ${String(e.stack).slice(0, 600)}`));
const q = ['mission', 'challenge', 'mode', 'lang', 'crew', 'motion', 'quality'].map((k) => [k, flag(k, k === 'quality' ? 'high' : null)]).filter(([, v]) => v).map(([k, v]) => `&${k}=${v}`).join('');
await page.goto(`http://localhost:${flag('port', '3024')}/#scene=briefing${q}`);
await page.waitForFunction(() => window.__flight && document.documentElement.dataset.arrived, null, { timeout: 45000 });
await page.evaluate(([c, d]) => { delete document.documentElement.dataset.arrived; if (!window.__flight.fly(c, d)) throw new Error('no such design'); }, [code, Number(flag('day', 0))]);
await page.waitForFunction(() => document.documentElement.dataset.arrived === 'orbit', null, { timeout: 45000 });
await page.waitForTimeout(1800);
const shots = [];
const shoot = async (name) => shots.push([name, (await page.screenshot({ type: 'jpeg', quality: 88 })).toString('base64')]);
const seen = new Set();
const now = () => page.evaluate(() => { const s = window.__ops.getState(); return `${s.mode}/${s.beat ?? '-'} ${s.stop?.id ?? ''} day ${window.__flight.clock.getState().day.toFixed(1)}`; });
const t0 = Date.now();
/** Plays on until the flight is over. */
async function playOn(speed, keys) {
  const start = Date.now(); let quiet = Date.now(), worst = [0, ''], was = '', card = 0, n = 0; const asked = {}, lost = new Set();
  const press = async (id) => { if (!keys) return page.evaluate((x) => document.querySelector(`[data-testid="${x}"]`)?.click(), id);
    // Tab to it, as a player would: at most 40 steps from wherever the game has left the focus.
    for (let i = 0; i < 40; i++) { if (await page.evaluate((x) => document.activeElement?.closest(`[data-testid="${x}"]`) !== null && document.activeElement !== document.body, id)) { await page.keyboard.press('Enter'); return true; } await page.keyboard.press('Tab'); }
    lost.add(id); return false; };
  await page.evaluate((x) => window.__flight.clock.setState({ speed: x }), speed);
  while (Date.now() - start < 14 * 60000) {
    const s = await page.evaluate(() => { const o = window.__ops.getState(); const has = (x) => { const e = document.querySelector(`[data-testid="${x}"]`); return Boolean(e && !e.disabled && !e.closest('[inert]')); };
      return { mode: o.mode, beat: o.beat, id: o.stop?.id, day: window.__flight.clock.getState().day, playing: window.__flight.clock.getState().playing, said: [...document.querySelectorAll('.sp-subtitles, .sp-pass, .sp-lastwords')].map((e) => e.textContent).join('|'), focus: document.activeElement?.dataset?.testid ?? document.activeElement?.tagName,
        up: ['start-clock', 'strip-take', 'strip-hold', 'strip-send', 'storm-ride', 'storm-safe', 'vote-close', 'carry-on', 'to-debrief'].filter(has), votes: [...document.querySelectorAll('[data-testid=vote] li')].filter((x) => x.dataset.vote === 'none').map((x) => x.dataset.role) }; });
    const mark = `${s.mode}/${s.beat}/${s.id}/${s.said}`;
    if (mark !== was || s.mode !== 'flying') { const q = (Date.now() - quiet) / 1000; if (q > worst[0]) worst = [q, `day ${s.day.toFixed(0)}`]; quiet = Date.now(); if (mark !== was) card = Date.now(); was = mark; }
    // --see=1: one picture of every strip taken, order printed, message from outside, and of the last days.
    if (flag('see')) { const what = await page.evaluate(() => ['[data-testid=print]', '.sp-print', '.sp-pass', '.sp-lastwords'].find((q) => document.querySelector(q)) ?? ''); const k = s.mode === 'over' ? 'over' : what || (s.beat === 'framing' || s.beat === 'shutter' ? s.beat : ''), id = `${k}${s.id ?? ''}${k === '.sp-pass' ? s.said : ''}`; if (k && !seen.has(id)) { seen.add(id); await page.waitForTimeout(k === 'framing' ? 200 : 900); await shoot(`${k} ${await now()}`); } }
    if (s.mode === 'over') { console.log(`${design} x${speed}${keys ? ' keys' : ''}: ${((Date.now() - start) / 60000).toFixed(1)} min, day ${s.day.toFixed(0)}, longest quiet ${worst[0].toFixed(0)} s (${worst[1]}), ${JSON.stringify(asked)}${lost.size ? `, NOT REACHED ${[...lost]}` : ''}`); return !lost.size; }
    if (keys && s.mode === 'flying' && s.playing && s.focus === 'BODY') lost.add(`focus on nothing, day ${s.day.toFixed(0)}`);
    const wait = Date.now() - card > (s.beat === 'framing' ? 1500 : 2500 / Math.max(1, speed / 2));
    if (wait) {
      const pick = s.votes.length ? `vote-${s.votes[0]}-${n++ % 3 ? 'ride' : 'safe'}` : s.up.includes('strip-hold') ? (n++ % 4 ? 'strip-hold' : 'strip-send') : s.up.includes('storm-ride') ? (n++ % 2 ? 'storm-ride' : 'storm-safe') : s.up.find((x) => x !== 'to-debrief');
      if (pick && (pick !== 'strip-take' || s.beat === 'framing')) { asked[pick.replace(/vote-(?!close).*/, 'vote')] = (asked[pick.replace(/vote-(?!close).*/, 'vote')] ?? 0) + 1; await press(pick); }
      else if (s.mode === 'flying' && !s.playing) { bad.add(`clock stood still, day ${s.day.toFixed(0)}`); await press('play'); }
    }
    await page.waitForTimeout(150);
  }
  return false;
}
for (const s of steps) {
  const [k, v] = [s.slice(0, s.indexOf(':')), s.slice(s.indexOf(':') + 1)];
  let ok = true;
  if (k === 'wait') await page.waitForTimeout(Number(v));
  else if (s === 'shot') await shoot(await now());
  else if (k === 'at') ok = await page.waitForFunction((x) => { const o = window.__ops.getState(); return o.beat === x || o.mode === x || o.stop?.kind === x && o.mode === 'stopped'; }, v, { timeout: 60000 }).then(() => true, () => false);
  else if (k === 'day') ok = await page.waitForFunction((x) => window.__flight.clock.getState().day >= x, Number(v), { timeout: 90000 }).then(() => true, () => false);
  else if (s === 'reload') { // closes the page and comes back to it, as a player would, by the button on the title
    const before = await now(); await page.goto('about:blank'); await page.goto(`http://localhost:${flag('port', '3024')}/`);
    await page.waitForFunction(() => document.querySelector('[data-testid="title-continue"], [data-testid="continue"], [data-testid="resume"]'), null, { timeout: 60000 }).catch(() => bad.add('no way back'));
    await page.evaluate(() => { delete document.documentElement.dataset.arrived; document.querySelector('[data-testid="title-continue"], [data-testid="continue"], [data-testid="resume"]')?.click(); });
    ok = await page.waitForFunction(() => document.documentElement.dataset.arrived === 'orbit' && Boolean(window.__ops), null, { timeout: 60000 }).then(() => true, () => false);
    await page.waitForTimeout(1500); console.log(`reload: ${before} -> ${await now()}`);
  }
  else if (k === 'key') await page.keyboard.press(v);
  else if (k === 'js') console.log(JSON.stringify(await page.evaluate(v)));
  else if (k === 'play' || k === 'keys') ok = await playOn(Number(v), k === 'keys');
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
