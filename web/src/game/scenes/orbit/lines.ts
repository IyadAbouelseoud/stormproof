// Lines with a width that stays the same on screen, bright enough to read against the day side of the Earth.
import { AdditiveBlending, Color } from 'three';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';

export interface LineLook { color: string; width: number; opacity?: number; gain?: number; dash?: [number, number]; depth?: boolean; /** Brightness at each point, 0 to 1: the line is light and can fade out. */ fade?: readonly number[] }
export class PathLine extends Line2 {
  declare geometry: LineGeometry;
  declare material: LineMaterial;
  constructor(points: ArrayLike<number>, look: LineLook) {
    const g = new LineGeometry();
    g.setPositions(points as Float32Array);
    const c = new Color(look.color).multiplyScalar(look.gain ?? 1);
    const m = new LineMaterial({ color: c, linewidth: look.width, transparent: true, opacity: look.opacity ?? 1, depthWrite: false, depthTest: look.depth ?? true, ...(look.dash ? { dashed: true, dashSize: look.dash[0], gapSize: look.dash[1] } : {}) });
    super(g, m);
    if (look.fade) {
      g.setColors(look.fade.flatMap((k) => [k, k, k]));
      m.vertexColors = true;
      m.blending = AdditiveBlending;
    }
    if (look.dash) this.computeLineDistances();
    this.frustumCulled = false;
    this.renderOrder = 3;
  }
  put(points: ArrayLike<number>): void {
    const at = this.geometry.getAttribute('instanceStart') as unknown as { data: { array: Float32Array; needsUpdate: boolean } };
    // Same number of points: write in place, two ends to a piece.
    const a = at.data.array;
    for (let i = 0, n = points.length / 3 - 1; i < n; i++) for (let k = 0; k < 6; k++) a[i * 6 + k] = points[i * 3 + k]!;
    at.data.needsUpdate = true;
    if (this.material.dashed) this.computeLineDistances();
  }
  drop(): void { this.geometry.dispose(); this.material.dispose(); }
}
/** Colour along a line can fade by its vertex colours; one ring is a unit circle turned into the orbit's plane. */
export function ringPoints(n = 360, from = 0, to = Math.PI * 2): Float32Array {
  const f = new Float32Array((n + 1) * 3);
  for (let i = 0; i <= n; i++) { const a = from + ((to - from) * i) / n; f[i * 3] = 0; f[i * 3 + 1] = Math.cos(a); f[i * 3 + 2] = -Math.sin(a); }
  return f;
}
