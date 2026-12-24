// The parts tray: a foam insert cut for the parts of one slot. Where each part lies is worked out from its own measurements.
import React, { useEffect, useMemo } from 'react';
import { BufferAttribute, BufferGeometry, Vector3 } from 'three';
import type { Part } from '../../../engineAdapter';
import { sharedMaterial } from '../../look';
import type { SatManifest } from '../../satellite/manifest';

/** Middle of the tray on the bench mat, and its outside measurements. It stands over the small camera tray of the hall's model. */
export const TRAY_AT = new Vector3(-1.535, 0.9036, 0.205);
const W = 0.42;
const D = 0.37;
const H = 0.0725;
const GAP = 0.016;
const SLACK = 0.012;

export interface Cell {
  id: string;
  /** Cut-out in the foam, about the tray's middle: centre, size, depth. */
  x: number; z: number; w: number; d: number; depth: number;
  /** Where the part's own origin lies, about the tray's middle. */
  at: Vector3;
  /** Height the part must rise before it is clear of the foam. */
  clear: number;
}
/** Lays the options out in rows, smallest first, each standing on the floor of its own cut-out. */
export function layCells(man: SatManifest, options: readonly Part[]): Cell[] {
  const all = options.filter((p) => man.parts[p.id]).map((p) => {
    const b = man.parts[p.id]!.bounds;
    if (p.slot === 'panels') return { id: p.id, w: 0.104, d: 0.326, depth: 0.026, cx: 0, cz: 0, below: 0.001 };
    const [w, d] = [b.max[0] - b.min[0] + SLACK, b.max[2] - b.min[2] + SLACK];
    const tall = b.max[1] - b.min[1];
    return { id: p.id, w, d, depth: Math.min(0.05, tall * 0.55), cx: (b.max[0] + b.min[0]) / 2, cz: (b.max[2] + b.min[2]) / 2, below: -b.min[1] };
  });
  const rows: (typeof all)[] = [[]];
  let wide = 0;
  for (const c of all) {
    if (wide + c.w > W - 0.03 && rows.at(-1)!.length) { rows.push([]); wide = 0; }
    rows.at(-1)!.push(c);
    wide += c.w + GAP;
  }
  const depths = rows.map((r) => Math.max(...r.map((c) => c.d)));
  let z = -(depths.reduce((a, b) => a + b, 0) + GAP * (rows.length - 1)) / 2;
  return rows.flatMap((r, i) => {
    let x = -(r.reduce((a, c) => a + c.w, 0) + GAP * (r.length - 1)) / 2;
    const mid = z + depths[i]! / 2;
    z += depths[i]! + GAP;
    return r.map((c) => {
      const cx = x + c.w / 2;
      x += c.w + GAP;
      return { id: c.id, x: cx, z: mid, w: c.w, d: c.d, depth: c.depth, at: new Vector3(cx - c.cx, H - c.depth + c.below, mid - c.cz), clear: c.depth + 0.022 };
    });
  });
}

function foam(cells: readonly Cell[]): BufferGeometry {
  const pos: number[] = []; const nor: number[] = []; const uv: number[] = [];
  const quad = (o: number[], a: number[], b: number[]): void => {
    const n = [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
    const l = Math.hypot(...n);
    const la = Math.hypot(...a); const lb = Math.hypot(...b);
    for (const [s, t] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] as const) {
      pos.push(o[0]! + a[0]! * s + b[0]! * t, o[1]! + a[1]! * s + b[1]! * t, o[2]! + a[2]! * s + b[2]! * t);
      nor.push(n[0]! / l, n[1]! / l, n[2]! / l);
      uv.push(o[0]! + la * s, o[2]! + lb * t);
    }
  };
  const w = W - 0.012; const d = D - 0.012;
  const cuts = (half: number, c: (q: Cell) => [number, number]): number[] => [...new Set([-half, half, ...cells.flatMap((q) => { const [m, s] = c(q); return [m - s / 2, m + s / 2]; })])].sort((a, b) => a - b);
  const xs = cuts(w / 2, (q) => [q.x, q.w]); const zs = cuts(d / 2, (q) => [q.z, q.d]);
  for (let i = 1; i < xs.length; i++) for (let j = 1; j < zs.length; j++) {
    const [x0, x1, z0, z1] = [xs[i - 1]!, xs[i]!, zs[j - 1]!, zs[j]!];
    const cx = (x0 + x1) / 2; const cz = (z0 + z1) / 2;
    if (!cells.some((q) => Math.abs(cx - q.x) < q.w / 2 && Math.abs(cz - q.z) < q.d / 2)) quad([x0, H, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1]);
  }
  for (const q of cells) {
    const [x0, x1, z0, z1, y] = [q.x - q.w / 2, q.x + q.w / 2, q.z - q.d / 2, q.z + q.d / 2, H - q.depth];
    quad([x0, y, z1], [q.w, 0, 0], [0, 0, -q.d]);
    quad([x0, y, z0], [q.w, 0, 0], [0, q.depth, 0]);
    quad([x1, y, z1], [-q.w, 0, 0], [0, q.depth, 0]);
    quad([x0, y, z1], [0, 0, -q.d], [0, q.depth, 0]);
    quad([x1, y, z0], [0, 0, q.d], [0, q.depth, 0]);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  return g;
}

/** The case stays on the bench; only its foam changes. */
export function TrayCase(): React.JSX.Element {
  const wall = sharedMaterial('plastic_white');
  const h = H - 0.003;
  return (
    <group position={TRAY_AT}>
      <mesh material={wall} position={[0, 0.0012, 0]} receiveShadow><boxGeometry args={[W, 0.0024, D]} /></mesh>
      {[-1, 1].map((s) => <mesh key={s} material={wall} position={[s * (W / 2 - 0.003), h / 2, 0]} castShadow receiveShadow><boxGeometry args={[0.006, h, D]} /></mesh>)}
      {[-1, 1].map((s) => <mesh key={s} material={wall} position={[0, h / 2, s * (D / 2 - 0.003)]} castShadow receiveShadow><boxGeometry args={[W - 0.012, h, 0.006]} /></mesh>)}
      {[-1, 1].map((s) => <mesh key={s} material={wall} position={[s * (W / 2 + 0.008), h - 0.004, 0]} castShadow receiveShadow><boxGeometry args={[0.02, 0.006, 0.13]} /></mesh>)}
    </group>
  );
}

/** One slot's foam with its parts' cut-outs. */
export function Tray({ cells }: { cells: readonly Cell[] }): React.JSX.Element {
  const geo = useMemo(() => foam(cells), [cells]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} material={sharedMaterial('foam_black')} receiveShadow />
  );
}
