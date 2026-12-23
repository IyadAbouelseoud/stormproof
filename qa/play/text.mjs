// node qa/play/text.mjs: splits web/src/i18n/game/source/<lane>.txt (key | English | Arabic) into the JSON the game loads.
import fs from 'node:fs';
const root = 'web/src/i18n/game/';
for (const f of fs.readdirSync(`${root}source`).filter((x) => x.endsWith('.txt'))) {
  const en = {}; const ar = {};
  fs.readFileSync(`${root}source/${f}`, 'utf8').split(/\r?\n/).forEach((line, i) => {
    if (!line.trim() || line.startsWith('#')) return;
    const p = line.split(' | ').map((x) => x.trim());
    if (p.length !== 3 || p[0] in en) { console.log(f, i + 1, 'bad line', p[0]); process.exitCode = 1; return; }
    const slots = (s) => [...s.matchAll(/\{(\w+)(?::\w+)?\}/g)].map((x) => x[1]).sort().join();
    if (slots(p[1]) !== slots(p[2])) { console.log(f, i + 1, 'values differ', p[0]); process.exitCode = 1; }
    en[p[0]] = p[1]; ar[p[0]] = p[2];
  });
  const lane = f.slice(0, -4);
  fs.writeFileSync(`${root}${lane}.en.json`, `${JSON.stringify(en, null, 2)}\n`);
  fs.writeFileSync(`${root}${lane}.ar.json`, `${JSON.stringify(ar, null, 2)}\n`);
  console.log(lane, Object.keys(en).length);
}
