// Two small things in space: the last blue of the sky as the climb leaves it, and the breath of gas when parts let go.
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, BackSide, DoubleSide, LatheGeometry, MathUtils, ShaderMaterial, Vector2, Vector3, type Mesh, type Vector3Tuple } from 'three';
import { orbitView } from '../../sky/orbitView';
import { useDispose } from '../../places/build';
import { PAD_TOP } from '../../places/PadExterior';
import { OUT, SKY_GLSL } from '../../places/pad/sky';
import type { RocketSpec } from '../../places/Rocket';
import { BEATS, ascent } from './ascent';
import { billow, flat } from './volume';

export function LastBlue(): React.JSX.Element {
  const mesh = useRef<Mesh>(null);
  const mat = useMemo(() => new ShaderMaterial({
    side: BackSide, depthTest: false, depthWrite: false, blending: AdditiveBlending, uniforms: { uK: { value: 0 } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uK; varying vec3 vD; void main(){ float h = normalize(vD).y; vec3 c = mix(vec3(0.030, 0.066, 0.150), vec3(0.006, 0.014, 0.042), smoothstep(-0.10, 0.40, h)) * smoothstep(-0.55, -0.10, h) + vec3(0.42, 0.185, 0.095) * exp(-abs(h + 0.145) * 26.0) + vec3(0.05, 0.085, 0.11) * exp(-abs(h + 0.10) * 9.0); gl_FragColor = vec4(c * uK, 1.0); }',
  }), []);
  useDispose(mat);
  useFrame(({ camera }) => {
    const m = mesh.current;
    if (!m) return;
    const k = 1 - Math.min(1, Math.max(0, (ascent.t - BEATS.space) / 7.5));
    m.visible = k > 0;
    m.position.copy(camera.position);
    mat.uniforms.uK!.value = k * k * 0.9;
  });
  return <mesh ref={mesh} material={mat} scale={9000} frustumCulled={false} renderOrder={-80}><sphereGeometry args={[1, 24, 16]} /></mesh>;
}

/** The Earth below on the way out, for as long as the real one is still dark: the last of the dawn on a sea of broken cloud,
 *  the coast between, a glow that thickens towards the edge. Every dot works out where on the round Earth it looks. */
export function LowEarth(): React.JSX.Element {
  const mesh = useRef<Mesh>(null);
  const mat = useMemo(() => new ShaderMaterial({
    side: BackSide, depthTest: false, depthWrite: false, blending: AdditiveBlending, uniforms: { uK: { value: 0 }, uKm: { value: 80 }, uGo: { value: 0 }, uSun: { value: new Vector3(0, 0, -1) }, uNoise: { value: flat } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `precision highp sampler3D; uniform sampler3D uNoise; uniform float uK, uKm, uGo; uniform vec3 uSun; varying vec3 vD;
      float n(vec2 p, float z){ return textureLod(uNoise, vec3(p, z), 0.0).r; }
      void main(){
        vec3 d = normalize(vD); float R = 6371.0, H = R + uKm, b = H * d.y, q = b * b - (H * H - R * R);
        if (d.y > 0.0 || q < 0.0) discard;
        float t = -b - sqrt(q); vec2 f = normalize(uSun.xz), side = vec2(-f.y, f.x);
        vec2 p = vec2(dot(d.xz, f), dot(d.xz, side)) * t; float ahead = p.x; p.x += uGo;
        float lod = smoothstep(900.0, 200.0, t);
        vec2 w = p + 26.0 * (vec2(n(p / 410.0, 0.2), n(p / 410.0, 0.7)) - 0.5);
        float big = n(w / 520.0, 0.13) * 0.55 + n(w.yx / 190.0, 0.51) * 0.45, mid = n(w / 61.0, 0.37), low = n(w / 23.0, 0.81);
        float c = smoothstep(0.47, 0.74, big * 0.74 + mid * 0.30 + (low - 0.5) * 0.17 * lod);
        float relief = 0.62 + 1.5 * (mid - n((w + vec2(5.0, 0.0)) / 61.0, 0.37)) + 0.7 * lod * (low - n((w + vec2(2.0, 0.0)) / 23.0, 0.81));
        // the coast runs away to the left under the clouds
        float shore = p.y + 60.0 + 34.0 * sin(p.x * 0.011) + 17.0 * sin(p.x * 0.037 + 1.0) + 9.0 * (n(p / 90.0, 0.9) - 0.5);
        float land = smoothstep(1.5, -1.5, shore);
        float dawn = smoothstep(-250.0, 1050.0, ahead) , edge = smoothstep(0.45, 1.0, t / sqrt(H * H - R * R));
        float az = 0.35 + 0.65 * pow(max(dot(normalize(d.xz), f), 0.0), 5.0);
        vec3 sea = mix(vec3(0.0045, 0.013, 0.027), vec3(0.030, 0.040, 0.062), edge) * 0.8, ground = vec3(0.0085, 0.0095, 0.0120);
        vec3 col = mix(sea, ground, land) + vec3(0.010, 0.018, 0.026) * exp(-abs(shore) / 2.6) * lod;
        vec3 lit = mix(vec3(0.026, 0.041, 0.074), vec3(0.30, 0.135, 0.085) * az + 0.02, dawn * dawn);
        col = mix(col, lit * max(relief, 0.12), c * 0.92);
        col = mix(col, mix(vec3(0.028, 0.048, 0.090), vec3(0.34, 0.145, 0.085), az * dawn), edge * edge * edge * 0.75);
        gl_FragColor = vec4(col * uK, 1.0);
      }`,
  }), []);
  useDispose(mat);
  useEffect(() => { void billow().then((t) => { mat.uniforms.uNoise!.value = t; }, () => undefined); }, [mat]);
  useFrame(({ camera }) => {
    const m = mesh.current;
    if (!m) return;
    const { t } = ascent;
    const k = MathUtils.smoothstep(t, BEATS.space - 0.01, BEATS.space) * (1 - MathUtils.smoothstep(t, BEATS.sunrise - 0.6, BEATS.sunrise + 1.6));
    m.visible = k > 0;
    m.position.copy(camera.position);
    mat.uniforms.uK!.value = k * 0.8;
    mat.uniforms.uKm!.value = orbitView.view.altitudeKm;
    mat.uniforms.uGo!.value = (t - BEATS.space) * 3.2;
    (mat.uniforms.uSun!.value as Vector3).copy(orbitView.view.sun);
  });
  return <mesh ref={mesh} material={mat} visible={false} scale={9000} frustumCulled={false} renderOrder={-79}><sphereGeometry args={[1, 32, 24]} /></mesh>;
}

/** For a second or two near the speed of sound the damp air round the nose turns to mist in the shape of a bell. */
export function VapourCone({ spec }: { spec: RocketSpec }): React.JSX.Element {
  const mesh = useRef<Mesh>(null);
  const geo = useMemo(() => new LatheGeometry(Array.from({ length: 25 }, (_, i) => { const k = i / 24; return new Vector2(1.04 + 5.4 * k ** 1.6, -k * 4.2); }), 72), []);
  const mat = useMemo(() => new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, uniforms: { uNoise: { value: flat }, uT: { value: 0 }, uA: { value: 0 } },
    vertexShader: 'varying vec3 vP, vN, vV; varying float vK; void main(){ vP = position; vK = -position.y / 4.2; vN = normalize(normalMatrix * normal); vec4 m = modelViewMatrix * vec4(position, 1.0); vV = -m.xyz; gl_Position = projectionMatrix * m; }',
    fragmentShader: `precision highp sampler3D; uniform sampler3D uNoise; uniform float uT, uA; varying vec3 vP, vN, vV; varying float vK;
      void main(){
        float a = atan(vP.z, vP.x) / 6.2832, rim = 1.0 - abs(dot(normalize(vN), normalize(vV)));
        float n = textureLod(uNoise, vec3(a * 3.0, vK * 0.45 + uT * 2.6, 0.3), 0.0).r, m = textureLod(uNoise, vec3(a * 9.0, vK * 0.9 + uT * 4.0, 0.7), 0.0).g;
        float body = smoothstep(0.0, 0.30, vK) * (1.0 - smoothstep(0.80 + 0.22 * (n - 0.5), 0.98 + 0.10 * (n - 0.5), vK));
        float o = body * (0.34 + 1.1 * pow(rim, 1.5)) * (0.50 + 1.5 * (n - 0.5) + 0.55 * m) * uA;
        vec3 c = mix(vec3(0.40, 0.40, 0.56), vec3(1.55, 0.98, 0.74), 0.5 + 0.5 * vN.x);
        gl_FragColor = vec4(c, clamp(o, 0.0, 0.92));
      }`,
  }), []);
  useDispose(geo);
  useDispose(mat);
  useEffect(() => { void billow().then((t) => { mat.uniforms.uNoise!.value = t; }, () => undefined); }, [mat]);
  useFrame(() => {
    const m = mesh.current;
    if (!m) return;
    const s = ascent.t - BEATS.cone;
    const on = MathUtils.smoothstep(s, 0.25, 0.75) * (1 - MathUtils.smoothstep(s, 1.7, 2.5));
    m.visible = on > 0.001;
    mat.uniforms.uT!.value = ascent.t;
    mat.uniforms.uA!.value = on * (0.82 + 0.18 * Math.sin(ascent.t * 9));
    m.scale.set(spec.rf * (0.75 + 0.25 * on), spec.rf * 1.15, spec.rf * (0.75 + 0.25 * on));
  });
  return <mesh ref={mesh} geometry={geo} material={mat} position={[0, spec.fairing + (spec.height - spec.fairing) * 0.42, 0]} visible={false} frustumCulled={false} renderOrder={7} />;
}

