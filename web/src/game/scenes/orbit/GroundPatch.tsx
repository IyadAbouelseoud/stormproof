// A NASA picture laid on the ground where it was taken, in kilometres, curved with the Earth. The picture itself is shown
// as it is. Round it the month's map takes on the picture's own colour and light, and the two melt over a wide, uneven band.
// The lumps finer than the map's dots out there are drawn. Rain estimates are black where none was estimated, and black is left out.
import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BufferGeometry, DataTexture, Float32BufferAttribute, Matrix4, ShaderMaterial, Vector3, Vector4, type Group, type Texture } from 'three';
import { damp } from '../../core/camera';
import { useDispose } from '../../places/build';
import { monthMap } from '../../sky/Earth';
import { EARTH_R_KM, orbitView } from '../../sky/orbitView';
import { usePicture } from '../../sky/textures';

const RAD = Math.PI / 180;
export type Box = readonly [number, number, number, number];
const GRID = 30;
/** How far the ground round the picture is drawn, in widths of the picture on every side. */
const ROUND = 2;
/** East, up and north of the middle, km. */
function sheet([s0, w0, n0, e0]: Box, round: number): BufferGeometry {
  const a = (n0 - s0) * round, b = (e0 - w0) * round, s = s0 - a, n = n0 + a, w = w0 - b, e = e0 + b;
  const pos: number[] = [], uv: number[] = [], ix: number[] = [];
  const lat0 = (s + n) / 2, lon0 = (w + e) / 2;
  for (let j = 0; j <= GRID; j++) for (let i = 0; i <= GRID; i++) {
    const lat = s + ((n - s) * j) / GRID, dl = (w + ((e - w) * i) / GRID - lon0) * RAD;
    const c = Math.cos(lat * RAD), x = EARTH_R_KM * c * Math.sin(dl);
    const y = EARTH_R_KM * (Math.cos(lat0 * RAD) * c * Math.cos(dl) + Math.sin(lat0 * RAD) * Math.sin(lat * RAD) - 1);
    const z = EARTH_R_KM * (Math.cos(lat0 * RAD) * Math.sin(lat * RAD) - Math.sin(lat0 * RAD) * c * Math.cos(dl));
    pos.push(x, y, -z);
    uv.push((i / GRID) * (1 + 2 * round) - round, (j / GRID) * (1 + 2 * round) - round); // 0 to 1 on the picture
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

export function GroundPatch({ picture, box, rain = false, show, gain = 0.62, month = 1, cloudy = false }: { picture: Texture | null; box: Box; rain?: boolean; show: boolean; gain?: number; month?: number; /** A day under solid cloud: white goes on round it. */ cloudy?: boolean }): React.JSX.Element {
  const ref = useRef<Group>(null);
  const [s, w, no, ea] = box;
  const geo = useMemo(() => sheet([s, w, no, ea], rain ? 0 : ROUND), [s, w, no, ea, rain]);
  useDispose(geo);
  const mat = useMemo(() => new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uMap: { value: blank }, uDay: { value: blank }, uAt: { value: new Vector4() }, uSeen: { value: 0 }, uRain: { value: 0 }, uGain: { value: 0.6 }, uRound: { value: 1 }, uCloudy: { value: 0 } },
    vertexShader: `uniform sampler2D uMap, uDay; uniform vec4 uAt; uniform float uRain, uCloudy; varying vec2 vUv; flat out vec3 vMean; flat out vec3 vLand;
      // The colour of the picture's land, and of the map under it. Empty places and sea do not count.
      void main(){ vUv = uv; vec4 a = vec4( 0.0 ), b = vec4( 0.0 );
        if ( uRain < 0.5 ) for ( int i = 0; i < 36; i ++ ) { vec2 q = ( vec2( float( i % 6 ), float( i / 6 ) ) + 0.5 ) / 6.0;
          vec3 t = textureLod( uMap, q, 5.0 ).rgb, m = textureLod( uDay, uAt.xy + q * uAt.zw, 0.0 ).rgb;
          float w = smoothstep( 0.01, 0.03, t.g ) * max( uCloudy, smoothstep( 0.9, 1.15, t.r / max( t.b, 0.001 ) ) );
          a += vec4( t, 1.0 ) * w; b += vec4( m, 1.0 ) * smoothstep( 0.9, 1.15, m.r / max( m.b, 0.001 ) ); }
        vMean = a.a > 0.0 ? a.rgb / a.a : vec3( 0.2 ); vLand = b.a > 0.0 ? b.rgb / b.a : vec3( 0.2 );
        gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }`,
    fragmentShader: `uniform sampler2D uMap, uDay; uniform vec4 uAt; uniform float uSeen, uRain, uGain, uRound, uCloudy; varying vec2 vUv; flat in vec3 vMean; flat in vec3 vLand;
      float hash( vec2 p ){ vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
      float lump( vec2 p ){ vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f );
        return mix( mix( hash( i ), hash( i + vec2( 1, 0 ) ), f.x ), mix( hash( i + vec2( 0, 1 ) ), hash( i + vec2( 1, 1 ) ), f.x ), f.y ); }
      const mat2 R = mat2( 0.8, 0.6, -0.6, 0.8 );
      float lumps( vec2 p ){ float s = 0.0, a = 0.5; for ( int i = 0; i < 4; i ++ ) { s += a * lump( p ); p = R * p * 2.13 + 7.1; a *= 0.5; } return s / 0.9375; }
      void main(){ vec4 t = texture2D( uMap, clamp( vUv, 0.0, 1.0 ) ); vec2 d = min( vUv, 1.0 - vUv ); float top = max( t.r, max( t.g, t.b ) );
        if ( uRain > 0.5 ) {
          float wet = smoothstep( 0.02, 0.12, top );
          // the edge of what was asked for: outside it there is no estimate, which is not the same as no rain
          float line = 0.55 * ( 1.0 - smoothstep( 0.0, 0.004, min( d.x, d.y ) ) );
          gl_FragColor = vec4( mix( t.rgb, vec3( 1.0 ), line ) * uGain, uSeen * max( wet, line ) * 0.72 ); return; }
        float big = lumps( vUv * 5.0 ), fine = lumps( vUv * 41.0 + 3.0 );
        vec2 g = d + ( big - 0.5 ) * 0.28 + ( fine - 0.5 ) * 0.08;
        // Nothing of the band may lie outside the picture, where there is none.
        float real = smoothstep( 0.02, 0.24, g.x ) * smoothstep( 0.02, 0.24, g.y ) * smoothstep( 0.0, 0.05, min( d.x, d.y ) );
        real *= smoothstep( 0.002, 0.012, top ); // the picture is empty over open sea: the map's own sea shows there
        vec3 m = texture2D( uDay, uAt.xy + ( vUv + ( vec2( fine, big ) - 0.5 ) * 0.05 ) * uAt.zw ).rgb;
        float land = max( uCloudy, smoothstep( 0.75, 1.05, m.r / max( m.b, 0.001 ) ) );
        // The nearest colours of the picture run on for a while, then its mean; the map says where it is lighter or darker.
        vec3 close = textureLod( uMap, clamp( vUv, 0.08, 0.92 ), 6.5 ).rgb;
        float off = length( max( abs( vUv - 0.5 ) - 0.42, 0.0 ) ), good = max( uCloudy, smoothstep( 0.9, 1.15, close.r / max( close.b, 0.001 ) ) ) * smoothstep( 0.01, 0.04, close.g );
        const vec3 L = vec3( 0.2126, 0.7152, 0.0722 );
        vec3 around = mix( vMean, close, good * exp( - off * 3.0 ) ) * mix( pow( clamp( dot( m, L ) / max( dot( vLand, L ), 0.001 ), 0.3, 2.5 ), 0.6 ), 1.0, uCloudy );
        around *= 1.0 + ( fine - 0.5 ) * 0.7 + ( big - 0.5 ) * 0.35 + ( lumps( vUv * 190.0 ) - 0.5 ) * 0.8 * ( 1.0 - 0.7 * uCloudy );
        around = mix( vec3( 0.006, 0.022, 0.048 ) * ( 0.8 + 0.5 * big ) + m * 0.25, around, land );
        float far = max( abs( vUv.x - 0.5 ), abs( vUv.y - 0.5 ) ) * 0.4 + 0.6 * length( vUv - 0.5 );
        float wide = uRound * ( 1.0 - smoothstep( 1.1, 2.2, far + ( big - 0.5 ) * 0.9 ) );
        float all = real + ( 1.0 - real ) * wide;
        gl_FragColor = vec4( mix( around * wide, t.rgb, real ) / max( mix( wide, 1.0, real ), 0.001 ) * uGain * clamp( 0.22 / max( dot( vMean, L ), 0.01 ), 0.68, 1.0 ), // the shutter: shorter over white cloud and pale sand
           uSeen * all ); }`,
  }), []);
  useDispose(mat);
  const day = usePicture(rain ? null : monthMap(month, true), true);
  mat.uniforms.uMap!.value = picture ?? blank;
  mat.uniforms.uRain!.value = rain ? 1 : 0;
  mat.uniforms.uGain!.value = gain;
  mat.uniforms.uDay!.value = day ?? blank;
  mat.uniforms.uRound!.value = day && gain > 0.3 ? 1 : 0; // by night the lamps show round it
  mat.uniforms.uCloudy!.value = cloudy ? 1 : 0;
  (mat.uniforms.uAt!.value as Vector4).set((w + 180) / 360, (s + 90) / 180, (ea - w) / 360, (no - s) / 180);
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
