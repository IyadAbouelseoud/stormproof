// Draws every subtitle as a transparent 3840x2160 plate in the game's own style, and writes subs.json and the .srt.   node trailer/subs.mjs
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path';
const here = path.dirname(new URL(import.meta.url).pathname.slice(1)); const { chromium } = createRequire(path.join(here, '../web/package.json'))('@playwright/test');
// id, who, words, from, to (the words start where mix.py puts them)
const L = [
  ['wing', 'Orbit', 'One wing is gone.', 1.45, 2.68], ['battery', 'Orbit', 'Battery is holding.', 2.72, 4.2], ['hear', 'Orbit', 'I can still hear y—', 4.3, 5.9],
  ['hall', 'Lead', 'The hall is yours.', 9.75, 11.75], ['promise-a', 'Lead', 'The forecast promises', 19.15, 20.75], ['promise-b', 'Lead', '1,219 days.', 20.75, 23.85],
  ['go-lead', 'Lead', 'Go.', 24.05, 24.95], ['go-science', 'Science', 'Go.', 25.05, 25.95], ['go-power', 'Spacecraft', 'Go.', 26.05, 26.95], ['go-orbit', 'Orbit', 'Go.', 27.05, 27.95],
  ['ignition', 'Ground', 'Ignition.', 30.75, 32], ['sun', 'Science', 'There is the Sun.', 45, 46.5], ['free', 'Orbit', 'It’s free.', 46.95, 48], ['lower', 'Orbit', 'We’re lower than the plan.', 50.55, 52],
  ['storm-1', 'Orbit', 'Big storm coming thr—', 52.7, 54], ['storm-2', 'Orbit', 'losing y—', 57.25, 58.2], ['again', 'Lead', 'Again, then.', 62.45, 63.95], ['change', 'Lead', 'Change one thing.', 65.55, 67.4],
  ['talking', 'Lead', 'Still talking to us.', 76.75, 78.45], ['look', 'Lead', 'Look at that.', 78.55, 79.95], ['still', 'Orbit', 'I can still hear you.', 87.05, 88.6],
];
const d = path.join(here, 'out/subs'); fs.mkdirSync(d, { recursive: true });
const font = (f) => `url(data:font/woff2;base64,${fs.readFileSync(path.join(here, '../web/public/fonts', f)).toString('base64')})`;
const b = await chromium.launch({ channel: 'chrome', headless: true }); const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2 });
await p.setContent(`<style>@font-face{font-family:P;font-weight:400;src:${font('IBMPlexSans-Regular.woff2')}}@font-face{font-family:P;font-weight:600;src:${font('IBMPlexSans-SemiBold.woff2')}}body{margin:0;background:transparent;height:1080px;display:grid;place-items:end center}div{margin-bottom:64px;padding:11px 24px 12px;border-radius:3px;background:rgb(5 7 10/.74);color:#ECE5D8;font:400 34px/1.35 P}b{font-weight:600;color:#E3BE7C;margin-right:11px}</style><div><b></b><span></span></div>`);
await p.evaluate(() => document.fonts.ready);
for (const [id, who, words] of L) { await p.evaluate(([w, x]) => { document.querySelector('b').textContent = `${w}:`; document.querySelector('span').textContent = x; }, [who, words]); await p.screenshot({ path: path.join(d, `${id}.png`), omitBackground: true }); }
await b.close();
fs.writeFileSync(path.join(here, 'subs.json'), JSON.stringify(L.map(([id, , , from, to]) => ({ id, from, to })), null, 1) + '\n');
const c = (t) => { const ms = Math.round(t * 1000), z = (n, l = 2) => String(n).padStart(l, '0'); return `${z(Math.floor(ms / 3600000))}:${z(Math.floor(ms / 60000) % 60)}:${z(Math.floor(ms / 1000) % 60)},${z(ms % 1000, 3)}`; };
fs.writeFileSync(path.join(here, 'stormproof-trailer.en.srt'), L.map(([, who, w, a, z], i) => `${i + 1}\n${c(a)} --> ${c(z)}\n${who}: ${w}\n`).join('\n'));
console.log(L.length, 'subtitles');