/** Gas let go in vacuum: it is gone in a second, spreading as it thins. `since` = seconds since it was released, or below 0. */
export function Breath({ at, size, since, lit }: { at: Vector3Tuple; size: number; since: () => number; lit: () => number }): React.JSX.Element {
  const mesh = useRef<Mesh>(null);
  const mat = useMemo(() => new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uNoise: { value: flat }, uT: { value: 0 }, uLit: { value: 1 }, uSize: { value: 1 } },
    vertexShader: 'uniform float uSize; varying vec2 vP; void main(){ vP = position.xy; vec4 m = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); m.xy += position.xy * uSize; gl_Position = projectionMatrix * m; }',
    fragmentShader: `precision highp sampler3D; uniform sampler3D uNoise; uniform float uT, uLit; varying vec2 vP;
      void main(){ float r = length(vP); float n = textureLod(uNoise, vec3(vP * 0.55 / (0.6 + uT), uT * 0.15), 0.0).r; float a = pow(max(0.0, 1.0 - r * r), 2.6) * (0.55 + 0.7 * n) * exp(-uT * 3.4) * smoothstep(0.0, 0.05, uT);
        gl_FragColor = vec4(vec3(0.72, 0.78, 0.92) * a * (0.12 + uLit) * 0.42, 1.0); }`,
  }), []);
  useDispose(mat);
  useEffect(() => { void billow().then((t) => { mat.uniforms.uNoise!.value = t; }, () => undefined); }, [mat]);
  useFrame(() => {
    const m = mesh.current;
    if (!m) return;
    const t = since();
    m.visible = t > 0 && t < 2.2;
    mat.uniforms.uT!.value = t;
    mat.uniforms.uLit!.value = lit();
    mat.uniforms.uSize!.value = size * (0.5 + 3.2 * (1 - Math.exp(-Math.max(0, t) * 1.6)));
  });
  return <mesh ref={mesh} material={mat} position={at} visible={false} frustumCulled={false} renderOrder={6}><planeGeometry args={[2, 2]} /></mesh>;
}

