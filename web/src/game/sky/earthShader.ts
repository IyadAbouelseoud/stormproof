// How the Earth is drawn: one ray for each dot of the screen, through real air, to cloud, sea or land.
// NASA's maps give what is where; noise only adds structure finer than a dot of the maps (5 to 10 km).
// Clouds have height, throw shadows and shade themselves. Light is in the same units as the Sun of the space mood,
// so the satellite and the planet stand in one light.
import { CustomBlending, DataTexture, Matrix3, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector3, Vector4 } from 'three';
import { AIR_GLSL, airTables } from './air';
import { noiseBlock } from './textures';

const dot = (r: number, g: number, b: number): DataTexture => { const t = new DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; };
export const BLACK = dot(0, 0, 0);
export const GREY = dot(128, 128, 128);
export const SEA = dot(8, 20, 46);
/** 1 on the satellite is this on the Earth: moods/space.ts, sun.intensity. */
export const SUN_E = 5.2;

export interface EarthDetail { cloudSteps: number; airSteps: number; fine: boolean }
export const EARTH_DETAIL = {
  high: { cloudSteps: 6, airSteps: 11, fine: true },
  medium: { cloudSteps: 3, airSteps: 9, fine: true },
  low: { cloudSteps: 1, airSteps: 7, fine: true },
} satisfies Record<string, EarthDetail>;

