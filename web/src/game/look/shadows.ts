// Contact-hardening shadows. The renderer keeps plain depth maps (BasicShadowMap); a shadow is sharp where
// a thing touches and soft where it is far from what it shades, as under a real lamp of real size.
// SpotLight.shadow.radius carries the size: lightRadius / (2 * tan(half angle)); near and far are fixed here.
import { ShaderChunk, type DirectionalLight, type SpotLight } from 'three';

export const SHADOW_NEAR = 0.12;
export const SHADOW_FAR = 7;

const PCSS = /* glsl */ `
#ifndef LK_TAPS
  #define LK_TAPS 8
#endif
uniform float uFrame;
float lkDepth( sampler2D m, vec2 uv ) { return textureLod( m, uv, 0.0 ).r; }
float lkNoise1( vec2 p ) { p += 5.588238 * uFrame; return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
vec2 lkDisk( int i, int n, float phi ) {
  float r = sqrt( ( float( i ) + 0.5 ) / float( n ) );
  float t = float( i ) * 2.399963229728653 + phi;
  return vec2( cos( t ), sin( t ) ) * r;
}
float lkMetres( float d ) { return ${(SHADOW_NEAR * SHADOW_FAR).toFixed(4)} / ( ${SHADOW_FAR.toFixed(4)} - d * ${(SHADOW_FAR - SHADOW_NEAR).toFixed(4)} ); }
vec4 lkEdge4( sampler2D map, vec2 a, vec2 b, float z ) { return step( vec4( z ), vec4( lkDepth( map, a ), lkDepth( map, vec2( b.x, a.y ) ), lkDepth( map, vec2( a.x, b.y ) ), lkDepth( map, b ) ) ); }
#ifdef LK_LITE
// One look with a soft edge a texel wide. The bias grows with the slope, as there is nothing here to hide a stripe.
float lkSpotShadow( sampler2D map, vec2 size, float intensity, float bias, float radius, vec4 coord ) {
  float slope = fwidth( coord.w ) * 1.5;
  coord.xyz /= coord.w;
  if ( coord.x <= 0.0 || coord.x >= 1.0 || coord.y <= 0.0 || coord.y >= 1.0 || coord.z >= 1.0 || coord.z <= 0.0 ) return 1.0;
  float zr = lkMetres( coord.z ) - bias - min( slope, 0.006 );
  float z = ( ${SHADOW_FAR.toFixed(4)} - ${(SHADOW_NEAR * SHADOW_FAR).toFixed(4)} / zr ) / ${(SHADOW_FAR - SHADOW_NEAR).toFixed(4)};
  vec2 p = coord.xy * size - 0.5, f = fract( p ), a = ( floor( p ) + 0.5 ) / size;
  vec4 d = lkEdge4( map, a, a + 1.0 / size, z );
  return mix( 1.0, mix( mix( d.x, d.y, f.x ), mix( d.z, d.w, f.x ), f.y ), intensity );
}
#else
float lkSpotShadow( sampler2D map, vec2 size, float intensity, float bias, float radius, vec4 coord ) {
  float slope = fwidth( coord.w ) * 1.5; // for a spot, w is the distance along its axis
  coord.xyz /= coord.w;
  if ( coord.x <= 0.0 || coord.x >= 1.0 || coord.y <= 0.0 || coord.y >= 1.0 || coord.z >= 1.0 || coord.z <= 0.0 ) return 1.0;
  float zr = lkMetres( coord.z );
  float phi = lkNoise1( gl_FragCoord.xy ) * 6.2831853;
  float perUv = 1.0 / zr;                       // light size in map units at one metre, brought to the receiver
  float search = clamp( radius * perUv * 0.9, 1.5 / size.x, 0.09 );
  float sum = 0.0, hits = 0.0;
  const int SEARCH = ( LK_TAPS + 1 ) / 2 + 2;
  for ( int i = 0; i < SEARCH; i ++ ) {
    vec2 o = lkDisk( i, SEARCH, phi ) * search;
    float zb = lkMetres( lkDepth( map, coord.xy + o ) );
    if ( zb < zr - bias - length( o ) * zr * 0.55 ) { sum += zb; hits += 1.0; }
  }
  if ( hits < 0.5 ) return 1.0;
  float zb = sum / hits;
  float w = clamp( radius * ( zr - zb ) / ( zb * zr ), 0.8 / size.x, 0.075 );
  float lit = 0.0;
  for ( int i = 0; i < LK_TAPS; i ++ ) {
    vec2 o = lkDisk( i, LK_TAPS, phi ) * w;
    float z = lkMetres( lkDepth( map, coord.xy + o ) );
    lit += smoothstep( 0.0, 0.0025, z - ( zr - bias - length( o ) * zr * 0.55 - min( slope, 0.004 ) ) + 0.0025 );
  }
  return mix( 1.0, lit / float( LK_TAPS ), intensity );
}
#endif
`;
/** Parallel light (Sun): a small fixed softness, five taps with two-by-two filtering. */
const SOFT_BASIC = /* glsl */ `
  float lkTap( sampler2D map, vec2 uv, vec2 size, float z ) {
    vec2 p = uv * size - 0.5, f = fract( p );
    vec2 a = ( floor( p ) + 0.5 ) / size, b = a + 1.0 / size;
    vec4 d = lkEdge4( map, a, b, z );
    return mix( mix( d.x, d.y, f.x ), mix( d.z, d.w, f.x ), f.y );
  }
  float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
    shadowCoord.xyz /= shadowCoord.w;
    shadowCoord.z += shadowBias;
    if ( shadowCoord.x <= 0.0 || shadowCoord.x >= 1.0 || shadowCoord.y <= 0.0 || shadowCoord.y >= 1.0 || shadowCoord.z > 1.0 ) return 1.0;
    #ifdef LK_LITE
      return mix( 1.0, lkTap( shadowMap, shadowCoord.xy, shadowMapSize, shadowCoord.z ), shadowIntensity );
    #endif
    float phi = lkNoise1( gl_FragCoord.xy ) * 6.2831853;
    float s = 0.0;
    for ( int i = 0; i < 5; i ++ ) s += lkTap( shadowMap, shadowCoord.xy + lkDisk( i, 5, phi ) * shadowRadius / shadowMapSize, shadowMapSize, shadowCoord.z );
    return mix( 1.0, s * 0.2, shadowIntensity );
  }
`;

