// Loads the built models. The meshopt decoder is bundled with three, so nothing is fetched from outside.
import { useEffect, useState } from 'react';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { BufferAttribute, BufferGeometry, Mesh, type Group, type Material, type Matrix4, type Object3D } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const BASE = import.meta.env?.BASE_URL ?? '/';
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const cache = new Map<string, Promise<Group>>();
const ready = new Map<string, Group>();

/** `path` is under public/, e.g. models/hall/bench.glb. A failed load may be tried again. */
export function loadModel(path: string): Promise<Group> {
  let p = cache.get(path);
  if (!p) {
    p = loader.loadAsync(BASE + path).then((g) => { ready.set(path, g.scene); return g.scene; });
    cache.set(path, p);
    p.catch((e: unknown) => { cache.delete(path); console.warn(`[look] model missing: ${path}`, e instanceof Error ? e.message : e); });
  }
  return p;
}
const json = new Map<string, Promise<unknown>>();
export function loadJson<T>(path: string): Promise<T> {
  let p = json.get(path);
  if (!p) {
    p = fetch(BASE + path).then((r) => { if (!r.ok) throw new Error(`${r.status} ${path}`); return r.json() as Promise<unknown>; });
    json.set(path, p);
    p.catch(() => json.delete(path));
  }
  return p as Promise<T>;
}

/** Value of a promise once it is there; null while it loads or if it failed. */
export function useLoaded<T>(make: () => Promise<T>, key: string): T | null {
  const [v, set] = useState<{ key: string; value: T } | null>(null);
  useEffect(() => {
    let on = true;
    make().then((value) => { if (on) set({ key, value }); }, () => undefined);
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return v && v.key === key ? v.value : null;
}

/** Nodes by name, for models whose moving parts are named. */
export function nodes(root: Object3D): Map<string, Object3D> {
  const m = new Map<string, Object3D>();
  root.traverse((o) => { if (o.name && !m.has(o.name)) m.set(o.name, o); });
  return m;
}
export function shadows(root: Object3D, cast: boolean | ((m: Mesh) => boolean), receive = true): void {
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    m.castShadow = typeof cast === 'function' ? cast(m) : cast;
    m.receiveShadow = receive;
  });
}

/** Plain float copy of a geometry in another space, with only the attributes our materials read. */
export function plain(g: BufferGeometry, m: Matrix4, color: boolean): BufferGeometry {
  const out = new BufferGeometry();
  const n = g.getAttribute('position').count;
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ...(color ? [['color', 3]] : [])] as [string, number][]) {
    const from = g.getAttribute(name);
    const to = new Float32Array(n * size);
    if (from) for (let i = 0; i < n; i++) for (let c = 0; c < size; c++) to[i * size + c] = from.getComponent(i, c);
    else if (name === 'color') to.fill(1);
    out.setAttribute(name, new BufferAttribute(to, size));
  }
  const idx = g.index;
  const ix = new Uint32Array(idx ? idx.count : n);
  for (let i = 0; i < ix.length; i++) ix[i] = idx ? idx.getX(i) : i;
  out.setIndex(new BufferAttribute(ix, 1));
  out.applyMatrix4(m);
  return out;
}
/**
 * One draw per material for everything that moves together. `moves` names the nodes that turn, slide or hide on
 * their own: each keeps its own meshes. Nodes stay where they are; only the meshes are gathered. Returns the new
 * geometries, which the caller disposes.
 */
export function gather(root: Object3D, moves: (o: Object3D) => boolean): BufferGeometry[] {
  root.updateMatrixWorld(true);
  const groups = new Map<string, { home: Object3D; meshes: Mesh[] }>();
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh || mesh.children.length || Array.isArray(mesh.material) || moves(mesh)) return;
    let home: Object3D = mesh.parent!;
    while (home !== root && !moves(home)) home = home.parent!;
    const key = `${home.uuid}|${mesh.material.uuid}|${mesh.castShadow}|${mesh.geometry.hasAttribute('color')}`;
    const g = groups.get(key);
    if (g) g.meshes.push(mesh); else groups.set(key, { home, meshes: [mesh] });
  });
  const made: BufferGeometry[] = [];
  for (const { home, meshes } of groups.values()) {
    if (meshes.length < 2) continue;
    const first = meshes[0]!;
    const inv = home.matrixWorld.clone().invert();
    const parts = meshes.map((m) => plain(m.geometry, inv.clone().multiply(m.matrixWorld), m.geometry.hasAttribute('color')));
    const geo = mergeGeometries(parts);
    for (const x of parts) x.dispose();
    if (!geo) continue;
    made.push(geo);
    const one = new Mesh(geo, first.material);
    one.name = `gathered_${(first.material as Material).name}`;
    one.castShadow = first.castShadow;
    one.receiveShadow = first.receiveShadow;
    for (const m of meshes) m.removeFromParent();
    home.add(one);
  }
  return made;
}
