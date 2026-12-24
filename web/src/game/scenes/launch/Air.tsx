// Two small things in space: the last blue of the sky as the climb leaves it, and the breath of gas when parts let go.
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, BackSide, DoubleSide, ShaderMaterial, Vector3, type Mesh, type Vector3Tuple } from 'three';
import { useDispose } from '../../places/build';
import { PAD_TOP } from '../../places/PadExterior';
import { OUT, SKY_GLSL } from '../../places/pad/sky';
import { BEATS, ascent } from './ascent';
import { billow, flat } from './volume';

export function LastBlue(): React.JSX.Element {
  const mesh = useRef<Mesh>(null);
  const mat = useMemo(() => new ShaderMaterial({
    side: BackSide, depthTest: false, depthWrite: false, blending: AdditiveBlending, uniforms: { uK: { value: 0 } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uK; varying vec3 vD; void main(){ float h = normalize(vD).y; vec3 c = mix(vec3(0.050, 0.105, 0.22), vec3(0.010, 0.020, 0.052), smoothstep(-0.12, 0.45, h)) + vec3(0.16, 0.13, 0.10) * exp(-abs(h + 0.13) * 15.0); gl_FragColor = vec4(c * uK, 1.0); }',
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

/** Gas let go in vacuum: it is gone in a second, spreading as it thins. `since` = seconds since it was released, or below 0. */
export function Breath({ at, size, since, lit }: { at: Vector3Tuple; size: number; since: () => number; lit: () => number }): React.JSX.Element {
  const mesh = useRef<Mesh>(null);
  const mat = useMemo(() => new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uNoise: { value: flat }, uT: { value: 0 }, uLit: { value: 1 }, uSize: { value: 1 } },
    vertexShader: 'uniform float uSize; varying vec2 vP; void main(){ vP = position.xy; vec4 m = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); m.xy += position.xy * uSize; gl_Position = projectionMatrix * m; }',
    fragmentShader: `precision highp sampler3D; uniform sampler3D uNoise; uniform float uT, uLit; varying vec2 vP;
      void main(){ float r = length(vP); float n = textureLod(uNoise, vec3(vP * 0.55 / (0.6 + uT), uT * 0.15), 0.0).r; float a = smoothstep(1.0, 0.0, r + (n - 0.5) * 0.45) * smoothstep(1.0, 0.55, r) * exp(-uT * 3.4) * smoothstep(0.0, 0.05, uT);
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
        vec3 air = padAir(d, uK), dark = vec3(0.012, 0.016, 0.021) * mix(0.4, 1.3, uK), c = air; float a = 0.0;
        // far to near: how high it stands over the eye's horizon, how rough it is, and how much air lies in front
        for (int i = 0; i < 5; i++) {
          float k = float(i), top = 1.15 - k * 0.42 + (0.50 - 0.055 * k) * wave(az, 3.1 + k * 1.9, k * 4.7 + 1.0) * 0.55;
          float cover = smoothstep(-w, w, top - el), haze = 0.80 - 0.150 * k;
          haze = min(0.96, haze + 0.13 * smoothstep(0.0, 0.55, top - el)); // mist lies at the foot of each
          c = mix(c, mix(dark, air, haze), cover); a = max(a, cover);
        }
        float down = max(0.02, -el - 0.55), far = 520.0 / down; // metres to the plain, for an eye 9 m up
        vec2 at = vec2(cos(az), sin(az)) * far;
        float grain = texture2D(uBreak, at * 0.0009).r * 0.6 + texture2D(uBreak, at * 0.0051 + 0.3).g * 0.4;
        vec3 plain = mix(dark * mix(0.55, 1.45, smoothstep(0.3, 0.7, grain)), air, 0.52 * exp(-down * 0.62) + 0.02);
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
