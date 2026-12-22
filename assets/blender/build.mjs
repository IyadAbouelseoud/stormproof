#!/usr/bin/env node
// Blender-as-code build runner (rebuild Phase 1, amendment A7). The ONLY way GLBs are exported.
//
//   node assets/blender/build.mjs            # every v2 model (hall/, satellite/, launch/, control-room/)
//   node assets/blender/build.mjs hall       # one folder; or one script: hall/bench.py, or an old one: camera.py
//   pnpm models                              # same as the first line
//   node assets/blender/build.mjs --out <dir> # dry run into another folder (e.g. to test the bpy fallback)
//
// Runs each script with "$BLENDER_BIN" --background --factory-startup --python-exit-code 1 --python <script>.
// Without BLENDER_BIN it falls back to: uv run --no-project --python 3.11 --with bpy==5.0.1 python <script>.
// Writes GLBs under web/public/models/ and merges web/public/models/manifests/models.json.
// Determinism: the glTF exporter's generator string is replaced by a fixed one (no timestamps exist
// in Blender's GLB output), so two runs with the same Blender give byte-identical files.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const argv = process.argv.slice(2);
const outFlag = argv.indexOf('--out');
const modelsOut = outFlag >= 0 ? path.resolve(argv[outFlag + 1]) : path.join(root, 'web/public/models');
const manifestPath = path.join(modelsOut, 'manifests/models.json');
const LANE_FOLDERS = ['hall', 'satellite', 'launch', 'control-room']; // v2 models, one folder per lane
const NOT_MODELS = new Set(['common.py', 'family.py', 'materials.py', 'sheet.py']);
const gltfTransform = path.join(root, 'node_modules/@gltf-transform/cli/bin/cli.js');

const wanted = argv.filter((a, i) => !(outFlag >= 0 && (i === outFlag || i === outFlag + 1)));
// With no names: every v2 model. Name a script (hall/bench.py), a folder (hall) or an old root script (camera.py).
// Files starting with _ are helpers or bakes, never models.
const isModel = (f) => f.endsWith('.py') && !NOT_MODELS.has(f) && !f.startsWith('_');
const inFolder = (d) => (fs.existsSync(path.join(here, d)) ? fs.readdirSync(path.join(here, d)).filter(isModel).map((f) => `${d}/${f}`) : []);
const v2 = LANE_FOLDERS.flatMap(inFolder);
const scripts = (wanted.length === 0 ? v2 : [...v2, ...fs.readdirSync(here).filter(isModel)].filter((f) => wanted.includes(f) || wanted.includes(f.split('/')[0])))
  .sort();
if (scripts.length === 0) {
  console.error(`No model scripts matched ${wanted.join(' ') || '(all)'} in ${path.relative(root, here)}`);
  process.exit(1);
}

const blenderBin = process.env.BLENDER_BIN;
const runner = blenderBin
  ? { label: `BLENDER_BIN=${blenderBin}`, cmd: blenderBin, args: (s) => ['--background', '--factory-startup', '--python-exit-code', '1', '--python', s] }
  : {
      label: 'uv run --with bpy==5.0.1 (fallback; set BLENDER_BIN to use your Blender)',
      cmd: 'uv',
      args: (s) => ['run', '--no-project', '--python', '3.11', '--with', 'bpy==5.0.1', 'python', s],
    };
console.log(`Blender runner: ${runner.label}`);

