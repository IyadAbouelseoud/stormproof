// Minimal rigid-transform maths for the assembly validator (pure, no three.js, so the validator
// runs in the main chunk and in node tests). Conventions match content/assembly/sockets.json:
// metres, glTF axes, quaternions as [x, y, z, w]; a part's local +y is its socket's outward normal.
import type { Box, Quat, SocketSpec, Vec3 } from './catalog';

export function quatMul(a: Quat, b: Quat): Quat {
  const [ax, ay, az, aw] = a;
  const [bx, by, bz, bw] = b;
  return [aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx, aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz];
}

export function quatAxisAngle(axis: Vec3, rad: number): Quat {
  const s = Math.sin(rad / 2);
  return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(rad / 2)];
}

export function rotate(q: Quat, v: Vec3): Vec3 {
  const [x, y, z, w] = q;
  // t = 2 * cross(q.xyz, v); v' = v + w * t + cross(q.xyz, t)
  const tx = 2 * (y * v[2] - z * v[1]);
  const ty = 2 * (z * v[0] - x * v[2]);
  const tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + (y * tz - z * ty), v[1] + w * ty + (z * tx - x * tz), v[2] + w * tz + (x * ty - y * tx)];
}

/**
 * Local orientation of a mounted part: flip (180 deg about the part's local x, turning it over),
 * then a turn of `deg` about the socket normal (+y). Visual placement only: never an engine input.
 */
export function orientQuat(deg: number, flip: boolean): Quat {
  const yaw = quatAxisAngle([0, 1, 0], (deg * Math.PI) / 180);
  return flip ? quatMul(yaw, quatAxisAngle([1, 0, 0], Math.PI)) : yaw;
}

/** World (frame-space) AABB of a local box placed on a socket with an orientation. */
export function placeBox(local: Box, socket: SocketSpec, deg: number, flip: boolean): Box {
  const q = quatMul(socket.transform.quaternion as Quat, orientQuat(deg, flip));
  const p = socket.transform.position as Vec3;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < 8; i++) {
    const c: Vec3 = [i & 1 ? local.max[0]! : local.min[0]!, i & 2 ? local.max[1]! : local.min[1]!, i & 4 ? local.max[2]! : local.min[2]!];
    const w = rotate(q, c);
    for (let k = 0; k < 3; k++) {
      const v = w[k]! + p[k]!;
      if (v < min[k]!) min[k] = v;
      if (v > max[k]!) max[k] = v;
    }
  }
  return { min, max };
}

/** True when two boxes overlap by more than `eps` metres on every axis (touching is allowed). */
export function overlaps(a: Box, b: Box, eps = 0.001): boolean {
  for (let k = 0; k < 3; k++) if (Math.min(a.max[k]!, b.max[k]!) - Math.max(a.min[k]!, b.min[k]!) <= eps) return false;
  return true;
}
