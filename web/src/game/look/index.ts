// The look: shared materials, light, reflections and post-processing. Stub by the lead; the look agent owns this folder.
import { Color, Mesh, MeshStandardMaterial, type Material, type Object3D } from 'three';
import library from '../../../../assets/materials/library.json';
import type { LightMood } from '../core/contracts';

type Entry = { color: string; metal?: number; rough?: number };
const LIB = library.materials as Record<string, Entry>;
const made = new Map<string, Material>();

/** The one shared material of that name. Never dispose it, never edit it: clone first. */
export function sharedMaterial(name: string): Material {
  let m = made.get(name);
  if (!m) {
    const d = LIB[name] ?? { color: '#8A8F98' };
    m = new MeshStandardMaterial({ name, color: new Color(d.color), metalness: d.metal ?? 0, roughness: d.rough ?? 0.5 });
    made.set(name, m);
  }
  return m;
}

/** Swaps every material in a loaded model for the shared one of the same name. */
export function applySharedMaterials(root: Object3D): void {
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    const one = (x: Material): Material => (x.name in LIB ? sharedMaterial(x.name) : x);
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(one) : one(mesh.material);
  });
}

/** Mounted once inside the canvas by core. Owns lights, environment, exposure, tone mapping and post. */
export function LookRig(_: { mood: LightMood }): null {
  return null;
}
