// Rebuild Phase 2A: the satellite asset family and the assembly data layer (content/assembly/*.json)
// stay in sync with the catalogue and with the GLBs actually shipped. GLBs are parsed with node fs
// (JSON chunk + accessors), no WebGL needed.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { Box3, Group } from 'three';
import catalogue from '../../content/parts.json';
import partsVisual from '../../content/assembly/parts-visual.json';
import sockets from '../../content/assembly/sockets.json';
import models from '../public/models/manifests/models.json';
import { FALLBACK_MESH_IDS, createFallbackMesh } from '../src/game/three/fallbackMeshes';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const pub = path.join(root, 'web/public');
const MM2 = 0.002; // 2 mm

type Vec3 = [number, number, number];
type Quat = [number, number, number, number];
interface GltfNode {
  name?: string;
  children?: number[];
  mesh?: number;
  translation?: Vec3;
  rotation?: Quat;
  scale?: Vec3;
  extras?: Record<string, unknown>;
}
interface Gltf {
  nodes: GltfNode[];
  meshes?: { primitives: { attributes: Record<string, number>; indices?: number }[] }[];
  accessors: { count: number; min?: number[]; max?: number[]; normalized?: boolean; componentType: number }[];
  animations?: { name: string; channels: { target: { node: number; path: string } }[] }[];
  images?: { bufferView?: number; mimeType?: string; uri?: string }[];
  bufferViews: { byteOffset?: number; byteLength: number }[];
  extensionsRequired?: string[];
}

const glbCache = new Map<string, { json: Gltf; bin: Buffer; raw: Buffer }>();
function readGlb(rel: string): { json: Gltf; bin: Buffer; raw: Buffer } {
  const hit = glbCache.get(rel);
  if (hit) return hit;
  const raw = fs.readFileSync(path.join(pub, rel));
  expect(raw.readUInt32LE(0), `${rel} magic`).toBe(0x46546c67);
  const jsonLen = raw.readUInt32LE(12);
  const json = JSON.parse(raw.subarray(20, 20 + jsonLen).toString('utf8')) as Gltf;
  const bin = raw.subarray(20 + jsonLen + 8);
  const out = { json, bin, raw };
  glbCache.set(rel, out);
  return out;
}
const nodeIndex = (g: Gltf, name: string): number => g.nodes.findIndex((n) => n.name === name);

// ---- small vector maths (glTF TRS)
const rotate = (q: Quat, v: Vec3): Vec3 => {
  const [x, y, z, w] = q;
  const [vx, vy, vz] = v;
  const tx = 2 * (y * vz - z * vy);
  const ty = 2 * (z * vx - x * vz);
  const tz = 2 * (x * vy - y * vx);
  return [vx + w * tx + (y * tz - z * ty), vy + w * ty + (z * tx - x * tz), vz + w * tz + (x * ty - y * tx)];
};
const apply = (n: GltfNode, p: Vec3): Vec3 => {
  const s = n.scale ?? [1, 1, 1];
  const r = rotate(n.rotation ?? [0, 0, 0, 1], [p[0] * s[0], p[1] * s[1], p[2] * s[2]]);
  const t = n.translation ?? [0, 0, 0];
  return [r[0] + t[0], r[1] + t[1], r[2] + t[2]];
};
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: Vec3): number => Math.hypot(...a);
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Distance from p to the infinite line through a and b. */
const distToLine = (p: Vec3, a: Vec3, b: Vec3): number => len(cross(sub(b, a), sub(p, a))) / len(sub(b, a));

/** Path of node indices from `rootIdx` down to `idx` (inclusive of both). */
function pathTo(g: Gltf, rootIdx: number, idx: number): number[] | null {
  if (rootIdx === idx) return [idx];
  for (const c of g.nodes[rootIdx]?.children ?? []) {
    const p = pathTo(g, c, idx);
    if (p) return [rootIdx, ...p];
  }
  return null;
}
/** Position of `p` (in node `idx`'s local frame) expressed in the variant root's frame. */
function toRoot(g: Gltf, rootIdx: number, idx: number, p: Vec3): Vec3 {
  const chain = pathTo(g, rootIdx, idx);
  if (!chain) throw new Error(`node ${idx} is not under ${rootIdx}`);
  let v = p;
  for (const i of chain.slice(1).reverse()) v = apply(g.nodes[i]!, v);
  return v;
}

