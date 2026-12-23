// The Earth's air, computed once: how much sunlight reaches each height, and the soft light of air lit by air.
// Constants are the usual ones for clear air at sea level (Rayleigh, Mie and ozone, per kilometre; Bruneton 2017,
// Hillaire 2020). The colours of the limb and of the line between day and night come out of them; nothing is painted.
import { ClampToEdgeWrapping, DataTexture, DataUtils, HalfFloatType, LinearFilter, RGBAFormat } from 'three';

const R = 6371;
export const AIR_TOP = 100; // km
export const RAY = [5.802e-3, 13.558e-3, 33.1e-3] as const;
export const MIE = 3.0e-3;
export const MIE_EXT = 3.4e-3;
export const OZONE = [0.65e-3, 1.881e-3, 0.085e-3] as const;
type V3 = [number, number, number];

const rho = (h: number): V3 => [Math.exp(-h / 8), Math.exp(-h / 1.2), Math.max(0, 1 - Math.abs(h - 25) / 15)];
const extinction = (h: number): V3 => {
  const [a, b, c] = rho(h);
  return [0, 1, 2].map((k) => RAY[k]! * a + MIE_EXT * b + OZONE[k]! * c) as V3;
};
/** The lowest the Sun can stand and still be seen from a height: cosine of its angle from straight up. */
export const horizon = (h: number): number => -Math.sqrt(h * (2 * R + h)) / (R + h);
const rise = (h: number, mu: number, t: number): number => Math.sqrt((R + h) ** 2 + 2 * (R + h) * mu * t + t * t) - R;
const toTop = (h: number, mu: number): number => { const r = R + h; return -r * mu + Math.sqrt(Math.max(0, r * r * (mu * mu - 1) + (R + AIR_TOP) ** 2)); };

/** Share of the Sun's red, green and blue that gets to height h (km) with the Sun at cosine mu. 0 in the Earth's shadow. */
export function sunThrough(h: number, mu: number): V3 {
  if (h >= AIR_TOP) {
    // From above the air: follow the ray in. It is dimmed only where it passes through the rim.
    const r = R + h;
    const low = r * Math.sqrt(Math.max(0, 1 - mu * mu)) - R;
    if (mu >= 0 || low > AIR_TOP) return [1, 1, 1];
    if (low < 0) return [0, 0, 0];
    const half = sunThrough(low, 0);
    return half.map((x) => x * x) as V3;
  }
  if (mu < horizon(h) - 1e-6) return [0, 0, 0];
  const n = 48;
  const len = toTop(h, mu);
  const tau: V3 = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) / n;
    const e = extinction(Math.max(0, rise(h, mu, len * x * x)));
    const ds = (len * 2 * x) / n;
    for (let k = 0; k < 3; k++) tau[k]! += e[k]! * ds;
  }
  return tau.map((x) => Math.exp(-x)) as V3;
}

export const SUN_LUT = [128, 48] as const;
export const SOFT_LUT = [48, 16] as const;
const SOFT_LOW = -0.35;
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

let made: { sun: DataTexture; soft: DataTexture } | null = null;
function table(w: number, h: number, f: Float32Array): DataTexture {
  const half = new Uint16Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    for (let k = 0; k < 3; k++) half[i * 4 + k] = DataUtils.toHalfFloat(f[i * 3 + k]!);
    half[i * 4 + 3] = DataUtils.toHalfFloat(1);
  }
  const t = new DataTexture(half, w, h, RGBAFormat, HalfFloatType);
  t.minFilter = t.magFilter = LinearFilter;
  t.wrapS = t.wrapT = ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
}
/** Kept for the session: about 80 KB. */
export function airTables(): { sun: DataTexture; soft: DataTexture } {
  if (made) return made;
  const [W, H] = SUN_LUT;
  const sun = new Float32Array(W * H * 3);
  for (let j = 0; j < H; j++) {
    const h = (j / (H - 1)) ** 2 * AIR_TOP * 0.9999;
    const m0 = horizon(h);
    for (let i = 0; i < W; i++) sun.set(sunThrough(h, m0 + (i / (W - 1)) ** 2 * (1 - m0)), (j * W + i) * 3);
  }
  const at = (h: number, mu: number, out: V3): V3 => {
    const m0 = horizon(h);
    if (mu <= m0) { out[0] = out[1] = out[2] = 0; return out; }
    const x = Math.sqrt((mu - m0) / (1 - m0)) * (W - 1);
    const y = Math.sqrt(Math.min(1, h / AIR_TOP)) * (H - 1);
    const i = Math.min(W - 2, Math.floor(x));
    const j = Math.min(H - 2, Math.floor(y));
    for (let k = 0; k < 3; k++) {
      const v = (a: number, b: number): number => sun[(b * W + a) * 3 + k]!;
      out[k] = lerp(lerp(v(i, j), v(i + 1, j), x - i), lerp(v(i, j + 1), v(i + 1, j + 1), x - i), y - j);
    }
    return out;
  };
  // Light that has been scattered more than once, the same from all sides (Hillaire 2020): the second bounce, then
  // the series of all the later ones.
  const [SW, SH] = SOFT_LUT;
  const soft = new Float32Array(SW * SH * 3);
  const s: V3 = [0, 0, 0];
  for (let j = 0; j < SH; j++) {
    const h = (j / (SH - 1)) ** 2 * AIR_TOP * 0.999 + 0.02;
    for (let i = 0; i < SW; i++) {
      const mu = lerp(SOFT_LOW, 1, i / (SW - 1));
      const sx = Math.sqrt(1 - mu * mu);
      const L: V3 = [0, 0, 0];
      const F: V3 = [0, 0, 0];
      const A = 6;
      const B = 8;
      for (let a = 0; a < A; a++) for (let b = 0; b < B; b++) {
        const c = 1 - (2 * (a + 0.5)) / A;
        const q = Math.sqrt(1 - c * c);
        const phi = ((b + 0.5) / B) * Math.PI; // the other half is its mirror
        const r = R + h;
        const under = r * r * (c * c - 1) + R * R;
        const ground = c < 0 && under > 0;
        const len = ground ? -r * c - Math.sqrt(under) : toTop(h, c);
        const cosSun = q * Math.cos(phi) * sx + c * mu;
        const T: V3 = [1, 1, 1];
        const n = 14;
        for (let k = 0; k < n; k++) {
          const t = ((k + 0.5) / n) ** 2 * len;
          const ds = (2 * ((k + 0.5) / n) * len) / n;
          const hh = Math.max(0, rise(h, c, t));
          const m = Math.max(-1, Math.min(1, (r * mu + t * cosSun) / (R + hh)));
          at(hh, m, s);
          const [d0, d1] = rho(hh);
          const e = extinction(hh);
          for (let z = 0; z < 3; z++) {
            const sc = RAY[z]! * d0 + MIE * d1;
            const step = Math.exp(-e[z]! * ds);
            const part = (T[z]! * (1 - step) * sc) / Math.max(1e-9, e[z]!);
            L[z]! += (part * s[z]!) / (4 * Math.PI);
            F[z]! += part;
            T[z]! *= step;
          }
        }
        if (ground) {
          const m = (r * mu + len * cosSun) / R;
          at(0, m, s);
          for (let z = 0; z < 3; z++) L[z]! += (T[z]! * s[z]! * Math.max(0, m) * 0.25) / Math.PI;
        }
      }
      for (let z = 0; z < 3; z++) soft[(j * SW + i) * 3 + z] = L[z]! / (A * B) / (1 - Math.min(0.95, F[z]! / (A * B)));
    }
  }
  made = { sun: table(W, H, sun), soft: table(SW, SH, soft) };
  return made;
}

