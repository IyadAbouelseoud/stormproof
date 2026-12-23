// The Sun. In space it is what it is there: a white disc too bright to look at, with the glare a real lens gives. NASA's
// picture of that day lies in it, and `read` (0 to 1) puts the dark filter in front so that it can be read. The disc is drawn
// larger than life (Engineer says so). In rooms the same picture is on a wall screen.
import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, Color, ShaderMaterial, Vector3, type Group } from 'three';
import { sunNear } from '../../skyData';
import type { ISODate, SkyState } from '../core/contracts';
import { useDispose } from '../places/build';
import { usePicture } from './textures';

/** True width of the Sun from the Earth is 0.53 degrees; drawn this many times larger. */
export const SUN_ENLARGED = 3.4;
const FAR = 18000;
const quad = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

/** `dir` is read every frame. `air`: the colour the air leaves of it, 1 1 1 in the clear, falling to red at the limb and to 0 behind the Earth. */
export function SunDisc({ image, dir, air, read = 0 }: { image: SkyState['sunImage']; dir: React.RefObject<Vector3>; air?: React.RefObject<Color>; read?: number }): React.JSX.Element {
  const g = useRef<Group>(null);
  // Behind the Earth's air: the disc and its corona. The Earth covers them as it should.
  const disc = useMemo(() => new ShaderMaterial({
    depthTest: false, depthWrite: false, transparent: false, blending: AdditiveBlending,
    uniforms: { uMap: { value: null }, uHas: { value: 0 }, uRead: { value: 0 }, uAir: { value: new Color(1, 1, 1) } }, vertexShader: quad,
    // The 171 picture's disc fills 78% of its frame; the plane is two frames wide.
    fragmentShader: `uniform sampler2D uMap; uniform float uHas, uRead; uniform vec3 uAir; varying vec2 vUv;
      void main(){ vec2 q = (vUv - 0.5) * 2.0 + 0.5; float r = length(vUv - 0.5) * 4.0 / 0.78;
        vec3 pic = uHas > 0.5 && q.x > 0.0 && q.y > 0.0 && q.x < 1.0 && q.y < 1.0 ? texture2D(uMap, q).rgb : vec3(0.0);
        float edge = smoothstep(1.28, 1.0, r), disc = smoothstep(1.01, 0.97, r), rim = sqrt(max(0.0, 1.0 - min(r, 1.0) * min(r, 1.0)));
        vec3 bare = vec3(1.0, 0.95, 0.86) * disc * (9.0 + 5.0 * rim) * (0.55 + 0.9 * pic.g) + pic * pic * edge * (1.0 - disc) * 3.0;
        vec3 read = pic * edge * 1.9;
        gl_FragColor = vec4(mix(bare, read, uRead) * mix(uAir, vec3(max(uAir.r, 0.0)), uRead), 1.0); }`,
  }), []);
  // In the lens: a soft bloom and a few thin rays from the edges of the aperture.
  const glare = useMemo(() => new ShaderMaterial({
    depthTest: false, depthWrite: false, transparent: false, blending: AdditiveBlending,
    uniforms: { uK: { value: 0 }, uAir: { value: new Color(1, 1, 1) } }, vertexShader: quad,
    fragmentShader: `uniform float uK; uniform vec3 uAir; varying vec2 vUv;
      void main(){ vec2 p = (vUv - 0.5) * 2.0; float r = length(p); if (r > 1.0) discard; float a = atan(p.y, p.x) + 0.26;
        float out1 = (1.0 - r) * (1.0 - r);
        float veil = 0.0016 / (r * r + 0.0005) + 0.035 * exp(-r * 9.0);
        float ray = pow(abs(cos(a * 3.0)), 260.0) * 0.012 / (r + 0.02) + pow(abs(cos(a * 9.0 + 1.1)), 90.0) * 0.002 / (r + 0.04);
        gl_FragColor = vec4((vec3(1.0, 0.93, 0.84) * veil + vec3(0.95, 0.97, 1.0) * ray * exp(-r * 2.6)) * out1 * uK * uAir, 1.0); }`,
  }), []);
  useDispose(disc);
  useDispose(glare);
  const tex = usePicture(image?.src);
  disc.uniforms.uMap!.value = tex;
  disc.uniforms.uHas!.value = tex ? 1 : 0;
  disc.uniforms.uRead!.value = read;
  useFrame(({ camera }) => {
    if (!g.current) return;
    g.current.position.copy(dir.current).normalize().multiplyScalar(FAR).add(camera.position);
    g.current.quaternion.copy(camera.quaternion);
    if (air?.current) { disc.uniforms.uAir!.value.copy(air.current); glare.uniforms.uAir!.value.copy(air.current); }
    glare.uniforms.uK!.value = 1 - read * 0.93;
  });
  const frame = (2 * Math.tan((0.53 * SUN_ENLARGED * Math.PI) / 360) * FAR) / 0.78;
  return (
    <group ref={g} name="sun">
      <mesh material={disc} scale={frame * 2} renderOrder={-97} frustumCulled={false}><planeGeometry /></mesh>
      <mesh material={glare} scale={FAR * 1.1} renderOrder={-60} frustumCulled={false}><planeGeometry /></mesh>
    </group>
  );
}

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
