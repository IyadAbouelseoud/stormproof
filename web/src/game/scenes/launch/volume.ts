// Smoke, steam, dust and cold vapour as one real volume, marched at a fraction of the picture's size and laid over it
// with the scene's depth. Large billows cost nothing per puff, never show an edge, and are lit from inside by the flame.
//
// Two kinds share the pass. Before ignition: vapour that leaves the hull and sinks down the wind. After it: the cloud
// thrown out of the trench, the dust running over the ground, and the trail, which stays where the rocket left it.
// All of it is a function of time alone, so a pause holds it and a reload redraws it.
import { Pass } from 'postprocessing';
import {
  Color, Data3DTexture, HalfFloatType, LinearFilter, Matrix4, Mesh, NearestFilter, OrthographicCamera, PlaneGeometry, RGFormat, RepeatWrapping, Scene, ShaderMaterial, UnsignedByteType,
  Vector2, Vector3, Vector4, WebGLRenderTarget, type PerspectiveCamera, type Texture, type WebGLRenderer,
} from 'three';
import { BEND, CLIMB } from './ascent';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const f = (x: number): string => (Number.isInteger(x) ? x.toFixed(1) : String(x));

const MARCH = /* glsl */ `
precision highp float; precision highp sampler3D;
uniform sampler3D uNoise; uniform highp sampler2D tDepth;
uniform mat4 uInvProj, uWorld; uniform vec3 uCam; uniform vec2 uSize;
uniform vec3 uBase;            // where the rocket stood, scene metres
uniform float uGroundY;        // the concrete, from uBase
uniform float uAge;            // seconds since ignition
uniform float uFar;            // 1 in the picture from kilometres back: older smoke is spread and bent by the winds
uniform float uUp;             // seconds since release
uniform float uTop;            // height of the nozzles, from uBase
uniform float uS;              // size of the rocket's cloud, 1 = the big one
uniform float uTail;           // metres of clear flame under the nozzles
uniform float uSteps;
uniform float uTime;
uniform vec3 uFire, uFireAt, uMouth, uMouthAt; // light of the flame, and of the fire in the trench
uniform vec3 uSky, uLow, uEast, uEastDir;
uniform vec4 uVents[4]; uniform vec3 uVentDir[4]; uniform float uVent, uVentSize;
varying vec2 vUv;

const vec3 WIND = vec3(-1.1, 0.0, 1.9);
vec2 noise(vec3 q){ return textureLod(uNoise, q, 0.0).rg; }
float sat(float x){ return clamp(x, 0.0, 1.0); }
float blob(vec3 p, vec3 r){ return (1.0 - length(p / r)) * min(r.x, min(r.y, r.z)); }
float join(float a, float b, float k){ float h = sat(0.5 + 0.5 * (a - b) / k); return mix(b, a, h) + k * h * (1.0 - h); }

// ---- the cloud out of the trench: how deep inside it a point is, metres
float gG, gH, gLift, gThin;
void setCloud(){ gThin = exp(-max(0.0, uAge - 14.0) / 26.0); gG = 1.0 - exp(-uAge / 4.2); gH = 1.0 - exp(-uAge / 5.5); gLift = max(0.0, uAge - 9.0); }
float cloudShape(vec3 p){
  float s = mix(uS, 1.0, 0.25);
  vec3 q = p - WIND * gLift * 0.55 - vec3(0.0, uGroundY, 0.0);
  float len = 10.0 + 118.0 * s * gG, h = 5.0 + 42.0 * s * gH + gLift * 0.35, w = 6.0 + 40.0 * s * gG;
  q.y = max(q.y, h * 0.20); // it stands on the ground
  float a = blob(q - vec3(w * 0.28, h * 0.30, 16.0 + len * 0.30), vec3(w * 0.62, h * 0.72, len * 0.52));
  float b = blob(q - vec3(w * 0.12, h * 0.42, 16.0 + len * 0.74), vec3(w, h, len * 0.40));
  float c = blob(q - vec3(w * 0.26, h * 0.16, -6.0 * gG), vec3(7.0 + 36.0 * s * gG, 3.0 + 18.0 * s * gH, 7.0 + 46.0 * s * gG));
  c = join(c, blob(q - vec3(w * 0.1, h * 0.22, -len * 0.42), vec3(w * 0.55, h * 0.50, len * 0.26) * smoothstep(0.1, 0.7, gG) + 0.5), 8.0 * s);
  float d = blob(q - vec3(w * 0.55, h * 0.22, 16.0 + len * 0.34), vec3(w * 0.7, h * 0.5, len * 0.34));
  return join(join(a, b, 9.0 * s), join(c, d, 7.0 * s), 9.0 * s);
}
// ---- dust: thin, fast, along the ground
float gDust; // metres to the dust, seen from outside it
float dustShape(vec3 p){
  float r = length(p.xz * vec2(1.0, 0.82)), front = 14.0 + 150.0 * mix(uS, 1.0, 0.2) * (1.0 - exp(-uAge / 3.4));
  float h = 2.0 + 6.0 * smoothstep(0.30, 0.95, r / front);
  gDust = max(p.y - uGroundY - h, (r - front) * 0.8);
  return min(h - (p.y - uGroundY), (front - r) * 0.35);
}
// ---- the trail
float whenAt(float y){ float s = min(sqrt(y / ${f(CLIMB[0])}), pow(y / ${f(CLIMB[1])}, 0.33333)); for (int i = 0; i < 2; i++) s -= (s * s * (${f(CLIMB[0])} + ${f(CLIMB[1])} * s) - y) / max(0.4, s * (${f(2 * CLIMB[0])} + ${f(3 * CLIMB[1])} * s)); return max(s, 0.0); }
vec2 axisAt(float y, float age){
  float hi = smoothstep(20.0, 900.0, y);
  vec2 sway = vec2(sin(y * 0.011 + 0.6), cos(y * 0.0083)) * hi * min(age, 40.0) * 0.55; // the wind differs with height
  vec2 far = uFar * smoothstep(1.0, 20.0, age) * vec2(70.0 * sin(y * 0.0024 + 0.8), 95.0 * sin(y * 0.0029 + 2.1) + 60.0 * sin(y * 0.0061) + 5.0 * age * (1.0 - hi));
  return vec2(${f(BEND)} * y * y, 0.0) + WIND.xz * age * (0.35 + 0.8 * hi) + sway + far;
}
float trailR(float age){ return uS * (1.7 + 2.9 * pow(age, 0.62)) * (1.0 + 1.5 * uFar * smoothstep(3.0, 26.0, age)); }

struct Hit { float dens; float deep; float dust; float gap; };
// 'fine' adds the small billows. gap = metres that are certainly empty.
Hit smokeAt(vec3 p, bool fine){
  Hit o = Hit(0.0, 0.0, 0.0, 1e4);
  float G = mix(uS, 1.0, 0.25) * (0.30 + 0.70 * gG);
  float s = cloudShape(p);
  float amp = 13.0 * G;
  if (s > -amp) {
    vec3 q = (p - vec3(0.0, 0.0, 30.0) - WIND * gLift * 0.55) / (62.0 * G); q.y -= uTime * 0.012; q.z -= gG * 0.3;
    float n = noise(q).r; float d = s + amp * (n - 0.62) * 1.5;
    if (fine) { vec2 m = noise(q * 2.9 + vec3(0.13, uTime * 0.02, 0.4)); d += amp * 0.62 * (m.g - 0.5); }
    o.dens = smoothstep(0.0, 2.3 * G, d) * 0.34 * gThin / mix(uS, 1.0, 0.4); o.deep = max(d, 0.0);
  }
  o.gap = -(s + amp);
  float ds = dustShape(p);
  if (ds > -2.0) {
    float n = noise(vec3(p.xz - normalize(p.xz + 1e-3) * uAge * 5.0, p.y * 1.4 - uAge * 2.0).xzy / 52.0).r;
    float dd = smoothstep(-0.5, 5.0, ds + 4.5 * (n - 0.55)) * 0.075 * exp(-max(0.0, uAge - 5.0) / 9.0);
    o.dust = dd / (dd + o.dens + 1e-5); o.dens += dd;
  }
  o.gap = min(o.gap, gDust - 1.0);
  float y = p.y;
  float end = uTop - uTail;
  if (uUp > 0.0 && end > 0.0) {
    float yy = clamp(y, 0.0, end), age = max(0.0, uUp - whenAt(yy)) + 0.15;
    float r = trailR(age), at = length(p.xz - axisAt(yy, age));
    float s2 = min(r - at, min(end - y, y + 4.0) * 0.6);
    float am = r * mix(0.30, 0.62, smoothstep(0.5, 7.0, age));
    if (s2 > -am) {
      vec3 q = vec3((p.xz - axisAt(yy, age)) / (r * 5.4), (y + age * 1.5) / (26.0 * uS + 5.5 * r)).xzy;
      float n = noise(q).r; float d = s2 + am * (n - 0.60) * 1.6;
      if (fine) d += am * 0.42 * (noise(q * 2.7 + 0.31).g - 0.5);
      float den = smoothstep(0.0, r * 0.42, d) * (1.15 * uS / (r + 1.0) + 0.012) * exp(-y / 5200.0) * exp(-age / 60.0);
      den *= smoothstep(0.0, 12.0 * uS, end - y);
      if (den > o.dens) o.deep = max(d, 0.0); o.dens += den; o.dust *= 1.0 - sat(den * 40.0);
    }
    o.gap = min(o.gap, -(s2 + am));
  }
  return o;
}
// ---- cold vapour from the hull
Hit vapourAt(vec3 p, bool fine){
  Hit o = Hit(0.0, 0.0, 0.0, 1e4);
  for (int i = 0; i < 4; i++) {
    vec4 v = uVents[i]; if (v.w <= 0.0) continue;
    float k = uVentSize * v.w; vec3 d = p - v.xyz; vec3 dir = uVentDir[i];
    // The way it goes: out of the hull, then down the wind while it sinks.
    vec3 w = normalize(WIND + vec3(0.0, -0.42, 0.0));
    float a = max(0.0, dot(d, normalize(dir + w * 0.8))) / k;
    vec3 c = dir * k * 1.5 * (1.0 - exp(-a * 1.1)) + w * k * max(0.0, a - 0.4) * 1.05;
    float r = k * (0.16 + 0.24 * a), at = length(d - c);
    float s = r - at;
    if (s > -r * 1.2 && a < 7.0) {
      vec3 q = (p - w * uTime * 2.4 * sqrt(k)) / (k * (2.6 + a * 0.5)); q.y += float(i) * 0.37;
      float n = noise(q).r; float e = s + r * (n - 0.62) * 2.6;
      if (fine) e += r * 0.8 * (noise(q * 2.6).g - 0.5);
      float puff = 0.72 + 0.28 * sin(uTime * 0.7 + float(i) * 2.1);
      o.dens += smoothstep(0.0, r * 1.1, e) * 1.1 / k * exp(-a * 0.62) * puff * uVent; o.deep = max(o.deep, max(e, 0.0));
    }
    o.gap = min(o.gap, at - r * 2.2);
  }
  return o;
}
#ifdef VAPOUR
#define fieldAt vapourAt
#else
#define fieldAt smokeAt
#endif

#ifndef VAPOUR
// Density for light only: the large shapes, one look at the noise.
float shade(vec3 p){
  float G = mix(uS, 1.0, 0.25) * (0.30 + 0.70 * gG), s = cloudShape(p), amp = 13.0 * G, o = 0.0;
  if (s > -amp) { vec3 q = (p - vec3(0.0, 0.0, 30.0) - WIND * gLift * 0.55) / (62.0 * G); q.y -= uTime * 0.012; q.z -= gG * 0.3;
    o = smoothstep(0.0, 3.4 * G, s + amp * (noise(q).r - 0.62) * 1.5) * 0.30 * gThin / mix(uS, 1.0, 0.4); }
  float end = uTop - uTail;
  if (uUp > 0.0 && p.y > 0.0 && p.y < end) { float age = max(0.0, uUp - whenAt(p.y)) + 0.15, r = trailR(age); o += smoothstep(0.0, r * 0.7, r * 0.9 - length(p.xz - axisAt(p.y, age))) * (1.15 * uS / (r + 1.0) + 0.012); }
  return o;
}
float shadow(vec3 p, vec3 dir, float h){ // light that gets through towards 'dir', with some that finds its way round
  float t = shade(p + dir * h * 1.7) * h * 3.6;
  return 0.72 * exp(-t) + 0.28 * exp(-t * 0.22);
}
vec3 fire(vec3 p, vec3 at, vec3 light, float soft, float h){
  vec3 d = at - p; float l2 = dot(d, d); float l = sqrt(l2);
  vec3 L = light / (l2 + soft * soft) * exp(-l * 0.019 / uS); // it does not reach far through its own smoke
  if (max(L.r, L.g) < 0.004) return vec3(0.0);
  float s = shadow(p, d / l, min(h, l * 0.24));
  return L * s * mix(vec3(1.0, 0.70, 0.30), vec3(1.0), smoothstep(0.15, 0.95, s) * smoothstep(9.0 * soft, 1.5 * soft, l));
}
#endif
void main(){
  float z = texture2D(tDepth, vUv).r;
  vec4 far = uInvProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0); vec3 vd = far.xyz / far.w;
  vec4 hit = uInvProj * vec4(vUv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0); vec3 vh = hit.xyz / hit.w;
  float tmax = z >= 0.9999999 ? 1e5 : length(vh);
  vec3 ro = uCam - uBase, rd = normalize(mat3(uWorld) * normalize(vd));
  ivec2 px = ivec2(gl_FragCoord.xy) & 3; ivec2 px2 = px >> 1; px &= 1;
  float ign = (float(((px.x ^ px.y) << 3) | (px.y << 2) | ((px2.x ^ px2.y) << 1) | px2.y) + 0.5) / 16.0;
  float t0 = 0.0, t1 = tmax;
#ifdef VAPOUR
  { // a sphere round every vent's plume
    vec3 c = vec3(-1.5, uVents[0].y * 0.62, 2.0) - ro; float R = uVents[0].y * 0.5 + uVentSize * 9.0; float b = dot(c, rd), q = R * R - dot(c, c) + b * b;
    if (q < 0.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; } q = sqrt(q); t0 = max(0.0, b - q); t1 = min(t1, b + q);
  }
  float base = uVentSize * 0.16;
#else
  setCloud();
  { // between the ground and the top of the trail
    float hi = max(uTop, 95.0) + 10.0, lo = uGroundY - 6.0; float ta = (lo - ro.y) / rd.y, tb = (hi - ro.y) / rd.y;
    if (abs(rd.y) > 1e-4) { t0 = max(0.0, min(ta, tb)); t1 = min(t1, max(ta, tb)); } else if (ro.y > hi || ro.y < lo) t1 = -1.0;
    float R = 330.0 + 500.0 * uFar + 0.00006 * uTop * uTop; vec2 o2 = ro.xz - vec2(0.00006 * uTop * uTop, 40.0), d2 = rd.xz; float A = dot(d2, d2), B = dot(o2, d2), C = dot(o2, o2) - R * R, Q = B * B - A * C;
    if (Q < 0.0) t1 = -1.0; else if (A > 1e-6) { Q = sqrt(Q); t0 = max(t0, (-B - Q) / A); t1 = min(t1, (-B + Q) / A); }
    // Smoke behind the flame does not cover it.
    vec3 f0 = vec3(${f(BEND)} * uTop * uTop, uTop, 0.0) - ro; float dv = dot(rd, vec3(0.0, 1.0, 0.0)), den = 1.0 - dv * dv;
    float s = (dot(f0, rd) - dv * f0.y) / max(den, 1e-3); vec3 w = ro + rd * s - (ro + f0); float below = -w.y, side = length(w.xz);
    float clear = smoothstep(uTail * 1.15, uTail * 0.5, below) * step(-1.0, below);
    if (uFire.r > 1.0 && s > 0.0) t1 = mix(t1, min(t1, s), clear * smoothstep(1.0, 0.45, side / (2.0 * uS + 0.10 * max(below, 0.0) + 0.01)));
  }
  float base = 1.5 * mix(uS, 1.0, 0.3);
#endif
  vec3 sum = vec3(0.0); float T = 1.0;
  if (t1 > t0) {
    float t = t0 + base * ign;
    float glow = pow(max(dot(rd, uEastDir), 0.0), 6.0);
    for (int i = 0; i < 110; i++) {
      if (float(i) >= uSteps || t > t1 || T < 0.02) break;
      vec3 p = ro + rd * t;
      Hit h = fieldAt(p, true);
      float dt = max(base, t * 0.0080);
#ifndef VAPOUR
      if (h.dust > 0.9) dt *= 2.4; // thin and even: long steps do
#endif
      if (h.dens > 0.0015) {
        dt = min(dt * (1.0 + 0.6 * (1.0 - T)), max(0.05, t1 - t + 0.05));
        float open = exp(-h.deep * 0.16 / uS);
        vec3 light = mix(uLow, uSky, sat(0.35 + 0.65 * open)) * (0.30 + 0.70 * open);
#ifdef VAPOUR
        light += uFire;                                   // the floodlights
        light += uEast * (0.5 + 2.2 * glow);
        vec3 tone = vec3(0.92, 0.95, 1.0);
#else
        light += uEast * (0.35 + 1.6 * glow) * shadow(p, uEastDir, 5.0 * uS + 1.0);
        light += fire(p, uFireAt, uFire, 5.0 * uS + 1.0, 9.0 * uS + 1.0);
        light += vec3(1.0, 0.70, 0.45) * 1.5 * smoothstep(500.0, 1900.0, p.y); // up there the Sun has risen already
        if (uMouth.r > 0.01) { vec3 d = uMouthAt - p; light += uMouth / (dot(d, d) + 81.0) * exp(-length(d) * 0.042 / uS); }
        { vec3 q = p - uFireAt; float below = uTop - p.y; float side = length(p.xz - vec2(uFireAt.x, 0.0)); float w = 2.4 * uS + 0.16 * max(below, 0.0);
          float near = smoothstep(w * 1.9, w * 0.5, side) * smoothstep(-2.0, 3.0, below) * smoothstep(uTail * 1.5, uTail * 0.6, below);
          float heart = near * near * near;
          light += (vec3(1.0, 0.42, 0.07) * near * 7.0 + vec3(1.0, 0.80, 0.46) * heart * 34.0) * step(1.0, uFire.r); h.dens *= 1.0 - 0.80 * near; }
        vec3 tone = mix(vec3(0.90, 0.89, 0.88), vec3(0.62, 0.50, 0.38), h.dust);
#endif
        float a = 1.0 - exp(-h.dens * dt);
        sum += T * a * light * tone; T *= 1.0 - a;
      } else if (h.gap > dt) dt = min(h.gap * 0.92 + base * 0.5, 80.0);
      t += dt;
    }
  }
  // Nothing leaves here as not-a-number: it would spread through the bloom.
  gl_FragColor = (any(isnan(sum)) || isnan(T)) ? vec4(0.0, 0.0, 0.0, 1.0) : vec4(min(sum, vec3(60.0)), T);
}`;

