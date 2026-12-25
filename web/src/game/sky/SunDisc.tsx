// The Sun. In space it is what it is there: a white disc too bright to look at, with the glare a real lens gives. NASA's
// picture of that day lies in it, and `read` (0 to 1) puts the dark filter in front so that it can be read. The disc is drawn
// larger than life (Engineer says so). In rooms the same picture is on a wall screen.
// Low over the Earth the air bends its light: the disc is pressed flat and its lower edge is redder than its upper one.
import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, Color, ShaderMaterial, Vector2, Vector3, type Group, type Mesh, type PerspectiveCamera } from 'three';
import { sunNear } from '../../skyData';
import type { ISODate, SkyState } from '../core/contracts';
import { useDispose } from '../places/build';
import { SCREEN } from './Earth';
import { usePicture } from './textures';

/** True width of the Sun from the Earth is 0.53 degrees; drawn this many times larger. */
export const SUN_ENLARGED = 3.4;
const FAR = 18000;
const quad = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
/** The Sun as the air shows it: the colour of its lower and upper edge, and how far it is pressed flat (1 = round). */
export interface LowSun { low: Color; top: Color; flat: number }

/** `dir` is read every frame. `air`: the colour the air leaves of it, 1 1 1 in the clear, falling to red at the limb and to 0 behind the Earth. */
export function SunDisc({ image, dir, air, edge, read = 0 }: { image: SkyState['sunImage']; dir: React.RefObject<Vector3>; air?: React.RefObject<Color>; edge?: React.RefObject<LowSun>; read?: number }): React.JSX.Element {
  const g = useRef<Group>(null);
  const ghosts = useRef<Mesh>(null);
  // Behind the Earth's air: the disc and its corona. The Earth covers them as it should.
  const disc = useMemo(() => new ShaderMaterial({
    depthTest: false, depthWrite: false, transparent: false, blending: AdditiveBlending,
    uniforms: { uMap: { value: null }, uHas: { value: 0 }, uRead: { value: 0 }, uAir: { value: new Color(1, 1, 1) }, uLow: { value: new Color(1, 1, 1) }, uTop: { value: new Color(1, 1, 1) }, uFlat: { value: 1 }, uUp: { value: new Vector2(0, 1) } }, vertexShader: quad,
    // The 171 picture's disc fills 78% of its frame; the plane is two frames wide.
    fragmentShader: `uniform sampler2D uMap; uniform float uHas, uRead, uFlat; uniform vec3 uAir, uLow, uTop; uniform vec2 uUp; varying vec2 vUv;
      void main(){ vec2 p = vUv - 0.5; float h = dot(p, uUp); p += uUp * h * (1.0 / uFlat - 1.0); h = dot(p, uUp);
        vec2 q = p * 2.0 + 0.5; float r = length(p) * 4.0 / 0.78;
        vec3 pic = uHas > 0.5 && q.x > 0.0 && q.y > 0.0 && q.x < 1.0 && q.y < 1.0 ? texture2D(uMap, q).rgb : vec3(0.0);
        float edge = smoothstep(1.28, 1.0, r), disc = smoothstep(1.02, 0.96, r), rim = sqrt(max(0.0, 1.0 - min(r, 1.0) * min(r, 1.0)));
        vec3 bare = vec3(1.0, 0.97, 0.92) * disc * (13.0 + 5.0 * rim) * (0.75 + 0.5 * pic.g);
        vec3 read = pic * edge * 1.9;
        vec3 tint = mix(uLow, uTop, clamp(h * 2.0 / 0.39 * 0.5 + 0.5, 0.0, 1.0));
        // Through the rim of the air it can be looked at: a deep orange disc. It whitens as it climbs out.
        float up = smoothstep(0.12, 0.88, tint.g); vec3 hue = tint / max(tint.r, 1e-4); hue = mix(vec3(1.0, 0.30 + 0.5 * hue.g, 0.05 + 0.6 * hue.b), hue, up);
        vec3 low = bare / 13.0 * hue * mix(0.34, 13.0, up * up) * smoothstep(0.0, 0.02, tint.r);
        gl_FragColor = vec4(mix(low, read * max(uAir.r, 0.0), uRead), 1.0); }`,
  }), []);
  // In the lens: a hot small bloom that falls off steeply, a wide faint veil, and no star.
  const glare = useMemo(() => new ShaderMaterial({
    depthTest: false, depthWrite: false, transparent: false, blending: AdditiveBlending,
    uniforms: { uK: { value: 0 }, uAir: { value: new Color(1, 1, 1) } }, vertexShader: quad,
    fragmentShader: `uniform float uK; uniform vec3 uAir; varying vec2 vUv;
      void main(){ vec2 p = (vUv - 0.5) * 2.0; float r = length(p); if (r > 1.0) discard;
        float out1 = (1.0 - r) * (1.0 - r);
        float veil = 0.00042 / (r * r + 0.00028) + 0.07 * exp(-r * 21.0) + 0.012 * exp(-r * 4.5);
        gl_FragColor = vec4(mix(vec3(1.0, 0.95, 0.88), vec3(0.86, 0.93, 1.0), smoothstep(0.0, 0.35, r)) * veil * out1 * uK * uAir.r * mix(vec3(1.0, 0.46, 0.16), vec3(1.0), smoothstep(0.05, 0.9, uAir.g / max(uAir.r, 1e-4)) * uAir.r), 1.0); }`,
  }), []);
  // Light that has bounced between the glasses of the lens: a few faint discs on the line through the middle of the picture.
  const inside = useMemo(() => new ShaderMaterial({
    depthTest: false, depthWrite: false, transparent: false, blending: AdditiveBlending,
    uniforms: { uAt: { value: new Vector2() }, uWide: { value: 1.6 }, uK: { value: new Color(0, 0, 0) } },
    vertexShader: 'varying vec2 vP; uniform float uWide; void main(){ vP = position.xy * vec2(uWide, 1.0); gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform vec2 uAt; uniform vec3 uK; varying vec2 vP;
      float ring(vec2 c, float r, float soft, float hollow){ float d = length(vP - c) / r; return (1.0 - smoothstep(1.0 - soft, 1.0, d)) * mix(1.0, d * d, hollow); }
      void main(){ vec3 c = vec3(0.10, 0.34, 0.30) * ring(-uAt * 0.42, 0.055, 0.25, 0.7) + vec3(0.30, 0.16, 0.34) * ring(-uAt * 0.78, 0.12, 0.12, 0.85)
          + vec3(0.12, 0.20, 0.40) * ring(uAt * 0.45, 0.035, 0.5, 0.2) + vec3(0.32, 0.20, 0.10) * ring(-uAt * 1.25, 0.21, 0.08, 0.93);
        gl_FragColor = vec4(c * uK, 1.0); }`,
  }), []);
  useDispose(disc);
  useDispose(glare);
  useDispose(inside);
  const tex = usePicture(image?.src);
  disc.uniforms.uMap!.value = tex;
  disc.uniforms.uHas!.value = tex ? 1 : 0;
  disc.uniforms.uRead!.value = read;
  const at = useMemo(() => new Vector3(), []);
  useFrame(({ camera }) => {
    if (!g.current) return;
    g.current.position.copy(dir.current).normalize().multiplyScalar(FAR).add(camera.position);
    g.current.quaternion.copy(camera.quaternion);
    const u = disc.uniforms;
    if (air?.current) { u.uAir!.value.copy(air.current); u.uLow!.value.copy(edge?.current.low ?? air.current); u.uTop!.value.copy(edge?.current.top ?? air.current); glare.uniforms.uAir!.value.copy(air.current); }
    u.uFlat!.value = edge?.current.flat ?? 1;
    at.set(0, 1, 0).transformDirection(camera.matrixWorldInverse);
    (u.uUp!.value as Vector2).set(at.x, at.y).normalize();
    glare.uniforms.uK!.value = 1 - read * 0.93;
    // The bounced light goes as the Sun leaves the picture.
    const cam = camera as PerspectiveCamera, m = ghosts.current;
    at.copy(g.current.position).project(cam);
    const front = at.z < 1 && at.z > -1 ? 1 : 0, out = Math.max(Math.abs(at.x), Math.abs(at.y));
    const k = front * (1 - Math.min(1, Math.max(0, (out - 0.8) / 0.35))) * (1 - read);
    if (m) m.visible = k > 0.01 && (air?.current.r ?? 1) > 0.01;
    inside.uniforms.uWide!.value = cam.aspect;
    (inside.uniforms.uAt!.value as Vector2).set(at.x * cam.aspect, at.y);
    (inside.uniforms.uK!.value as Color).copy(air?.current ?? WHITE).multiplyScalar(0.034 * k);
  });
  const frame = (2 * Math.tan((0.53 * SUN_ENLARGED * Math.PI) / 360) * FAR) / 0.78;
  return (
    <>
      <group ref={g} name="sun">
        <mesh material={disc} scale={frame * 2} renderOrder={-97} frustumCulled={false}><planeGeometry /></mesh>
        <mesh material={glare} scale={FAR * 1.1} renderOrder={-60} frustumCulled={false}><planeGeometry /></mesh>
      </group>
      <mesh ref={ghosts} name="lens" geometry={SCREEN} material={inside} renderOrder={40} frustumCulled={false} />
    </>
  );
}
const WHITE = new Color(1, 1, 1);

/** The picture for a date on a screen in a room, facing +z. */
export function SunScreen({ date, size }: { date: ISODate; size: number }): React.JSX.Element {
  const pic = sunNear(date);
  const tex = usePicture(pic?.src);
  return (
    <mesh name="sun_screen">
      <planeGeometry args={[size, size]} />
      {tex ? <meshBasicMaterial key="pic" map={tex} color="#b9b4ac" /> : <meshStandardMaterial key="off" color="#07090d" roughness={0.2} />}
    </mesh>
  );
}
