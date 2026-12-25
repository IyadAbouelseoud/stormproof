// A NASA picture laid on the ground where it was taken, in kilometres, curved with the Earth. Its edge is feathered into
// the month's map. Rain estimates are black where none was estimated, and black is left out.
import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferGeometry, DataTexture, Float32BufferAttribute, Matrix4, ShaderMaterial, Vector3, type Group, type Texture } from 'three';
import { damp } from '../../core/camera';
import { useDispose } from '../../places/build';
import { EARTH_R_KM, orbitView } from '../../sky/orbitView';

const RAD = Math.PI / 180;
export type Box = readonly [number, number, number, number];
const GRID = 24;
/** East, up and north of the middle, km. */
function sheet([s, w, n, e]: Box): BufferGeometry {
  const pos: number[] = [], uv: number[] = [], ix: number[] = [];
  const lat0 = (s + n) / 2, lon0 = (w + e) / 2;
  for (let j = 0; j <= GRID; j++) for (let i = 0; i <= GRID; i++) {
    const lat = s + ((n - s) * j) / GRID, dl = (w + ((e - w) * i) / GRID - lon0) * RAD;
    const c = Math.cos(lat * RAD), x = EARTH_R_KM * c * Math.sin(dl);
    const y = EARTH_R_KM * (Math.cos(lat0 * RAD) * c * Math.cos(dl) + Math.sin(lat0 * RAD) * Math.sin(lat * RAD) - 1);
    const z = EARTH_R_KM * (Math.cos(lat0 * RAD) * Math.sin(lat * RAD) - Math.sin(lat0 * RAD) * c * Math.cos(dl));
    pos.push(x, y, -z);
    uv.push(i / GRID, j / GRID);
    if (i < GRID && j < GRID) { const a = j * (GRID + 1) + i; ix.push(a, a + 1, a + GRID + 2, a, a + GRID + 2, a + GRID + 1); }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  return g;
}
const blank = new DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
blank.needsUpdate = true;
const o = new Vector3(), e = new Vector3(), n = new Vector3(), u = new Vector3();
const basis = new Matrix4();

export function GroundPatch({ picture, box, rain = false, show, gain = 0.62 }: { picture: Texture | null; box: Box; rain?: boolean; show: boolean; gain?: number }): React.JSX.Element {
  const ref = useRef<Group>(null);
  const [s, w, no, ea] = box;
  const geo = useMemo(() => sheet([s, w, no, ea]), [s, w, no, ea]);
  useDispose(geo);
  const mat = useMemo(() => new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uMap: { value: blank }, uSeen: { value: 0 }, uRain: { value: 0 }, uGain: { value: 0.6 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `uniform sampler2D uMap; uniform float uSeen, uRain, uGain; varying vec2 vUv;
      void main(){ vec4 t = texture2D( uMap, vUv ); vec2 d = min( vUv, 1.0 - vUv );
        float edge = smoothstep( 0.0, 0.09, d.x ) * smoothstep( 0.0, 0.09, d.y );
        edge *= mix( smoothstep( 0.002, 0.012, max( t.r, max( t.g, t.b ) ) ), 1.0, uRain ); // the picture is empty over open sea: the map's own sea shows there
        float wet = smoothstep( 0.02, 0.12, max( t.r, max( t.g, t.b ) ) );
        vec3 c = mix( clamp( ( t.rgb - 0.36 ) * 1.18 + 0.36, 0.0, 1.0 ), t.rgb, uRain );
        // the edge of what was asked for: outside it there is no estimate, which is not the same as no rain
        float line = uRain * 0.55 * ( 1.0 - smoothstep( 0.0, 0.004, min( d.x, d.y ) ) );
        c = mix( c, vec3( 1.0 ), line ); wet = max( wet, line );
        gl_FragColor = vec4( c * uGain, uSeen * mix( edge, wet * 0.72, uRain ) ); }`,
  }), []);
  useDispose(mat);
  mat.uniforms.uMap!.value = picture ?? blank;
  mat.uniforms.uRain!.value = rain ? 1 : 0;
  mat.uniforms.uGain!.value = gain;
  const lat = (s + no) / 2, lon = (w + ea) / 2;
  useFrame(({ camera }, dt) => {
    const g = ref.current;
    if (!g) return;
    const goal = show && picture ? 1 : 0;
    const k = mat.uniforms.uSeen!;
    k.value = damp(k.value as number, goal, 7, Math.min(dt, 0.1));
    g.visible = (k.value as number) > 0.01 && orbitView.from !== 'outside';
    if (!g.visible) return;
    orbitView.placeNear(lat, lon, 0, o);
    orbitView.placeNear(lat, lon + 0.01, 0, e).sub(o).normalize();
    orbitView.placeNear(lat + 0.01, lon, 0, n).sub(o).normalize();
    u.copy(e).cross(n).normalize();
    e.copy(n).cross(u);
    g.quaternion.setFromRotationMatrix(basis.makeBasis(e, u, n.negate()));
    g.position.set(o.x + camera.position.x * 0.999, o.y + camera.position.y * 0.999, o.z + camera.position.z * 0.999);
  });
  return <group ref={ref} name="ground_patch" visible={false}><mesh geometry={geo} material={mat} frustumCulled={false} renderOrder={rain ? -92 : -93} /></group>;
}