// A material may still compile with three's own soft maps: leave those alone.
const KIND = `
#if defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_VSM )
  #define LK_SPOT_SHADOW getShadow
#else
  #define LK_SPOT_SHADOW lkSpotShadow
#endif
`;

let done = false;
/** Once per page, before the first material compiles. */
export function installShadows(): void {
  if (done) return;
  done = true;
  const chunk = ShaderChunk.shadowmap_pars_fragment;
  const from = chunk.lastIndexOf('float getShadow( sampler2D shadowMap'); // the last of three: the plain depth map
  let depth = 0;
  let to = chunk.indexOf('{', from);
  do {
    if (chunk[to] === '{') depth++;
    if (chunk[to] === '}') depth--;
    to++;
  } while (depth > 0 && to < chunk.length);
  if (from < 0 || !ShaderChunk.lights_fragment_begin.includes('getShadow( spotShadowMap')) {
    console.warn('[look] shadow chunk changed: hard shadows');
    return;
  }
  ShaderChunk.shadowmap_pars_fragment = KIND + chunk.slice(0, from) + PCSS + SOFT_BASIC + chunk.slice(to);
  ShaderChunk.lights_fragment_begin = ShaderChunk.lights_fragment_begin.replace('getShadow( spotShadowMap', 'LK_SPOT_SHADOW( spotShadowMap');
}

/** `coarse`: one look at the map (lite), so its steps have to be hidden by standing off further. */
export function fitSpot(l: SpotLight, radiusM: number, size: number, coarse = false): void {
  const s = l.shadow;
  if (s.mapSize.x !== size) {
    s.mapSize.set(size, size);
    s.map?.dispose();
    s.map = null;
  }
  s.camera.near = SHADOW_NEAR;
  s.camera.far = SHADOW_FAR;
  s.bias = coarse ? 0.004 : 0.0012; // metres, used by lkSpotShadow
  s.normalBias = coarse ? 0.005 : 0.0012;
  s.radius = radiusM / (2 * Math.tan(l.angle * s.focus));
}
export function fitSun(l: DirectionalLight, half: number, size: number): void {
  const c = l.shadow.camera;
  if (c.right !== half) {
    c.left = -half; c.right = half; c.top = half; c.bottom = -half;
    c.near = 0.1; c.far = Math.max(10, half * 12);
    c.updateProjectionMatrix();
  }
  l.shadow.mapSize.set(size, size);
  l.shadow.bias = -0.0006;
  l.shadow.normalBias = half * 0.004;
  l.shadow.radius = 1.6;
}
