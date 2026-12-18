// Byte budget (rebuild Phase 1, amendment A9). Compares this build (web/dist) with a baseline build
// of another git ref, made in a temporary `git worktree`, and reports every JS/CSS chunk.
//
// Usage (from the repo root or web/):
//   pnpm --filter @stormproof/web build
//   node web/scripts/byte-budget.mjs                       # baseline = origin/main
//   node web/scripts/byte-budget.mjs --base-ref v1.0.1     # any commit, tag or branch
//   node web/scripts/byte-budget.mjs --base-dist <dir>     # reuse an existing baseline dist (no worktree)
//   node web/scripts/byte-budget.mjs --json out.json       # also write the report as JSON
//   node web/scripts/byte-budget.mjs --new-dist <dir>      # measure another build instead of web/dist
//
// Budgets (exit 1 if any fails):
//   1. main (entry) JS chunk grows by at most 15 KB gzip;
//   2. every lazy JS chunk (e.g. the 3D chunk) is under 350 KB gzip;
//   3. new initial-load bytes (files outside assets/, plus growth of the entry JS/CSS) stay under 900 KB
//      (the prompt H rule, now excluding lazy chunks, which only load on the routes that need them).
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const webDir = path.resolve(here, '..');
const repo = path.resolve(webDir, '..');
const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const BASE_REF = flag('--base-ref') ?? 'origin/main';
const NEW_DIST = path.resolve(flag('--new-dist') ?? path.join(webDir, 'dist'));
const JSON_OUT = flag('--json');
const KB = 1024;
const MAIN_GROWTH_LIMIT = 15 * KB;
const LAZY_LIMIT = 350 * KB;
const INITIAL_LIMIT = 900 * KB;
const isWin = process.platform === 'win32';

const run = (cmd, argv, cwd) => execFileSync(cmd, argv, { cwd, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', shell: isWin && cmd === 'pnpm' });

if (!fs.existsSync(path.join(NEW_DIST, 'index.html'))) {
  console.error(`No build at ${NEW_DIST}. Run: pnpm --filter @stormproof/web build`);
  process.exit(2);
}

// ---- baseline dist ---------------------------------------------------------------------------
let baseDist = flag('--base-dist') ? path.resolve(flag('--base-dist')) : null;
let worktree = null;
if (!baseDist) {
  const sha = run('git', ['rev-parse', '--short', BASE_REF], repo).trim();
  worktree = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-budget-'));
  console.log(`Baseline: ${BASE_REF} (${sha}) -> git worktree ${worktree}`);
  run('git', ['worktree', 'add', '--detach', worktree, BASE_REF], repo);
  try {
    console.log('  pnpm install --frozen-lockfile …');
    run('pnpm', ['install', '--frozen-lockfile', '--prefer-offline'], worktree);
    console.log('  vite build …');
    run('pnpm', ['--filter', '@stormproof/web', 'build'], worktree);
  } catch (e) {
    console.error(String(e.stderr || e.message).split('\n').slice(-20).join('\n'));
    cleanup();
    process.exit(2);
  }
  baseDist = path.join(worktree, 'web/dist');
} else {
  console.log(`Baseline: ${baseDist}`);
}

function cleanup() {
  if (!worktree) return;
  const wt = worktree;
  worktree = null;
  try {
    run('git', ['worktree', 'remove', '--force', wt], repo);
  } catch {
    fs.rmSync(wt, { recursive: true, force: true });
    run('git', ['worktree', 'prune'], repo);
  }
}

process.on('exit', cleanup); // the temp worktree is removed even if measuring throws
// ---- measure ---------------------------------------------------------------------------------
const walk = (dir, base = dir, out = new Map()) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, base, out);
    else out.set(path.relative(base, p).split(path.sep).join('/'), p);
  }
  return out;
};

