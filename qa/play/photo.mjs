// Opens photo mode in a scene, goes round, takes a picture; and prints a flight card.  node qa/play/photo.mjs [port=3032] [q="scene=hangar&mission=angola"] [out=photo] [size=1440x900] [run="code to start something first"] [wait=3000]
import { createRequire } from 'node:module';
const { chromium } = createRequire(new URL('../../web/package.json', import.meta.url))('@playwright/test');
const o = { port: '3032', q: 'scene=hangar&mission=angola', out: 'photo', size: '1440x900', quality: 'high', run: '', lens: '', ...Object.fromEntries(process.argv.slice(2).map((x) => [x.slice(0, x.indexOf('=')), x.slice(x.indexOf('=') + 1)])) };
const [width, height] = o.size.split('x').map(Number);
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await b.newPage({ viewport: { width, height }, hasTouch: width < 600, isMobile: width < 600 }); const bad = new Set(); p.on('pageerror', (e) => bad.add(String(e).slice(0, 300))); p.on('console', (m) => m.type() === 'error' && bad.add(m.text().slice(0, 300)));
await p.goto(`http://localhost:${o.port}/#${o.q}&quality=${o.quality}`); await p.waitForFunction(() => document.documentElement.dataset.arrived && window.__stage, null, { timeout: 60000 }); await p.waitForTimeout(4000); if (o.run) { await p.evaluate(o.run); await p.waitForTimeout(Number(o.wait ?? 3000)); }
await p.keyboard.press('p'); await p.waitForSelector('[data-testid=photo]'); await p.mouse.move(width * 0.4, height * 0.4); await p.mouse.down(); await p.mouse.move(width * 0.52, height * 0.46, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(1200);
const t = await p.evaluate(() => window.__stage.get().clock.elapsedTime); await p.waitForTimeout(300); console.log('world stands still:', t === await p.evaluate(() => window.__stage.get().clock.elapsedTime));
await p.screenshot({ path: `qa/play/shots/${o.out}-mode.jpg`, type: 'jpeg', quality: 88 });
await p.click('[data-testid=photo-take]'); await p.waitForSelector('[data-testid=print]', { timeout: 40000 }); await p.waitForTimeout(800);
console.log('picture', await p.evaluate(() => { const i = document.querySelector('.sp-photoprint img'); return `${i.naturalWidth}x${i.naturalHeight}`; })); await p.screenshot({ path: `qa/play/shots/${o.out}-print.jpg`, type: 'jpeg', quality: 88 });
await p.click('[data-testid=print-close]'); await p.keyboard.press('Escape'); await p.waitForTimeout(400); console.log('closed:', await p.locator('[data-testid=photo]').count() === 0, [...bad].join('\n') || 'no errors'); await b.close();
