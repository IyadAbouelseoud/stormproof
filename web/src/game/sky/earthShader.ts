// How the Earth is drawn: one ray for each dot of the screen, through real air, to cloud, sea or land.
// NASA's maps give what is where; noise only adds structure finer than a dot of the maps (5 to 10 km).
// Clouds have height, throw shadows and shade themselves. Light is in the same units as the Sun of the space mood,
// so the satellite and the planet stand in one light.
import { Color, CustomBlending, DataTexture, Matrix3, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector3, Vector4 } from 'three';
import { FRAME } from '../look/temporal';
import { AIR_GLSL, airTables } from './air';
import { noiseBlock } from './textures';

const dot = (r: number, g: number, b: number): DataTexture => { const t = new DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; };
export const BLACK = dot(0, 0, 0);
export const GREY = dot(128, 128, 128);
export const SEA = dot(8, 20, 46);
/** 1 on the satellite is this on the Earth: moods/space.ts, sun.intensity. */
export const SUN_E = 5.2;

/** `rich`: thin high cloud, waves and folds that throw light and shade, the parts that cost the most. */
export interface EarthDetail { cloudSteps: number; airSteps: number; fine: boolean; rich: boolean }
export const EARTH_DETAIL = {
  high: { cloudSteps: 5, airSteps: 8, fine: true, rich: true },
  medium: { cloudSteps: 3, airSteps: 7, fine: true, rich: false },
  low: { cloudSteps: 1, airSteps: 7, fine: true, rich: false },
} satisfies Record<string, EarthDetail>;

