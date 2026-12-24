// The lead from a bay to the part in it: a thin tube whose shape is written anew while the part moves, with a plug on its end.
import { BufferAttribute, BufferGeometry, CubicBezierCurve3, DynamicDrawUsage, Vector3 } from 'three';

const ALONG = 18;
const ROUND = 6;
const RADIUS = 0.0013;
export function leadGeometry(): BufferGeometry {
  const g = new BufferGeometry();
  const n = (ALONG + 1) * ROUND;
  g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3).setUsage(DynamicDrawUsage));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(n * 3), 3).setUsage(DynamicDrawUsage));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(n * 2), 2));
  const index: number[] = [];
  for (let i = 0; i < ALONG; i++) for (let k = 0; k < ROUND; k++) {
    const a = i * ROUND + k; const b = i * ROUND + ((k + 1) % ROUND);
    index.push(a, b, a + ROUND, b, b + ROUND, a + ROUND);
  }
  g.setIndex(index);
  return g;
}
const curve = new CubicBezierCurve3();
const p = new Vector3(); const t = new Vector3(); const u = new Vector3(); const v = new Vector3(); const n = new Vector3();
/** From a, leaving along da, to b, arriving against db. Lengths of da and db set how wide it swings. */
export function bendLead(g: BufferGeometry, a: Vector3, da: Vector3, b: Vector3, db: Vector3): void {
  curve.v0.copy(a); curve.v1.copy(a).add(da); curve.v2.copy(b).add(db); curve.v3.copy(b);
  const pos = g.getAttribute('position') as BufferAttribute; const nor = g.getAttribute('normal') as BufferAttribute;
  u.set(0.31, 0.87, 0.38).normalize();
  for (let i = 0; i <= ALONG; i++) {
    curve.getPoint(i / ALONG, p);
    curve.getTangent(i / ALONG, t);
    v.crossVectors(t, u).normalize();
    u.crossVectors(v, t).normalize(); // carried along, so the tube never twists
    for (let k = 0; k < ROUND; k++) {
      const c = (k / ROUND) * Math.PI * 2;
      n.copy(u).multiplyScalar(Math.cos(c)).addScaledVector(v, Math.sin(c));
      nor.setXYZ(i * ROUND + k, n.x, n.y, n.z);
      pos.setXYZ(i * ROUND + k, p.x + n.x * RADIUS, p.y + n.y * RADIUS, p.z + n.z * RADIUS);
    }
  }
  pos.needsUpdate = nor.needsUpdate = true;
}
