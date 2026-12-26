// As stage.mjs, and: players=2|3 shares the stations, flip=1 changes Cadet and Engineer in every scene. Owner: Story.
// Plays the whole game with ordinary controls, title to debrief, and reports what went wrong.
//   node qa/play/story-ways.mjs [mission=angola|jeddah-flood] [mode=cadet|engineer] [crew=1] [lang=en|ar] [size=1440x900]
//        [input=mouse|touch|keyboard] [motion=reduced] [reload=1] [film=1] [again=1] [strip=hold|send] [storm=ride|safe] [quality=low|medium|high] [port=3011] [site=https://…/ plays a published site]
// film=1 watches the ascent and the fall instead of skipping them. again=1 flies the suggested change too, to a second debrief.
// Serve a build first (qa/play/serve.sh). Several runs can go side by side. Pictures: qa/play/shots/play/<run>/.
import { mkdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const a = Object.fromEntries(process.argv.slice(2).map((x) => x.split('=')));
const o = { quality: 'low', mission: 'angola', mode: 'cadet', lang: 'en', size: '1440x900', input: 'mouse', strip: 'hold', storm: 'ride', port: '3011', ...a };
const home = o.site ?? `http://localhost:${o.port}/`;
const [width, height] = o.size.split('x').map(Number);
const run = [o.mission, o.mode, o.crew ? `crew${o.players ?? ''}` : 'solo', o.flip && 'flip', o.lang, o.size, o.input, o.motion, o.reload && 'reload', o.film && 'film'].filter(Boolean).join('_');
const dir = `qa/play/shots/play/${run}`; rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
const faults = new Map(); const fault = (s) => faults.set(s, (faults.get(s) ?? 0) + 1);
const outside = []; const errors = [];
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
const touch = o.input === 'touch';
const p = await b.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch, reducedMotion: o.motion === 'reduced' ? 'reduce' : 'no-preference', locale: 'en-GB' });
p.setDefaultTimeout(20000);
await p.addInitScript((q) => { if (!localStorage.getItem('sp-quality')) localStorage.setItem('sp-quality', q); }, o.quality);
p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 240)); });
p.on('pageerror', (e) => errors.push(String(e.stack).slice(0, 300)));
p.on('request', (r) => { const u = new URL(r.url()); if (/^(http|ws)/.test(u.protocol) && u.hostname !== new URL(home).hostname) outside.push(r.url()); });
p.on('response', (r) => { if (r.status() >= 400) fault(`HTTP ${r.status()} ${new URL(r.url()).pathname}`); });

const shots = []; const seen = new Set(); let n = 0;
async function look(name) {
  if (seen.has(name)) return; seen.add(name);
  await p.waitForTimeout(o.motion === 'reduced' ? 150 : 450);
  shots.push([name, (await p.screenshot({ path: `${dir}/${String(++n).padStart(2, '0')}-${name}.jpg`, type: 'jpeg', quality: 75 })).toString('base64')]);
  for (const f of await p.evaluate(({ small }) => {
    const out = []; const text = document.body.innerText; const W = innerWidth; const H = innerHeight;
    const odd = text.match(/\{\w+\}|\bundefined\b|\bNaN\b|\bInfinity\b/g) ?? []; out.push(...odd.map((x) => `text shows ${x}`));
    for (const m of text.match(/(?:^|\s)[a-z]+\.[a-z_]+(?:\.[a-z_]+)*(?=\s|$)/g) ?? []) out.push(`text shows a key: ${m.trim()}`);
    if (document.documentElement.scrollWidth > W) out.push('page scrolls sideways');
    for (const e of document.querySelectorAll('.sp-game button, .sp-game input, .sp-game summary')) {
      const r = e.getBoundingClientRect(); const st = getComputedStyle(e); if (!r.width || st.visibility === 'hidden' || st.opacity === '0' || e.closest('.sp-hidden')) continue;
      const id = e.dataset.testid ?? (e.textContent || e.getAttribute('aria-label') || e.id || e.type).trim().slice(0, 24);
      if (r.left < -1 || r.right > W + 1) out.push(`off the side: ${id}`);
      if (small && e.tagName !== 'INPUT' && !e.matches('.sp-term') && (r.height < 43 || r.width < 43)) out.push(`small target ${Math.round(r.width)}x${Math.round(r.height)}: ${id}`);
      if (!(e.textContent || e.getAttribute('aria-label') || e.labels?.length || e.getAttribute('aria-labelledby'))) out.push(`no name: ${id}`);
      if (e.scrollWidth > e.clientWidth + 2 && e.tagName === 'BUTTON' && !e.matches('.sp-term')) out.push(`cut text: ${id}`);
    }
    return out;
  }, { small: touch })) fault(`${name}: ${f}`);
}
let tabs = 0;
const live = (id) => p.evaluate((q) => { const e = document.querySelector(`[data-testid="${q}"]`); if (!e) return false; const c = e.matches('label') ? e.querySelector('input') : e; const r = e.getBoundingClientRect(); return Boolean(r.width) && !c?.disabled; }, id);
async function press(id) {
  const l = p.getByTestId(id).first();
  // A key that has to be held: mouse and finger alike, by what the browser sends for them.
  const held = await l.getAttribute('data-hold') === 'hold';
  if (held && o.input !== 'keyboard') { await l.scrollIntoViewIfNeeded(); const r = await l.boundingBox(); const at = { x: r.x + r.width / 2, y: r.y + r.height / 2 }; const cdp = touch && await p.context().newCDPSession(p);
    if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] }); else { await p.mouse.move(at.x, at.y); await p.mouse.down(); }
    await p.waitForTimeout(2300); return touch ? cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) : p.mouse.up(); }
  if (o.input === 'mouse') return l.click();
  if (touch) return l.tap();
  // Keyboard: walk with Tab from where the focus is, as a player would.
  const here = () => p.evaluate((q) => { const e = document.activeElement; const t = document.querySelector(`[data-testid="${q}"]`); return Boolean(t && e && (t === e || t.contains(e))); }, id);
  const isRadio = await l.evaluate((e) => e.matches('label'));
  if (isRadio) { // a group: Tab to it, then the arrows
    for (let i = 0; i < 50; i++) { if (await p.evaluate((q) => { const t = document.querySelector(`[data-testid="${q}"]`); return t.parentElement.contains(document.activeElement); }, id)) break; await p.keyboard.press('Tab'); }
    for (let i = 0; i < 6 && !(await here()); i++) await p.keyboard.press('ArrowRight');
    if (!(await here())) fault(`keyboard cannot reach ${id}`);
    return undefined;
  }
  for (let i = 0; i < 60; i++) {
    if (await here()) {
      if (await p.evaluate(() => { const s = getComputedStyle(document.activeElement); return s.outlineStyle === 'none' && s.boxShadow === 'none'; })) fault(`no visible focus on ${id}`);
      return p.keyboard.press('Enter', held ? { delay: 2300 } : undefined);
    }
    await p.keyboard.press('Tab'); tabs++;
  }
  fault(`keyboard cannot reach ${id}`); return l.click();
}
const t0 = Date.now(); const log = []; const mark = (s) => log.push(`${((Date.now() - t0) / 1000).toFixed(0)}s ${s}`);
await p.goto(home);
await p.waitForFunction(() => document.documentElement.dataset.arrived === 'title', null, { timeout: 60000 }); mark('title'); await look('title');
if (o.input === 'keyboard') await p.keyboard.press('Tab');

