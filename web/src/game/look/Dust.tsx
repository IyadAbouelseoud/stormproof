// Dust in the lamp's beam: a few hundred slow specks that only show where the light is.
import React, { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, BufferAttribute, BufferGeometry, ShaderMaterial, Vector3 } from 'three';
import { look } from './state';

export function Dust({ count = 260, still = false }: { count?: number; still?: boolean }): React.JSX.Element {
  const { geo, mat } = useMemo(() => {
    const g = new BufferGeometry();
    const p = new Float32Array(count * 3);
    const s = new Float32Array(count * 2);
    let seed = 7;
    const r = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < count; i++) {
      p.set([(r() - 0.5) * 1.3, r() * 0.95, (r() - 0.5) * 1.1], i * 3);
      s.set([r(), r()], i * 2);
    }
    g.setAttribute('position', new BufferAttribute(p, 3));
    g.setAttribute('seed', new BufferAttribute(s, 2));
    const m = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending,
      uniforms: { uT: { value: 0 }, uLamp: { value: 0 }, uBulb: { value: new Vector3() }, uDir: { value: new Vector3(0, -1, 0) }, uPx: { value: 900 } },
      vertexShader: `attribute vec2 seed; uniform float uT, uPx; uniform vec3 uBulb, uDir; varying float vA; varying float vS;
        void main() {
          vec3 p = position;
          p.x += 0.05 * sin( uT * 0.11 * ( 0.5 + seed.x ) + seed.y * 40.0 ) + 0.02 * sin( uT * 0.37 + seed.x * 60.0 );
          p.z += 0.05 * cos( uT * 0.09 * ( 0.5 + seed.y ) + seed.x * 50.0 );
          p.y = mod( p.y - uT * 0.004 * ( 0.3 + seed.x ) + 0.02 * sin( uT * 0.2 + seed.y * 30.0 ), 0.95 );
          vec3 w = vec3( uBulb.x, 0.93, uBulb.z ) + p;
          vec3 d = w - uBulb; float l = length( d );
          float cone = smoothstep( 0.62, 0.86, dot( d / max( l, 0.05 ), uDir ) );
          vA = cone * min( 1.0, 0.09 / ( l * l + 0.02 ) ) * ( 0.35 + 0.65 * seed.y ) * ( 0.7 + 0.3 * sin( uT * ( 0.6 + seed.x ) + seed.y * 90.0 ) );
          vec4 v = modelViewMatrix * vec4( w, 1.0 );
          float px = uPx * mix( 0.0011, 0.0032, seed.x * seed.x ) / - v.z;
          vS = px; gl_PointSize = max( px, 1.6 );
          gl_Position = projectionMatrix * v;
        }`,
      fragmentShader: `uniform float uLamp; varying float vA; varying float vS;
        void main() { vec2 q = gl_PointCoord - 0.5; float a = smoothstep( 0.5, 0.1, length( q ) ) * min( 1.0, vS / 1.6 );
          gl_FragColor = vec4( vec3( 1.0, 0.80, 0.56 ) * a * vA * uLamp * 1.3, 1.0 ); }`,
    });
    return { geo: g, mat: m };
  }, [count]);
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
  useFrame((st) => {
    const u = mat.uniforms;
    u.uT!.value = still ? 0 : st.clock.elapsedTime;
    u.uLamp!.value = look.now.groups.y * (1 - 0.6 * look.now.groups.z);
    (u.uBulb!.value as Vector3).set(...look.bulb);
    (u.uDir!.value as Vector3).set(look.aim[0] - look.bulb[0], look.aim[1] - look.bulb[1], look.aim[2] - look.bulb[2]).normalize();
    u.uPx!.value = st.size.height * st.viewport.dpr;
  });
  return <points geometry={geo} material={mat} frustumCulled={false} renderOrder={6} />;
}