const DEPTH = /* glsl */ `
uniform highp sampler2D tDepth; uniform vec2 uNearFar;
float dist(vec2 uv){ float z = texture2D(tDepth, uv).r; return uNearFar.x * uNearFar.y / (uNearFar.y - z * (uNearFar.y - uNearFar.x)); }`;
/** The dither pattern of the march is 4 x 4: a box of the same size takes it out, without crossing an edge of the scene. */
const BLUR = /* glsl */ `
precision highp float; uniform sampler2D tIn; uniform vec2 uTexel; varying vec2 vUv; ${DEPTH}
void main(){ float d0 = dist(vUv); vec4 s = vec4(0.0); float w = 0.0;
  for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) { vec2 uv = vUv + (vec2(float(x), float(y)) + 0.5) * uTexel; uv = (floor(uv / uTexel) + 0.5) * uTexel; float d = dist(uv); float k = abs(d - d0) < 0.08 * d0 ? 1.0 : 0.02; s += texture2D(tIn, uv) * k; w += k; }
  gl_FragColor = s / w; }`;
const LAY = /* glsl */ `
precision highp float; uniform sampler2D tScene, tIn; uniform vec2 uTexel; varying vec2 vUv; ${DEPTH}
void main(){ vec4 scene = texture2D(tScene, vUv); float d0 = dist(vUv);
  vec2 g = vUv / uTexel - 0.5, i = floor(g), r = g - i; vec4 s = vec4(0.0); float w = 0.0;
  for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) { vec2 o = vec2(float(x), float(y)); vec2 uv = (i + o + 0.5) * uTexel; vec2 b = mix(1.0 - r, r, o); float k = (b.x * b.y + 1e-3) * (abs(dist(uv) - d0) < 0.08 * d0 ? 1.0 : 0.004); s += texture2D(tIn, uv) * k; w += k; }
  s /= w; gl_FragColor = vec4(scene.rgb * s.a + s.rgb, scene.a); }`;

