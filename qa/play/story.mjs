// One contact sheet of many scenes. node qa/play/story.mjs out [--port=3026] [--cols=3] "name|1440x900|en|<hash>|<js or testid to press>,wait:ms..." ...
// Prints page errors, and every line of text that is cut or leaves the window. Sheet: qa/play/shots/story/<out>.jpg
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const [out, ...rest] = process.argv.slice(2); const flag = (n, d) => rest.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? d;
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
const shots = [];
for (const spec of rest.filter((a) => !a.startsWith('--'))) {
  const [name, size, lang, hash, steps = ''] = spec.split('|'); const [width, height] = size.split('x').map(Number);
  const c = await b.newContext({ viewport: { width, height }, hasTouch: width < 600, isMobile: width < 600 }); const p = await c.newPage(); const bad = new Set();
  p.on('console', (m) => m.type() === 'error' && bad.add(m.text().slice(0, 300))); p.on('pageerror', (e) => bad.add(String(e).slice(0, 300)));
  await p.goto(`http://localhost:${flag('port', '3026')}/#${hash}&lang=${lang}`);
  await p.waitForFunction(() => document.documentElement.dataset.arrived, null, { timeout: 60000 }).catch(() => bad.add('never arrived')); await p.waitForTimeout(3500);
  for (const s of steps.split(',').filter(Boolean)) {
    if (s.startsWith('wait:')) await p.waitForTimeout(+s.slice(5)); else if (s.startsWith('js:')) console.log(name, JSON.stringify(await p.evaluate(s.slice(3))));
    else await p.getByTestId(s).first().click({ timeout: 25000 }).catch((e) => bad.add(`${s}: ${String(e).slice(0, 90)}`)).then(() => p.waitForTimeout(1500));
  }
  for (const f of await p.evaluate(() => { const o = []; for (const e of document.querySelectorAll('.sp-game :is(p,h1,h2,h3,b,small,span,li,button,label,dt,dd,em)')) { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); if (!r.width || s.visibility === 'hidden' || e.closest('.sp-hidden') || e.closest('.sp-paper')?.dataset.on === 'false' || e.closest('[aria-hidden=true]')) continue; const t = e.textContent.trim().slice(0, 40); if (!t) continue; if (!e.closest('.sp-paper') && (r.left < -1 || r.right > innerWidth + 1)) o.push(`off the side: ${t}`); if (e.scrollWidth > e.clientWidth + 3 && s.display !== 'inline' && s.overflow !== 'visible') o.push(`cut: ${t}`); } return [...new Set(o)].slice(0, 6); })) bad.add(f);
  shots.push([name, (await p.screenshot({ type: 'jpeg', quality: 88 })).toString('base64'), width]); if (bad.size) console.log(name, [...bad].join(' ; ')); await c.close();
}
const s = await b.newPage({ viewport: { width: 1920, height: 600 } });
await s.setContent(`<body style="margin:0;background:#333;color:#fff;font:12px sans-serif;display:grid;gap:4px;grid-template-columns:repeat(${flag('cols', '2')},1fr)">${shots.map(([n, x]) => `<div>${n}<img style="width:100%;display:block" src="data:image/jpeg;base64,${x}"></div>`).join('')}`);
await s.screenshot({ path: `qa/play/shots/story/${out}.jpg`, type: 'jpeg', quality: 85, fullPage: true }); await b.close(); console.log('done', out);