const COMPONENT_MAX: Record<number, number> = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };
/**
 * Bounds of the geometry a node draws itself, in its own local frame. meshopt quantisation may move a
 * mesh into an unnamed child node that carries the dequantisation transform; that child is included.
 */
function ownMeshBounds(g: Gltf, idx: number): { min: Vec3; max: Vec3 } | null {
  const node = g.nodes[idx]!;
  const holders: Array<{ mesh: number; xf: GltfNode | null }> = [];
  if (node.mesh !== undefined) holders.push({ mesh: node.mesh, xf: null });
  for (const c of node.children ?? []) {
    const ch = g.nodes[c]!;
    if (!ch.name && ch.mesh !== undefined) holders.push({ mesh: ch.mesh, xf: ch });
  }
  if (!holders.length) return null;
  const lo: Vec3 = [Infinity, Infinity, Infinity];
  const hi: Vec3 = [-Infinity, -Infinity, -Infinity];
  for (const h of holders) {
    for (const prim of g.meshes![h.mesh]!.primitives) {
      const acc = g.accessors[prim.attributes.POSITION!]!;
      const k = acc.normalized ? COMPONENT_MAX[acc.componentType]! : 1;
      const mn = acc.min!.map((v) => v / k) as Vec3;
      const mx = acc.max!.map((v) => v / k) as Vec3;
      for (const corner of [0, 1, 2, 3, 4, 5, 6, 7]) {
        const c: Vec3 = [corner & 1 ? mx[0] : mn[0], corner & 2 ? mx[1] : mn[1], corner & 4 ? mx[2] : mn[2]];
        const p = h.xf ? apply(h.xf, c) : c;
        for (let i = 0; i < 3; i++) {
          lo[i] = Math.min(lo[i]!, p[i]!);
          hi[i] = Math.max(hi[i]!, p[i]!);
        }
      }
    }
  }
  return { min: lo, max: hi };
}

const parts = partsVisual.parts;
const catalogueIds = catalogue.parts.map((p) => p.id);
const slots = [...new Set(catalogue.parts.map((p) => p.slot))];
const satelliteModels = models.models.filter((m) => m.file.startsWith('satellite/'));

