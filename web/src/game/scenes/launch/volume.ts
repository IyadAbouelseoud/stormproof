// Smoke, steam, dust and cold vapour as one real volume, marched at a fraction of the picture's size and laid over it
// with the scene's depth. Large billows cost nothing per puff, never show an edge, and are lit from inside by the flame.
//
// Three kinds share the pass. Before ignition: vapour that leaves the hull and sinks down the wind. After it: the cloud
// thrown out of the trench, the dust running over the ground, and the trail, which stays where the rocket left it.
// The third, 'high', has the trail go through the rags and the deck of cloud, tears them and lights them from inside.
// All of it is a function of time alone, so a pause holds it and a reload redraws it.
import { Pass } from 'postprocessing';
import {
  Color, Data3DTexture, HalfFloatType, LinearFilter, Matrix4, Mesh, NearestFilter, OrthographicCamera, PlaneGeometry, RGFormat, RepeatWrapping, Scene, ShaderMaterial, UnsignedByteType,
  Vector2, Vector3, Vector4, WebGLRenderTarget, type PerspectiveCamera, type Texture, type WebGLRenderer,
} from 'three';
import { FRAME } from '../../look/temporal';
import { EAST, OUT, SKY_GLSL } from '../../places/pad/sky';
import { BEND, CLIMB, DECK, RAGS } from './ascent';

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
uniform vec2 uShift; uniform float uFrame, uK, uCover, uFarSun, uWide;
varying vec2 vUv;
${SKY_GLSL}
const vec3 WIND = vec3(-1.1, 0.0, 1.9);
vec2 noise(vec3 q){ return textureLod(uNoise, q, 0.0).rg; }
float sat(float x){ return clamp(x, 0.0, 1.0); }
float blob(vec3 p, vec3 r){ return (1.0 - length(p / r)) * min(r.x, min(r.y, r.z)); }
float join(float a, float b, float k){ float h = sat(0.5 + 0.5 * (a - b) / k); return mix(b, a, h) + k * h * (1.0 - h); }

// ---- the cloud out of the trench: how deep inside it a point is, metres
float gG, gH, gLift, gThin;
void setCloud(){ gThin = exp(-max(0.0, uAge - 14.0) / 26.0); gG = 1.0 - exp(-uAge / 3.4); gH = 1.0 - exp(-uAge / 4.6); gLift = max(0.0, uAge - 9.0); }
float cloudShape(vec3 p){
  float s = mix(uS, 1.0, 0.25);
  vec3 q = p - WIND * gLift * 0.55 - vec3(0.0, uGroundY, 0.0);
  float len = 10.0 + 130.0 * s * gG, h = 5.0 + 56.0 * s * gH + gLift * 0.35, w = 6.0 + 40.0 * s * gG;
  q.y = max(q.y, h * 0.20); // it stands on the ground
  float a = blob(q - vec3(w * 0.28, h * 0.30, 16.0 + len * 0.30), vec3(w * 0.62, h * 0.72, len * 0.52));
  float b = blob(q - vec3(w * 0.12, h * 0.42, 16.0 + len * 0.74), vec3(w, h, len * 0.40));
  float c = blob(q - vec3(w * 0.26, h * 0.16, -6.0 * gG), vec3(7.0 + 44.0 * s * gG, 3.0 + 25.0 * s * gH, 7.0 + 58.0 * s * gG));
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
  // Seen whole, the layers of wind have pulled it into bends: the older the smoke, the further.
  float a = smoothstep(0.5, 24.0, age);
  vec2 far = uFar * a * vec2(120.0 * sin(y * 0.0021 + 0.8), 560.0 * sin(y * 0.00185 + 2.7) + 210.0 * sin(y * 0.0047 + 0.4) + 60.0 * sin(y * 0.0103 + 1.0));
  return vec2(${f(BEND)} * y * y, 0.0) + WIND.xz * age * (0.35 + 0.8 * hi) + sway + far;
}
float trailR(float age){ return uS * (1.9 + 3.3 * pow(age, 0.66)) * (1.0 + 2.1 * uFar * smoothstep(1.0, 20.0, age)); }

