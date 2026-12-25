// Every scene with the largest text, side by side.   sh qa/play/turn.sh gpu timeout 110 node qa/play/bigtext.mjs [port=3033] [lang=ar] [size=390x844] [scale=2] [only=planning] [press=photo-open,photo-move]
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const o = { port: '3033', lang: 'en', size: '1440x900', scale: '2', out: 'bigtext', press: '', only: 'title,briefing,hangar,planning,launch,orbit,debrief,archive', ...Object.fromEntries(process.argv.slice(2).map((x) => [x.slice(0, x.indexOf('=')), x.slice(x.indexOf('=') + 1)])) };
const [width, height] = o.size.split('x').map(Number); const shots = []; const bad = new Set();
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
const c = await b.newContext({ viewport: { width, height }, hasTouch: width < 600, isMobile: width < 600 });
await c.addInitScript((s) => { document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.setProperty('--text-scale', s); new MutationObserver(() => { if (document.documentElement.style.getPropertyValue('--text-scale') !== s) document.documentElement.style.setProperty('--text-scale', s); }).observe(document.documentElement, { attributes: true, attributeFilter: ['style'] }); }); }, o.scale);
for (const id of o.only.split(',')) {
  const p = await c.newPage(); p.on('console', (m) => m.type() === 'error' && bad.add(m.text().slice(0, 200)));
  await p.goto(`http://localhost:${o.port}/#scene=${id}&mission=angola&flown=1&quality=low&lang=${o.lang}`); await p.waitForFunction(() => document.documentElement.dataset.arrived, null, { timeout: 40000 }); await p.waitForTimeout(3500);
  for (const k of o.press.split(',').filter(Boolean)) { await p.getByTestId(k).click({ timeout: 6000 }).catch(() => bad.add(`${id}: no ${k}`)); await p.waitForTimeout(1200); }
  const off = await p.evaluate(() => [...document.querySelectorAll('.sp-game :is(button,a[href],input)')].filter((e) => { const r = e.getBoundingClientRect(); if (!r.width || !e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) return false; for (let s = e.parentElement; s; s = s.parentElement) if (/auto|scroll/.test(getComputedStyle(s).overflowY) && s.scrollHeight > s.clientHeight + 2) return false; return r.left < -4 || r.top < -4 || r.right > innerWidth + 4 || r.bottom > innerHeight + 4; }).map((e) => (e.dataset.testid ?? e.textContent).slice(0, 30)));
  if (off.length) bad.add(`${id}: off the screen: ${off.join(', ')}`); shots.push((await p.screenshot({ type: 'jpeg', quality: 85 })).toString('base64')); await p.close();
}
const s = await b.newPage({ viewport: { width: 1920, height: 600 } });
await s.setContent(`<body style="margin:0;background:#333;display:grid;gap:4px;grid-template-columns:repeat(${width < 600 ? 8 : 3},1fr)">${shots.map((x) => `<img style="width:100%" src="data:image/jpeg;base64,${x}">`).join('')}`);
await s.screenshot({ path: `qa/play/shots/${o.out}.jpg`, type: 'jpeg', quality: 86, fullPage: true }); console.log([...bad].join('\n') || 'no errors, nothing off the screen'); await b.close();
