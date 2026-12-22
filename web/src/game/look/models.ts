// Loads the built models. The meshopt decoder is bundled with three, so nothing is fetched from outside.
import { useEffect, useState } from 'react';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { Mesh, type Group, type Object3D } from 'three';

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