struct Hit { float dens; float deep; float dust; float gap; float step; float deck; float hot; };
#ifdef HIGH
// ---- clouds on the way: rags at a few hundred metres, then the broken deck. The rocket parts them; its gas drags them up
float gRy; // the way the ray climbs
float gIgn; // where in its first step this dot begins: kept at the layer's face too, or every row begins alike and it combs
float layer(vec3 p, float lo, float hi, float need, bool fine, inout float gap){
  float hgt = hi - lo;
  float over = length(p.xz - axisAt(p.y, 0.0)) < 190.0 ? hi + 0.75 * hgt : hi; float v = p.y > over ? p.y - over : p.y < lo ? p.y - lo : 0.0; // metres above it, or below
  gap = min(gap, v == 0.0 ? 34.0 : v * gRy < 0.0 ? (abs(v) / max(abs(gRy), 1e-3) + 0.5 + gIgn * (lo < 600.0 ? 12.0 : 24.0)) / 0.92 : 1e4); // inside it, steps of a billow's size
  if (v != 0.0) return 0.0;
  float age = max(0.0, uUp - whenAt(p.y)), at = length(p.xz - axisAt(p.y, min(age, 6.0)));
  float up = uTop > lo ? hgt * 0.75 * exp(-at * at / (70.0 * 70.0 * uS * uS)) * smoothstep(0.0, 1.6, age) : 0.0;
  float h = (p.y - lo - up) / hgt; if (h < 0.0 || h > 1.0) return 0.0;
  vec3 w = p + vec3(uTime * 9.0, 0.0, -uTime * 5.0);
  if (lo < 600.0) w *= vec3(2.0, 1.2, 2.0); // rags are small
  float big = noise(vec3(w.xz / 2600.0, 0.37)).r * 0.62 + noise(vec3(w.zx / 900.0, 0.71)).g * 0.38;
  float c = big - need; if (c < -0.18) return 0.0;
  float mid = noise(vec3(w.x, w.y * 1.5, w.z) / 360.0).r;
  float top = 0.34 + 0.9 * sat(c * 1.6 + 0.55 * mid);
  float d = c * 3.4 + (mid - 0.52) * 1.35;
  if (fine) { d -= 0.60 * (1.0 - noise(w / 118.0 + 0.2).r); d -= 0.26 * (1.0 - noise(w / 41.0).g); }
  // the hole it leaves, ragged, slowly wider
  float R = uS * (9.0 + 30.0 * (1.0 - exp(-age * 0.55))); if (uTop > p.y) d -= 3.0 * smoothstep(1.7 * R, 0.5 * R, at + R * 0.9 * (mid - 0.5)) * smoothstep(0.0, 0.5, age);
  return sat(d * 1.5) * smoothstep(0.0, 0.14, h) * (1.0 - smoothstep(top * 0.62, top, h)) * 0.030;
}
float cloudAt(vec3 p, bool fine, inout float gap){
  if (uCover > 1.0) return 0.0;
  float o = layer(p, ${f(DECK[0])}, ${f(DECK[1])}, uCover, fine, gap);
  if (o <= 0.0) o = layer(p, ${f(RAGS[0])}, ${f(RAGS[1])}, uCover + 0.20, fine, gap) * 0.7;
  return o;
}
#endif
// 'fine' adds the small billows. gap = metres that are certainly empty.
Hit smokeAt(vec3 p, bool fine){
  Hit o = Hit(0.0, 0.0, 0.0, 1e4, 1e4, 0.0, 0.0);
  float G = mix(uS, 1.0, 0.25) * (0.30 + 0.70 * gG);
  float s = cloudShape(p);
  float amp = 13.0 * G;
  if (s > -amp) {
    vec3 q = (p - vec3(0.0, 0.0, 30.0) - WIND * gLift * 0.55) / (62.0 * G); q.y -= uTime * 0.012; q.z -= gG * 0.3;
    float n = noise(q).r; float d = s + amp * (n - 0.62) * 1.5;
    if (fine) { vec2 m = noise(q * 2.9 + vec3(0.13, uTime * 0.02, 0.4)); d += amp * 0.72 * (m.g - 0.5); d += amp * 0.24 * (noise(q * 7.3 + vec3(0.5, uTime * 0.05, 0.1)).g - 0.5); }
    o.dens = smoothstep(0.0, 2.3 * G, d) * 0.34 * gThin / mix(uS, 1.0, 0.4); o.deep = max(d, 0.0);
  }
  o.gap = -(s + amp);
  float ds = dustShape(p);
  if (ds > -2.0) {
    float n = noise(vec3(p.xz - normalize(p.xz + 1e-3) * uAge * 5.0, p.y * 1.4 - uAge * 2.0).xzy / 52.0).r;
    float dd = smoothstep(-0.5, 5.0, ds + 4.5 * (n - 0.55)) * 0.075 * exp(-max(0.0, uAge - 5.0) / 9.0);
    o.dust = dd / (dd + o.dens + 1e-5); o.dens += dd;
  }
  o.gap = min(o.gap, gDust > 1.0 ? max(gDust - 1.0, 14.0) : 16.0); // thin dust is walked through, or the ray ends in it before it comes to the cloud
  float y = p.y;
  float end = uTop - uTail;
  if (uUp > 0.0 && end > 0.0) {
    float yy = clamp(y, 0.0, end), age = max(0.0, uUp - whenAt(yy)) + 0.15;
    vec2 mid = p.xz - axisAt(yy, age); float r = trailR(age), at = length(mid);
    // It swells and narrows along its length: big rolls that were thrown out one after the other.
    float roll = noise(vec3(0.21, (y + age * 1.2) / (r * 9.0 + 30.0 * uS), 0.63)).r - 0.5; r *= 1.0 + 0.55 * roll * smoothstep(1.0, 8.0, age);
    float s2 = min(r - at, min(end - y, y + 4.0) * 0.6);
    float am = r * mix(0.34, 0.80, smoothstep(0.5, 9.0, age));
    if (s2 > -am) {
      float w = r * mix(3.6, 2.7, uFar);
      vec3 q = vec3(mid.x / w, (y + age * 1.5) / (w + 14.0 * uS), mid.y / w); q.y += at / w * 0.35;
      float n = noise(q).r; float d = s2 + am * (n - 0.56) * 1.7;
      if (fine) { d += am * 0.62 * (noise(q * 2.6 + 0.31).g - 0.5); if (uFar > 0.5) d += am * 0.40 * (noise(q * 6.7 + 0.13).g - 0.5); }
      float den = smoothstep(0.0, r * 0.30, d) * (1.5 * uS / (r + 1.0) + 0.012) * exp(-y / 6500.0) * exp(-age / 80.0);
      den *= smoothstep(0.0, mix(12.0, 46.0, smoothstep(300.0, 1200.0, uTop)) * uS, end - y);
      if (den > o.dens) { o.deep = max(d, 0.0); o.hot = exp(-age * 2.0) * (1.0 - uFar); } o.dens += den; o.dust *= 1.0 - sat(den * 40.0);
    }
    o.gap = min(o.gap, -(s2 + am)); if (-(s2 + am) < 60.0 + r) o.step = max(0.6, max(r * 0.30, -(s2 + am) * 0.9)); // never past it, however far the eye
  }
#ifdef HIGH
  { float g = 1e4, dk = cloudAt(p, fine, g); o.gap = min(o.gap, g); if (dk > 0.0005) { o.deck = dk / (dk + o.dens + 1e-6); o.dens += dk; } }
#endif
  return o;
}
// ---- cold vapour from the hull
Hit vapourAt(vec3 p, bool fine){
  Hit o = Hit(0.0, 0.0, 0.0, 1e4, 1e4, 0.0, 0.0);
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
  // White-gold beside the flame, peach further in; where little of it is left the colour goes, and the cold of the sky takes over.
  float lum = L.r * s;
  return lum * mix(vec3(1.0, 0.50, 0.38), vec3(1.0, 0.49, 0.22), smoothstep(0.05, 1.6, lum));
}
#endif
void main(){
  vec2 at_ = vUv + uShift / uSize; // the coarse grid moves a little every frame: gathered, it is as fine as the picture
  float z = texture2D(tDepth, at_).r;
  vec4 far = uInvProj * vec4(at_ * 2.0 - 1.0, 1.0, 1.0); vec3 vd = far.xyz / far.w;
  vec4 hit = uInvProj * vec4(at_ * 2.0 - 1.0, z * 2.0 - 1.0, 1.0); vec3 vh = hit.xyz / hit.w;
  float tmax = z >= 0.9999999 ? 1e5 : length(vh);
  vec3 ro = uCam - uBase, rd = normalize(mat3(uWorld) * normalize(vd));
  ivec2 px = ivec2(gl_FragCoord.xy) & 3; ivec2 px2 = px >> 1; px &= 1;
  float ign = (float(((px.x ^ px.y) << 3) | (px.y << 2) | ((px2.x ^ px2.y) << 1) | px2.y) + 0.5) / 16.0;
  ign = fract(ign + uFrame * 0.618034);
  float t0 = 0.0, t1 = tmax, fS = 1e6, fM = 0.0;
#ifdef VAPOUR
  { // a sphere round every vent's plume
    vec3 c = vec3(-1.5, uVents[0].y * 0.62, 2.0) - ro; float R = uVents[0].y * 0.5 + uVentSize * 9.0; float b = dot(c, rd), q = R * R - dot(c, c) + b * b;
    if (q < 0.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; } q = sqrt(q); t0 = max(0.0, b - q); t1 = min(t1, b + q);
  }
  float base = uVentSize * 0.16;
#else
  setCloud();
  { // between the ground and the top of the trail
    float hi = max(uTop, 95.0) + 10.0; float lo_ = uGroundY - 6.0;
#ifdef HIGH
    hi = max(hi, 1110.0);
#endif
    float lo = lo_; float ta = (lo - ro.y) / rd.y, tb = (hi - ro.y) / rd.y;
    if (abs(rd.y) > 1e-4) { t0 = max(0.0, min(ta, tb)); t1 = min(t1, max(ta, tb)); } else if (ro.y > hi || ro.y < lo) t1 = -1.0;
#ifdef HIGH
    t1 = min(t1, uCover < 1.0 ? 8000.0 : 15000.0); gRy = rd.y; gIgn = ign;
#else
    float R = 330.0 + 1100.0 * uFar + 0.00006 * uTop * uTop; vec2 o2 = ro.xz - vec2(0.00006 * uTop * uTop, 40.0), d2 = rd.xz; float A = dot(d2, d2), B = dot(o2, d2), C = dot(o2, o2) - R * R, Q = B * B - A * C;
    if (Q < 0.0) t1 = -1.0; else if (A > 1e-6) { Q = sqrt(Q); t0 = max(t0, (-B - Q) / A); t1 = min(t1, (-B + Q) / A); }
#endif
    // Where the ray passes the flame, and how squarely it goes through it: what lies behind does not cover it.
    if (uFire.r > 1.0) {
      vec3 A = normalize(vec3(-2.0 * ${f(BEND)} * uTop, -1.0, 0.0)), w0 = ro - vec3(${f(BEND)} * uTop * uTop, uTop, 0.0);
      float b = dot(rd, A), den = max(1.0 - b * b, 1e-3), dw = dot(rd, w0), ew = dot(A, w0);
      fS = (b * ew - dw) / den; float below = (ew - b * dw) / den; float side = length(w0 + rd * fS - A * below);
      if (fS > 0.0) fM = (1.0 - smoothstep(0.55, 1.0, side / (1.7 * uS + uWide * max(below, 0.0) + 0.01))) * smoothstep(-1.5, 0.0, below) * (1.0 - smoothstep(uTail * 0.9, uTail * 2.0, below));
    }
  }
  float base = 1.5 * mix(uS, 1.0, 0.3);
#endif
  vec3 sum = vec3(0.0), sum1 = vec3(0.0); float T = 1.0, T1 = 1.0; bool passed = false; bool hi_ = uTop > 180.0;
  if (t1 > t0) {
    float t = t0 + base * ign;
    float glow = pow(max(dot(rd, uEastDir), 0.0), 6.0);
    vec3 hz = padSky(vec3(rd.x, 0.004, rd.z), uK) * 0.92;
#ifdef HIGH
    // where single clouds can no longer be told apart, the deck goes on as long bands to the horizon
    if (uCover < 1.0 && ro.y > 900.0 && rd.y < -0.001) {
      float tp = (870.0 - ro.y) / rd.y; vec2 q = (ro + rd * tp).xz / 1000.0;
      float bands = noise(vec3(q / 9.0, 0.37)).r * 0.6 + noise(vec3(q / 3.1, 0.7)).g * 0.4; bands = mix(bands, 0.5, smoothstep(12000.0, 70000.0, tp));
      hz *= mix(vec3(0.50, 0.55, 0.72), vec3(1.30, 1.16, 1.02), smoothstep(0.30, 0.72, bands));
    }
#endif
    for (int i = 0; i < 140; i++) {
      if (float(i) >= uSteps || t > t1 || T < 0.02) break;
      if (!passed && t > fS) { passed = true; sum1 = sum; T1 = T; if (fM > 0.98) break; }
      vec3 p = ro + rd * t;
      Hit h = fieldAt(p, true);
      float dt = max(base, t * 0.0080);
#ifndef VAPOUR
      if (h.dens <= 0.0015) dt = max(dt, base * 2.6); // the empty skin of a billow is crossed quickly
#endif
#ifndef VAPOUR
      dt = min(dt, h.step);
#endif
#ifdef HIGH
      if (h.deck > 0.5) dt = p.y < 600.0 ? 7.0 : clamp(t * 0.014, 8.0, 70.0);
#endif
#ifndef VAPOUR
      if (h.dust > 0.9) dt = max(dt, clamp(h.gap, dt * 2.0, 13.0)); // thin and even: long steps do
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
        light += vec3(0.085, 0.160, 0.340) * uFar * open;
        // gas that has only just left the engines still burns: white-gold, then peach, gone in a second or two
        light += (vec3(1.0, 0.58, 0.24) * 5.5 * h.hot * h.hot * h.hot + vec3(1.0, 0.52, 0.34) * 1.1 * h.hot) * (0.45 + 0.55 * open) * step(1.0, uFire.r);
        light *= 0.62 + 0.38 * smoothstep(uGroundY, uGroundY + 34.0 * uS, p.y); // the foot stands in its own shade
        light += uEast * (0.30 + 1.9 * glow) * shadow(p, uEastDir, 6.0 * uS + 1.0 + 40.0 * uFar);
        light += fire(p, uFireAt, uFire, 5.0 * uS + 1.0, 9.0 * uS + 1.0);
        // Up there the Sun has risen already: gold where it grazes, white higher up.
        { float up = smoothstep(uFarSun, uFarSun * 2.1, p.y); if (up > 0.0) light += mix(vec3(1.9, 0.78, 0.30), vec3(3.2, 2.35, 1.60), smoothstep(uFarSun * 1.3, uFarSun * 2.6, p.y)) * up * (0.25 + 0.75 * shadow(p, normalize(uEastDir + vec3(0.0, 0.0, 0.55)), 7.0 * uS + 45.0 * uFar)); }
        if (uMouth.r > 0.01) { vec3 d = uMouthAt - p; light += uMouth / (dot(d, d) + 81.0) * exp(-length(d) * 0.042 / uS); }
        { vec3 q = p - uFireAt; float below = uTop - p.y; float side = length(p.xz - vec2(uFireAt.x, 0.0)); float w = 2.4 * uS + 0.16 * max(below, 0.0);
          float near = smoothstep(w * 1.9, w * 0.5, side) * smoothstep(-2.0, 3.0, below) * smoothstep(uTail * 1.5, uTail * 0.6, below);
          float heart = near * near * near;
          light += (vec3(1.0, 0.46, 0.12) * near * 5.0 + vec3(1.0, 0.70, 0.38) * heart * (hi_ ? 9.0 : 30.0)) * step(1.0, uFire.r); h.dens *= 1.0 - 0.80 * near; }
        // Film rolls the brightest smoke off instead of burning it out: the folds stay to be seen.
        light /= 1.0 + 0.30 * max(max(light.r, light.g) - 1.7, 0.0);
        // Steam off the water is whiter than what the engines burn.
        vec3 tone = mix(mix(vec3(0.84, 0.83, 0.84), vec3(0.97, 0.98, 1.0), smoothstep(6.0, 60.0, p.z) * smoothstep(60.0, 20.0, p.y)), vec3(0.62, 0.53, 0.43), h.dust);
#ifdef HIGH
        if (h.deck > 0.0) {
          float hh = p.y > 600.0 ? (p.y - ${f(DECK[0])}) / ${f(DECK[1] - DECK[0])} : (p.y - ${f(RAGS[0])}) / ${f(RAGS[1] - RAGS[0])}; hh = sat(hh);
          float g0 = 0.0, s1 = cloudAt(p + uEastDir * 38.0 + vec3(0.0, 6.0, 0.0), false, g0), s2_ = cloudAt(p + vec3(8.0, 45.0, 0.0), false, g0);
          float through = exp(-s1 * 95.0), above = exp(-s2_ * 70.0);
          vec3 cl = uSky * (0.22 + 1.10 * above * (0.25 + 0.75 * hh)) + uEast * vec3(1.35, 1.0, 0.72) * through * (0.75 + 3.4 * glow) * (0.20 + 0.80 * hh);
          if (p.y < 600.0 || ro.y < 200.0) cl = uSky * (0.34 + 0.9 * above) + uEast * vec3(1.25, 1.0, 0.78) * through * (0.55 + 2.4 * glow); // the rags are too low for the first light
          vec3 v = uFireAt - p; float l2 = dot(v, v), l = sqrt(l2);
          float glowIn = uFire.r * 60.0 / (l2 + 900.0 * uS * uS) * exp(-l / (110.0 * uS + 40.0));
          cl += glowIn * mix(vec3(1.0, 0.42, 0.24), vec3(1.0, 0.58, 0.27), smoothstep(0.1, 4.0, glowIn));
          light = mix(light, cl, h.deck); tone = mix(tone, vec3(0.97), h.deck);
          float far_ = 1.0 - exp(-max(t - 500.0, 0.0) / 6500.0); far_ = max(far_, smoothstep(3400.0, 7600.0, t)); light = mix(light, hz, far_ * h.deck); tone = mix(tone, vec3(1.0), far_ * h.deck);
        }
#endif
#endif
#if defined(HIGH) && !defined(VAPOUR)
        // Under the ceiling the rags run by on either side: whoever flies the camera keeps the rocket in a gap.
        if (h.deck > 0.0 && p.y < 600.0 && ro.y > 200.0) { vec3 to = uFireAt - ro, q = p - ro; float dl = length(to), al = dot(q, to / dl); if (al < dl) h.dens *= mix(0.10, 1.0, smoothstep(40.0, 150.0, length(q - to / dl * al))); }
#endif
#ifndef VAPOUR
        // Liftoff: her own draught keeps the smoke off her, so the hull and the flame are seen from the first second.
        if (h.deck <= 0.0 && uFar < 0.5) { vec3 to = uFireAt - ro, q = p - ro; float dl = length(to); vec2 w = to.xz / max(length(to.xz), 0.001); float al = dot(q.xz, w), c = length(q.xz - w * al); if (al < length(to.xz)) h.dens *= mix(0.22, 1.0, smoothstep(3.0 * uS, 15.0 * uS, c + 0.35 * max(uFireAt.y - 14.0 * uS - p.y, 0.0))); }
#endif
        float a = 1.0 - exp(-h.dens * dt);
        sum += T * a * light * tone; T *= 1.0 - a;
      } else if (h.gap > dt) dt = min(h.gap * 0.92 + base * 0.5, h.step < 1e3 ? h.step : 900.0);
#ifdef HIGH
      if (h.dens <= 0.0015 && h.step > 1e3 && h.gap <= 34.5 && uCover < 1.0) dt = p.y < 600.0 ? 12.0 : clamp(t * 0.016, 16.0, 80.0);
#endif
      t += dt;
    }
  }