// What to build: one part for each mount. Angola meets every goal; the lean radar passes every check in Jeddah.
const PARTS = (o.parts?.split(',') ?? { angola: ['panels-large', 'battery-medium', 'computer-standard', 'pointing-precise', 'fuel-small', 'camera-standard', 'radio-fast'], 'jeddah-flood': ['panels-medium', 'battery-small', 'computer-basic', 'pointing-standard', 'fuel-small', 'camera-radar', 'radio-fast'] }[o.mission]);
const ORDER = [
  'handover-ok', 'setup-done', `pick-${o.mission}`, 'accept', 'place-part', ...PARTS.map((x) => `pick-${x}`), 'power-on', 'build-done', 'plan-done',
  'go-science', 'go-power-spacecraft', 'go-orbit-comms', 'go-systems-lead', 'poll-start', 'commit', 'rollout', ...(o.film ? [] : ['skip']), 'release', 'wings', 'enter-orbit',
  'start-clock', 'vote', 'strip-take', `strip-${o.strip}`, 'strip-send', `storm-${o.storm}`, 'carry-on', ...(o.film ? [] : ['skip-fall']), 'to-debrief',
  ...(o.film ? [] : ['flood-on', 'skip-replay']),
];
const flipped = new Set(); let handovers = 0; let beforeLaunch = 0; let committed = false; let fast = false; let reloaded = false; let stops = 0; let missed = 0; let idle = Date.now(); let setup = false; let columned = false; let second = false; let day = '';
await press('start');
for (;;) {
  if (await live('fix') || await live('fly-fix') || await live('fly-again')) {
    if (!o.again || second) break;
    // The second flight: the change the game proposes, on the table or at the bench, and on to a second debrief.
    second = true; fast = false; idle = Date.now(); await look('first-debrief'); await press((await live('fly-fix')) ? 'fly-fix' : 'fly-again'); mark('again'); await p.waitForTimeout(3000); await look('again'); continue;
  }
  let did = null;
  for (const id of ORDER) {
    if (!(await live(id))) continue;
    if (id === 'setup-done' && !setup) {
      setup = true; await look('setup');
      if (o.lang === 'ar') await press('lang-ar'); await press(`setup-depth-${o.mode}`); await press(`players-${o.players ?? (o.crew ? 'crew' : 'solo')}`); await look('setup-set');
    }
    if (id === 'vote') {
      await look('vote');
      for (const [r, v] of [['systems-lead', 'safe'], ['science', 'ride'], ['power-spacecraft', 'safe'], ['orbit-comms', o.storm]]) if (await live(`vote-${r}-${v}`)) await press(`vote-${r}-${v}`); // one vote for each person
      await press('vote-close'); did = id; stops++; break;
    }
    const column = `column-${o.mission}`;   // a phone shows one mission of the board at a time
    if (id === `pick-${o.mission}` && !columned && await live(column)) { columned = true; await press(column); await p.waitForTimeout(900); }
    await look(id);
    // Change how much is explained in the middle of the scene, and back: nothing may be lost.
    if (o.flip && !/setup-done|handover-ok/.test(id) && !flipped.has(id) && await live('depth-engineer')) {
      flipped.add(id);
      const state = () => p.evaluate(() => JSON.stringify([...document.querySelectorAll('[data-testid]')].map((e) => e.dataset.testid).filter((x) => /^(go-|commit|accept|plan|pick|place|power|build|strip-|storm-|vote|fly|release|wings)/.test(x))));
      const was = await state(); const now = await p.evaluate(() => document.querySelector('[data-testid="depth-engineer"] input, input[data-testid="depth-engineer"]')?.checked);
      for (const d of now ? ['cadet', 'engineer'] : ['engineer', 'cadet']) { await press(`depth-${d}`); await p.waitForTimeout(250); await look(`${id}-${d}`); }
      const is = await state(); if (was !== is && !/strip-take|commit|start-clock/.test(id)) fault(`${id}: controls changed with the depth: ${was} -> ${is}`);
      if (!(await live(id))) continue;
    }
    if (id === 'handover-ok') { handovers++; if (!committed) beforeLaunch++; }
    if (id === 'commit') committed = true;
    if (/^(strip-[sh]|storm-)/.test(id)) stops++;
    if (/^(strip-[sh]|storm-)|carry-on/.test(id) && o.reload && !reloaded && stops >= 3) {
      reloaded = true; fast = false; day = await p.locator('.sp-reads__day > b').innerText();
      await p.reload(); await p.waitForFunction(() => document.documentElement.dataset.arrived === 'title', null, { timeout: 60000 }); await look('title-continue');
      if (o.input === 'keyboard') await p.keyboard.press('Tab');
      await press('continue'); await p.getByTestId('ready-card').waitFor();
      const after = await p.locator('.sp-reads__day > b').innerText(); if (after !== day) fault(`resumed on "${after}", left on "${day}"`); await look('resumed'); mark('reloaded'); did = 'reload'; break;
    }
    try { await press(id); } catch (e) { if (await live(id)) { fault(`press ${id}: ${String(e).slice(0, 120)}`); missed++; } }
    mark(id); did = id;
    if (id === 'start-clock') { await p.waitForTimeout(400); await look('flying'); }
    break;
  }
  if (!did && !fast && await live('speed-8')) { fast = true; await press('speed-8'); }
  if (did) idle = Date.now(); else { if (o.film) for (const s of ['climb', 'space', 'staged', 'open']) if (await p.locator(`[data-beat=${s}]`).count()) await look(`ascent-${s}`); if (await live('print')) await look('print'); }
  if (missed > 2 || Date.now() - idle > (o.film ? 240000 : 90000)) { fault(`stuck: ${(await p.evaluate(() => [...document.querySelectorAll('[data-testid]')].map((e) => e.dataset.testid).join())).slice(0, 300)}`); await look('stuck'); break; }
  await p.waitForTimeout(did ? 250 : 120);
}
if (!faults.size || !(await live('title-settings'))) {
  await p.waitForTimeout(1500); await look('debrief');
  if (await live('tab-pictures')) { await press('tab-pictures'); await p.waitForTimeout(500); await look('debrief-pictures'); await press('tab-storms'); await look('debrief-storms'); }
  mark('debrief');
  if (o.again && !second) fault('no second flight');
}
if (o.crew && beforeLaunch > 5) fault(`${beforeLaunch} handovers before launch`);
if (!o.crew && await p.locator('[data-testid=handover],[data-testid=vote],.sp-badge').count()) fault('crew parts mounted in solo');
const sheet = await b.newPage({ viewport: { width: 1800, height: 600 } });
await sheet.setContent(`<body style="margin:0;background:#444;display:grid;gap:4px;font:12px sans-serif;color:#fff;grid-template-columns:repeat(${width < 700 ? 8 : 4},1fr)">${shots.map(([s, x]) => `<div>${s}<img style="width:100%;display:block" src="data:image/jpeg;base64,${x}"></div>`).join('')}`);
await sheet.screenshot({ path: `qa/play/shots/play/${run}.jpg`, type: 'jpeg', quality: 80, fullPage: true });
await b.close();
console.log(`${run}: ${Math.round((Date.now() - t0) / 1000)} s, ${stops} decisions, handovers ${beforeLaunch} before launch and ${handovers - beforeLaunch} after${o.input === 'keyboard' ? `, ${tabs} tabs` : ''}, outside requests ${outside.length}, console errors ${errors.length}, faults ${faults.size}`);
for (const e of new Set(errors)) console.log('  error:', e); for (const u of new Set(outside)) console.log('  outside:', u);
for (const [f, k] of faults) console.log(`  ${f}${k > 1 ? ` (x${k})` : ''}`);
if (o.log) console.log(log.join(' | '));
process.exitCode = errors.length + outside.length + faults.size ? 1 : 0;
