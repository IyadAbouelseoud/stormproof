// The Moon beside the Sun of the picture, at its true angle for the date, with the phase that follows from it (moon.ts).
// Its face is drawn: a grey disc with darker plains and craters from noise, not a map of the real one. As wide against life as the Sun.
import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CustomBlending, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector3, type Mesh } from 'three';
import { useDispose } from '../places/build';
import { orbitView } from './orbitView';
import { SUN_ENLARGED } from './SunDisc';

const FAR = 17900;
/** `sun`: direction to the Sun in the scene; `dark`: 0 by day, 1 with the eye used to the night. */
export function MoonDisc({ sun, dark }: { sun: React.RefObject<Vector3>; dark: React.RefObject<number> }): React.JSX.Element {
  const ref = useRef<Mesh>(null);
  const mat = useMemo(() => new ShaderMaterial({
    depthTest: false, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
    uniforms: { uTo: { value: new Vector3() }, uGain: { value: 0.2 } },
    vertexShader: 'varying vec2 vAt; void main(){ vAt = position.xy * 2.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uTo; uniform float uGain; varying vec2 vAt;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){ vec2 p = vAt * 1.12; float r = length(p); float w = fwidth(r); float on = 1.0 - smoothstep(1.0 - w, 1.0 + w, r);
        if (on < 0.004) discard;
        vec3 nn = vec3(p, sqrt(max(0.0, 1.0 - r * r))); vec2 q = p * (1.0 + 0.25 * r * r);
        float sea = smoothstep(0.42, 0.66, 0.6 * n(q * 2.1 + 3.7) + 0.4 * n(q * 5.3 + 1.1) - 0.10 * q.x + 0.10 * q.y);
        float rough = n(q * 13.0) * 0.5 + n(q * 27.0) * 0.5;
        float ray = 0.0; vec2 c = q - vec2(-0.12, -0.68); ray = exp(-dot(c, c) * 14.0) * (0.5 + 0.5 * n(vec2(atan(c.y, c.x) * 5.0, 2.0)));
        float grey = mix(1.0, 0.52, sea) * (0.86 + 0.28 * rough) + 0.25 * ray;
        // The Moon sends light back the way it came: a full disc is even, without a dark rim.
        float mu = dot(nn, uTo); float lit = smoothstep(-0.02, 0.16 + 0.3 * rough, mu) * (0.55 + 0.45 * sqrt(max(0.0, mu)));
        gl_FragColor = vec4(vec3(1.0, 0.97, 0.91) * (grey * lit * uGain + 0.0010) * on, on); }`,
  }), []);
  useDispose(mat);
  useFrame(({ camera }) => {
    const m = ref.current;
    if (!m) return;
    m.position.copy(orbitView.moon).multiplyScalar(FAR).add(camera.position);
    m.quaternion.copy(camera.quaternion);
    mat.uniforms.uTo!.value.copy(sun.current).applyQuaternion(camera.quaternion.clone().invert()).normalize();
    // By night the eye is seven times wider: held back, or its face would burn out.
    mat.uniforms.uGain!.value = 0.30 - 0.18 * dark.current;
  });
  return <mesh ref={ref} name="moon" material={mat} scale={2 * Math.tan((0.52 * SUN_ENLARGED * Math.PI) / 360) * FAR * 1.12} renderOrder={-96} frustumCulled={false}><planeGeometry /></mesh>;
}