const bytes = (): Promise<Uint8Array> => fetch(`${import.meta.env?.BASE_URL ?? '/'}textures/launch/billow.bin`).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); }).then((b) => new Uint8Array(b));
let block: Promise<Data3DTexture> | null = null;
/** The billows (assets/textures/launch_noise.py). Kept for the session; uploaded again by itself after a lost context. */
export function billow(): Promise<Data3DTexture> {
  block ??= bytes().then((d) => {
    const t = new Data3DTexture(d as Uint8Array<ArrayBuffer>, 64, 64, 64);
    Object.assign(t, { format: RGFormat, type: UnsignedByteType, minFilter: LinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping, wrapR: RepeatWrapping, unpackAlignment: 1 });
    t.needsUpdate = true;
    return t;
  });
  block.catch(() => { block = null; });
  return block;
}
/** A grey block until the file is in, so that nothing has to wait for it. */
export const flat = new Data3DTexture(new Uint8Array([128, 128]), 1, 1, 1);
Object.assign(flat, { format: RGFormat, type: UnsignedByteType, unpackAlignment: 1 });
flat.needsUpdate = true;

const march = (vapour: boolean): ShaderMaterial => new ShaderMaterial({
  vertexShader: VERT, fragmentShader: MARCH, depthTest: false, depthWrite: false, defines: vapour ? { VAPOUR: 1 } : {},
});
export type SmokeKind = 'vapour' | 'smoke';