const v3 = (a: readonly number[]): string => `vec3(${a.map((x) => x.toExponential(5)).join(', ')})`;
/** GLSL. Lengths along a ray in Earth radii, heights in km. Needs uSunAir, uSoft, uSun, uEye, uEye2 (|eye|^2 - 1). */
export const AIR_GLSL = /* glsl */ `
#define RE 6371.0
#define PI 3.14159265
uniform sampler2D uSunAir, uSoft;
uniform vec3 uSun, uEye;
uniform float uEye2;
float airHeight(float b, float t) { float x = uEye2 + 2.0 * b * t + t * t; return max(0.0, x / (1.0 + sqrt(1.0 + x))) * RE; }
/** Where the ray meets a shell at height h km: nearer and farther. x > y: it misses. */
vec2 shell(float b, float h) { float k = h / RE; float d = b * b - uEye2 + k * (2.0 + k); return d < 0.0 ? vec2(1e9, -1e9) : vec2(-b - sqrt(d), -b + sqrt(d)); }
vec3 sunAir(float h, float mu) {
  float k = clamp(h, 0.0, ${(AIR_TOP * 0.9999).toFixed(4)});
  float m0 = -sqrt(k * (2.0 * RE + k)) / (RE + k);
  float x = sqrt(max(0.0, (mu - m0) / (1.0 - m0)));
  vec2 uv = vec2(x, sqrt(k / ${AIR_TOP.toFixed(1)})) * vec2(${SUN_LUT[0] - 1}.0, ${SUN_LUT[1] - 1}.0) + 0.5;
  return textureLod(uSunAir, uv / vec2(${SUN_LUT[0]}.0, ${SUN_LUT[1]}.0), 0.0).rgb * smoothstep(-0.0046, 0.0046, mu - m0);
}
vec3 softAir(float h, float mu) {
  vec2 uv = vec2(clamp((mu - (${SOFT_LOW.toFixed(2)})) / ${(1 - SOFT_LOW).toFixed(2)}, 0.0, 1.0), sqrt(clamp(h / ${AIR_TOP.toFixed(1)}, 0.0, 1.0))) * vec2(${SOFT_LUT[0] - 1}.0, ${SOFT_LUT[1] - 1}.0) + 0.5;
  return textureLod(uSoft, uv / vec2(${SOFT_LUT[0]}.0, ${SOFT_LUT[1]}.0), 0.0).rgb;
}
/** One stretch of air, ds km long, at distance t: adds its light to S and takes its share from T. */
void airStep(float b, float t, float ds, vec3 d, float pr, float pm, inout vec3 S, inout vec3 T) {
  float h = airHeight(b, t);
  float mu = dot(uEye + d * t, uSun) / (1.0 + h / RE);
  float r = exp(-h / 8.0), m = exp(-h / 1.2), o = max(0.0, 1.0 - abs(h - 25.0) / 15.0);
  vec3 sr = ${v3(RAY)} * r;
  float sm = ${MIE.toExponential(5)} * m;
  vec3 ext = sr + ${MIE_EXT.toExponential(5)} * m + ${v3(OZONE)} * o;
  vec3 sun = sunAir(h, mu), soft = softAir(h, mu);
  vec3 light = sr * (pr * sun + soft) + sm * (pm * sun + soft);
  vec3 k = exp(-ext * ds);
  S += T * light * (1.0 - k) / max(ext, 1e-9);
  T *= k;
}
`;