/** Reads a GLB, replaces asset.generator, re-pads the JSON chunk. Returns the new bytes. */
function normaliseGlb(buf, generator) {
  if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB (bad magic)');
  const jsonLen = buf.readUInt32LE(12);
  if (buf.readUInt32LE(16) !== 0x4e4f534a) throw new Error('first GLB chunk is not JSON');
  const json = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8'));
  const rest = buf.subarray(20 + jsonLen); // BIN chunk(s), untouched
  json.asset = { ...json.asset, generator };
  let text = Buffer.from(JSON.stringify(json), 'utf8');
  const pad = (4 - (text.length % 4)) % 4;
  text = Buffer.concat([text, Buffer.alloc(pad, 0x20)]);
  const header = Buffer.alloc(20);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(20 + text.length + rest.length, 8);
  header.writeUInt32LE(text.length, 12);
  header.writeUInt32LE(0x4e4f534a, 16);
  return { bytes: Buffer.concat([header, text, rest]), json };
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sp-models-'));
// scripts export into a staging folder; GLBs are copied into place only if every script succeeds
const stage = path.join(tmp, 'stage');
const entries = [];
let failed = false;
for (const script of scripts) {
  const entryFile = path.join(tmp, `${script.replace('/', '__')}.json`);
  console.log(`\n== ${script}`);
  const res = spawnSync(runner.cmd, runner.args(path.join(here, script)), {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
    encoding: 'utf8',
    env: { ...process.env, STORMPROOF_MODELS_OUT: stage, STORMPROOF_MANIFEST_OUT: entryFile },
    maxBuffer: 64 * 1024 * 1024,
  });
  const log = `${res.stdout ?? ''}${res.stderr ?? ''}`;
  if (res.error || res.status !== 0 || !fs.existsSync(entryFile)) {
    failed = true;
    console.error(log.split('\n').slice(-40).join('\n'));
    console.error(`FAILED: ${script} (exit ${res.status ?? res.error?.message})`);
    continue;
  }
  // a script hands over one manifest entry, or {entries: [...]} when it exports several GLBs
  const raw = JSON.parse(fs.readFileSync(entryFile, 'utf8'));
  const list = Array.isArray(raw.entries) ? raw.entries.map((e) => ({ ...e, blenderVersion: raw.blenderVersion })) : [raw];
  for (const entry of list) {
    const glbPath = path.join(stage, entry.file);
    if (entry.compress === 'meshopt') {
      // D3: meshopt via @gltf-transform/cli (quantise + EXT_meshopt_compression; the runtime decoder is
      // bundled JS, no fetch). Named nodes, extras and animated hinge nodes keep their transforms.
      const raw = `${glbPath}.raw.glb`;
      fs.renameSync(glbPath, raw);
      entry.bytesUncompressed = fs.statSync(raw).size;
      const mo = spawnSync(process.execPath, [gltfTransform, 'meshopt', raw, glbPath, '--level', 'medium'], { cwd: root, encoding: 'utf8' });
      if (mo.status !== 0) {
        failed = true;
        console.error(`${mo.stdout}${mo.stderr}\nFAILED: meshopt ${entry.file}`);
        continue;
      }
      fs.rmSync(raw);
    }
    const { bytes, json } = normaliseGlb(fs.readFileSync(glbPath), `STORMPROOF assets/blender/${script} (Blender ${entry.blenderVersion})`);
    fs.writeFileSync(glbPath, bytes);

    // sanity: every declared node and clip is in the GLB
    const names = new Set((json.nodes ?? []).map((n) => n.name));
    const clips = new Set((json.animations ?? []).map((a) => a.name));
    const missing = [...entry.nodes.filter((n) => !names.has(n)), ...entry.clips.map((c) => c.name).filter((n) => !clips.has(n))];
    if (missing.length) {
      failed = true;
      console.error(`FAILED: ${script}: ${entry.file} is missing ${missing.join(', ')}`);
      continue;
    }
    const tris = (json.meshes ?? []).reduce(
      (s, m) => s + m.primitives.reduce((t, p) => t + (p.indices !== undefined ? json.accessors[p.indices].count / 3 : 0), 0),
      0,
    );
    entry.bytes = bytes.length;
    entry.sha256 = createHash('sha256').update(bytes).digest('hex');
    entry.triangles = tris;
    entries.push(entry);
    console.log(`   ${entry.file}  ${bytes.length} B  ${tris} tris  sha256 ${entry.sha256.slice(0, 16)}…  (Blender ${entry.blenderVersion})`);
  }
}
if (failed) {
  fs.rmSync(tmp, { recursive: true, force: true });
  console.error('\nNothing written: fix the failing script(s) and run again.');
  process.exit(1);
}
for (const e of entries) {
  const dest = path.join(modelsOut, e.file);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(path.join(stage, e.file), dest);
}
fs.rmSync(tmp, { recursive: true, force: true });

// merge into models.json (models built by other scripts are kept)
let manifest = { schema: 1, note: 'Generated by node assets/blender/build.mjs. Do not edit by hand.', models: [] };
if (fs.existsSync(manifestPath)) manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const byId = new Map(manifest.models.map((m) => [m.id, m]));
for (const e of entries) byId.set(e.id, e);
manifest.models = [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
const versions = [...new Set(manifest.models.map((m) => m.blenderVersion))];
manifest.blenderVersion = versions.length === 1 ? versions[0] : versions;
const sortKeys = (v) =>
  Array.isArray(v) ? v.map(sortKeys) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])])) : v;
fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
fs.writeFileSync(manifestPath, `${JSON.stringify(sortKeys(manifest), null, 2)}\n`);
console.log(`\nWrote ${path.relative(root, manifestPath)} (${manifest.models.length} model(s), Blender ${manifest.blenderVersion})`);

// keep content/assembly/*.json in sync with the GLBs (only for the real output folder)
if (outFlag < 0 && scripts.some((f) => !f.includes('/'))) {
  const gen = spawnSync(process.execPath, [path.join(here, 'export_metadata.mjs')], { cwd: root, stdio: 'inherit' });
  if (gen.status !== 0) process.exit(gen.status ?? 1);
}
