// The fourteen moments of docs/ART.md on one sheet per group, from a real build.   sh qa/play/turn.sh gpu timeout 170 node qa/play/moments.mjs [port=3032] only=bench|launch|end [quality=high]
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const o = { port: '3032', only: 'bench', quality: 'high', ...Object.fromEntries(process.argv.slice(2).map((x) => x.split('='))) };
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
const shots = []; const bad = new Set(); let p;
const open = async (hash) => { p = await b.newPage({ viewport: { width: 1440, height: 900 } }); p.on('pageerror', (e) => bad.add(String(e).slice(0, 200))); p.on('console', (m) => m.type() === 'error' && bad.add(m.text().slice(0, 200))); await p.goto(`http://localhost:${o.port}/#${hash ? `${hash}&` : ''}quality=${o.quality}`.replace(/#quality=high$/, '')); };
const here = () => p.waitForFunction(() => document.documentElement.dataset.arrived, null, { timeout: 60000 });
const shot = async (name) => shots.push([name, (await p.screenshot({ type: 'jpeg', quality: 84 })).toString('base64')]); const run = async (name, n, ms) => { for (let i = 0; i < n; i++) { await shot(`${name} ${i + 1}`); await p.waitForTimeout(ms); } };
const press = (id) => p.getByTestId(id).click({ timeout: 25000 }).catch(() => bad.add(`no ${id}`));
if (o.only === 'bench') {
  await open(''); await p.waitForFunction(() => window.__stage?.look.captured > 0, null, { timeout: 60000 }); await run('1 lamp on', 6, 260); await p.close();
  await open('scene=hangar&mission=angola'); await here(); await p.waitForTimeout(5000);
  const fit = async (slot, id, film) => {
    await p.getByTestId(`slot-${slot}`).click({ timeout: 8000 }).catch(() => undefined); await p.waitForTimeout(1500); await press(`pick-${id}`); await p.waitForTimeout(1500);
    if (film) await shot('2 a part latches: held'); await press('place-part'); if (film) await run('2 a part latches', 2, 350); await p.waitForTimeout(1400); };
  const parts = { panels: 'panels-medium', battery: 'battery-medium', computer: 'computer-basic', pointing: 'pointing-standard', fuel: 'fuel-small', camera: 'camera-sharp', radio: 'radio-fast' };
  for (const slot of Object.keys(parts)) { await p.getByTestId(`slot-${slot}`).click({ timeout: 8000 }).catch(() => undefined); await p.waitForTimeout(1200);
    const ids = await p.evaluate(() => [...document.querySelectorAll('[data-testid^=pick-]')].map((e) => e.dataset.testid.slice(5))); const id = ids.includes(parts[slot]) ? parts[slot] : ids[Math.min(1, ids.length - 1)]; if (!id) { bad.add(`no part for ${slot}`); continue; } await fit(slot, id, slot === 'panels'); }
  await press('power-on'); await run('3 the first power-on', 6, 1300);
}
if (o.only === 'launch') { await open('scene=launch&mission=angola'); await here(); await p.waitForTimeout(3000); await p.evaluate(() => window.__launch.go());
  for (const [n, t] of [['4 the door', 1.2], ['4 the door', 2.6], ['4 the door', 4], ['5 ignition', 26.6], ['5 ignition', 28.2], ['5 ignition', 30], ['6 the plume widens', 48], ['6 the plume widens', 54], ['6 the plume widens', 58], ['7 the fairing', 78.9], ['7 the fairing', 80.4], ['7 the fairing', 82.6]]) { await p.waitForFunction((x) => window.__launch.ascent.t >= x, t, { timeout: 60000, polling: 20 }); await shot(`${n} ${t}`); }
  await p.getByTestId('release').waitFor({ timeout: 60000 }); await press('release'); await run('8 letting go', 6, 700); }
await b.newPage().then(async (s) => { await s.setViewportSize({ width: 1920, height: 700 }); await s.setContent(`<body style="margin:0;background:#333;color:#fff;font:13px sans-serif;display:grid;gap:4px;grid-template-columns:repeat(3,1fr)">${shots.map(([n, x]) => `<div>${n}<img style="width:100%;display:block" src="data:image/jpeg;base64,${x}"></div>`).join('')}`); mkdirSync('qa/play/shots/moments', { recursive: true }); await s.screenshot({ path: `qa/play/shots/moments/${o.only}.jpg`, type: 'jpeg', quality: 84, fullPage: true }); });
console.log([...bad].join('\n') || 'no errors'); await b.close();
