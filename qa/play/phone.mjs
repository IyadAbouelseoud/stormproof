// The rested scenes on a phone, side by side.   sh qa/play/turn.sh gpu timeout 95 node qa/play/phone.mjs [port=3033] [lang=ar] [quality=medium] [out=phone] [only=planning,debrief]
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const o = { port: '3033', lang: 'en', quality: 'medium', out: 'phone', ...Object.fromEntries(process.argv.slice(2).map((x) => x.split('='))) };
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
const bad = new Set(); const shots = [];
const V = { title: [5000], briefing: [4000], hangar: [5000], planning: [7000], launch: [5000], orbit: [5000], debrief: [15000, 'see-why', 'col-next', 'col-next', 'col-next'], archive: [5000] };
for (const [id, [ms, ...keys]] of Object.entries(V)) {
  if (o.only && !o.only.split(',').includes(id)) continue;
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  p.on('console', (m) => m.type() === 'error' && bad.add(m.text().slice(0, 200))); p.on('pageerror', (e) => bad.add(String(e).slice(0, 200)));
  await p.goto(`http://localhost:${o.port}/#scene=${id}&mission=angola&flown=1&quality=${o.quality}&lang=${o.lang}`); await p.waitForFunction(() => document.documentElement.dataset.arrived, null, { timeout: 45000 });
  await p.waitForFunction(() => window.__stage?.look.captured > 0, null, { timeout: 15000 }).catch(() => undefined); await p.waitForTimeout(ms);
  const shoot = async () => shots.push((await p.screenshot({ type: 'jpeg', quality: 88 })).toString('base64')); await shoot();
  for (const k of keys) { await p.getByTestId(k).click({ timeout: 5000 }).catch(() => bad.add(`no ${k}`)); await p.waitForTimeout(3500); await shoot(); }
  await p.close();
}
const s = await b.newPage({ viewport: { width: 1920, height: 700 } });
await s.setContent(`<body style="margin:0;background:#333;display:grid;gap:4px;grid-template-columns:repeat(6,1fr)">${shots.map((x) => `<img style="width:100%" src="data:image/jpeg;base64,${x}">`).join('')}`);
await s.screenshot({ path: `qa/play/shots/${o.out}.jpg`, type: 'jpeg', quality: 88, fullPage: true }); console.log([...bad].join('\n') || 'no errors'); await b.close();
