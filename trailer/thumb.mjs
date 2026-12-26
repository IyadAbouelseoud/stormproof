// The trailer's thumbnail: a real frame of the film with the name on it.   node trailer/thumb.mjs <frame.png> <out.jpg>
import { createRequire } from 'node:module'; import { readFileSync } from 'node:fs';
const { chromium } = createRequire(new URL('../web/package.json', import.meta.url))('@playwright/test');
const [, , frame, out, font] = process.argv; const b64 = (f) => readFileSync(f).toString('base64');
const b = await chromium.launch({ channel: 'chrome', args: ['--disable-gpu'] }); const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
await p.setContent(`<style>@font-face{font-family:S;src:url(data:font/woff2;base64,${b64(font)});font-weight:800}
body{margin:0;width:1280px;height:720px;overflow:hidden;background:#05070b;position:relative}
img{position:absolute;width:1640px;left:-215px;top:-185px;filter:saturate(1.12) contrast(1.06) brightness(1.1)}
i{position:absolute;inset:0;background:linear-gradient(0deg,rgba(5,7,11,.82),rgba(5,7,11,.35) 26%,transparent 42%)}
h1{position:absolute;left:0;right:0;bottom:46px;margin:0;text-align:center;font:800 262px/.86 S;letter-spacing:-.5px;color:#ECE5D8;text-shadow:0 6px 26px rgba(0,0,0,.75),0 0 70px rgba(255,120,50,.35)}</style>
<img src="data:image/png;base64,${b64(frame)}"><i></i><h1>STORMPROOF</h1>`);
await p.evaluate(() => document.fonts.ready); await p.evaluate(async () => { const h = document.querySelector('h1'), r = document.createRange(); r.selectNodeContents(h); let s = 262; while (r.getBoundingClientRect().width > 1090) h.style.fontSize = `${(s -= 2)}px`; });
await p.waitForTimeout(300); await p.screenshot({ path: out, type: 'jpeg', quality: 93 }); await b.close();
