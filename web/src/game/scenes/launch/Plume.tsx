// The flame of whichever engine is running. Hangs in <Rocket first second>; origin at the nozzle exits, gas along -y.
import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, Color, CylinderGeometry, DoubleSide, ShaderMaterial, type Mesh } from 'three';
import { useDispose } from '../../places/build';
import { flameRadius, type RocketDrive, type RocketSpec } from '../../places/Rocket';

const FLAME = new CylinderGeometry(0.98, 0.5, 1, 40, 24, true).translate(0, -0.5, 0);
function plume(): ShaderMaterial {
  return new ShaderMaterial({
    transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending,
    uniforms: { uT: { value: 0 }, uBurn: { value: 0 }, uThin: { value: 0 }, uHot: { value: new Color('#FFF2DC') }, uSol: { value: new Color('#FF5A1F') } },
    vertexShader: `uniform float uThin; varying float vY; varying vec3 vN, vV;
      void main(){ vY = clamp(1.0 - uv.y, 0.0, 1.0); vec3 p = position; float w = 1.0 + pow(vY, 0.75) * uThin * 6.0; p.xz *= w; vec4 m = modelViewMatrix * vec4(p, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-m.xyz); gl_Position = projectionMatrix * m; }`,
    fragmentShader: `uniform float uT, uBurn, uThin; uniform vec3 uHot, uSol; varying float vY; varying vec3 vN, vV;
      void main(){ float y = clamp(vY, 0.0, 1.0); // edge samples reach past the ends, and pow of a negative is not a number
        float core = pow(abs(dot(normalize(vN), normalize(vV))) + 1e-4, 1.0 + 1.5 * y + 1.6 * uThin);
        float diamonds = 0.82 + 0.18 * sin(vY * 58.0 - uT * 3.0) * (1.0 - uThin) * (1.0 - y);
        float flick = 0.95 + 0.05 * sin(uT * 37.0 + vY * 9.0);
        float fall = pow(1.0 - y, mix(1.3, 2.6, uThin));
        // In vacuum the gas spreads at once: a pale veil, and only a small bright core at the bell.
        vec3 c = mix(mix(uSol, vec3(0.66, 0.64, 0.72), uThin), uHot, clamp(fall * core * 1.25, 0.0, 1.0));
        gl_FragColor = vec4(c * core * fall * diamonds * flick * uBurn * (mix(9.0, 0.3, uThin) + uThin * 7.0 * exp(-y * 34.0)), 1.0); }`,
  });
}

export function Plume({ stage, spec, drive }: { stage: 'first' | 'second'; spec: RocketSpec; drive: React.RefObject<RocketDrive> }): React.JSX.Element {
  const mesh = useRef<Mesh>(null);
  const mat = useMemo(plume, []);
  useDispose(mat);
  useFrame((st) => {
    const d = drive.current;
    const on = (d.stage > 0) === (stage === 'second') && d.burn > 0.01;
    if (!mesh.current) return;
    mesh.current.visible = on;
    const r = flameRadius(spec, stage);
    mesh.current.scale.set(r, spec.r * (stage === 'second' ? 16 : 19) * (0.6 + 0.4 * d.burn), r);
    mat.uniforms.uT!.value = st.clock.elapsedTime;
    mat.uniforms.uBurn!.value = d.burn;
    mat.uniforms.uThin!.value = d.thin;
  });
  return <mesh ref={mesh} geometry={FLAME} material={mat} visible={false} frustumCulled={false} />;
}