export class SmokePass extends Pass {
  /** Which of the two is drawn. */
  kind: SmokeKind = 'vapour';
  /** Fraction of the picture's width and height, and the most steps along a ray. */
  private share = 0.5;
  readonly u = {
    uNoise: { value: flat }, tDepth: { value: null as Texture | null }, uInvProj: { value: new Matrix4() }, uWorld: { value: new Matrix4() }, uCam: { value: new Vector3() }, uSize: { value: new Vector2() },
    uBase: { value: new Vector3() }, uGroundY: { value: -2.9 }, uAge: { value: 0 }, uFar: { value: 0 }, uUp: { value: 0 }, uTop: { value: 0 }, uS: { value: 1 }, uTail: { value: 40 }, uSteps: { value: 80 }, uTime: { value: 0 },
    uFire: { value: new Vector3() }, uFireAt: { value: new Vector3() }, uMouth: { value: new Vector3() }, uMouthAt: { value: new Vector3() },
    uSky: { value: new Color() }, uLow: { value: new Color() }, uEast: { value: new Color() }, uEastDir: { value: new Vector3(0.985, 0.12, 0.09).normalize() },
    uVents: { value: [0, 1, 2, 3].map(() => new Vector4()) }, uVentDir: { value: [0, 1, 2, 3].map(() => new Vector3(1, 0, 0)) }, uVent: { value: 1 }, uVentSize: { value: 1 },
    uNearFar: { value: new Vector2(0.1, 1000) }, tIn: { value: null as Texture | null }, tScene: { value: null as Texture | null }, uTexel: { value: new Vector2() },
  };
  private readonly mats: Record<SmokeKind, ShaderMaterial>;
  private readonly blur: ShaderMaterial;
  private readonly lay: ShaderMaterial;
  private readonly a = new WebGLRenderTarget(1, 1, { type: HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: false });
  private readonly b = this.a.clone();
  private readonly quad = new Mesh(new PlaneGeometry(2, 2));
  private readonly stage = new Scene();
  private readonly eye = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private full = new Vector2(1, 1);