/** `fill`: for the picture of the Earth in the satellite's surfaces, this much brighter than life, as a photographer would fill the shadows. */
export function earthMaterial(q: EarthDetail, fill = 0): ShaderMaterial {
  const air = airTables();
  return new ShaderMaterial({
    defines: { CLOUD_STEPS: q.cloudSteps, AIR_STEPS: q.airSteps, ...(q.fine ? { FINE: 1 } : {}), ...(q.rich ? { RICH: 1 } : {}), ...(fill ? { FILL: fill.toFixed(2) } : {}) },
    depthTest: false, depthWrite: false, transparent: false,
    // Light is added, and what stands behind (stars, the Sun) is dimmed by the air in front of it.
    blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    uniforms: {
      uDay: { value: SEA }, uRelief: { value: GREY }, uCloud: { value: BLACK }, uLights: { value: BLACK }, uWater: { value: BLACK }, uRegion: { value: GREY },
      uBox: { value: new Vector4(0, 0, 0, 0) }, uHasDay: { value: 0 }, uNoise: { value: noiseBlock() },
      uSunAir: { value: air.sun }, uSoft: { value: air.soft },
      uSun: { value: new Vector3(1, 0, 0) }, uEye: { value: new Vector3(0, 1.08, 0) }, uEye2: { value: 0.16 }, uFix: { value: new Matrix3() },
      uPix: { value: 0.0007 }, uE: { value: SUN_E }, uLamps: { value: 1 }, uAurora: { value: new Vector4(0, 1, 0, 0) }, uKp: { value: 0 },
      uMoon: { value: new Vector3(0, -1, 0) }, uMoonE: { value: new Color(0, 0, 0) }, uBolt: { value: [new Vector4(), new Vector4(), new Vector4()] }, uDrift: { value: 0 }, uStar: { value: 1 }, uFrame: FRAME.uFrame,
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
      uniform float uHasDay, uPix, uE, uLamps, uKp, uDrift, uFrame, uStar;
      uniform vec3 uMoon, uMoonE; uniform vec4 uBolt[3];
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
      // It is also bent a little, or a low Sun shows it as weave: the same lump every 16 km.
      vec2 fineAt(vec3 e, float f) { e = TURN * e; e += 0.0024 * sin(e.yzx * 83.0 + e.zxy * 47.0) + 0.0008 * sin(e.zxy * 311.0 + e.yzx * 173.0); return textureLod(uNoise, e * f, max(0.0, gLod + log2(f) - 0.7)).rg; }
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
          float n = mix(0.62 * a.g + 0.38 * b.g + 0.35 * (a.r - 0.5), 0.52, smoothstep(0.6, 1.6, uEye2));
          c = clamp(c + (n - 0.52) * 0.42 * (0.12 + 3.0 * c * (1.0 - c)), 0.0, 1.0);
        #endif
        float solid = pow(smoothstep(0.06, 1.0, c), 1.15); // from a veil one sees through to a thick heart, over the whole range
        return vec2(solid * 0.985, 0.06 + 0.8 * c * (0.3 + 0.7 * c));
      }
      /** Kilometres of the ray that lie between two heights, on this side of the Earth only when it ends on the ground. */
      float between(float b, float low, float top, bool hit) {
        vec2 a = shell(b, low), z = shell(b, top);
        if (z.x > 1e8) return 0.0;
        float near = max(z.x, 0.0);
        if (hit) return max(0.0, a.x - near) * RE;
        return max(0.0, z.y - near - (a.x > 1e8 ? 0.0 : a.y - max(a.x, 0.0))) * RE;
      }
      vec3 hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
      /** Lamps as points: balls strewn through space, cut by the ground, so that no two are the same size. size: km from one to the next; wide: km to a dot of the screen. */
      vec3 lampsAt(vec3 e, float size, float wide, float lamp) {
        vec3 p = e * RE / size, i = floor(p), h = hash3(i), k = hash3(i + 71.7);
        float w = clamp(wide / size, 0.02, 1.0), r = 0.10 + 0.24 * k.x * k.x, d = length(fract(p) - 0.32 - 0.36 * h);
        float on = 1.0 - smoothstep(r - w * 0.5, r + w, d);
        on = mix(on * (0.35 + 1.5 * k.y * k.y), 0.09, smoothstep(0.35, 0.9, w)) * smoothstep(k.z - 0.12, k.z + 0.12, lamp) * smoothstep(0.03, 0.16, lamp);
        // Old sodium, then white, and here and there a cold one.
        return on * (h.x < 0.62 ? vec3(1.0, 0.47, 0.13) : h.x < 0.92 ? vec3(1.0, 0.80, 0.56) : vec3(0.72, 0.88, 1.0));
      }
      /** Lightning inside the cloud at a place: a hot core and a wide glow round it. */
      float boltAt(vec3 e) {
        float k = 0.0;
        for (int i = 0; i < 3; i++) if (uBolt[i].w > 0.002) { vec3 q = (e - uBolt[i].xyz) * RE; float r2 = dot(q, q); k += uBolt[i].w * (exp(-r2 / 180.0) + 0.16 * exp(-r2 / 2600.0)); }
        return k;
      }
      void main() {
        vec3 d = normalize(vRay), s = uSun;
        float b = dot(uEye, d), jit = fract(ign(gl_FragCoord.xy) + uFrame * 0.618034); // the frames melt together (look/temporal.ts): few steps, another start each time
        vec2 ground = shell(b, 0.0), air = shell(b, ${'100.0'});
        // The nearest approach stands in for a miss, so that neighbouring dots always agree on where they look.
        bool hit = ground.x < 1e8 && ground.y > 0.0;
        float near = max(-b, 0.0);
        vec3 pNear = uEye + d * (hit ? max(ground.x, 0.0) : near);
        vec3 e0 = uFix * normalize(pNear);
        vec3 dx = dFdx(e0), dy = dFdy(e0);
        vec2 faint = shell(b, 290.0); // the air's own light at night reaches higher than its haze
        if (faint.y < 0.0 || faint.x > 1e8) discard;
        bool haveAir = air.y > 0.0 && air.x < 1e8;
        float t0 = haveAir ? max(air.x, 0.0) : near;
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
          gRift = (1.0 - smoothstep(0.28, 0.46, torn)) * (1.0 - smoothstep(0.6, 1.6, uEye2)); // from far off the map's own cloud is fine enough
          gCoast = 0.62 * smoothstep(0.15, 0.7, 4.0 * shore * (1.0 - shore));
        #endif
        vec2 lid = shell(b, TOP);
        float solid = 0.0, high = 0.0, tc = 0.0;
        if (lid.x < 1e8 && lid.y > 0.0) {
          float end = hit ? ground.x : min(near, lid.y);
          vec3 at = vec3(0.0);
          float was = -1.0, wasLevel = 1.0;
          int stride = dot(normalize(pNear), s) < -0.2 ? 2 : 1; // moonlight shows less relief than the Sun
          for (int i = 0; i < CLOUD_STEPS; i += stride) {
            float level = CLOUD_STEPS == 1 ? 0.35 : 1.0 - (float(i) + 0.35 + 0.65 * jit) / float(CLOUD_STEPS); // from the top down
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
        vec3 Sc = vec3(0.0), Tc = vec3(1.0);
        // Deep in the night no Sun reaches this air: it only takes light away, and that needs few steps.
        bool deep = dot(normalize(pNear), s) < (hit ? -0.36 : -0.45);
        if (hit) {
          float tg = ground.x;
          float mid = solid > 0.001 ? min(tc, tg) : tg - (tg - t0) * 0.06;
          int N1 = deep ? 3 : (AIR_STEPS + 1) / 2 + 1; int N2 = deep ? 1 : 3;
          for (int i = 0; i < N1; i++) { float x = 1.0 - (float(i) + jit) / float(N1); airStep(b, mid - (mid - t0) * x * x, (mid - t0) * 2.0 * x / float(N1) * RE, d, pr, pm, S, T); }
          Sc = S; Tc = T;
          for (int i = 0; i < N2; i++) airStep(b, mix(mid, tg, (float(i) + 0.5) / float(N2)), (tg - mid) / float(N2) * RE, d, pr, pm, S, T);
        } else if (haveAir) {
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
          vec2 n1 = vec2(0.5), n2 = vec2(0.5), bend = vec2(0.0);
          #ifdef FINE
            n1 = fineAt(e0, 67.0); n2 = fineAt(e0.yzx, 389.0);
            // The map's dots are 5 to 10 km. Its own edges and colours are bent a little inside that size, so that a shore or
            // the rim of a lava field is ragged as in nature instead of a blur. Nothing moves further than one dot.
            bend = vec2(n1.r + 0.5 * n2.r - 0.75, fineAt(e0.zxy, 131.0).r - 0.5) * 0.45e-4 * vec2(1.0 / max(0.15, sqrt(1.0 - e0.y * e0.y)), 2.0);
            uv += bend;
          #endif
          vec3 base = textureGrad(uDay, uv, gGx, gGy).rgb;
          float wet = textureGrad(uWater, uv + 2.5 * bend, gGx, gGy).r;
          wet = smoothstep(0.35, 0.65, wet) * uHasDay;
          float stops = textureGrad(uRelief, uv, gGx, gGy).r;
          vec2 q = (uv - uBox.xy) / max(uBox.zw, 1e-5);
          if (uBox.z > 0.0 && q.x > 0.0 && q.y > 0.0 && q.x < 1.0 && q.y < 1.0) {
            vec2 f = smoothstep(0.0, 0.18, q) * smoothstep(0.0, 0.18, 1.0 - q);
            stops = mix(stops, textureGrad(uRegion, q, gGx / uBox.zw, gGy / uBox.zw).r, f.x * f.y);
          }
          // Blue Marble is made to look bright on paper. Down to what land really gives back, and its greens and sands apart again.
          float l = dot(base, vec3(0.2126, 0.7152, 0.0722));
          vec3 land = max(vec3(0.0), mix(vec3(l), base, 1.12)) * vec3(0.93, 0.97, 0.86);
          // What sets a place apart from the country round it is what the haze and the film take first: the map's own differences
          // over some 200 km, drawn stronger. In brightness only: in colour as well it looks like a map of minerals.
          vec3 round1 = textureGrad(uDay, uv, gGx * 20.0 + vec2(5e-3, 0.0), gGy * 20.0 + vec2(0.0, 1e-2)).rgb;
          land *= pow(clamp((l + 0.01) / (dot(round1, vec3(0.2126, 0.7152, 0.0722)) + 0.01), 0.4, 2.2), 0.55);
          land = pow(land, vec3(1.2)) * 0.8 * exp2((stops - 0.5) * 3.2 * 1.6);
          // Grain below the map's dots, strongest where the map itself is broken ground, weak on sand seas and salt.
          float broken = 0.45 + 1.1 * min(1.0, abs(l / (dot(round1, vec3(0.2126, 0.7152, 0.0722)) + 0.01) - 1.0) * 2.0 + abs(stops - 0.5) * 3.0);
          // Creased, as running water leaves it: the noise's own valleys, not its lumps.
          float crease = 1.0 - abs(2.0 * n1.r - 1.0) * 1.6, crease2 = 1.0 - abs(2.0 * n2.r - 1.0) * 1.6;
          land *= 1.0 + broken * ((0.45 - crease) * 0.13 + (0.45 - crease2) * 0.13);
          // The sea is nearly black; what we see is a little blue from below, shallow water, and the sky in it.
          vec3 sea = vec3(0.0022, 0.0085, 0.024) + max(vec3(0.0), base - vec3(0.004, 0.018, 0.06)) * vec3(0.16, 0.34, 0.42);
          #ifndef FILL
            // Currents and bloom: broad soft swirls, greener where the map says shallow or rich, darker over the deeps.
            float swirl = 0.55 * r1.r + 0.45 * r2.g - 0.5;
            sea *= 1.0 + 0.9 * swirl;
            sea += vec3(-0.0006, 0.0022, 0.0006) * clamp(0.5 + 2.5 * (r1.g - 0.5) + swirl, 0.0, 1.2);
          #endif
          vec3 alb = mix(land, sea, wet);

          // Shadows of the clouds, thrown away from the Sun.
          float el = max(mu, 0.035);
          vec3 st = normalize(sFix - e0 * mu + 1e-5);
          float shade = 1.0;
          #if CLOUD_STEPS > 1
          if (mu > -0.05) {
            float r1 = min(2.2 / el, 60.0), r2 = min(7.0 / el, 200.0);
            vec2 c1 = cloudAt(normalize(e0 + st * r1 / RE)), c2 = cloudAt(normalize(e0 + st * r2 / RE));
            shade = (1.0 - 0.8 * c1.x * smoothstep(0.05, 0.3, c1.y)) * (1.0 - 0.76 * c2.x * smoothstep(0.3, 0.62, c2.y));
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
          float face = max(0.0, mu + lean * broken * mix(0.5, 0.2, smoothstep(0.05, 0.6, mu)) * sqrt(max(0.0, 1.0 - mu * mu)) * step(0.0, mu + 0.02));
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
          // Slicks and gusts: the patch is not even. Long smooth lanes shine in its heart and go dark at its edge.
          float slick = 1.0;
          #ifdef RICH
            float lane = fineAt(e0 * vec3(1.0, 2.6, 1.0) + 0.02 * r1.r, 47.0).g;
            slick = 0.82 + 0.3 * smoothstep(0.1, 0.9, lane);
          #endif
          col += wet * shade * sunG * slick * gl / (1.0 + gl * 0.9) * smoothstep(-0.01, 0.06, mu) * (0.88 + 0.24 * n2.g);
          float skyF = 0.02 + 0.98 * pow(1.0 - muV, 5.0) * 0.35;
          col += wet * skyF * softAir(2.0, mu) * uE * 1.4;

          // The blue hour: light of the bright sky beyond the horizon, stronger than life, so that the dawn has a ground to rise over.
          col += (0.7 * alb + 0.3 * dot(alb, vec3(0.3333)) + 0.004) * uE * vec3(0.0055, 0.0085, 0.0150) * smoothstep(-0.34, -0.02, mu) * (1.0 - smoothstep(0.0, 0.2, mu));

          // The night side: moonlight on land and sea, and the lamps. The map of lamps has dots of 5 km: noise breaks them into streets.
          float dark = smoothstep(0.02, -0.1, mu);
          if (dark > 0.0) {
            float muM = dot(n, uMoon);
            col += dark * alb / PI * uMoonE * max(muM, 0.0) * mix(vec3(0.75, 0.85, 1.15), vec3(1.5, 0.75, 0.42), wet) * (1.0 + broken * lean * (1.0 - wet));
            vec3 hm = normalize(uMoon - d);
            float cm = max(dot(n, hm), 0.02), c2m = cm * cm, varM = var * 1.3;
            float shine = exp(-(1.0 - c2m) / (c2m * varM)) / (PI * varM * c2m * c2m) * (0.02 + 0.98 * pow(1.0 - max(0.0, dot(hm, uMoon)), 5.0)) / (4.0 * max(muV, 0.12));
            col += dark * wet * uMoonE * shine * smoothstep(0.0, 0.15, muM) * (0.6 + 0.8 * n2.g) * 1.6;
            float lamp = textureGrad(uLights, uv, gGx, gGy).r;
            // Light spilt into the damp air over a town, near and far: what makes a city glow instead of being drawn in lines.
            float halo1 = textureGrad(uLights, uv, gGx + vec2(5e-4, 0.0), gGy + vec2(0.0, 1e-3)).r;
            float halo2 = textureLod(uLights, uv, 4.3).r;
            lampGlow = 0.45 * halo1 + 0.55 * halo2;
            #ifdef FINE
              float wideKm = max(length(dx), length(dy)) * RE, dense = clamp(lamp * 1.1 + 0.25 * halo1, 0.0, 1.0);
              vec3 pts = lampsAt(e0, 9.0, wideKm, dense * 1.2) * 1.5 + lampsAt(e0.zxy, 3.4, wideKm, dense) * 1.1;
              // Roads: threads along the valleys of the noise, between the towns only.
              float road = smoothstep(0.075, 0.0, abs(fineAt(e0.yzx, 240.0).r - 0.5)) * smoothstep(0.03, 0.22, halo1) * (0.4 + 0.6 * n2.g);
              vec3 town = pts * (0.25 + 1.6 * lamp) + vec3(1.0, 0.52, 0.18) * (road * 0.14 + 0.16 * lamp * lamp + 0.16 * halo1 * halo1 + 0.40 * pow(halo2, 3.0) + 0.02 * halo2);
            #else
              vec3 town = vec3(1.0, 0.58, 0.26) * lamp * halo1;
            #endif
            col += dark * uLamps * town / (1.0 + 0.5 * dot(town, vec3(0.3333)));
            col += (mix(vec3(dot(alb, vec3(0.3, 0.5, 0.2))), alb, 0.3) + 0.004) * vec3(0.0013, 0.0021, 0.0036) * uStar * (1.0 + 1.6 * (1.0 - wet)) * dark; // starlight and airglow: land just readable between its towns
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
          bool moonlit = mu < -0.1;
          float muM = dot(nc, uMoon), slopeM = 0.0;
          #if CLOUD_STEPS > 1
          if (moonlit && uMoonE.g > 0.002) {
            vec3 sm = normalize(uFix * uMoon - ec * muM + 1e-5);
            slopeM = clamp((hk - cloudAt(normalize(ec + sm * 7.0 / RE)).y * TOP) / 6.0, -0.8, 1.0);
          }
          if (!moonlit) { // no shadows where there is no Sun
            const float r1 = 5.0, r2 = 17.0;
            vec2 c1 = cloudAt(normalize(ec + st * r1 / RE)), c2 = cloudAt(normalize(ec + st * r2 / RE));
            open = exp(-1.1 * max(0.0, c1.y * TOP - hk - r1 * el) - 0.7 * max(0.0, c2.y * TOP - hk - r2 * el));
            slope = clamp((hk - c1.y * TOP) / r1, -0.7, 1.0);
          }
          #endif
          vec3 sunC = sunAir(hk + 0.3, mu) * uE;
          sunC = mix(sunC, vec3(dot(sunC, vec3(0.2126, 0.7152, 0.0722))) * vec3(0.985, 1.0, 1.01), 0.9 * noon) * (1.0 + 0.12 * noon);
          vec2 g1 = vec2(0.5), g2 = vec2(0.5);
          float puff = 0.0;
          #ifdef FINE
            g1 = fineAt(ec.zxy, 173.0); g2 = fineAt(ec.yzx, 611.0);
            #ifdef RICH
              // Heaps and hollows too small for the map lean to the light or away from it.
              vec3 to = moonlit ? normalize(uFix * uMoon - ec * muM + 1e-5) : st;
              vec3 eh = ec + to * 2.4 / RE, el2 = ec + to * 0.8 / RE;
              puff = (g1.g - fineAt(eh.zxy, 173.0).g) * 0.85 + (g2.g - fineAt(el2.yzx, 611.0).g) * 0.5;
              puff *= smoothstep(0.08, 0.4, high) * (0.25 + 1.3 * smoothstep(0.3, 0.7, fineAt(ec, 29.0).r)); // some decks are smooth, some boil
            #endif
          #endif
          float lit = max(0.0, max(mu, 0.0) + (slope * 0.46 + puff * 0.75) * sqrt(max(0.0, 1.0 - mu * mu)));
          // Thin cloud lets light through, thick cloud sends it back.
          float white = mix(0.46, 0.80, smoothstep(0.1, 0.8, high));
          #ifdef FINE
            vec2 g0 = fineAt(ec, 37.0);
            // A solid deck is one white in the map: long swells and folds give it a surface again.
            white *= 0.64 + 0.34 * g0.g + 0.16 * (g0.r - 0.5) + 0.18 * g1.g + 0.12 * g2.g; // folds in the tops, too small to throw shadows of their own
          #endif
          float ahead = 1.0 + 0.9 * pow(max(cs, 0.0), 4.0) * (1.0 - solid * 0.6);
          vec3 c = white / PI * (sunC * lit * mix(0.32, 1.0, open) * ahead + softAir(hk, mu) * PI * uE * (0.75 + 0.5 * high) * (1.0 + 0.5 * noon));
          float dark = smoothstep(0.02, -0.12, mu);
          c += dark * white * vec3(0.0016, 0.0021, 0.0030) * uStar * (0.6 + 0.8 * high);
          c += dark * white / PI * uMoonE * max(0.0, max(muM, 0.0) + (slopeM * 0.36 + puff * 0.5) * sqrt(max(0.0, 1.0 - muM * muM))) * smoothstep(-0.02, 0.08, muM);
          c += white * uE * vec3(0.0060, 0.0080, 0.0135) * (0.4 + 1.2 * high) * smoothstep(-0.34, -0.02, mu) * (1.0 - smoothstep(0.0, 0.2, mu));
          // A city under cloud: its light soaks through and spreads.
          c += dark * uLamps * vec3(1.0, 0.56, 0.24) * (0.5 * lampGlow * lampGlow + 0.05 * lampGlow) * (1.15 - high);
          c += dark * vec3(0.72, 0.82, 1.25) * boltAt(ec) * (0.25 + 1.5 * g1.g * g1.g) * smoothstep(0.15, 0.7, high + 0.2) * 3.0;
          back = mix(back, c * Tc + Sc * uE + (hit ? vec3(0.0) : (S - Sc) * uE * (1.0 - solid)), solid);
          if (!hit) T *= 1.0 - solid;
        }
        #ifdef RICH
          // ---- thin ice cloud, 11 km up: combed by the wind, seen only where it catches the light ----
          vec2 ice = shell(b, 11.0);
          if (ice.x < 1e8 && ice.x > 0.0) {
            vec3 pi1 = uEye + d * ice.x, ni = normalize(pi1), ei = uFix * ni;
            float muI = dot(ni, s);
            if (muI > -0.08) {
              vec2 w0 = fineAt(ei, 5.0);
              float comb = fineAt(ei * vec3(1.0, 2.4, 1.0) + 0.012 * w0.r, 13.0).r * 0.55 + fineAt(ei * vec3(1.0, 3.0, 1.0) + 0.012 * w0.g, 37.0).r * 0.45;
              float veil = smoothstep(0.48, 0.8, w0.r) * smoothstep(0.3, 0.9, comb) * 0.075 * smoothstep(0.00012, 0.0005, uPix); // a long lens looks between it
              vec3 sunI = sunAir(11.0, muI) * uE;
              sunI = mix(sunI, vec3(dot(sunI, vec3(0.2126, 0.7152, 0.0722))), 0.9 * noon);
              back = mix(back, 0.62 / PI * (sunI * (0.25 + 0.75 * max(muI, 0.0)) + softAir(11.0, muI) * PI * uE) * mix(vec3(1.0), Tc, 0.8) + Sc * uE * 0.8, veil * (hit ? 1.0 : 0.6));
            }
          }
        #endif
        // ---- the rim where the Sun comes up or goes: its light runs far along the air, orange below, then gold, then white-blue ----
        float muR = dot(normalize(pNear), s), graze = smoothstep(-0.10, 0.0, muR) * (1.0 - smoothstep(0.06, 0.30, muR));
        if (graze > 0.0) {
          float lowR = hit ? 0.0 : airHeight(b, near), arc = 0.75 * exp(-(1.0 - cs) * 9.0) + 0.9 * exp(-(1.0 - cs) * 90.0);
          vec3 hue = mix(mix(vec3(1.0, 0.27, 0.05), vec3(1.0, 0.62, 0.22), smoothstep(3.0, 15.0, lowR)), vec3(0.50, 0.70, 1.0), smoothstep(14.0, 34.0, lowR));
          float deepAir = hit ? exp(-max(0.0, -dot(normalize(pNear), d)) * 16.0) * (1.0 - 0.5 * solid) : exp(-max(0.0, lowR - 6.0) / 13.0);
          back += uE * hue * arc * graze * deepAir * 0.05;
        }
        // ---- the air's own light at night: green oxygen in a thin shell, orange sodium under it, a red veil far above ----
        float muN = dot(normalize(pNear), s), late = smoothstep(-0.05, -0.32, muN);
        if (late > 0.0) {
          float ripple = 1.0;
          #ifndef FILL
            ripple = 0.72 + 0.56 * textureLod(uNoise, TURN * (uFix * normalize(uEye + d * near)) * 7.0 + vec3(uDrift * 0.002), 1.0).g;
          #endif
          float line = airHeight(b, near); // where the ray passes the shell edge-on it is brightest; under it the glow thins out
          float green = (0.7 * between(b, 91.0, 96.0, hit) + 0.3 * between(b, 86.0, 101.0, hit)) * (hit ? 0.5 : 0.3 + 0.7 * exp(-max(0.0, 90.0 - line) / 12.0)), gold = between(b, 78.0, 90.0, hit), red = between(b, 190.0, 285.0, hit);
          // The shells lie below her: looking up there is none, or their far side behind the camera hangs overhead as a lid.
          float down = 1.0 - smoothstep(0.0, 0.04, dot(d, normalize(uEye))); green *= down; gold *= down; red *= down;
          back += late * (hit ? 0.55 : 1.0) * (vec3(0.30, 1.0, 0.34) * green * 2.9e-5 * ripple + vec3(1.0, 0.42, 0.16) * gold * 0.20e-5 + vec3(1.0, 0.20, 0.14) * red * 0.075e-5);
          // Moonlight in the air: the limb is blue at night too, only faintly.
          float low = airHeight(b, near), thick = hit ? 1.0 - exp(-0.11 / max(0.03, -dot(normalize(pNear), d))) : exp(-low / 9.0);
          back += late * uMoonE * vec3(0.05, 0.095, 0.18) * thick * (hit ? 0.45 : 1.0) * (0.3 + 0.7 * max(0.0, dot(normalize(pNear), uMoon)));
          if (!hit) back += vec3(0.6, 0.7, 1.0) * boltAt(uFix * normalize(pNear)) * exp(-low / 14.0) * 0.02;
        }
        // ---- light of the aurora on what lies under it ----
        if (uKp > 3.0) {
          float mlat = asin(clamp(abs(dot(e0, uAurora.xyz)), 0.0, 1.0)) * 57.29578;
          float band = exp(-pow((mlat - uAurora.w) / (2.2 + 0.25 * uKp), 2.0)) * smoothstep(3.0, 8.0, uKp);
          back += vec3(0.0012, 0.0085, 0.0036) * band * smoothstep(-0.05, -0.2, muN) * (hit ? 0.22 + 1.5 * solid * (0.6 + 0.8 * high) : 0.3 * exp(-airHeight(b, near) / 25.0))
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
