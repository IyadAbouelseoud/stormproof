// GPU resource cleanup (rebuild Phase 1). three.js does not free GPU memory when JS references go
// away: geometries, materials and textures must be disposed explicitly (three.js manual, "Cleanup").
import type { Material, Object3D, Texture, BufferGeometry } from 'three';

export interface DisposeCounts {
  geometries: number;
  materials: number;
  textures: number;
}

const isTexture = (v: unknown): v is Texture => Boolean(v && (v as Texture).isTexture);

/** Textures a material holds: map slots and shader uniforms. */
export function materialTextures(m: Material): Texture[] {
  const out: Texture[] = [];
  for (const v of Object.values(m as unknown as Record<string, unknown>)) {
    if (isTexture(v)) out.push(v);
  }
  const uniforms = (m as unknown as { uniforms?: Record<string, { value?: unknown }> }).uniforms;
  if (uniforms) {
    for (const u of Object.values(uniforms)) {
      if (isTexture(u?.value)) out.push(u.value);
      else if (Array.isArray(u?.value)) for (const x of u.value) if (isTexture(x)) out.push(x);
    }
  }
  return out;
}

/**
 * Disposes every geometry, material and texture under `root` once each (shared resources are
 * counted once). Returns how many of each were disposed. The object graph itself is left intact.
 */
export function disposeObject3D(root: Object3D): DisposeCounts {
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<Material>();
  const textures = new Set<Texture>();
  root.traverse((o) => {
    const mesh = o as Object3D & { geometry?: BufferGeometry; material?: Material | Material[] };
    if (mesh.geometry?.isBufferGeometry) geometries.add(mesh.geometry);
    const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const m of mats) {
      if (!m?.isMaterial) continue;
      materials.add(m);
      for (const tex of materialTextures(m)) textures.add(tex);
    }
  });
  geometries.forEach((g) => g.dispose());
  textures.forEach((t) => t.dispose());
  materials.forEach((m) => m.dispose());
  return { geometries: geometries.size, materials: materials.size, textures: textures.size };
}