#ifdef HIGH
  if (uCover < 1.0 && ro.y > 900.0 && rd.y < -0.001 && tmax > 3800.0) { float tp = (870.0 - ro.y) / rd.y, k = smoothstep(3800.0, 7600.0, tp); vec2 q = (ro + rd * tp).xz / 1000.0;
    float bands = noise(vec3(q / 9.0, 0.37)).r * 0.6 + noise(vec3(q / 3.1, 0.7)).g * 0.4; bands = mix(bands, 0.5, smoothstep(12000.0, 70000.0, tp));
    sum += T * k * padSky(vec3(rd.x, 0.004, rd.z), uK) * 0.92 * mix(vec3(0.50, 0.55, 0.72), vec3(1.30, 1.16, 1.02), smoothstep(0.30, 0.72, bands)); T *= 1.0 - k; }
#endif
  if (passed) { sum = mix(sum, sum1, fM); T = mix(T, T1, fM); }
  // Nothing leaves here as not-a-number: it would spread through the bloom.
  gl_FragColor = (any(isnan(sum)) || isnan(T)) ? vec4(0.0, 0.0, 0.0, 1.0) : vec4(min(sum, vec3(60.0)), T);
}`;

const DEPTH = /* glsl */ `
uniform highp sampler2D tDepth; uniform vec2 uNearFar;
float dist(vec2 uv){ float z = texture2D(tDepth, uv).r; return uNearFar.x * uNearFar.y / (uNearFar.y - z * (uNearFar.y - uNearFar.x)); }`;
/** The dither pattern of the march is 4 x 4: a box of the same size takes it out, without crossing an edge of the scene. */
const BLUR = /* glsl */ `
precision highp float; uniform sampler2D tIn; uniform vec2 uTexel, uShift; varying vec2 vUv; ${DEPTH}
void main(){ float d0 = dist(vUv + uShift * uTexel); vec4 s = vec4(0.0); float w = 0.0;
  for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) { vec2 uv = vUv + (vec2(float(x), float(y)) + 0.5) * uTexel; uv = (floor(uv / uTexel) + 0.5) * uTexel; float d = dist(uv + uShift * uTexel); float k = abs(d - d0) < 0.08 * d0 || min(d, d0) > 420.0 ? 1.0 : 0.02; s += texture2D(tIn, uv) * k; w += k; }
  gl_FragColor = s / w; }`;
const LAY = /* glsl */ `
precision highp float; uniform sampler2D tScene, tIn; uniform vec2 uTexel, uShift; varying vec2 vUv; ${DEPTH}
void main(){ vec4 scene = texture2D(tScene, vUv); float d0 = dist(vUv);
  vec2 g = vUv / uTexel - 0.5 - uShift, i = floor(g + 0.5), r = g - i; vec4 s = vec4(0.0); float w = 0.0; // nine, with soft weights: no steps along an edge
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 o = vec2(float(x), float(y)); vec2 uv = (i + o + 0.5) * uTexel; vec2 b = max(1.0 - abs(o - r) / 1.5, 0.0); b *= b; float d = dist(uv + uShift * uTexel); float k = (b.x * b.y + 1e-3) * (abs(d - d0) < 0.08 * d0 || min(d, d0) > 420.0 ? 1.0 : 0.004); s += texture2D(tIn, uv) * k; w += k; }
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

