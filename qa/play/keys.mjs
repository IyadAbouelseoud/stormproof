// Lists every text key the game asks for, and which of them have no English or Arabic line.
import fs from 'node:fs'; import path from 'node:path';
const root = 'web/src/game';
const files = []; const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.tsx?$/.test(p) && !/scenes.hangar|satellite/.test(p)) files.push(p); } }; walk(root);
const have = { en: {}, ar: {} };
const dir = 'web/src/i18n/game';
if (fs.existsSync(dir)) for (const f of fs.readdirSync(dir)) { const m = f.match(/\.(en|ar)\.json$/); if (m) Object.assign(have[m[1]], JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))); }
const keys = new Map();
for (const f of files) { const s = fs.readFileSync(f, 'utf8'); for (const m of s.matchAll(/(['"`])([a-z]+(?:-[a-z]+)*\.[A-Za-z0-9_.${}()\[\]!-]+)\1/g)) { if (/\.(ts|tsx|css|mp3|png|jpg|webp|glb|svg|json|ktx2|js)$/.test(m[2])) continue; if (!keys.has(m[2])) keys.set(m[2], path.basename(path.dirname(f)) + '/' + path.basename(f)); } }
const show = process.argv.includes('--all');
const miss = [...keys].filter(([k]) => show || (!k.includes('${') && (!have.en[k] || !have.ar[k]))).map(([k, f]) => `${k} (${f})`);
console.log(miss.join('\n')); console.log(`${keys.size} keys asked for, ${miss.length} listed`);
const only = (a, b) => Object.keys(a).filter((k) => !(k in b)); console.log('en only', only(have.en, have.ar), 'ar only', only(have.ar, have.en));
