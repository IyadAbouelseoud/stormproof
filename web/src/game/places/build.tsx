// Blockout geometry: many simple solids merged into one mesh per shared material, UVs in metres.
// The lanes replace these with models from Blender; nothing outside places/ and sky/ depends on it.
import React, { useEffect } from 'react';
import { BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, Euler, LatheGeometry, Matrix4, Quaternion, SphereGeometry, Vector2, Vector3, type Vector3Tuple } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sharedMaterial } from '../look';

const v = (a: Vector3Tuple): Vector3 => new Vector3(...a);
const place = (g: BufferGeometry, at: Vector3Tuple, rot: Vector3Tuple = [0, 0, 0]): BufferGeometry => g.applyMatrix4(new Matrix4().compose(v(at), new Quaternion().setFromEuler(new Euler(...rot)), new Vector3(1, 1, 1)));
function scaleUv(g: BufferGeometry, f: (u: number, w: number, i: number) => [number, number]): BufferGeometry {
  const uv = g.getAttribute('uv') as BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, ...f(uv.getX(i), uv.getY(i), i));
  return g;
}

export class Builder {
  readonly parts = new Map<string, BufferGeometry[]>();
  private add(mat: string, g: BufferGeometry): this {
    const n = g.index ? g.toNonIndexed() : g;
    this.parts.set(mat, [...(this.parts.get(mat) ?? []), n]);
    return this;
  }
  box(mat: string, [w, h, d]: Vector3Tuple, at: Vector3Tuple, rot?: Vector3Tuple): this {
    const g = new BoxGeometry(w, h, d);
    const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    scaleUv(g, (u, t, i) => { const s = dims[Math.floor(i / 4)]!; return [u * s[0], t * s[1]]; });
    return this.add(mat, place(g, at, rot));
  }
  cyl(mat: string, rTop: number, rBottom: number, h: number, at: Vector3Tuple, rot?: Vector3Tuple, seg = 24, open = false): this {
    const g = scaleUv(new CylinderGeometry(rTop, rBottom, h, seg, 1, open), (u, t) => [u * Math.PI * (rTop + rBottom), t * h]);
    return this.add(mat, place(g, at, rot));
  }
  ball(mat: string, r: number, at: Vector3Tuple, seg = 24): this {
    return this.add(mat, place(scaleUv(new SphereGeometry(r, seg, seg / 2), (u, t) => [u * 6.28 * r, t * 3.14 * r]), at));
  }
  /** A turned shape: [radius, height] pairs. */
  lathe(mat: string, profile: [number, number][], at: Vector3Tuple, seg = 40, from = 0, arc = Math.PI * 2): this {
    const g = new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), seg, from, arc);
    // Never close to zero: a texture squeezed to a line cannot be lit.
    const wide = Math.max(...profile.map(([r]) => r));
    const len = profile.at(-1)![1] - profile[0]![1] || 1;
    return this.add(mat, place(scaleUv(g, (u, t) => [u * wide * arc, t * len]), at));
  }
  /** A square bar from a to b. */
  bar(mat: string, a: Vector3Tuple, b: Vector3Tuple, t: number): this {
    const p = v(a);
    const q = v(b);
    const dir = q.clone().sub(p);
    const len = dir.length();
    const g = scaleUv(new BoxGeometry(t, len, t), (u, w) => [u * t, w * len]);
    g.applyMatrix4(new Matrix4().compose(p.add(q).multiplyScalar(0.5), new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir.normalize()), new Vector3(1, 1, 1)));
    return this.add(mat, g);
  }
  /** A square lattice mast from y0 to y1 with bays of cross bracing. */
  lattice(mat: string, x: number, z: number, y0: number, y1: number, w0: number, w1: number, t: number, bay: number): this {
    const n = Math.max(1, Math.round((y1 - y0) / bay));
    const at = (k: number, c: number): Vector3Tuple => {
      const w = (w0 + (w1 - w0) * (k / n)) / 2;
      return [x + (c === 0 || c === 3 ? -w : w), y0 + ((y1 - y0) * k) / n, z + (c < 2 ? -w : w)];
    };
    for (let c = 0; c < 4; c++) this.bar(mat, at(0, c), at(n, c), t);
    for (let k = 0; k < n; k++) for (let c = 0; c < 4; c++) {
      const d = (c + 1) % 4;
      this.bar(mat, at(k + 1, c), at(k + 1, d), t * 0.6);
      this.bar(mat, k % 2 ? at(k, c) : at(k, d), k % 2 ? at(k + 1, d) : at(k + 1, c), t * 0.5);
    }
    return this;
  }
  /** A wall in the plane of one axis with one opening. a..b along, y0..y1 up, hole likewise. */
  wall(mat: string, axis: 'x' | 'z', at: number, [a, b]: [number, number], [y0, y1]: [number, number], hole: { a: number; b: number; y0: number; y1: number } | null, t = 0.12): this {
    const piece = (p: number, q: number, r: number, s: number): void => {
      if (q - p < 0.01 || s - r < 0.01) return;
      const mid = (p + q) / 2;
      const y = (r + s) / 2;
      this.box(mat, axis === 'x' ? [q - p, s - r, t] : [t, s - r, q - p], axis === 'x' ? [mid, y, at] : [at, y, mid]);
    };
    if (!hole) { piece(a, b, y0, y1); return this; }
    piece(a, hole.a, y0, y1);
    piece(hole.b, b, y0, y1);
    piece(hole.a, hole.b, y0, hole.y0);
    piece(hole.a, hole.b, hole.y1, y1);
    return this;
  }
  done(): Built { return new Map([...this.parts].map(([m, list]) => [m, mergeGeometries(list)!])); }
}
export type Built = Map<string, BufferGeometry>;
/** Built once per page and kept: places come and go with travel. */
export const once = (f: (b: Builder) => void): (() => Built) => {
  let made: Built | null = null;
  return () => { if (!made) { const b = new Builder(); f(b); made = b.done(); } return made; };
};
const NO_SHADOW = new Set(['glass_clear', 'glass_frosted', 'light_panel', 'light_lamp', 'led_green', 'led_amber', 'led_blue', 'vinyl_clear']);
export function Solids({ of, cast = true }: { of: Built; cast?: boolean }): React.JSX.Element {
  return <>{[...of].map(([m, g]) => <mesh key={m} geometry={g} material={sharedMaterial(m)} castShadow={cast && !NO_SHADOW.has(m)} receiveShadow />)}</>;
}
/** Sets a texture's owner free when a component goes. */
export function useDispose(x: { dispose(): void } | null): void {
  useEffect(() => () => x?.dispose(), [x]);
}