  constructor(private readonly view: PerspectiveCamera) {
    super('SmokePass');
    this.needsDepthTexture = true;
    this.mats = { vapour: march(true), smoke: march(false) };
    this.blur = new ShaderMaterial({ vertexShader: VERT, fragmentShader: BLUR, depthTest: false, depthWrite: false });
    this.lay = new ShaderMaterial({ vertexShader: VERT, fragmentShader: LAY, depthTest: false, depthWrite: false });
    for (const m of this.all) m.uniforms = this.u;
    this.quad.frustumCulled = false;
    this.stage.add(this.quad);
    void billow().then((t) => { this.u.uNoise.value = t; }, () => console.warn('[launch] textures/launch/billow.bin is missing'));
  }
  private get all(): ShaderMaterial[] { return [this.mats.vapour, this.mats.smoke, this.blur, this.lay]; }

  quality(share: number, steps: number): void { this.share = share; this.u.uSteps.value = steps; this.setSize(this.full.x, this.full.y); }
  /** Builds the shaders side by side in the driver while the player is still in the control room. */
  async warm(gl: WebGLRenderer): Promise<void> {
    const s = new Scene();
    for (const m of this.all) { const q = new Mesh(this.quad.geometry, m); q.frustumCulled = false; s.add(q); }
    const keep = gl.getRenderTarget();
    gl.setRenderTarget(this.a);
    const job = gl.compileAsync(s, this.eye);
    gl.setRenderTarget(keep);
    await job.catch(() => undefined);
  }
  override setSize(w: number, h: number): void {
    this.full.set(w, h);
    const x = Math.max(1, Math.ceil(w * this.share)), y = Math.max(1, Math.ceil(h * this.share));
    this.a.setSize(x, y); this.b.setSize(x, y);
    this.u.uSize.value.set(x, y); this.u.uTexel.value.set(1 / x, 1 / y);
  }
  override setDepthTexture(t: Texture): void { this.u.tDepth.value = t; }
  private draw(gl: WebGLRenderer, m: ShaderMaterial, to: WebGLRenderTarget | null): void { this.quad.material = m; gl.setRenderTarget(to); gl.render(this.stage, this.eye); }
  override render(gl: WebGLRenderer, input: WebGLRenderTarget, output: WebGLRenderTarget): void {
    const { u, view } = this;
    u.uInvProj.value.copy(view.projectionMatrixInverse); u.uWorld.value.copy(view.matrixWorld); u.uCam.value.setFromMatrixPosition(view.matrixWorld); u.uNearFar.value.set(view.near, view.far);
    this.draw(gl, this.mats[this.kind], this.a);
    u.tIn.value = this.a.texture;
    this.draw(gl, this.blur, this.b);
    u.tIn.value = this.b.texture; u.tScene.value = input.texture;
    this.draw(gl, this.lay, this.renderToScreen ? null : output);
    u.tIn.value = null; u.tScene.value = null;
  }
  override dispose(): void { super.dispose(); this.a.dispose(); this.b.dispose(); this.quad.geometry.dispose(); for (const m of this.all) m.dispose(); }
}