describe('assembly data layer (rebuild Phase 2A)', () => {
  it('maps each of the 21 catalogue ids to exactly one parts-visual entry, and nothing else', () => {
    expect(catalogueIds).toHaveLength(21);
    const ids = parts.map((p) => p.partId);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual([...catalogueIds].sort());
    for (const p of parts) expect(p.slot, p.partId).toBe(catalogue.parts.find((c) => c.id === p.partId)!.slot);
  });

  it('every referenced GLB exists and contains every referenced node and clip', () => {
    for (const p of parts) {
      const { json } = readGlb(p.glb.replace(/^models\//, 'models/'));
      for (const n of [p.node, ...p.nodes, ...p.pivot.hinges.map((h) => h.node)]) expect(nodeIndex(json, n), `${p.partId}: node ${n}`).toBeGreaterThanOrEqual(0);
      if (p.deployClip) expect(json.animations?.map((a) => a.name), p.partId).toContain(p.deployClip);
    }
    for (const [ff, f] of Object.entries(sockets.formFactors)) {
      const { json } = readGlb(f.glb);
      for (const n of [f.node, f.shellNode, ...f.sockets.map((s) => s.id)]) expect(nodeIndex(json, n), `${ff}: node ${n}`).toBeGreaterThanOrEqual(0);
    }
  });

  it('sockets.json matches the socket empties in each frame GLB (generated, not hand-copied)', () => {
    for (const [ff, f] of Object.entries(sockets.formFactors)) {
      const { json } = readGlb(f.glb);
      const empties = json.nodes.filter((n) => n.name?.startsWith('socket_'));
      expect(empties.map((n) => n.name).sort(), ff).toEqual(f.sockets.map((s) => s.id).sort());
      for (const s of f.sockets) {
        const n = json.nodes[nodeIndex(json, s.id)]!;
        expect(n.extras?.slot, s.id).toBe(s.slot);
        expect(String(n.extras?.accepts).split(','), s.id).toEqual(s.accepts);
        expect(n.extras?.face, s.id).toBe(s.face);
        (n.translation ?? [0, 0, 0]).forEach((v, i) => expect(s.transform.position[i]).toBeCloseTo(v, 4));
      }
    }
    // and the generator reports both JSON files as up to date
    expect(() => execFileSync(process.execPath, [path.join(root, 'assets/blender/export_metadata.mjs'), '--check'], { cwd: root, stdio: 'pipe' })).not.toThrow();
  });

  it('every slot has at least one compatible socket on every frame', () => {
    expect(Object.keys(sockets.formFactors).sort()).toEqual(['1U', '3U', '6U']);
    for (const [ff, f] of Object.entries(sockets.formFactors)) {
      for (const slot of slots) expect(f.sockets.some((s) => s.accepts.includes(slot)), `${ff} has a ${slot} socket`).toBe(true);
    }
    for (const p of parts) for (const acc of p.sockets) expect(slots).toContain(acc);
  });

  it('deployable pivots sit on their hinge (origin within 2 mm of the hinge edge, edge on the mesh)', () => {
    const deployables = parts.filter((p) => p.deployClip);
    expect(deployables.map((p) => p.slot).sort()).toEqual(['panels', 'panels', 'panels', 'radio', 'radio', 'radio']);
    for (const p of deployables) {
      const { json } = readGlb(p.glb);
      const rootIdx = nodeIndex(json, p.node);
      const clip = json.animations!.find((a) => a.name === p.deployClip)!;
      expect(p.pivot.hinges.length, p.partId).toBeGreaterThan(0);
      for (const h of p.pivot.hinges) {
        const idx = nodeIndex(json, h.node);
        // the clip rotates this very node (about its own origin = the hinge)
        expect(clip.channels.some((c) => c.target.node === idx && c.target.path === 'rotation'), `${h.node} animated`).toBe(true);
        // node origin from the GLB node chain == stated originM, and lies on the stated hinge edge
        const origin = toRoot(json, rootIdx, idx, [0, 0, 0]);
        expect(len(sub(origin, h.originM as Vec3)), `${h.node} origin vs originM`).toBeLessThan(MM2);
        expect(distToLine(origin, h.edgeM[0] as Vec3, h.edgeM[1] as Vec3), `${h.node} origin to hinge edge`).toBeLessThan(MM2);
        // the edge in node-local axes passes through the origin and lies on the node's own mesh bounds
        expect(distToLine([0, 0, 0], h.edgeLocal[0] as Vec3, h.edgeLocal[1] as Vec3), `${h.node} local edge`).toBeLessThan(MM2);
        const b = ownMeshBounds(json, idx);
        expect(b, `${h.node} mesh`).not.toBeNull();
        for (const e of h.edgeLocal as Vec3[]) {
          for (let i = 0; i < 3; i++) {
            expect(e[i]!, `${h.node} edge inside bounds`).toBeGreaterThanOrEqual(b!.min[i]! - MM2);
            expect(e[i]!, `${h.node} edge inside bounds`).toBeLessThanOrEqual(b!.max[i]! + MM2);
          }
        }
        // ...and on a face of those bounds (a hinge is an edge, not a point inside the part)
        const onFace = [0, 1, 2].some((i) => (h.edgeLocal as Vec3[]).every((e) => Math.abs(e[i]! - b!.min[i]!) < MM2 || Math.abs(e[i]! - b!.max[i]!) < MM2));
        expect(onFace, `${h.node} edge on a bounds face`).toBe(true);
      }
    }
  });

  it('panels and radios carry a deploy clip; the panels wing count grows 1 / 2 / 3', () => {
    const wings = (id: string) => parts.find((p) => p.partId === id)!.pivot.hinges.length;
    expect([wings('panels-small'), wings('panels-medium'), wings('panels-large')]).toEqual([1, 2, 3]);
    for (const id of ['radio-slow', 'radio-standard', 'radio-fast']) expect(parts.find((p) => p.partId === id)!.deployClip).toBe(`deploy_${id}`);
  });

  it('no https:// (or any remote URL) inside any GLB or assembly JSON (A8)', () => {
    const files = [
      ...satelliteModels.map((m) => path.join(pub, 'models', m.file)),
      path.join(pub, 'models/manifests/models.json'),
      path.join(root, 'content/assembly/parts-visual.json'),
      path.join(root, 'content/assembly/sockets.json'),
    ];
    for (const f of files) {
      const text = fs.readFileSync(f).toString('latin1');
      expect(/https?:\/\//i.test(text), f).toBe(false);
    }
    for (const m of satelliteModels) {
      const { json } = readGlb(`models/${m.file}`);
      for (const img of json.images ?? []) expect(img.uri, `${m.file} embeds its images`).toBeUndefined();
      expect(json.extensionsRequired ?? [], m.file).not.toContain('KHR_draco_mesh_compression');
    }
  });

  it('assembly data holds no performance values and stays out of the engine', () => {
    const perf = /"(massKg|powerW|costUsd|units|capacityWh|downlinkMbps|storageMB|deltaVMs|effectiveAreaM2|gsdAt500M|swathAt500Km|dataMBPerDay|offNadirFactor)"/;
    expect(perf.test(JSON.stringify(partsVisual))).toBe(false);
    expect(perf.test(JSON.stringify(sockets))).toBe(false);
    const engineSrc = path.join(root, 'engine/src');
    for (const f of fs.readdirSync(engineSrc)) expect(fs.readFileSync(path.join(engineSrc, f), 'utf8'), f).not.toMatch(/parts-visual|sockets\.json|content\/assembly/);
  });
});

describe('asset budgets (brief §10.3)', () => {
  it('all satellite GLBs together are at most 2.5 MB', () => {
    const total = satelliteModels.reduce((s, m) => s + fs.statSync(path.join(pub, 'models', m.file)).size, 0);
    expect(satelliteModels).toHaveLength(10);
    expect(total).toBeLessThanOrEqual(2.5 * 1024 * 1024);
  });

  it('every part is under 8k triangles and a full 6U build is under 40k', () => {
    for (const p of parts) expect(p.triangles!, p.partId).toBeLessThan(8000);
    const worst = (slot: string) => Math.max(...parts.filter((p) => p.slot === slot).map((p) => p.triangles!));
    const sixU = sockets.formFactors['6U'];
    const full = sixU.triangles + sixU.sockets.reduce((s, sock) => s + worst(sock.slot), 0);
    expect(full).toBeLessThan(40000);
  });

  it('no texture is larger than 1024 x 1024', () => {
    for (const m of satelliteModels) {
      const { json, bin } = readGlb(`models/${m.file}`);
      for (const img of json.images ?? []) {
        const bv = json.bufferViews[img.bufferView!]!;
        const data = bin.subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength);
        expect(img.mimeType, m.file).toBe('image/jpeg');
        // walk JPEG markers to the SOF segment: height and width follow its precision byte
        let i = 2;
        let size: [number, number] | null = null;
        while (i < data.length) {
          const marker = data[i + 1]!;
          const segLen = data.readUInt16BE(i + 2);
          if (marker >= 0xc0 && marker <= 0xc3) {
            size = [data.readUInt16BE(i + 7), data.readUInt16BE(i + 5)];
            break;
          }
          i += 2 + segLen;
        }
        expect(size, m.file).not.toBeNull();
        expect(Math.max(...size!), m.file).toBeLessThanOrEqual(1024);
      }
    }
  });
});

describe('fallback meshes (brief §12.10 error.model)', () => {
  it('every parts-visual fallbackMeshId has a builder, sized to the part bounds', () => {
    for (const p of parts) {
      expect(FALLBACK_MESH_IDS as readonly string[]).toContain(p.fallbackMeshId);
      const g = createFallbackMesh(p.fallbackMeshId, p.boundsM.stowed);
      expect(g).toBeInstanceOf(Group);
      g.updateMatrixWorld(true);
      const box = new Box3().setFromObject(g);
      const s = p.boundsM.stowed.size;
      expect(box.max.x - box.min.x).toBeLessThanOrEqual(s[0]! + 1e-6);
      expect(box.max.y - box.min.y).toBeLessThanOrEqual(s[1]! + 1e-6);
      expect(box.max.z - box.min.z).toBeLessThanOrEqual(s[2]! + 1e-6);
      expect(box.max.y - box.min.y).toBeGreaterThan(0);
    }
  });
});