/** `fill`: for the picture of the Earth in the satellite's surfaces, this much brighter than life, as a photographer would fill the shadows. */
export function earthMaterial(q: EarthDetail, fill = 0): ShaderMaterial {
  const air = airTables();
  return new ShaderMaterial({
    defines: { CLOUD_STEPS: q.cloudSteps, AIR_STEPS: q.airSteps, ...(q.fine ? { FINE: 1 } : {}), ...(fill ? { FILL: fill.toFixed(2) } : {}) },
    depthTest: false, depthWrite: false, transparent: false,
    // Light is added, and what stands behind (stars, the Sun) is dimmed by the air in front of it.
    blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    uniforms: {
      uDay: { value: SEA }, uRelief: { value: GREY }, uCloud: { value: BLACK }, uLights: { value: BLACK }, uWater: { value: BLACK }, uRegion: { value: GREY },
      uBox: { value: new Vector4(0, 0, 0, 0) }, uHasDay: { value: 0 }, uNoise: { value: noiseBlock() },
      uSunAir: { value: air.sun }, uSoft: { value: air.soft },
      uSun: { value: new Vector3(1, 0, 0) }, uEye: { value: new Vector3(0, 1.08, 0) }, uEye2: { value: 0.16 }, uFix: { value: new Matrix3() },
      uPix: { value: 0.0007 }, uE: { value: SUN_E }, uLamps: { value: 1 }, uAurora: { value: new Vector4(0, 1, 0, 0) }, uKp: { value: 0 },
    },
    vertexShader: /* glsl */ `
      out vec3 vRay;
      void main() {
        gl_Position = vec4(position.xy, 0.0, 1.0);
        vec4 v = inverse(projectionMatrix) * vec4(position.xy, 1.0, 1.0);
        vRay = transpose(mat3(viewMatrix)) * (v.xyz / v.w);
      }`,
    fragmentShader: /* glsl */ `
      precision highp float; precision highp sampler3D;
      uniform sampler2D uDay, uRelief, uCloud, uLights, uWater, uRegion;
      uniform sampler3D uNoise;
      uniform vec4 uBox, uAurora;
      uniform mat3 uFix;
      uniform float uHasDay, uPix, uE, uLamps, uKp;
      in vec3 vRay;
      ${AIR_GLSL}
      const float TOP = 7.0; // km, the highest cloud
      float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      vec2 mapUv(vec3 e) { return vec2(atan(-e.z, e.x) / (2.0 * PI) + 0.5, asin(clamp(e.y, -1.0, 1.0)) / PI + 0.5); }
      vec2 mapGrad(vec3 e, vec3 de) { float c = max(1e-4, e.x * e.x + e.z * e.z); return vec2((e.z * de.x - e.x * de.z) / (2.0 * PI * c), de.y / (PI * sqrt(c))); }
      vec2 gGx, gGy; float gLod; // set once for each dot: the size of a dot on the ground
      // The block repeats. Turned so that no axis of it lies along the ground anywhere near a target, its cut never does:
      // straight on, it drew a square grid over land on the equator at 0 and 90 degrees east.
      const mat3 TURN = mat3(0.4932, 0.6511, -0.5769, -0.8318, 0.5530, -0.0869, 0.2624, 0.5227, 0.8111);
      vec2 fineAt(vec3 e, float f) { e = TURN * e; return textureLod(uNoise, e * f, max(0.0, gLod + log2(f) - 0.7)).rg; }
      float gRift = 0.0; // where a closed deck is torn open: 0 whole, 1 down to the sea
      float gCoast = 0.0; // the map has a thin false line of cloud along every shore
      /**
       * x: how solid the cloud is, y: how high its top stands, 0 to 1. The map is a real day: its fronts, streets and cells
       * and all its greys are kept. Noise only goes on where the map's own dots end, and most of all on edges.
       */
      vec2 cloudAt(vec3 e) {
        float c = textureGrad(uCloud, mapUv(e), gGx, gGy).r;
        c = max(0.0, c - gCoast);
        c -= 0.9 * gRift * smoothstep(0.35, 0.75, c) * c;
        if (c < 0.05) return vec2(0.0, 0.06); // clear sky: nothing for the noise to eat
        #ifdef FINE
          vec2 a = fineAt(e, 173.0), b = fineAt(e.yzx, 611.0);
          float n = 0.62 * a.g + 0.38 * b.g + 0.35 * (a.r - 0.5);
          c = clamp(c + (n - 0.52) * 0.42 * (0.12 + 3.0 * c * (1.0 - c)), 0.0, 1.0);
        #endif
        float solid = pow(smoothstep(0.06, 1.0, c), 1.15); // from a veil one sees through to a thick heart, over the whole range
        return vec2(solid * 0.985, 0.06 + 0.8 * c * (0.3 + 0.7 * c));
      }
      void main() {
        vec3 d = normalize(vRay), s = uSun;
        float b = dot(uEye, d), jit = ign(gl_FragCoord.xy);
        vec2 ground = shell(b, 0.0), air = shell(b, ${'100.0'});
        // The nearest approach stands in for a miss, so that neighbouring dots always agree on where they look.
        bool hit = ground.x < 1e8 && ground.y > 0.0;
        float near = max(-b, 0.0);
        vec3 pNear = uEye + d * (hit ? max(ground.x, 0.0) : near);
        vec3 e0 = uFix * normalize(pNear);
        vec3 dx = dFdx(e0), dy = dFdy(e0);
        if (air.y < 0.0 || air.x > 1e8) discard;
        float t0 = max(air.x, 0.0);
        gGx = mapGrad(e0, dx); gGy = mapGrad(e0, dy);
        gLod = 0.5 * log2(max(1e-14, length(dx) * length(dy))) + 6.0; // in dots of the noise block, for one block to an Earth radius
        float cs = dot(d, s);
        float pr = 0.0596831 * (1.0 + cs * cs);
        const float g = 0.8;
        float pm = 0.1193662 * ((1.0 - g * g) * (1.0 + cs * cs)) / ((2.0 + g * g) * pow(1.0 + g * g - 2.0 * g * cs, 1.5));
        vec3 S = vec3(0.0), T = vec3(1.0), C = vec3(0.0);
        vec3 sFix = uFix * s;

        // ---- clouds: where the ray enters them ----
        #ifndef FILL
          float shore = textureGrad(uWater, mapUv(e0), gGx + vec2(5e-4, 0.0), gGy + vec2(0.0, 1e-3)).r;
          // No deck runs unbroken from edge to edge: long rifts and ponds of clear air, about a quarter of it, thinner around them.
          vec2 r1 = fineAt(e0, 11.0), r2 = fineAt(e0.zxy, 29.0), r3 = fineAt(e0.yzx, 83.0);
          float torn = 0.5 * r1.g + 0.3 * r2.g + 0.2 * r3.g;
          gRift = 1.0 - smoothstep(0.28, 0.46, torn);
          gCoast = 0.62 * smoothstep(0.15, 0.7, 4.0 * shore * (1.0 - shore));
        #endif
        vec2 lid = shell(b, TOP);
        float solid = 0.0, high = 0.0, tc = 0.0;
        if (lid.x < 1e8 && lid.y > 0.0) {
          float end = hit ? ground.x : min(near, lid.y);
          vec3 at = vec3(0.0);
          float was = -1.0, wasLevel = 1.0;
          int stride = dot(normalize(pNear), s) < -0.2 ? 3 : 1; // in the dark there is no relief to see
          for (int i = 0; i < CLOUD_STEPS; i += stride) {
            float level = CLOUD_STEPS == 1 ? 0.35 : 1.0 - (float(i) + 0.75) / float(CLOUD_STEPS); // from the top down
            vec2 k = shell(b, level * TOP);
            float t = k.x < 1e8 ? clamp(k.x, max(lid.x, 0.0), end) : end;
            vec2 c = cloudAt(uFix * normalize(uEye + d * t));
            float over = c.y - level, at1 = level;
            #if CLOUD_STEPS > 1
              // The ray went under a top between two steps: a straight line between them says where.
              if (over > 0.0 && was < 0.0 && c.x > 0.01) {
                at1 = mix(level, wasLevel, over / (over - was));
                k = shell(b, at1 * TOP);
                t = k.x < 1e8 ? clamp(k.x, max(lid.x, 0.0), end) : end;
                vec2 c2 = cloudAt(uFix * normalize(uEye + d * t));
                c = vec2(max(c.x * 0.5, c2.x), c2.y);
              }
            #endif
            float in1 = c.x * smoothstep(-0.05, 0.05, over + (CLOUD_STEPS > 1 ? 0.0 : 0.5));
            was = over; wasLevel = level;
            float w = max(0.0, in1 - solid);
            solid += w; tc += w * t; high += w * min(c.y, at1 + 0.04);
            if (solid > 0.985) break;
          }
          if (solid > 0.001) { tc /= solid; high /= solid; } else tc = end;
        }

        // ---- the air in front ----
        vec3 Sc, Tc;
        // Deep in the night no Sun reaches this air: it only takes light away, and that needs few steps.
        bool deep = dot(normalize(pNear), s) < (hit ? -0.36 : -0.45);
        if (hit) {
          float tg = ground.x;
          float mid = solid > 0.001 ? min(tc, tg) : tg - (tg - t0) * 0.06;
          int N1 = deep ? 3 : (AIR_STEPS + 1) / 2 + 1; int N2 = deep ? 1 : 3;
          for (int i = 0; i < N1; i++) { float x = 1.0 - (float(i) + jit) / float(N1); airStep(b, mid - (mid - t0) * x * x, (mid - t0) * 2.0 * x / float(N1) * RE, d, pr, pm, S, T); }
          Sc = S; Tc = T;
          for (int i = 0; i < N2; i++) airStep(b, mix(mid, tg, (float(i) + 0.5) / float(N2)), (tg - mid) / float(N2) * RE, d, pr, pm, S, T);
        } else {
          float L = max(1e-4, air.y - near), L0 = near - t0;
          Sc = S; Tc = T;
          bool past = false;
          int N = deep ? 6 : AIR_STEPS;
          for (int i = 0; i < N; i++) {
            float x = (float(i) + jit) / float(N) * 2.0 - 1.0;
            float a = 0.25 + 0.75 * abs(x);
            float len = x < 0.0 ? L0 : L;
            if (!past && x > 0.0) { Sc = S; Tc = T; past = true; }
            airStep(b, near + len * x * a, len * (0.25 + 1.5 * abs(x)) * 2.0 / float(N) * RE, d, pr, pm, S, T);
          }
        }

        // ---- the ground ----
        vec3 col = vec3(0.0);
        float lampGlow = 0.0;
        if (hit) {
          vec3 n = normalize(pNear);
          float mu = dot(n, s), muV = max(0.02, -dot(n, d));
          vec2 uv = mapUv(e0);
          vec3 base = textureGrad(uDay, uv, gGx, gGy).rgb;
          float wet = textureGrad(uWater, uv, gGx, gGy).r;
          wet = smoothstep(0.35, 0.65, wet) * uHasDay;
          float stops = textureGrad(uRelief, uv, gGx, gGy).r;
          vec2 q = (uv - uBox.xy) / max(uBox.zw, 1e-5);
          if (uBox.z > 0.0 && q.x > 0.0 && q.y > 0.0 && q.x < 1.0 && q.y < 1.0) {
            vec2 f = smoothstep(0.0, 0.18, q) * smoothstep(0.0, 0.18, 1.0 - q);
            stops = mix(stops, textureGrad(uRegion, q, gGx / uBox.zw, gGy / uBox.zw).r, f.x * f.y);
          }
          vec2 n1 = vec2(0.5), n2 = vec2(0.5);
          #ifdef FINE
            n1 = fineAt(e0, 67.0); n2 = fineAt(e0.yzx, 389.0);
          #endif
          // Blue Marble is made to look bright on paper. Down to what land really gives back, and its greens and sands apart again.
          float l = dot(base, vec3(0.2126, 0.7152, 0.0722));
          vec3 land = max(vec3(0.0), mix(vec3(l), base, 1.12)) * vec3(0.93, 0.97, 0.86);
          // What sets a place apart from the country round it is what the haze and the film take first: the map's own differences
          // over some 200 km, drawn stronger. In brightness only: in colour as well it looks like a map of minerals.
          vec3 round1 = textureGrad(uDay, uv, gGx * 20.0 + vec2(5e-3, 0.0), gGy * 20.0 + vec2(0.0, 1e-2)).rgb;
          land *= pow(clamp((l + 0.01) / (dot(round1, vec3(0.2126, 0.7152, 0.0722)) + 0.01), 0.4, 2.2), 0.55);
          land = pow(land, vec3(1.2)) * 0.8 * exp2((stops - 0.5) * 3.2 * 1.6);
          land *= 1.0 + (n1.r - 0.5) * 0.22 + (n2.g - 0.5) * 0.3;
          // The sea is nearly black; what we see is a little blue from below, shallow water, and the sky in it.
          vec3 sea = vec3(0.0022, 0.0085, 0.024) + max(vec3(0.0), base - vec3(0.004, 0.018, 0.06)) * vec3(0.16, 0.34, 0.42);
          vec3 alb = mix(land, sea, wet);

          // Shadows of the clouds, thrown away from the Sun.
          float el = max(mu, 0.035);
          vec3 st = normalize(sFix - e0 * mu + 1e-5);
          float shade = 1.0;
          #if CLOUD_STEPS > 1
          if (mu > -0.05) {
            float r1 = min(2.2 / el, 60.0), r2 = min(7.0 / el, 200.0);
            vec2 c1 = cloudAt(normalize(e0 + st * r1 / RE)), c2 = cloudAt(normalize(e0 + st * r2 / RE));
            shade = (1.0 - 0.72 * c1.x * smoothstep(0.05, 0.3, c1.y)) * (1.0 - 0.72 * c2.x * smoothstep(0.35, 0.7, c2.y));
          }
          #endif
          vec3 sunG = sunAir(0.0, mu) * uE;
          sunG = mix(sunG, vec3(dot(sunG, vec3(0.2126, 0.7152, 0.0722))), 0.6 * smoothstep(0.10, 0.42, mu)); // the daylight setting, see below
          // Low light picks out the ground: noise leans towards or away from it.
          #ifdef FINE
            float lean = (fineAt(e0 + st * 0.0012, 389.0).r - fineAt(e0 - st * 0.0012, 389.0).r) * (1.0 - wet);
          #else
            float lean = 0.0;
          #endif
          float face = max(0.0, mu + lean * 0.5 * smoothstep(0.7, 0.05, mu) * step(0.0, mu + 0.02));
          vec3 sky = softAir(0.0, mu) * PI * uE;
          col = alb / PI * (sunG * face * shade + sky);

          // The Sun in the sea: how many wavelets lean just the right way (Cox and Munk 1954), rougher where the wind blows.
          vec3 h = normalize(s - d);
          float ch = dot(n, h), c2h = ch * ch;
          float wind = 4.5 + 4.0 * smoothstep(0.1, 0.9, n1.r) + 1.5 * n2.r;
          float var = 0.003 + 0.00512 * wind;
          float facet = exp(-(1.0 - c2h) / (c2h * var)) / (PI * var * c2h * c2h);
          float fres = 0.02 + 0.98 * pow(1.0 - max(0.0, dot(h, s)), 5.0);
          float gl = facet * fres / (4.0 * max(muV, 0.12)) * max(mu, 0.0) / (max(mu, 0.0) + 0.22); // low light: the waves stand in each other's shadow
          col += wet * shade * sunG * gl / (1.0 + gl * 1.3) * smoothstep(-0.01, 0.06, mu) * (0.75 + 0.5 * n2.g);
          float skyF = 0.02 + 0.98 * pow(1.0 - muV, 5.0) * 0.35;
          col += wet * skyF * softAir(2.0, mu) * uE * 1.4;

          // Lamps, on the dark side only. The map's dots are 5 km: noise breaks them into streets.
          float dark = smoothstep(0.02, -0.1, mu);
          if (dark > 0.0) {
            float lamp = textureGrad(uLights, uv, gGx, gGy).r;
            lampGlow = textureLod(uLights, uv, 5.0).r;
            float wide = textureGrad(uLights, uv, gGx * 3.0 + vec2(4e-4, 0.0), gGy * 3.0 + vec2(0.0, 4e-4)).r;
            // A town fades out into its own glow; only a city's heart burns white.
            lamp = 0.62 * lamp * mix(lamp, wide, 0.55) + 1.5 * pow(lamp * wide, 2.0) + 0.05 * wide * wide;
            float street = fineAt(e0.zxy, 1100.0).g;
            lamp *= 0.16 + 1.2 * n2.g * n2.g + 1.7 * street * street * street;
            col += dark * uLamps * lamp * mix(vec3(1.0, 0.50, 0.17), vec3(1.0, 0.84, 0.62), smoothstep(0.2, 1.1, lamp)) * 1.5;
            col += alb * vec3(0.0011, 0.0013, 0.0018) * dark; // starlight and airglow: only just not black
          }
        }
        // Orbit photographs are taken through a haze filter: looking down, two thirds of the blue veil go; towards the limb it is all there.
        float haze = hit ? mix(1.0, 0.36, smoothstep(0.03, 0.34, -dot(normalize(pNear), d))) : 1.0;
        vec3 clear = haze * (hit ? vec3(0.90, 1.07, 0.92) : vec3(1.0)); // blue haze over red sand must go to white, not to pink
        S *= clear; Sc *= clear; T = pow(T, vec3(haze)); Tc = pow(Tc, vec3(haze));
        // The camera is set for daylight as it falls on the ground, where it has already lost some blue on the way down. Near the
        // line between day and night the setting stays and the red shows.
        float noon = smoothstep(0.10, 0.42, dot(normalize(pNear), s));
        Tc = mix(Tc, vec3(dot(Tc, vec3(0.2126, 0.7152, 0.0722))), 0.8 * noon);
        vec3 back = col * T + S * uE;

        // ---- the clouds themselves ----
        if (solid > 0.001) {
          vec3 pc = uEye + d * tc, nc = normalize(pc), ec = uFix * nc;
          float mu = dot(nc, s), el = max(mu, 0.03), hk = high * TOP;
          vec3 st = normalize(sFix - ec * mu + 1e-5);
          float open = 1.0, slope = 0.0;
          #if CLOUD_STEPS > 1
          if (mu > -0.1) { // no shadows where there is no Sun
            const float r1 = 5.0, r2 = 17.0;
            vec2 c1 = cloudAt(normalize(ec + st * r1 / RE)), c2 = cloudAt(normalize(ec + st * r2 / RE));
            open = exp(-1.1 * max(0.0, c1.y * TOP - hk - r1 * el) - 0.7 * max(0.0, c2.y * TOP - hk - r2 * el));
            slope = clamp((hk - c1.y * TOP) / r1, -0.7, 1.0);
          }
          #endif
          vec3 sunC = sunAir(hk + 0.3, mu) * uE;
          sunC = mix(sunC, vec3(dot(sunC, vec3(0.2126, 0.7152, 0.0722))) * vec3(0.985, 1.0, 1.01), 0.9 * noon) * (1.0 + 0.12 * noon);
          float lit = max(0.0, max(mu, 0.0) + slope * 0.42 * sqrt(max(0.0, 1.0 - mu * mu)));
          // Thin cloud lets light through, thick cloud sends it back.
          float white = mix(0.46, 0.80, smoothstep(0.1, 0.8, high));
          #ifdef FINE
            vec2 g0 = fineAt(ec, 37.0), g1 = fineAt(ec.zxy, 173.0), g2 = fineAt(ec.yzx, 611.0);
            // A solid deck is one white in the map: long swells and folds give it a surface again.
            white *= 0.64 + 0.34 * g0.g + 0.16 * (g0.r - 0.5) + 0.18 * g1.g + 0.12 * g2.g; // folds in the tops, too small to throw shadows of their own
          #endif
          float ahead = 1.0 + 0.9 * pow(max(cs, 0.0), 4.0) * (1.0 - solid * 0.6);
          vec3 c = white / PI * (sunC * lit * mix(0.32, 1.0, open) * ahead + softAir(hk, mu) * PI * uE * (0.75 + 0.5 * high) * (1.0 + 0.5 * noon));
          float dark = smoothstep(0.02, -0.12, mu);
          c += dark * white * (vec3(0.0011, 0.0013, 0.0018) + uLamps * lampGlow * lampGlow * vec3(0.12, 0.06, 0.02));
          back = mix(back, c * Tc + Sc * uE + (hit ? vec3(0.0) : (S - Sc) * uE * (1.0 - solid)), solid);
          if (!hit) T *= 1.0 - solid;
        }
        // ---- the air's own faint light at night, 95 km up: a thin line above the dark limb ----
        vec2 glow = shell(b, 95.0);
        if (!hit && glow.x < 1e8) {
          float low = airHeight(b, near);
          float k = exp(-pow((low - 88.0) / 7.0, 2.0)) + 0.35 * smoothstep(20.0, 80.0, low) * step(low, 95.0);
          float muN = dot(normalize(pNear), s);
          back += vec3(0.0022, 0.0034, 0.0016) * k * smoothstep(-0.05, -0.3, muN);
        }
        // ---- light of the aurora on what lies under it ----
        if (uKp > 3.0) {
          float mlat = asin(clamp(abs(dot(e0, uAurora.xyz)), 0.0, 1.0)) * 57.29578;
          float band = exp(-pow((mlat - uAurora.w) / (2.2 + 0.25 * uKp), 2.0)) * smoothstep(3.0, 8.0, uKp);
          float muN = dot(normalize(pNear), s);
          back += vec3(0.0012, 0.0085, 0.0036) * band * smoothstep(-0.05, -0.2, muN) * (hit ? 0.35 + solid : 0.3)
          #ifdef FILL
            * 0.8 // here the curtains themselves are missing
          #endif
          ;
        }
        float through = hit ? 0.0 : dot(T, vec3(0.3333));
        #ifdef FILL
          back *= mix(FILL, FILL * 0.3, smoothstep(-0.05, 0.25, dot(normalize(uEye), s))); // by day the dark side stays dark
        #endif
        gl_FragColor = vec4(max(back, 0.0), 1.0 - through);
      }`,
  });
}
