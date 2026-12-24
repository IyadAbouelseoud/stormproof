// The planning table at rest and in the hand, as one contact sheet.  node qa/play/sky-plan.mjs [--port=3023] [--size=1440x900] [--quality=high] [--out=plan] [--each] [view ...]
// Views: angola angola-low angola-date jeddah jeddah-late electron engineer crew ar. Real pointer drags on the ring and the comb.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const all = process.argv.slice(2); const flag = (n, d) => all.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const port = flag('port', '3023'), out = flag('out', 'plan'), quality = flag('quality', 'high'), each = all.includes('--each'); const size = flag('size', '1440x900').split('x').map(Number);
const VIEWS = {
  angola: {}, 'angola-low': { rocket: 'electron', ring: 0.62 }, 'angola-date': { date: -0.24 }, jeddah: { q: '&mission=jeddah-flood' }, 'jeddah-late': { q: '&mission=jeddah-flood', date: 0.2 },
  electron: { q: '&mission=jeddah-flood', rocket: 'electron', ring: 1.25 }, engineer: { q: '&mode=engineer', open: 1 }, crew: { q: '&crew=1' }, ar: { q: '&lang=ar&mission=jeddah-flood' },
};
const names = all.filter((a) => !a.startsWith('--')); const pick = names.length ? names : Object.keys(VIEWS);
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
const bad = new Set(), shots = [];
for (const n of pick) {
  const v = VIEWS[n]; const ctx = await b.newContext({ viewport: { width: size[0], height: size[1] }, hasTouch: size[0] < 700 }); const p = await ctx.newPage();
  p.on('console', (m) => { if (m.type() === 'error') bad.add(m.text().slice(0, 900)); }); p.on('pageerror', (e) => bad.add(`! ${String(e.stack).slice(0, 500)}`));
  await p.goto(`http://localhost:${port}/#scene=planning&quality=${quality}${v.q ?? ''}`);
  await p.waitForFunction(() => document.documentElement.dataset.arrived, null, { timeout: 60000 }).catch(() => bad.add(`${n} did not arrive`));
  await p.waitForFunction(() => window.__stage?.look.captured > 0 && !document.querySelector('[data-testid=waiting]'), null, { timeout: 90000 }).catch(() => bad.add(`${n} still setting the light`)); await p.waitForTimeout(3000);
  // Where a named thing of the scene is on screen.
  const spot = (name, local) => p.evaluate(([name, local]) => { const { scene, camera, size: z } = window.__stage.get(); const o = scene.getObjectByName(name); if (!o) return null; o.updateWorldMatrix(true, false); const w = o.position.clone().set(...local).applyMatrix4(o.matrixWorld).project(camera); return [((w.x + 1) / 2) * z.width, ((1 - w.y) / 2) * z.height]; }, [name, local]);
  const drag = async (a, c, keep) => { await p.mouse.move(...a); await p.mouse.down(); for (let i = 1; i <= 24; i++) { await p.mouse.move(a[0] + ((c[0] - a[0]) * i) / 24, a[1] + ((c[1] - a[1]) * i) / 24); await p.waitForTimeout(25); } await p.waitForTimeout(700); if (!keep) await p.mouse.up(); };
  if (v.rocket) { const at = await spot(`rocket_${v.rocket}`, [0, 0, 0]); if (at) await p.mouse.click(...at); else bad.add('no rocket'); await p.waitForTimeout(900); }
  if (v.date) { const s = 0.6435, r = 0.83, i = await p.evaluate(() => Number(document.querySelector('[data-testid=date]')?.value)); const an = (k) => s + 1 - (2 * k) / 143; const P = (k) => [Math.cos(an(k)) * r, 0.02, Math.sin(an(k)) * r]; await drag(await spot('sun_track', P(i)), await spot('sun_track', P(Math.max(0, Math.min(143, i + v.date * 143)))), true); }
  if (v.ring) { const c = await spot('table_globe', [0, 0, 0]); const g = await p.evaluate(() => { const l = document.querySelector('.plan-label'); const m = new DOMMatrix(getComputedStyle(l).transform); return [m.e, m.f]; }); const e = [c[0] + (g[0] - c[0]) / 1.07, c[1] + (g[1] - c[1]) / 1.07]; await drag(e, [c[0] + (e[0] - c[0]) * v.ring, c[1] + (e[1] - c[1]) * v.ring], true); }
  if (v.open) { await p.getByTestId('plan-exact').click(); await p.waitForTimeout(400); }
  const says = await p.evaluate(() => [document.querySelector('.sp-promise')?.textContent, document.querySelector('.plan-label b')?.textContent]);
  const buf = await p.screenshot({ type: 'jpeg', quality: 92, timeout: 90000 }); if (each) fs.writeFileSync(`qa/play/shots/${out}-${n}.jpg`, buf); shots.push([`${n}: ${says.join(' / ')}`, buf.toString('base64')]); await ctx.close();
}
const cols = size[0] < 700 ? 5 : 3; const p2 = await b.newPage({ viewport: { width: 2100, height: 600 } });
await p2.setContent(`<body style="margin:0;background:#222;display:grid;grid-template-columns:repeat(${cols},1fr);gap:4px;font:15px sans-serif;color:#fff">${shots.map(([n, d]) => `<div>${n}<img style="width:100%;display:block" src="data:image/jpeg;base64,${d}"></div>`).join('')}`);
await p2.waitForTimeout(300); await p2.screenshot({ path: `qa/play/shots/${out}.jpg`, fullPage: true, type: 'jpeg', quality: 88 });
console.log('errors', bad.size, [...bad].join('\n').slice(0, 3000)); await b.close();
