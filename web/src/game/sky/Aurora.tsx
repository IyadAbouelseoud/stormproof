// The aurora: thin sheets of light that stand on the oval round the magnetic pole, 100 to 400 km up. Green from oxygen
// low down, deep red above it, a violet hem in strong storms. The oval widens towards the equator with the day's Kp
// (NOAA SWPC's table of where it stands overhead). Folds and rays are drawn, not measured.
import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, HalfFloatType, Matrix3, Mesh, Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderTarget, type Camera, type WebGLRenderer } from 'three';
import { useQualitySettings } from '../core/settings';
import { useDispose } from '../places/build';
import { EARTH_R_KM, MAG_POLE, SCREEN, auroraEdge, frame, type EarthView } from './Earth';
import { orbitView } from './orbitView';
import { noiseBlock } from './textures';

const E1 = new Vector3(0, 1, 0).cross(MAG_POLE).normalize();
const E2 = MAG_POLE.clone().cross(E1);
/** Sheets: how many, and how finely each is cut along its length. */
const CUT = { high: [9, 1500], medium: [6, 700], low: [4, 360] } as const;

function sheets(n: number, along: number): BufferGeometry {
  const at: number[] = [];
  const index: number[] = [];
  for (let k = 0; k < n; k++) for (let i = 0; i <= along; i++) for (let v = 0; v < 2; v++) at.push(i / along - 0.5, v, k);
  const row = (along + 1) * 2;
  for (let k = 0; k < n; k++) for (let i = 0; i < along; i++) { const a = k * row + i * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(at, 3)).setIndex(index);
}

