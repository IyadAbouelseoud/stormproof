#!/usr/bin/env node
// Lighter copies of every shipped model, for the lite picture on small phones. No Blender needed; run it after build.mjs.
//   node assets/blender/lite.mjs [hall sat ...]     writes web/public/models/lite/<same path>
// Same nodes, names, materials, light maps and scale. Only what is finer than the error below goes: it is less than a dot on a
// phone from where the player stands. Whole screws and washers smaller than that are left out.
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const cli = createRequire(join(realpathSync(join(root, 'node_modules/@gltf-transform/cli')), 'package.json')); // the packages the model builder already uses
const load = (n) => import(pathToFileURL(cli.resolve(n)).href);
const { Logger, NodeIO } = await load('@gltf-transform/core'); const { ALL_EXTENSIONS, EXTMeshoptCompression } = await load('@gltf-transform/extensions');
const { prune, reorder } = await load('@gltf-transform/functions'); const { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } = await load('meshoptimizer');
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);

/** Metres a surface may move. */
const ERROR = {
  'hall/bench': 0.0022, 'hall/room': 0.014, 'hall/props': 0.014, 'hall/door': 0.012, 'control/room': 0.007, 'sat/far': 0.006, sat: 0.0010,
  'launch/rocket-light': 0.012, 'launch/rocket-heavy': 0.022, 'launch/pad-light': 0.045, 'launch/pad-heavy': 0.06, 'launch/hall-outside': 0.05, 'launch/roadside': 0.05, 'launch/flora': 0.02, 'launch/land-low': 0.10,
};
/** A direction for every corner of every triangle: the mean of the faces that meet there and turn less than 38 degrees, larger faces counting more. */
function corners(ix, xyz) {
  const n = ix.length / 3; const face = new Float64Array(n * 4); const at = new Map(); const key = (v) => `${Math.round(xyz[v * 3] * 2e4)},${Math.round(xyz[v * 3 + 1] * 2e4)},${Math.round(xyz[v * 3 + 2] * 2e4)}`;
  for (let t = 0; t < n; t++) { const [a, b, c] = [ix[t * 3] * 3, ix[t * 3 + 1] * 3, ix[t * 3 + 2] * 3]; const u = [0, 1, 2].map((k) => xyz[b + k] - xyz[a + k]); const w = [0, 1, 2].map((k) => xyz[c + k] - xyz[a + k]);
    const m = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = Math.hypot(...m) || 1e-20; face.set([m[0] / l, m[1] / l, m[2] / l, l], t * 4);
    for (let k = 0; k < 3; k++) { const q = key(ix[t * 3 + k]); const list = at.get(q); if (list) list.push(t); else at.set(q, [t]); } }
  const out = new Float32Array(ix.length * 3);
  for (let i = 0; i < ix.length; i++) { const t = Math.floor(i / 3) * 4; let x = 0; let y = 0; let z = 0;
    for (const f of at.get(key(ix[i]))) { const g = f * 4; if (face[t] * face[g] + face[t + 1] * face[g + 1] + face[t + 2] * face[g + 2] > 0.788) { x += face[g] * face[g + 3]; y += face[g + 1] * face[g + 3]; z += face[g + 2] * face[g + 3]; } }
    const l = Math.hypot(x, y, z) || 1; out.set([x / l, y / l, z / l], i * 3); }
  return out;
}
const models = join(root, 'web/public/models'); const only = process.argv.slice(2);
const files = ['hall', 'sat', 'control', 'launch'].filter((d) => !only.length || only.includes(d)).flatMap((d) => readdirSync(join(models, d)).filter((f) => f.endsWith('.glb')).map((f) => `${d}/${f}`));
const io = new NodeIO().setLogger(new Logger(Logger.Verbosity.WARN)).registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
let was = 0; let is = 0;
for (const f of files) {
  const id = f.replace('.glb', ''); const error = ERROR[id] ?? ERROR[f.split('/')[0]]; if (!error) { console.log(`   ${f}: not used by lite`); continue; }
  const doc = await io.read(join(models, f)); const scale = new Map();
  for (const n of doc.getRoot().listNodes()) { const m = n.getMesh(); if (m) scale.set(m, Math.max(scale.get(m) ?? 0, ...n.getWorldScale().map(Math.abs))); }
  let a = 0; let b = 0; const hard = !/^(hall|control)/.test(id); // live light shows a bent edge at once; in the rooms the light is baked
  for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
    const index = p.getIndices(); if (p.getMode() !== 4 || !index) continue;
    const pos = p.getAttribute('POSITION'); const n = pos.getCount(); const idx = new Uint32Array(index.getArray()); a += idx.length / 3;
    const e = error / (scale.get(mesh) || 1); // the file keeps its points in small whole numbers and the size in the node
    const floats = (acc, k) => { const out = new Float32Array(n * k); const v = []; for (let i = 0; i < n; i++) { acc.getElement(i, v); for (let c = 0; c < k; c++) out[i * k + c] = v[c]; } return out; };
    const kinds = [['NORMAL', 3, e * (hard ? 1.4 : 1.0)], ['TEXCOORD_0', 2, e / 0.04], ['TEXCOORD_1', 2, e / 0.008], ['COLOR_0', 1, e * 1.2]].filter(([k]) => p.getAttribute(k));
    const width = kinds.reduce((s, [, k]) => s + k, 0); const mix = new Float32Array(n * width); const weights = []; let at = 0;
    for (const [k, w, g] of kinds) { const src = floats(p.getAttribute(k), w); for (let i = 0; i < n; i++) for (let c = 0; c < w; c++) mix[i * width + at + c] = src[i * w + c]; for (let c = 0; c < w; c++) weights.push(g); at += w; }
    const [out] = MeshoptSimplifier.simplifyWithAttributes(idx, floats(pos, 3), 3, mix, width, weights, null, 0, e, hard ? ['ErrorAbsolute', 'Prune'] : ['ErrorAbsolute', 'Prune', 'Permissive']);
    if (!out.length) { mesh.removePrimitive(p); p.dispose(); continue; }
    b += out.length / 3;
    // Which way each corner faces is worked out again: a flat plate that has lost its rounded edge would keep that edge's tilt.
    const xyz = floats(pos, 3); const facing = hard && p.getAttribute('NORMAL') ? corners(out, xyz) : null;
    const to = new Map(); const from = []; const dir = []; const ix = new Uint32Array(out.length);
    out.forEach((v, i) => { const d = facing ? [0, 1, 2].map((c) => facing[i * 3 + c]) : null; const key = d ? `${v}|${d.map((c) => Math.round(c * 9)).join()}` : v; let t = to.get(key); if (t === undefined) { t = from.length; to.set(key, t); from.push(v); dir.push(d); } ix[i] = t; });
    for (const s of p.listSemantics()) { const acc = p.getAttribute(s); const k = acc.getElementSize(); const src = acc.getArray(); const arr = new src.constructor(from.length * k); from.forEach((v, i) => { for (let c = 0; c < k; c++) arr[i * k + c] = src[v * k + c]; });
      if (s === 'NORMAL' && facing) { const top = acc.getNormalized() ? (arr instanceof Int8Array ? 127 : 32767) : 1; dir.forEach((d, i) => { for (let c = 0; c < 3; c++) arr[i * k + c] = top > 1 ? Math.round(d[c] * top) : d[c]; }); }
      p.setAttribute(s, doc.createAccessor().setType(acc.getType()).setArray(arr).setNormalized(acc.getNormalized()).setBuffer(acc.getBuffer())); }
    p.setIndices(doc.createAccessor().setType('SCALAR').setArray(from.length > 65535 ? ix : new Uint16Array(ix)).setBuffer(index.getBuffer()));
  }
  doc.setLogger(new Logger(Logger.Verbosity.WARN)); await doc.transform(prune({ keepLeaves: true, keepAttributes: true, keepExtras: true }), reorder({ encoder: MeshoptEncoder }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  doc.getRoot().getAsset().generator = 'STORMPROOF assets/blender/lite.mjs';
  doc.getRoot().getAsset().extras = { from: createHash('sha256').update(readFileSync(join(models, f))).digest('hex').slice(0, 16) }; // web/test/look-lite.test.ts
  const to = join(models, 'lite', f); mkdirSync(dirname(to), { recursive: true }); writeFileSync(to, await io.writeBinary(doc)); if (!existsSync(to)) throw new Error(to);
  const x = statSync(join(models, f)).size; const y = statSync(to).size; was += x; is += y;
  console.log(`   ${f.padEnd(28)} ${(a / 1000).toFixed(1)}k -> ${(b / 1000).toFixed(1)}k triangles, ${(x / 1000).toFixed(0)} -> ${(y / 1000).toFixed(0)} kB`);
}
console.log(`${(was / 1e6).toFixed(1)} -> ${(is / 1e6).toFixed(1)} MB`);