/** The land seen from kilometres back, for the far view only. A band round the camera on which every dot works out what it
 *  sees: ridges that sink into the haze one behind the other, then the plain, darker the nearer it is. Drawn, not mapped. */
export function FarLand(): React.JSX.Element {
  const mesh = useRef<Mesh>(null);
  const mat = useMemo(() => new ShaderMaterial({
    side: DoubleSide, transparent: true, uniforms: OUT,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform float uK; uniform vec4 uFire; uniform sampler2D uBreak; varying vec3 vD;
      ${SKY_GLSL}
      float wave(float a, float f, float s){ return sin(a * f + s) + 0.55 * sin(a * f * 2.17 + s * 2.3) + 0.28 * sin(a * f * 4.9 + s * 3.1) + 0.13 * sin(a * f * 11.3 + s) + 0.07 * sin(a * f * 23.0 + s * 1.7); }
      void main(){
        vec3 d = normalize(vD); float az = atan(d.z, d.x), el = d.y * 57.2958, w = max(fwidth(el), 0.004);
        vec3 air = padAir(d, uK), dark = vec3(0.010, 0.013, 0.020) * mix(0.4, 1.2, uK), c = air; float a = 0.0;
        // far to near: how high it stands over the eye's horizon, how rough it is, and how much air lies in front
        for (int i = 0; i < 5; i++) {
          float k = float(i), top = 1.15 - k * 0.42 + (0.50 - 0.055 * k) * wave(az, 3.1 + k * 1.9, k * 4.7 + 1.0) * 0.55;
          float cover = smoothstep(-w, w, top - el), haze = 0.62 - 0.135 * k;
          haze = min(0.96, haze + 0.13 * smoothstep(0.0, 0.55, top - el)); // mist lies at the foot of each
          c = mix(c, mix(dark, air, haze), cover); a = max(a, cover);
        }
        float down = max(0.02, -el - 0.55), far = 520.0 / down; // metres to the plain, for an eye 9 m up
        vec2 at = vec2(cos(az), sin(az)) * far;
        float grain = texture2D(uBreak, at * 0.0009).r * 0.6 + texture2D(uBreak, at * 0.0051 + 0.3).g * 0.4;
        vec3 plain = mix(dark * mix(0.55, 1.45, smoothstep(0.3, 0.7, grain)), air, 0.34 * exp(-down * 0.62) + 0.01);
        c = mix(c, plain, smoothstep(0.35, 1.0, -el)); a = max(a, smoothstep(0.35, 0.5, -el));
        // the fire is over the horizon's edge: its light lies on the haze there
        vec3 v = normalize(uFire.xyz - cameraPosition); c += vec3(1.0, 0.52, 0.24) * uFire.w * 1.2e-6 * exp(-7.0 * (1.0 - max(dot(normalize(d.xz), normalize(v.xz)), 0.0)) * 14.0) * a;
        if (a < 0.01) discard;
        gl_FragColor = vec4(c, a);
      }`,
  }), []);
  useDispose(mat);
  useFrame(({ camera }) => {
    const m = mesh.current;
    if (!m) return;
    m.visible = ascent.t > BEATS.down;
    m.position.copy(camera.position).sub(HOME);
  });
  return <mesh ref={mesh} material={mat} visible={false} frustumCulled={false} renderOrder={-10}><cylinderGeometry args={[60, 60, 80, 96, 1, true]} /></mesh>;
}
const HOME = new Vector3(...PAD_TOP);