const march = (kind: SmokeKind): ShaderMaterial => new ShaderMaterial({
  vertexShader: VERT, fragmentShader: MARCH, depthTest: false, depthWrite: false, defines: kind === 'vapour' ? { VAPOUR: 1 } : kind === 'high' ? { HIGH: 1 } : {},
});
export type SmokeKind = 'vapour' | 'smoke' | 'high';

export class SmokePass extends Pass {
  /** Which of the two is drawn. */
  kind: SmokeKind = 'vapour';
  /** Fraction of the picture's width and height, and the most steps along a ray. */
  private share = 0.5;
  readonly u = {
    uNoise: { value: flat }, tDepth: { value: null as Texture | null }, uInvProj: { value: new Matrix4() }, uWorld: { value: new Matrix4() }, uCam: { value: new Vector3() }, uSize: { value: new Vector2() },
    uBase: { value: new Vector3() }, uGroundY: { value: -2.9 }, uAge: { value: 0 }, uFar: { value: 0 }, uUp: { value: 0 }, uTop: { value: 0 }, uS: { value: 1 }, uTail: { value: 40 }, uSteps: { value: 80 }, uTime: { value: 0 },
    uFire: { value: new Vector3() }, uFireAt: { value: new Vector3() }, uMouth: { value: new Vector3() }, uMouthAt: { value: new Vector3() },
    uSky: { value: new Color() }, uLow: { value: new Color() }, uEast: { value: new Color() }, uEastDir: { value: new Vector3(EAST.x, 0.10, EAST.z).normalize() },
    uVents: { value: [0, 1, 2, 3].map(() => new Vector4()) }, uVentDir: { value: [0, 1, 2, 3].map(() => new Vector3(1, 0, 0)) }, uVent: { value: 1 }, uVentSize: { value: 1 },
    uFrame: FRAME.uFrame, uK: OUT.uK, uHigh: OUT.uHigh, uCover: { value: 0.47 }, uFarSun: { value: 900 }, uWide: { value: 0.1 },
    uNearFar: { value: new Vector2(0.1, 1000) }, tIn: { value: null as Texture | null }, tScene: { value: null as Texture | null }, uTexel: { value: new Vector2() }, uShift: { value: new Vector2() },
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
    this.mats = { vapour: march('vapour'), smoke: march('smoke'), high: march('high') };
    this.blur = new ShaderMaterial({ vertexShader: VERT, fragmentShader: BLUR, depthTest: false, depthWrite: false });
    this.lay = new ShaderMaterial({ vertexShader: VERT, fragmentShader: LAY, depthTest: false, depthWrite: false });
    for (const m of this.all) m.uniforms = this.u;
    this.quad.frustumCulled = false;
    this.stage.add(this.quad);
    void billow().then((t) => { this.u.uNoise.value = t; }, () => console.warn('[launch] textures/launch/billow.bin is missing'));
  }
  private get all(): ShaderMaterial[] { return [this.mats.vapour, this.mats.smoke, this.mats.high, this.blur, this.lay]; }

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
    const n = u.uFrame.value; u.uShift.value.set(n ? ((n * 0.7548776662) % 1) - 0.5 : 0, n ? ((n * 0.5698402910) % 1) - 0.5 : 0);
    const steps = u.uSteps.value;
    if (this.kind === 'high') u.uSteps.value = steps * 1.7;
    this.draw(gl, this.mats[this.kind], this.a);
    u.uSteps.value = steps;
    u.tIn.value = this.a.texture;
    this.draw(gl, this.blur, this.b);
    u.tIn.value = this.b.texture; u.tScene.value = input.texture;
    this.draw(gl, this.lay, this.renderToScreen ? null : output);
    u.tIn.value = null; u.tScene.value = null;
  }
  override dispose(): void { super.dispose(); this.a.dispose(); this.b.dispose(); this.quad.geometry.dispose(); for (const m of this.all) m.dispose(); }
}
