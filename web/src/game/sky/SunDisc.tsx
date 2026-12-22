// The Sun: NASA's picture of that day. In space it hangs in its true direction, larger than life so the
// picture can be read (Engineer says so); in rooms the same picture is on a wall screen.
import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, Color, ShaderMaterial, Vector3, type Group } from 'three';
import { sunNear } from '../../skyData';
import type { ISODate, SkyState } from '../core/contracts';
import { useDispose } from '../places/build';
import { usePicture } from './textures';

/** True width of the Sun from the Earth is 0.53 degrees; drawn this many times larger. */
export const SUN_ENLARGED = 5;
const FAR = 30000;

function discMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    uniforms: { uMap: { value: null }, uHas: { value: 0 }, uTint: { value: new Color('#ff5a1f') }, uGain: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D uMap; uniform float uHas, uGain; uniform vec3 uTint; varying vec2 vUv;
      void main(){ vec2 p = vUv * 2.0 - 1.0; float r = length(p); vec2 q = (vUv - 0.5) * 3.0 + 0.5;
        vec3 pic = (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) ? vec3(0.0) : texture2D(uMap, q).rgb;
        float edge = smoothstep(1.0, 0.82, length((q - 0.5) * 2.0));
        vec3 c = uHas > 0.5 ? pic * edge * 3.2 : vec3(1.0, 0.93, 0.82) * smoothstep(0.24, 0.22, r) * 4.0;
        c += uTint * exp(-r * 5.0) * 0.55 * (1.0 - smoothstep(0.6, 1.0, r)) + vec3(1.0, 0.9, 0.78) * exp(-r * 13.0) * 1.2;
        gl_FragColor = vec4(c * uGain, 1.0); }`,
  });
}
/** In space. `dir` is read every frame. */
export function SunDisc({ image, dir, dim }: { image: SkyState['sunImage']; dir: React.RefObject<Vector3>; dim?: React.RefObject<number> }): React.JSX.Element {
  const g = useRef<Group>(null);
  const mat = useMemo(() => { const m = discMaterial(); m.depthTest = false; m.transparent = false; return m; }, []);
  useDispose(mat);
  const tex = usePicture(image?.src);
  mat.uniforms.uMap!.value = tex;
  mat.uniforms.uHas!.value = tex ? 1 : 0;
  useFrame(({ camera }) => {
    if (!g.current) return;
    g.current.position.copy(dir.current).normalize().multiplyScalar(FAR).add(camera.position);
    g.current.lookAt(camera.position);
    mat.uniforms.uGain!.value = dim?.current ?? 1;
  });
  // The picture shows the corona too: its frame is about 1.25 Sun widths, and the plane three frames.
  const size = 2 * Math.tan((0.53 * SUN_ENLARGED * Math.PI) / 360) * FAR * 1.25 * 3;
  return <group ref={g} name="sun"><mesh material={mat} scale={size} renderOrder={-97} frustumCulled={false}><planeGeometry /></mesh></group>;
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
