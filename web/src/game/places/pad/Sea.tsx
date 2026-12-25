// The sea before sunrise: long swell and small chop over a mirror of the dawn, foam that runs up the beach, and a
// horizon that is lost in haze. The shoreline is the same formula as in assets/blender/launch/ground.py.
import React, { useMemo } from 'react';
import { LinearMipmapLinearFilter, NoColorSpace, PlaneGeometry, RepeatWrapping, ShaderMaterial, TextureLoader, type Texture } from 'three';
import { useDispose } from '../build';
import { SEA_Y, SHORE_X } from './site';
import { EAST, OUT, PANO_GLSL, SKY_GLSL } from './sky';

const FRAG = /* glsl */ `
uniform float uK, uTime; uniform vec4 uAir, uFire, uFl[6]; uniform sampler2D uBreak, uSea; varying vec3 oW;
${SKY_GLSL}
${PANO_GLSL}
void main() {
  vec3 v = oW - cameraPosition; float dist = length( v ); v /= dist;
  float shore = ${SHORE_X.toFixed(1)} + 7.0 * sin( oW.z * 0.0113 + 0.6 ) + 3.0 * sin( oW.z * 0.031 + 2.0 );
  float d = oW.x - shore; // metres out from the still water's edge
  float t = uTime;
  vec2 p = oW.xz;
  vec3 a = texture2D( uSea, p * 0.031 + vec2( -0.013, 0.006 ) * t ).xyz * 2.0 - 1.0;
  vec3 b = texture2D( uSea, p.yx * 0.0087 + vec2( 0.0045, -0.0052 ) * t ).xyz * 2.0 - 1.0;
  vec3 c = texture2D( uSea, p * 0.0021 + vec2( -0.0011, 0.0004 ) * t ).xyz * 2.0 - 1.0;
  // chop fades with distance: what is left there is the slope it hides, as a rougher mirror
  float fine = 1.0 / ( 1.0 + dist * 0.0035 ), mid = ( 1.0 - smoothstep( 500.0, 1500.0, dist ) ) / ( 1.0 + dist * 0.0009 ), far = 1.0 - 0.7 * smoothstep( 1500.0, 6000.0, dist );
  vec2 slope = a.xy * 0.20 * fine + b.xy * 0.24 * mid + c.xy * 0.16 * far;
  // swell stands up as it feels the beach
  float ph = d * 0.115 + t * 0.62 + 2.4 * texture2D( uBreak, vec2( p.y * 0.0019, 0.3 ), 5.0 ).r + 1.2 * texture2D( uBreak, vec2( p.y * 0.008, t * 0.002 ), 4.0 ).g;
  float shoal = smoothstep( 130.0, 12.0, d );
  slope.x += cos( ph ) * 0.20 * shoal;
  vec3 n = normalize( vec3( slope.x, 1.0, slope.y ) );
  float glance = max( dot( - v, n ), 0.0 );
  float fres = 0.02 + 0.98 * pow( 1.0 - glance, 5.0 );
  fres = mix( fres, min( fres, 0.62 ), smoothstep( 100.0, 1200.0, dist ) ); // waves never show a full mirror far out
  vec3 r = reflect( v, n ); r.y = abs( r.y ) + 0.05 + 0.10 * smoothstep( 200.0, 2500.0, dist );
  vec3 deep = vec3( 0.0065, 0.020, 0.030 ) * mix( 0.12, 1.12, uK );
  vec3 rn = normalize( r );
  vec3 sky = padSky( rn, uK );
  // the clouds stand in the water too, drawn out towards the eye by the waves
  sky = overcast( sky, panoAt( normalize( vec3( rn.x, rn.y * 1.15 + 0.02, rn.z ) ) ), rn, uK );
  vec3 col = mix( deep + vec3( 0.006, 0.016, 0.016 ) * shoal * uK, sky, fres );
  // the glow's path: every wave that leans the right way is a mirror of the brightest place in the sky
  { vec3 gl = normalize( vec3( ${EAST.x.toFixed(4)}, 0.055, ${EAST.z.toFixed(4)} ) ), hv = normalize( gl - v );
    float path = pow( max( dot( n, hv ), 0.0 ), 260.0 ), wide = pow( max( dot( normalize( v.xz ), gl.xz ), 0.0 ), 60.0 );
    float spark = smoothstep( 0.42, 0.9, texture2D( uBreak, p * vec2( 0.021, 0.006 ) + t * vec2( 0.011, 0.004 ) ).r * 0.6 + texture2D( uBreak, p * vec2( 0.09, 0.03 ) - t * 0.013 ).g * 0.4 );
    col += vec3( 1.25, 0.66, 0.32 ) * smoothstep( 0.05, 0.8, uK ) * wide * ( path * 0.55 + 0.42 * mix( spark, 0.16, smoothstep( 60.0, 300.0, cameraPosition.y ) ) * smoothstep( 60.0, 900.0, dist ) ); }
  // bands of wind on the water
  col *= 0.80 + 0.42 * texture2D( uBreak, p * vec2( 0.0016, 0.00042 ) + t * 0.0004 ).r;
  // the fire's path on the water
  vec3 f = normalize( uFire.xyz - oW ); vec3 h = normalize( f - v );
  col += vec3( 1.0, 0.5, 0.2 ) * uFire.w * 0.5 * ( 1.0 - 0.75 * smoothstep( 150.0, 1200.0, cameraPosition.y ) ) * pow( max( dot( n, h ), 0.0 ), 90.0 ) / ( 4000.0 + dot( uFire.xyz - oW, uFire.xyz - oW ) );
  // foam: a crest that breaks, the sheet it leaves behind, the lace at the edge
  float crest = smoothstep( 0.80, 0.995, sin( ph ) ) * smoothstep( 74.0, 20.0, d ) * smoothstep( 2.0, 10.0, d );
  float lace = texture2D( uBreak, p * 0.12 + vec2( t * 0.012, 0.0 ) ).g, holes = texture2D( uBreak, p * 0.42 ).g;
  float along = texture2D( uBreak, vec2( p.y * 0.006, floor( ph / 6.2832 ) * 0.37 ), 4.0 ).r;
  float run = 5.0 + 4.5 * sin( t * 0.31 + 5.0 * texture2D( uBreak, vec2( p.y * 0.0042, 0.77 ), 5.0 ).r );
  float wash = smoothstep( run + 1.6, run, d + 3.0 * lace ) * 0.75 + 0.55 * exp( - pow( ( d - run - 2.0 ) / 1.3, 2.0 ) );
  float back = smoothstep( 60.0, 6.0, d ) * smoothstep( 0.56, 0.78, lace * 0.7 + holes * 0.3 ) * 0.42;
  float foam = clamp( crest * smoothstep( 0.30, 0.74, along ) * smoothstep( 0.30, 0.62, lace * 0.6 + holes * 0.4 ) * mix( 1.0, 0.45, smoothstep( 120.0, 600.0, dist ) ) + wash * smoothstep( 0.32, 0.60, holes * 0.6 + lace * 0.4 ) + back, 0.0, 1.0 );
  vec3 white = vec3( 0.135, 0.165, 0.195 ) * mix( 0.12, 1.2, uK );
  col = mix( col, white, foam );
  col = mix( col, padAir( v, uK ), ( 1.0 - exp( - dist * uAir.x * 0.85 * mix( 1.0, 0.30, min( 1.0, cameraPosition.y / 900.0 ) ) ) ) * mix( 1.0, 0.35, smoothstep( 0.10, 0.7, - v.y ) ) );
  // far out it is the haze the sky stands in: no line where the water ends
  col = mix( col, padSky( vec3( v.x, max( v.y, 0.0 ), v.z ), uK ), smoothstep( 9000.0, 42000.0, dist ) );
  float edge = smoothstep( -9.0, -2.0, d + 2.0 * lace );
  gl_FragColor = vec4( col, edge );
}`;

