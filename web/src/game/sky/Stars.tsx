// The real stars: 6,000 of them as sharp points at their true places and colours, over a faint Milky Way (NASA's Deep
// Star Maps). In sunlight the eye is closed down and they are gone, as in every photograph from orbit; `seen` opens it.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, Quaternion, ShaderMaterial, type Group } from 'three';
import { SKY, parseStars } from '../../skyData';
import { useDispose } from '../places/build';
import { usePicture } from './textures';

const FAR = 20000;
let points: Promise<BufferGeometry | null> | null = null;
function starPoints(): Promise<BufferGeometry | null> {
  const src = SKY.starList?.src;
  if (!src) return Promise.resolve(null);
  points ??= fetch(import.meta.env.BASE_URL + src).then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => {
    if (!b) return null;
    const s = parseStars(b);
    return new BufferGeometry().setAttribute('position', new BufferAttribute(s.position, 3)).setAttribute('tint', new BufferAttribute(s.color, 3)).setAttribute('mag', new BufferAttribute(s.magnitude, 1));
  }).catch(() => { points = null; return null; });
  return points;
}
/** `turn` takes the sky's axes to the scene's (the same turn as the Earth). `seen`: 0 in full sunlight, 1 with the eye used to the dark. */
export function Stars({ turn, brightness = 1, seen }: { turn?: React.RefObject<Quaternion>; brightness?: number; seen?: React.RefObject<number> }): React.JSX.Element {
  const milky = usePicture((SKY.milkyWay ?? SKY.stars)?.src, true);
  const [geo, setGeo] = useState<BufferGeometry | null>(null);
  useEffect(() => { let on = true; void starPoints().then((g) => { if (on) setGeo(g); }); return () => { on = false; }; }, []);
  const g = useRef<Group>(null);
  // Always drawn, black where there is nothing: space is black, not the colour of an empty page.
  const back = useMemo(() => new ShaderMaterial({
    side: BackSide, depthTest: false, depthWrite: false, uniforms: { uMap: { value: null }, uGain: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D uMap; uniform float uGain; varying vec2 vUv; void main(){ vec3 c = texture2D(uMap, vUv).rgb; gl_FragColor = vec4(pow(c, vec3(1.35)) * uGain, 1.0); }',
  }), []);
  const mat = useMemo(() => new ShaderMaterial({
    depthTest: false, depthWrite: false, transparent: false, blending: AdditiveBlending,
    uniforms: { uGain: { value: 0 }, uPx: { value: 1 } },
    vertexShader: `attribute vec3 tint; attribute float mag; uniform float uGain, uPx; varying vec3 vC;
      void main(){ float f = pow(10.0, -0.4 * mag); vC = mix(vec3(1.0), tint, 0.75) * pow(f, 0.8) * uGain;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = (4.0 + 3.0 * sqrt(f)) * uPx; }`,
    // A bell 1.6 dots wide: a star is a point, but one no wider than a dot would flicker as it crosses the screen.
    fragmentShader: `varying vec3 vC; uniform float uPx; void main(){ vec2 p = (gl_PointCoord - 0.5) * 2.0; float r = dot(p, p); if (r > 1.0) discard; gl_FragColor = vec4(vC * exp(-r * 3.4) * (1.0 - r), 1.0); }`,
  }), []);
  useDispose(back);
  useDispose(mat);
  back.uniforms.uMap!.value = milky;
  useFrame(({ camera, viewport }) => {
    const k = seen?.current ?? 1;
    back.uniforms.uGain!.value = milky ? 0.022 * brightness * k * k : 0;
    mat.uniforms.uGain!.value = 1.3 * brightness * (0.012 + k);
    mat.uniforms.uPx!.value = viewport.dpr;
    g.current?.position.copy(camera.position);
    if (turn?.current) g.current?.quaternion.copy(turn.current);
  });
  return (
    <group ref={g} name="stars">
      <mesh material={back} scale={[FAR, FAR, -FAR]} frustumCulled={false} renderOrder={-99}><sphereGeometry args={[1, 48, 24]} /></mesh>
      {geo && <points geometry={geo} material={mat} scale={FAR} frustumCulled={false} renderOrder={-98} />}
    </group>
  );
}
