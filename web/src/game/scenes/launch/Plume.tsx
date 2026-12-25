// The flame of whichever engine is running, marched as a glowing volume round its own axis. Hangs in
// <Rocket first second>; origin at the nozzle exits, gas along -y. One value, the outside pressure (`thin`), takes it
// from the pad to vacuum: a tight white jet with shock diamonds and a torn orange edge, then a wide pale veil.
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BackSide, CustomBlending, CylinderGeometry, OneFactor, OneMinusSrcAlphaFactor, ZeroFactor, FrontSide, Matrix4, ShaderMaterial, Vector3, Vector4, type Group, type IUniform } from 'three';
import { useQualitySettings } from '../../core/settings';
import { useDispose } from '../../places/build';
import { flameRadius, type RocketDrive, type RocketSpec } from '../../places/Rocket';
import { light } from './light';
import { billow, flat } from './volume';

/** Length of the flame in nozzle-group radii: the shader and the smoke below it agree on it. */
export const flameLength = (thin: number, stage: 'first' | 'second'): number => (stage === 'first' ? 36 + 12 * thin : 30);

// A unit tube, bent to the outline of the plume in the vertex shader.
const TUBE = new CylinderGeometry(1, 1, 1, 28, 20, false).translate(0, -0.5, 0);
const OUTLINE = /* glsl */ `
uniform float uThin, uLen, uOpen;
float edgeAt(float y){ float v = uThin * uThin; return 1.0 + 0.075 * y * (1.0 - v) + mix(9.5, 7.0, uOpen) * v * (1.0 - exp(-y * mix(0.10, 0.36, uOpen))) + (0.10 + 0.75 * v) * uThin * y; }`;
const FRAG = /* glsl */ `
precision highp float; precision highp sampler3D;
${OUTLINE}
uniform sampler3D uNoise; uniform float uT, uBurn, uR, uSteps, uCut, uRing, uNr, uVac; uniform vec3 uEye; uniform vec4 uGround;
varying vec3 vP;
float sat(float x){ return clamp(x, 0.0, 1.0); }
float n1(vec3 q){ return textureLod(uNoise, q, 0.0).r; }
// Light given off per nozzle radius of depth, y = distance down the jet, r = distance from its axis.
vec3 glow(vec3 p){
  float y = -p.y; if (y < 0.0 || y > uLen) return vec3(0.0);
  float r = length(p.xz), e = edgeAt(y), k = y / uLen, v = uThin * uThin;
  float x = r / e;
  if (x > 1.5) return vec3(0.0);
  float w = 3.4 + 0.55 * e;
  // The stream's own coordinate carries the time by itself: divided by a width that changes along the jet it would comb.
  vec3 flow = vec3(p.x / w, p.y * 0.062 + uT * 1.9, p.z / w);
  float n = n1(flow) - 0.5, m = textureLod(uNoise, flow * 2.7 + 0.2, 0.0).g - 0.5;
  vec3 mid = vec3(1.0, 0.27, 0.022), air = vec3(0.0);
  float thinAir = smoothstep(0.14, 0.60, uThin), jets = 1.0;
  if (uRing > 0.0 && y < 3.5) { // nine nozzles before they run together
    float a = mod(atan(p.z, p.x) + 0.3927, 0.7854) - 0.3927; float d = min(r, length(vec2(r * cos(a) - uRing, r * sin(a)))); jets = mix(1.7 * smoothstep(uNr * 1.25, uNr * 0.55, d), 1.0, smoothstep(0.0, 3.5, y)); }
  if (thinAir < 1.0) {
  float ragged = x + (n * 0.75 + m * 0.16) * smoothstep(0.0, 7.0, y) * (0.5 + 0.8 * k) * (1.0 - 0.6 * smoothstep(0.02, 0.3, uThin));
  float body = smoothstep(1.02, 0.42, ragged);
  float tail = smoothstep(1.0, 0.25, k + n * 0.5 * k);
  float wave = 3.1 + 1.6 * uThin, ph = fract(y / wave) - 0.5, die = exp(-y / 12.0) * (1.0 - smoothstep(0.1, 0.5, uThin));
  float diamond = exp(-ph * ph * 46.0) * exp(-pow(r / 0.34, 2.0)) * die * smoothstep(0.7, 1.6, y);
  float neck = exp(-pow(r / (0.62 + 0.10 * cos(6.283 * y / wave) * die + 0.022 * y), 2.0) * 1.5);
  vec3 hot = vec3(1.0, 0.66, 0.26), low = vec3(0.85, 0.11, 0.010);
  air = hot * neck * (7.5 * exp(-k * 3.6) + 0.9) * tail * jets + vec3(1.0, 0.86, 0.66) * diamond * 11.0;
  air += mix(mid, low, sat(k * 0.75 + (x - 0.5) * 0.7 - n * 0.7)) * body * tail * (1.7 - 0.8 * k) * mix(jets, 1.0, 0.45);
  air /= 1.0 + 0.040 * y;
  }
  if (thinAir <= 0.0) return air;
  // ---- in thin air: the gas spreads at once, cools, and only its skin and heart are seen
  float sp = 1.0 / (1.0 + 0.30 * y * y * (0.25 + uThin));
  // Its own slow billows, as wide as the veil itself: fine noise on a skin seen from the side reads as hair.
  float wn = n1(vec3(p.x, p.y * 0.8 + uT * 2.2, p.z) / 32.0) - 0.5; n = wn * 1.3;
  float skin = exp(-pow((x - 0.74 - n * 0.22) / 0.27, 2.0)), fill = exp(-x * x * 2.2);
  vec3 veil = vec3(0.60, 0.66, 0.92) * (skin * 0.13 + fill * 0.42) * (0.80 + 1.1 * n) * (0.018 + 0.42 * sp) * pow(smoothstep(1.0, 0.0, k), 1.7) * smoothstep(1.42, 0.15, x) * mix(2.4, 1.0, uOpen);
  // shells inside shells, where the jets of the nozzles meet and part again
  veil += vec3(0.95, 0.60, 0.46) * (exp(-pow((x - 0.34 - n * 0.10) / 0.075, 2.0)) + 0.6 * exp(-pow((x - 0.55 - n * 0.14) / 0.06, 2.0))) * (0.05 + 0.20 * sp) * pow(smoothstep(1.0, 0.0, k), 1.4) * mix(1.0, 0.55, uVac) * uOpen;
  veil += mix(vec3(1.0, 0.62, 0.34), vec3(0.9, 0.86, 0.95), uVac) * exp(-pow(r / (0.55 + 0.16 * y), 2.0)) * exp(-y * 0.42) * 3.6 * mix(jets, 1.0, 0.5);
  veil += mid * (1.0 - uVac) * exp(-x * x * 7.0) * exp(-k * 5.0) * mix(0.17, 0.30, uOpen) * (0.8 + n);
  veil *= smoothstep(0.0, 0.05 + 2.6 * x * x, y);
  // Seen from the side the rim of the bell lies along the line of sight: it thins out with the angle from the axis, or it is a cut.
  veil *= mix(1.0, smoothstep(0.38, 1.02, (y + 0.9) / length(vec2(r, y + 0.9))), uOpen);
  // From kilometres off it is one round cloud of light that goes out into the sky.
  veil *= mix(pow(smoothstep(1.0, 0.05, length(vec2(r * 1.15, y - 0.16 * uLen)) / (0.56 * uLen)), 1.4), 1.0, uOpen);
  veil *= mix(2.6, 1.0, uOpen);
  return mix(air, veil, thinAir);
}
void main(){
  vec3 rd = normalize(vP - uEye), ro = uEye;
  // Nearest point of the ray to the axis: the light is gathered round it.
  float dv = rd.y, den = max(1.0 - dv * dv, 1e-3); float s = (dv * ro.y - dot(ro, rd)) / den; s = clamp(s, -1e4, 1e4);
  float y = clamp(-(ro.y + rd.y * s), 0.0, uLen), sn = sqrt(den);
  // How far from the axis the ray can still be inside: the jet widens, so the answer is walked up to.
  float R = 1.45 * edgeAt(y); for (int i = 0; i < 5; i++) R = 1.45 * edgeAt(clamp(y + R * abs(dv) / sn, 0.0, uLen));
  float half_ = R / max(sn, 0.12), a = s - half_, b = s + half_;
  if (abs(dv) > 1e-3) { float ta = (0.3 - ro.y) / rd.y, tb = (-uLen - ro.y) / rd.y; a = max(a, min(ta, tb)); b = min(b, max(ta, tb)); }
  a = max(a, 0.0);
  if (uCut > 0.5) { float g = dot(uGround.xyz, rd); if (abs(g) > 1e-4) { float tg = -(dot(uGround.xyz, ro) + uGround.w) / g; if (tg > 0.0 && g < 0.0) b = min(b, tg); } }
  if (b <= a) discard;
  float dt = (b - a) / uSteps; float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) );
  vec3 c = vec3(0.0); float t = a + dt * ign;
  for (int i = 0; i < 40; i++) { if (float(i) >= uSteps) break; c += glow(ro + rd * t); t += dt; }
  c *= dt * uBurn * (0.97 + 0.03 * sin(uT * 23.0));
  // The heart of a flame hides what is behind it and does not add up without end.
  c = c / (1.0 + max(c.r, max(c.g, c.b)) * 0.030);
  // In air the flame is thick with soot and hides the sky behind it; in vacuum it is only light.
  float top = max(c.r, max(c.g, c.b));
  gl_FragColor = any(isnan(c)) ? vec4(0.0) : vec4(c, (1.0 - exp(-top * 1.6)) * (1.0 - 0.85 * smoothstep(0.2, 0.8, uThin)));
}`;