export function Sea(): React.JSX.Element {
  const geo = useMemo(() => {
    const g = new PlaneGeometry(1, 1, 40, 24);
    g.rotateX(-Math.PI / 2);
    // steps grow with distance: the horizon is 20 km away and straight
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setXYZ(i, SHORE_X - 14 + 56000 * (p.getX(i) + 0.5) ** 5, 0, Math.sign(p.getZ(i)) * (2 * Math.abs(p.getZ(i))) ** 4 * 50000);
    return g;
  }, []);
  const mat = useMemo(() => {
    const normals = new TextureLoader().load(`${import.meta.env?.BASE_URL ?? '/'}textures/sea/normal.webp`);
    normals.wrapS = normals.wrapT = RepeatWrapping;
    normals.colorSpace = NoColorSpace;
    normals.minFilter = LinearMipmapLinearFilter;
    normals.anisotropy = 8;
    return new ShaderMaterial({ transparent: true, uniforms: { ...OUT, uSea: { value: normals } }, vertexShader: 'varying vec3 oW; void main(){ vec4 p = modelMatrix * vec4( position, 1.0 ); oW = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }', fragmentShader: FRAG });
  }, []);
  useDispose(mat);
  useDispose(mat.uniforms.uSea!.value as Texture);
  useDispose(geo);
  return <mesh name="sea" geometry={geo} material={mat} position={[0, SEA_Y, 0]} frustumCulled={false} renderOrder={-10} />;
}
