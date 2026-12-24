// What the eye sees of a lamp besides its light on things: the glare round it, seen only when it points our way,
// and the thin wires between the masts, which must stay a pixel wide at any distance.
import React, { useMemo } from 'react';
import { AdditiveBlending, BufferAttribute, BufferGeometry, InstancedBufferAttribute, InstancedBufferGeometry, LineBasicMaterial, ShaderMaterial, Vector3, type Vector3Tuple } from 'three';
import { useDispose } from '../build';
import { OUT } from './sky';

export interface Lamp { at: Vector3Tuple; dir: Vector3Tuple; cd: number; cone: number; core: number; kind: 'flood' | 'work'; size: number }

export function Glare({ lamps }: { lamps: readonly Lamp[] }): React.JSX.Element {
  const geo = useMemo(() => {
    const g = new InstancedBufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('at', new InstancedBufferAttribute(new Float32Array(lamps.flatMap((l) => [...l.at, l.size])), 4));
    g.setAttribute('aim', new InstancedBufferAttribute(new Float32Array(lamps.flatMap((l) => [...l.dir, l.kind === 'flood' ? 1 : 0])), 4));
    g.instanceCount = lamps.length;
    return g;
  }, [lamps]);
  const mat = useMemo(() => new ShaderMaterial({
    transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: OUT,
    vertexShader: /* glsl */ `attribute vec4 at, aim; uniform vec4 uAir; varying vec2 vQ; varying vec4 vC;
      void main() {
        vec3 v = cameraPosition - at.xyz; float d = length( v ); v /= d;
        float face = dot( v, normalize( aim.xyz ) );
        float see = smoothstep( -0.25, 0.75, face );
        // glare is in the eye: it keeps a size on screen, and only grows a little as we come nearer
        float r = at.w * 1.7 + d * mix( 0.0042, 0.0105, aim.w );
        vec4 p = viewMatrix * vec4( at.xyz + v * min( at.w * 2.0 + 0.35, d * 0.3 ), 1.0 );
        p.xy += position.xy * r;
        gl_Position = projectionMatrix * p; vQ = position.xy;
        vC = vec4( mix( vec3( 1.0, 0.80, 0.55 ), vec3( 1.0, 0.95, 0.88 ), aim.w ) * see * mix( 1.0, uAir.w, aim.w ) * mix( 1.5, 3.4, aim.w ) * smoothstep( 1.0, 6.0, d ), aim.w ); }`,
    fragmentShader: /* glsl */ `varying vec2 vQ; varying vec4 vC;
      void main() { float r = length( vQ ); if ( r > 1.0 ) discard;
        float core = exp( - r * r * 60.0 ), halo = 0.10 * exp( - r * 5.0 );
        float ray = 0.10 * vC.w * ( exp( - abs( vQ.x ) * 42.0 ) * exp( - abs( vQ.y ) * 4.6 ) + exp( - abs( vQ.y ) * 42.0 ) * exp( - abs( vQ.x ) * 4.6 ) );
        gl_FragColor = vec4( vC.rgb * ( core + halo + ray ) * ( 1.0 - smoothstep( 0.7, 1.0, r ) ), 1.0 ); }`,
  }), []);
  useDispose(geo);
  useDispose(mat);
  return <mesh name="pad_glare" geometry={geo} material={mat} frustumCulled={false} renderOrder={20} />;
}

export function Wires({ paths, strength = 0.42 }: { paths: readonly (readonly number[][])[]; strength?: number }): React.JSX.Element {
  const geo = useMemo(() => {
    const p = paths.flatMap((w) => w.slice(1).flatMap((q, i) => [...w[i]!, ...q]));
    return new BufferGeometry().setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  }, [paths]);
  const mat = useMemo(() => new LineBasicMaterial({ color: '#141a22', transparent: true, opacity: strength, depthWrite: false }), [strength]);
  useDispose(geo);
  useDispose(mat);
  return <lineSegments name="pad_wires" geometry={geo} material={mat} renderOrder={5} />;
}
/** For tests and for whoever needs the rocket's lamps. */
export const floodsOf = (lamps: readonly Lamp[]): Lamp[] => lamps.filter((l) => l.kind === 'flood');
export const aimOf = (l: Lamp): Vector3 => new Vector3(...l.dir).normalize();
