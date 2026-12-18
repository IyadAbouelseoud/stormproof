// Basic stand-in models (rebuild Phase 2A): shown when a part's GLB fails to load, with the §12.10
// `error.model` line. One simple shape per subsystem family, built from boxes and cylinders, sized to
// the part's stowed bounds from content/assembly/parts-visual.json so the layout does not jump.
// Local frame matches the real variants: origin on the mount point, +Y = outward face normal.
import { BoxGeometry, ConeGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, type BufferGeometry } from 'three';

export const FALLBACK_MESH_IDS = [
  'fallback-camera',
  'fallback-panels',
  'fallback-battery',
  'fallback-radio',
  'fallback-computer',
  'fallback-pointing',
  'fallback-fuel',
] as const;
export type FallbackMeshId = (typeof FALLBACK_MESH_IDS)[number];
export const isFallbackMeshId = (id: string): id is FallbackMeshId => (FALLBACK_MESH_IDS as readonly string[]).includes(id);

export interface BoundsM {
  min: readonly number[];
  max: readonly number[];
}

/** Pieces in a unit box ([-0.5, 0.5] on every axis); the group is scaled to the part's bounds. */
type Piece = { geo: () => BufferGeometry; pos: [number, number, number] };
const box = (w: number, h: number, d: number, pos: [number, number, number]): Piece => ({ geo: () => new BoxGeometry(w, h, d), pos });
const cyl = (r: number, h: number, pos: [number, number, number]): Piece => ({ geo: () => new CylinderGeometry(r, r, h, 16), pos });

const SHAPES: Record<FallbackMeshId, Piece[]> = {
  'fallback-camera': [box(1, 0.6, 1, [0, -0.2, 0]), cyl(0.3, 0.4, [0, 0.3, 0])],
  'fallback-panels': [box(1, 1, 1, [0, 0, 0])],
  'fallback-battery': [box(1, 1, 1, [0, 0, 0])],
  'fallback-radio': [box(1, 0.4, 1, [0, -0.3, 0]), cyl(0.06, 0.6, [-0.4, 0.2, 0])],
  'fallback-computer': [0, 1, 2].map((k) => box(1, 0.12, 1, [0, -0.44 + k * 0.44, 0])),
  'fallback-pointing': [box(0.7, 0.4, 0.7, [0, 0.3, 0]), cyl(0.4, 0.6, [0, -0.2, 0])],
  'fallback-fuel': [cyl(0.5, 0.8, [0, -0.1, 0]), { geo: () => new ConeGeometry(0.25, 0.2, 16), pos: [0, 0.4, 0] }],
};

/**
 * Builds the stand-in for a family. With `bounds` the shape fills the part's stowed bounds; without, a
 * 5 cm box. The caller owns the result (dispose with disposeObject3D).
 */
export function createFallbackMesh(id: string, bounds?: BoundsM): Group {
  const key: FallbackMeshId = isFallbackMeshId(id) ? id : 'fallback-battery';
  const group = new Group();
  group.name = key;
  group.userData.fallback = true;
  const material = new MeshStandardMaterial({ color: 0x6b7280, metalness: 0.3, roughness: 0.6 });
  const inner = new Group();
  for (const p of SHAPES[key]) {
    const mesh = new Mesh(p.geo(), material);
    mesh.position.set(...p.pos);
    inner.add(mesh);
  }
  const min = bounds?.min ?? [-0.025, -0.025, -0.025];
  const max = bounds?.max ?? [0.025, 0.025, 0.025];
  const size = [0, 1, 2].map((i) => Math.max((max[i] ?? 0) - (min[i] ?? 0), 0.002));
  inner.scale.set(size[0]!, size[1]!, size[2]!);
  inner.position.set(...([0, 1, 2].map((i) => ((max[i] ?? 0) + (min[i] ?? 0)) / 2) as [number, number, number]));
  group.add(inner);
  return group;
}