type Uniforms = Record<string, IUniform>;
function make(u: Uniforms, side: typeof FrontSide | typeof BackSide): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, side, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor, uniforms: u,
    vertexShader: `${OUTLINE} varying vec3 vP; void main(){ vec3 p = position; float y = -p.y * uLen; p.xz *= 1.5 * edgeAt(y); p.y = 0.25 - y; vP = p; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: FRAG,
  });
}

export function Plume({ stage, spec, drive, ground }: { stage: 'first' | 'second'; spec: RocketSpec; drive: React.RefObject<RocketDrive>; ground?: number }): React.JSX.Element {
  const group = useRef<Group>(null);
  const steps = useQualitySettings((s) => (s.quality === 'high' ? 24 : s.quality === 'medium' ? 16 : 11));
  const r = flameRadius(spec, stage);
  const u = useMemo<Uniforms>(() => {
    const n = spec.nozzles[stage];
    return {
      uNoise: { value: flat }, uT: { value: 0 }, uBurn: { value: 0 }, uThin: { value: 0 }, uLen: { value: 25 }, uOpen: { value: 1 }, uR: { value: r }, uSteps: { value: 24 }, uCut: { value: 0 }, uVac: { value: 0 },
      uRing: { value: n.length > 1 ? Math.hypot(n[1]![0], n[1]![1]) / r : 0 }, uNr: { value: n[0]![2] / r }, uEye: { value: new Vector3() }, uGround: { value: new Vector4(0, 1, 0, 0) },
    };
  }, [spec, stage, r]);
  // Near the ground the near side of the flame is drawn, so that concrete in front of its far side does not hide it.
  // Higher up nothing stands in the way and the camera may be inside the veil: the far side.
  const near = useMemo(() => make(u, FrontSide), [u]);
  const far = useMemo(() => make(u, BackSide), [u]);
  useDispose(near);
  useDispose(far);
  useEffect(() => { let on = true; void billow().then((t) => { if (on) u.uNoise!.value = t; }, () => undefined); return () => { on = false; }; }, [u]);
  const inv = useMemo(() => new Matrix4(), []);
  const up = useMemo(() => new Vector3(), []);
  useFrame((st) => {
    const g = group.current;
    if (!g) return;
    const d = drive.current;
    const on = (d.stage > 0) === (stage === 'second') && d.burn > 0.01;
    g.visible = on;
    if (!on) return;
    const big = r * (stage === 'first' ? light.grow : 1);
    if (g.scale.x !== big) g.scale.setScalar(big);
    g.updateWorldMatrix(true, false);
    inv.copy(g.matrixWorld).invert();
    (u.uEye!.value as Vector3).setFromMatrixPosition(st.camera.matrixWorld).applyMatrix4(inv);
    u.uT!.value = st.clock.elapsedTime % 1000;
    u.uBurn!.value = d.burn;
    u.uOpen!.value = light.grow > 1 ? 0 : 1; // from below and far off it reads as a bell
    u.uThin!.value = d.thin;
    u.uVac!.value = stage === 'second' ? 1 : 0;
    u.uLen!.value = flameLength(d.thin, stage);
    u.uSteps!.value = light.grow > 1 ? 40 : d.thin > 0.8 ? Math.round(steps * 0.7) : steps; // far off the bright core is thin against the whole: // the veil is smooth
    // The concrete as a plane in the flame's own axes (its scale is the same every way).
    const at = up.setFromMatrixPosition(g.matrixWorld).y;
    const low = ground !== undefined && at - ground < 80;
    u.uCut!.value = low ? 1 : 0;
    if (low) { const e = g.matrixWorld.elements; (u.uGround!.value as Vector4).set(e[1]! / r, e[5]! / r, e[9]! / r, (at - ground) / r); }
    g.children[0]!.visible = low;
    g.children[1]!.visible = !low;
  });
  return (
    <group ref={group} scale={r} visible={false}>
      <mesh geometry={TUBE} material={near} frustumCulled={false} renderOrder={5} />
      <mesh geometry={TUBE} material={far} frustumCulled={false} renderOrder={5} />
    </group>
  );
}
