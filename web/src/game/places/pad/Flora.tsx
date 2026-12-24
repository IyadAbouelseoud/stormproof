// Dune grass, sea oats and shrubs. Where each plant stands comes from assets/blender/launch/ground.py; only those
// in view are drawn, near ones as real blades, far ones as a few broad leaves. Chosen again when the camera has moved.
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { DynamicDrawUsage, InstancedMesh, Vector3, type BufferGeometry, type Mesh, type PerspectiveCamera } from 'three';
import type { Quality } from '../../state/settingsStore';
import { loadModel, nodes, useLoaded } from '../../look/models';
import { outdoor } from './outdoor';

const BASE = import.meta.env?.BASE_URL ?? '/';
type Plants = { n: number; p: Float32Array; kind: Uint8Array };
let plants: Promise<Plants> | null = null;
export const loadPlants = (): Promise<Plants> => (plants ??= fetch(`${BASE}models/launch/scatter.bin`).then((r) => { if (!r.ok) throw new Error(`${r.status} scatter.bin`); return r.arrayBuffer(); }).then((b) => {
  const n = b.byteLength >> 3;
  const i16 = new Int16Array(b);
  const u8 = new Uint8Array(b);
  const p = new Float32Array(n * 4); // x, y, z, size
  const kind = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    p[i * 4] = i16[i * 4]! / 40; p[i * 4 + 1] = i16[i * 4 + 2]! / 200; p[i * 4 + 2] = i16[i * 4 + 1]! / 40; p[i * 4 + 3] = u8[i * 8 + 7]! / 100;
    kind[i] = u8[i * 8 + 6]!;
  }
  return { n, p, kind };
}).catch((e: unknown) => { plants = null; throw e; }));

/** Which model a plant is drawn with, by kind and by how large it is on screen, and how many of each may be drawn. */
const MODELS = ['tuft', 'oats', 'shrub', 'tuft_low', 'oats_low', 'shrub_low', 'tuft_far'] as const;
const CAP: Record<Quality, number[]> = {
  high: [1300, 300, 220, 5200, 700, 500, 14000],
  medium: [260, 60, 60, 1500, 200, 160, 5000],
  low: [0, 0, 0, 500, 80, 80, 2600],
};
/** Distances at a 40 degree lens where the models change, and where plants end. */
const NEAR: Record<Quality, [number, number, number]> = { high: [34, 95, 420], medium: [17, 50, 260], low: [0, 34, 170] };

export function Flora({ quality }: { quality: Quality }): React.JSX.Element | null {
  const model = useLoaded(() => loadModel('models/launch/flora.glb'), 'flora');
  const where = useLoaded(loadPlants, 'scatter');
  const last = useRef({ at: new Vector3(1e9), dir: new Vector3(), fov: 0 });
  const sets = useMemo(() => {
    if (!model) return null;
    const by = nodes(model);
    return MODELS.map((name, i) => {
      let geo: BufferGeometry | null = null;
      by.get(name)?.traverse((o) => { if ((o as Mesh).isMesh) geo = (o as Mesh).geometry; });
      const m = new InstancedMesh(geo!, outdoor('grass', 'grass'), Math.max(1, CAP[quality][i]!));
      m.instanceMatrix.setUsage(DynamicDrawUsage);
      m.count = 0;
      m.frustumCulled = false;
      m.name = `flora_${name}`;
      return m;
    });
  }, [model, quality]);
  useEffect(() => { last.current.fov = 0; return () => { for (const m of sets ?? []) m.dispose(); }; }, [sets]);
  const dir = useMemo(() => new Vector3(), []);
  useFrame(({ camera, size }) => {
    if (!sets || !where) return;
    const cam = camera as PerspectiveCamera;
    cam.getWorldDirection(dir);
    const l = last.current;
    if (l.at.distanceToSquared(cam.position) < 9 && l.dir.dot(dir) > 0.9945 && Math.abs(l.fov - cam.fov) < 1.5) return;
    l.at.copy(cam.position);
    l.dir.copy(dir);
    l.fov = cam.fov;
    const cap = CAP[quality];
    const [a, b, end] = NEAR[quality];
    const tan = Math.tan((cam.fov * Math.PI) / 360);
    const zoom = tan / 0.364; // a long lens brings plants closer
    // half the picture's diagonal and a margin for turning the head
    const cone = Math.cos(Math.min(1.5, Math.atan(tan * Math.hypot(1, size.width / size.height)) + 0.22));
    const { x: cx, y: cy, z: cz } = cam.position;
    const count = [0, 0, 0, 0, 0, 0, 0];
    const { n, p, kind } = where;
    for (let i = 0; i < n; i++) {
      const x = p[i * 4]!, y = p[i * 4 + 1]!, z = p[i * 4 + 2]!, s = p[i * 4 + 3]!;
      const dx = x - cx, dy = y - cy, dz = z - cz;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const e = d * zoom;
      if (e > end || (d > 4 && dx * dir.x + dy * dir.y + dz * dir.z < cone * d) || d < 1.1) continue;
      const k = kind[i]!;
      // the edge between two models is ragged, so that no ring shows
      const r = 0.82 + 0.36 * ((i * 0.6180339) % 1);
      const at = k === 2 ? (e < a * 1.4 * r ? 2 : 5) : e < a * r ? k : e < b * r ? 3 + k : 6;
      if (at === 6 && e > end * r * 0.85) continue;
      const slot = count[at]!;
      if (slot >= cap[at]!) continue;
      count[at] = slot + 1;
      const m = sets[at]!.instanceMatrix.array as Float32Array;
      const o = slot * 16;
      const turn = i * 2.39996;
      const grow = s * (at === 6 ? 1.5 : 1);
      const c = Math.cos(turn) * grow, q = Math.sin(turn) * grow;
      m[o] = c; m[o + 1] = 0; m[o + 2] = -q; m[o + 3] = 0;
      m[o + 4] = 0; m[o + 5] = s * (0.85 + 0.3 * ((i * 0.41421) % 1)); m[o + 6] = 0; m[o + 7] = 0;
      m[o + 8] = q; m[o + 9] = 0; m[o + 10] = c; m[o + 11] = 0;
      m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1;
    }
    sets.forEach((m, i) => { m.count = count[i]!; m.visible = count[i]! > 0; m.instanceMatrix.needsUpdate = true; });
  });
  return sets ? <group name="flora">{sets.map((m) => <primitive key={m.name} object={m} dispose={null} />)}</group> : null;
}