export function Aurora({ view }: { view: React.RefObject<EarthView> }): React.JSX.Element {
  const quality = useQualitySettings((s) => s.quality);
  const [n, along] = CUT[quality];
  const geo = useMemo(() => sheets(n, along), [n, along]);
  const mat = useMemo(() => new ShaderMaterial({
    side: DoubleSide, depthTest: false, depthWrite: false, transparent: false, blending: AdditiveBlending,
    uniforms: {
      uFix: { value: new Matrix3() }, uEye: { value: new Vector3() }, uCam: { value: new Vector3() }, uSun: { value: new Vector3() }, uUnit: { value: EARTH_R_KM },
      uAxis: { value: new Matrix3().set(E1.x, E2.x, MAG_POLE.x, E1.y, E2.y, MAG_POLE.y, E1.z, E2.z, MAG_POLE.z) },
      uSpan: { value: 2 }, uFrom: { value: 0 }, uSide: { value: 1 }, uEdge: { value: 60 }, uKp: { value: 0 }, uT: { value: 0 }, uCount: { value: n }, uNoise: { value: noiseBlock() },
    },
    vertexShader: /* glsl */ `
      uniform mat3 uFix, uAxis; uniform vec3 uEye, uCam, uSun; uniform float uUnit, uSpan, uFrom, uSide, uEdge, uKp, uT, uCount;
      out vec3 vP; out float vH, vA, vK, vLit;
      // Folds of three sizes. Slow: a fold takes tens of seconds to pass.
      float wave(float a, float k) {
        return 1.0 * sin(a * 7.0 + k * 2.1 + uT * 0.024) + 0.7 * sin(a * 19.0 - k * 4.7 - uT * 0.05 + 1.3 * sin(a * 5.0 + k))
             + 0.42 * sin(a * 47.0 + k * 9.1 + uT * 0.11 + 2.4 * sin(a * 13.0 - k * 2.0)) + 0.17 * sin(a * 131.0 - k * 3.0 - uT * 0.21 + 2.6 * sin(a * 37.0 + k));
      }
      void main() {
        float k = position.z, a = uFrom + position.x * uSpan;
        // The sheet turns back on itself where it folds.
        float b = a + 0.022 * sin(a * 29.0 + k * 3.3 + uT * 0.07) + 0.009 * sin(a * 83.0 - k * 5.0 - uT * 0.13);
        float apart = (k + 0.5) / uCount;
        float lat = uEdge + 0.6 + apart * (2.6 + uKp * 0.75) + wave(b, k) * (0.42 + 0.05 * uKp) * mix(1.0, 0.45, smoothstep(1.2, 1.8, length(uEye))); // from far off the folds are finer than the picture
        vH = position.y; vA = b; vK = k;
        float km = mix(97.0, 420.0, position.y);
        float l = radians(lat) - (km - 97.0) / (2.0 * 6371.0 * tan(radians(lat))); // along the field, which leans to the equator
        vec3 m = vec3(cos(l) * cos(b), cos(l) * sin(b), sin(l) * uSide);
        vec3 p = (uAxis * m) * uFix; // the transpose of uFix: from the Earth's axes to the scene's
        // The oval sits nearer the equator at midnight than at noon.
        vLit = dot(p, uSun);
        p *= 1.0 + km / 6371.0;
        vP = p;
        gl_Position = projectionMatrix * viewMatrix * vec4(uCam + (p - uEye) * uUnit, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      precision highp sampler3D;
      uniform sampler3D uNoise; uniform vec3 uEye; uniform float uKp, uT;
      in vec3 vP; in float vH, vA, vK, vLit;
      void main() {
        // Behind the Earth?
        vec3 d = vP - uEye; float L = length(d); d /= L;
        float b = dot(uEye, d), q = b * b - dot(uEye, uEye) + 1.0;
        if (q > 0.0 && -b - sqrt(q) > 0.0 && -b - sqrt(q) < L) discard;
        float night = smoothstep(-0.02, -0.2, vLit);
        if (night < 0.01) discard;
        float storm = smoothstep(3.0, 8.5, uKp);
        float broad = textureLod(uNoise, vec3(vA * 1.7 + uT * 0.0016, vK * 0.23, 0.31), 0.0).r;
        float on = smoothstep(0.34 - 0.26 * storm, 0.85 - 0.1 * storm, broad); on *= mix(on, 1.0, 0.45 * storm);
        if (on < 0.004) discard; // a gap in the curtain: most of it
        float km = mix(97.0, 420.0, vH);
        // Rays: light that follows the field, so it changes along the sheet and hardly with height.
        float fine = texture(uNoise, vec3(vA * 17.0, vK * 0.37 + uT * 0.009, vH * 0.05)).r;
        float finer = texture(uNoise, vec3(vA * 61.0, vK * 0.71 - uT * 0.024, vH * 0.09)).r;
        float ray = 0.2 + 0.55 * fine * fine + 1.5 * finer * finer * fine;
        float reach = 9.0 + 30.0 * fine * broad;
        // The lower edge is soft and uneven: strong rays reach deeper, and each ray stops at its own height.
        float foot = 104.0 - 7.0 * fine * broad + 5.0 * (0.5 - finer);
        float green = smoothstep(foot - 6.0, foot + 13.0, km) * exp(-max(0.0, km - foot - 9.0) / reach);
        float red = smoothstep(135.0, 235.0, km) * exp(-max(0.0, km - 235.0) / (45.0 + 60.0 * fine)) * (1.0 - vH * vH);
        float haze = 0.10 * storm * smoothstep(98.0, 118.0, km) * exp(-max(0.0, km - 118.0) / 42.0); // between the rays the sheet still glows
        float hem = smoothstep(foot - 6.0, foot, km) * smoothstep(foot + 11.0, foot + 1.0, km) * fine * finer;
        // A thin sheet is brighter seen along itself.
        vec3 n = cross(dFdx(vP), dFdy(vP)); float ln = length(n);
        float along = ln > 1e-14 ? abs(dot(n / ln, d)) : 1.0;
        float thick = min(1.0 / max(along, 0.24), 4.2) * 0.45;
        vec3 c = vec3(0.05, 1.0, 0.24) * (green * ray + haze) + vec3(0.95, 0.035, 0.07) * red * (0.3 + 0.7 * fine) * 0.13 * storm + vec3(0.75, 0.14, 0.6) * hem * ray * 0.3 * storm;
        gl_FragColor = vec4(c * on * night * thick * (0.045 + 0.13 * storm) * mix(1.0, 0.3, smoothstep(1.2, 1.8, length(uEye))), 1.0);
      }`,
  }), [n]);
  useDispose(geo);
  useDispose(mat);
  const mesh = useRef<Mesh>(null);
  // Soft light, many sheets deep: drawn at half size into its own picture and laid over the sky.
  const half = useMemo(() => {
    const target = new WebGLRenderTarget(4, 4, { type: HalfFloatType, depthBuffer: false });
    const scene = new Scene();
    const sheet = new Mesh(geo, mat);
    sheet.frustumCulled = false;
    scene.add(sheet);
    const lay = new ShaderMaterial({
      depthTest: false, depthWrite: false, blending: AdditiveBlending, uniforms: { uPic: { value: target.texture } },
      vertexShader: 'out vec2 vAt; void main() { vAt = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D uPic; in vec2 vAt; void main() { gl_FragColor = vec4(texture(uPic, vAt).rgb, 1.0); }',
    });
    const size = new Vector2(), clear = new Color();
    const draw = (gl: WebGLRenderer, _: unknown, camera: Camera): void => {
      gl.getDrawingBufferSize(size).multiplyScalar(0.5).ceil();
      if (target.width !== size.x || target.height !== size.y) target.setSize(size.x, size.y);
      const was = { target: gl.getRenderTarget(), alpha: gl.getClearAlpha(), shadows: gl.shadowMap.autoUpdate };
      gl.getClearColor(clear);
      gl.shadowMap.autoUpdate = false;
      gl.setRenderTarget(target);
      gl.setClearColor(0x000000, 0);
      gl.state.buffers.color.setMask(true); // the hidden ball of the Earth leaves it shut, and then nothing is wiped
      gl.clear();
      const auto = gl.autoClear;
      gl.autoClear = false;
      gl.render(scene, camera);
      gl.autoClear = auto;
      gl.setClearColor(clear, was.alpha);
      gl.shadowMap.autoUpdate = was.shadows;
      gl.setRenderTarget(was.target);
    };
    return { target, lay, draw };
  }, [geo, mat]);
  useDispose(half.lay);
  useDispose(half.target);
  useFrame(({ camera, clock }) => {
    if (!mesh.current) return;
    const { kp } = view.current;
    mesh.current.visible = kp > 2.5;
    if (!mesh.current.visible) return;
    const u = mat.uniforms;
    u.uFix!.value.copy(frame.fix);
    u.uEye!.value.copy(frame.eye);
    u.uCam!.value.copy(camera.position);
    u.uSun!.value.copy(frame.sun);
    u.uUnit!.value = frame.unit;
    // The nearer pole, and in low orbit only the part of its oval that can be in view, cut on fixed steps so that nothing crawls.
    const e = frame.eye.clone().applyMatrix3(frame.fix);
    u.uSide!.value = e.dot(MAG_POLE) < 0 ? -1 : 1;
    const out = orbitView.from === 'outside';
    const span = out ? 2 * Math.PI : 1.9;
    const step = span / along;
    u.uSpan!.value = span;
    u.uFrom!.value = out ? 0 : Math.round(Math.atan2(e.dot(E2), e.dot(E1)) / step) * step;
    u.uEdge!.value = auroraEdge(kp);
    u.uKp!.value = kp;
    u.uT!.value = clock.elapsedTime;
  });
  return <mesh ref={mesh} name="aurora" geometry={SCREEN} material={half.lay} onBeforeRender={half.draw} frustumCulled={false} renderOrder={-90} />;
}