/** Entry chunks = the JS/CSS index.html loads directly. Everything else in assets/ is lazy. */
function chunks(dist) {
  const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
  const entry = new Set([...html.matchAll(/(?:src|href)="\.?\/?(assets\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]));
  const files = walk(dist);
  const out = [];
  for (const [rel, abs] of files) {
    if (!rel.startsWith('assets/') || !/\.(js|css)$/.test(rel)) continue;
    const buf = fs.readFileSync(abs);
    out.push({
      file: rel,
      name: rel.replace(/^assets\//, '').replace(/-[A-Za-z0-9_-]{8}\.(js|css)$/, '.$1'),
      kind: rel.endsWith('.js') ? 'js' : 'css',
      entry: entry.has(rel),
      raw: buf.length,
      gzip: gzipSync(buf).length,
    });
  }
  return { files, chunks: out.sort((a, b) => Number(b.entry) - Number(a.entry) || b.gzip - a.gzip) };
}

const before = chunks(baseDist);
const after = chunks(NEW_DIST);
const kb = (n) => `${(n / KB).toFixed(1)} KB`;
const signed = (n) => `${n >= 0 ? '+' : '-'}${kb(Math.abs(n))}`;
const sum = (list, k) => list.reduce((s, c) => s + c[k], 0);

console.log('\nChunk                          kind  load    raw        gzip       gzip vs base');
for (const c of after.chunks) {
  const old = before.chunks.find((o) => o.name === c.name && o.entry === c.entry);
  const delta = old ? signed(c.gzip - old.gzip) : 'new';
  console.log(`${c.name.padEnd(30)} ${c.kind.padEnd(5)} ${(c.entry ? 'entry' : 'lazy').padEnd(7)} ${kb(c.raw).padStart(10)} ${kb(c.gzip).padStart(10)}  ${delta}`);
}
for (const o of before.chunks) {
  if (!after.chunks.some((c) => c.name === o.name && c.entry === o.entry)) console.log(`${o.name.padEnd(30)} ${o.kind.padEnd(5)} removed`);
}

// budget 1: main entry JS growth
const mainGzip = (set) => sum(set.chunks.filter((c) => c.entry && c.kind === 'js'), 'gzip');
const mainGrowth = mainGzip(after) - mainGzip(before);
// budget 2: every lazy JS chunk
const lazy = after.chunks.filter((c) => !c.entry && c.kind === 'js');
const lazyOver = lazy.filter((c) => c.gzip > LAZY_LIMIT);
// budget 3: new initial-load bytes (raw), lazy chunks excluded
let initialAdded = 0;
for (const [rel, abs] of after.files) {
  if (rel.startsWith('assets/') && /\.(js|css)$/.test(rel)) continue;
  const size = fs.statSync(abs).size;
  const old = before.files.get(rel);
  const oldSize = old ? fs.statSync(old).size : 0;
  if (size > oldSize) initialAdded += size - oldSize;
}
for (const kind of ['js', 'css']) {
  const d = sum(after.chunks.filter((c) => c.entry && c.kind === kind), 'raw') - sum(before.chunks.filter((c) => c.entry && c.kind === kind), 'raw');
  if (d > 0) initialAdded += d;
}

const checks = [
  { name: 'main JS growth (gzip)', value: mainGrowth, limit: MAIN_GROWTH_LIMIT, ok: mainGrowth <= MAIN_GROWTH_LIMIT },
  ...lazy.map((c) => ({ name: `lazy ${c.name} (gzip)`, value: c.gzip, limit: LAZY_LIMIT, ok: c.gzip <= LAZY_LIMIT })),
  { name: 'new initial-load bytes (raw, lazy excluded)', value: initialAdded, limit: INITIAL_LIMIT, ok: initialAdded <= INITIAL_LIMIT },
];
console.log('\nBudgets');
for (const c of checks) console.log(`  ${c.ok ? 'PASS' : 'FAIL'}  ${c.name}: ${kb(c.value)} (limit ${kb(c.limit)})`);

if (JSON_OUT) {
  fs.writeFileSync(
    path.resolve(JSON_OUT),
    `${JSON.stringify({ baseRef: flag('--base-dist') ? null : BASE_REF, before: before.chunks, after: after.chunks, checks }, null, 2)}\n`,
  );
}
process.exit(lazyOver.length || checks.some((c) => !c.ok) ? 1 : 0);
