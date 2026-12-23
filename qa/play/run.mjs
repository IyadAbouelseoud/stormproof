// Plays a list of clicks and takes a picture at each "shot:name" - for looking at a sequence, not for judging.
// node qa/play/run.mjs "<hash>" "<step>" ... [--size=390x844] [--port=3012] [--out=launch]  -> qa/play/shots/<out>.png; steps: a selector, wait:ms, shot:name, key:Name, js:code
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const all = process.argv.slice(2); const size = (all.find((a) => a.startsWith('--size='))?.slice(7) ?? '1440x900').split('x').map(Number);
const flag = (n, d) => all.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d; const port = flag('port', '3011'); const out = flag('out', 'run');
const [hash, ...steps] = all.filter((a) => !a.startsWith('--'));
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11'] });
const page = await browser.newPage({ viewport: { width: size[0], height: size[1] } });
const bad = new Set(); page.on('console', (m) => { if (m.type() === 'error' || /missing key|\[/.test(m.text().slice(0, 8))) bad.add(m.text().slice(0, 300)); }); page.on('pageerror', (e) => bad.add(`! ${String(e.stack).slice(0, 500)}`));
await page.goto(`http://localhost:${port}/#${hash}`); await page.waitForFunction(() => document.documentElement.dataset.arrived, null, { timeout: 45000 }); await page.waitForTimeout(1500);
const shots = [];
for (const s of steps) {
  if (s.startsWith('wait:')) await page.waitForTimeout(Number(s.slice(5)));
  else if (s.startsWith('key:')) await page.keyboard.press(s.slice(4));
  else if (s.startsWith('js:')) console.log(JSON.stringify(await page.evaluate(s.slice(3))));
  else if (s.startsWith('shot:')) shots.push([s.slice(5), (await page.screenshot({ type: 'jpeg', quality: 85 })).toString('base64')]);
  else await page.waitForFunction((q) => { const el = document.querySelector(q); if (!el || el.disabled) return false; el.click(); return true; }, s, { timeout: 30000, polling: 100 }).catch(() => { bad.add('no ' + s); steps.length = 0; });
}
const cols = size[0] < 700 ? 6 : 3; const p2 = await browser.newPage({ viewport: { width: 1800, height: 600 } });
await p2.setContent(`<body style="margin:0;background:#444;display:grid;gap:4px;grid-template-columns:repeat(${cols},1fr)">${shots.map(([, b]) => `<img style="width:100%" src="data:image/jpeg;base64,${b}">`).join('')}`);
await p2.screenshot({ path: `qa/play/shots/${out}.png`, fullPage: true }); console.log([...bad].join('\n') || 'no errors'); await browser.close();
