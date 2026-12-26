// Materials under the open sky. Same names, colours and texture sets as the shared library, but lit by the dawn
// (sky.ts) and by light worked out in Blender and kept in the vertex colours, whatever mood the room indoors has.
//   still   things on the pad: colour = (sky seen, floodlights, work lights), square-root coded
//   apron   the same, plus slab joints, standing water, soot
//   land    dunes, asphalt, gravel, sand tracks and turf in one surface (assets/blender/launch/ground.py)
//   grass   plants, drawn many times, moving in the wind
//   hull    rockets: colour = (sky seen, how hot, heat tint); `space` = lit by the scene's Sun and sky instead of the dawn.
//           skin_* is one picture wrapped round the rocket (assets/textures/launch.py): colour as its square root, alpha = ice
import { DoubleSide, MeshStandardMaterial, ShaderChunk, type IUniform, type Mesh, type Object3D, type Texture, type WebGLProgramParametersWithUniforms } from 'three';
import { sharedMaterial } from '../../look';
import { FLOOD_GAIN, OUT, SKY_GLSL } from './sky';
import built from './built.json';

export type Kind = 'still' | 'apron' | 'land' | 'grass' | 'hull';
export interface Extra { space?: boolean; frost?: IUniform<number>; heat?: IUniform<number>; fine?: boolean; yard?: boolean }

const VERT_PARS = /* glsl */ `
varying vec3 oW;
#ifdef O_LAND
  varying vec2 oUv;
#endif
#ifdef O_GRASS
  uniform float uTime; uniform vec4 uFl[6]; uniform vec4 uFd[6]; uniform vec4 uAir;
  varying vec3 oLit; varying vec2 oTint;
#endif
`;
const VERT_WORLD = /* glsl */ `
#include <worldpos_vertex>
{
  vec4 oP = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    oP = instanceMatrix * oP;
  #endif
  oW = ( modelMatrix * oP ).xyz;
}
#ifdef O_LAND
  oUv = uv;
#endif
`;
const GRASS_BEGIN = /* glsl */ `
#include <begin_vertex>
{
  vec3 oR = instanceMatrix[3].xyz;
  float gust = 0.5 + 0.5 * sin( oR.x * 0.045 + oR.z * 0.03 - uTime * 0.9 );
  float t = uTime * 2.1 + oR.x * 1.7 + oR.z * 2.3;
  float s = color.b * ( 0.05 + 0.11 * gust );
  transformed.x += s * ( 0.75 + 0.45 * sin( t ) );
  transformed.z += s * ( 0.35 * sin( t * 0.83 + 1.3 ) );
  oTint = vec2( fract( oR.x * 3.13 + oR.z * 7.77 ), fract( oR.x * 5.7 - oR.z * 2.9 ) );
  // floodlights reach the turf round the pad; no shadows here
  oLit = vec3( 0.0 );
  for ( int i = 0; i < 6; i ++ ) {
    vec3 v = uFl[i].xyz - oR; float r2 = dot( v, v ); v /= sqrt( r2 );
    float c = smoothstep( uFd[i].w, 0.93, dot( - v, uFd[i].xyz ) );
    oLit += vec3( 1.0, 0.955, 0.89 ) * uFl[i].w * c * ( 0.35 + 0.65 * max( v.y, 0.0 ) ) / r2;
  }
  oLit *= uAir.w;
}
`;
const PARS = /* glsl */ `
varying vec3 oW;
uniform float uK, uTime; uniform vec4 uAir, uFire; uniform sampler2D uBreak;
uniform vec4 uFl[6]; uniform vec4 uFd[6];
#ifdef O_LAND
  varying vec2 oUv;
  uniform sampler2D uAsC, uAsN;
#endif
#ifdef O_GRASS
  varying vec3 oLit; varying vec2 oTint;
#endif
#ifdef O_HULL
  uniform float uFrost, uHeat;
  vec2 oIceN = vec2( 0.0 );
#endif
${SKY_GLSL}
vec3 oE = vec3( 0.0 ); // light from lamps that is already known here
float oAO = 1.0, oRough = 1.0, oWet = 0.0, oFlat = 0.0;
vec3 oN = vec3( 0.0 );
float oHash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
/** Two shifted copies mixed by a slow noise: no patch is ever seen twice in a row. */
vec3 oMix( sampler2D s, vec2 uv, vec2 dx, vec2 dy, float k ) {
  float i = floor( k ), f = smoothstep( 0.3, 0.7, fract( k ) );
  return mix( textureGrad( s, uv + sin( vec2( 3.0, 7.0 ) * i ), dx, dy ).rgb, textureGrad( s, uv + sin( vec2( 3.0, 7.0 ) * ( i + 1.0 ) ), dx, dy ).rgb, f );
}
/** A line of width w at distance d, never thinner than a pixel: it fades instead of breaking up. */
float oLine( float d, float w, float px ) { float r = max( w, px ); return ( w / r ) * ( 1.0 - smoothstep( r * 0.5, r * 0.5 + px, abs( d ) ) ); }
`;

const MAP: Record<Kind, string> = {
  still: /* glsl */ `
#ifdef USE_MAP
  diffuseColor.rgb *= 2.0 * texture2D( map, vMapUv ).rgb;
#endif
`,
  apron: /* glsl */ `
{
  vec2 dx = dFdx( vMapUv ), dy = dFdy( vMapUv );
  vec4 a = texture2D( uBreak, oW.xz * 0.0137 ), b = texture2D( uBreak, oW.zx * 0.061 + 0.4 );
  vec3 t = oMix( map, vMapUv, dx, dy, texture2D( uBreak, oW.xz * 0.021 ).r * 9.0 );
  // slabs of 6.2 m, each poured on another day, with a sealed joint between
  vec2 g = ( oW.xz - vec2( 500.0, 0.0 ) ) / 6.2 + 0.5, id = floor( g );
  vec2 e = ( abs( fract( g ) - 0.5 ) - 0.5 ) * 6.2;
  vec2 px = fwidth( oW.xz );
  float joint = max( oLine( e.x, 0.045, px.x ), oLine( e.y, 0.045, px.y ) );
  float far = clamp( max( px.x, px.y ) / 6.2, 0.0, 1.0 );
  diffuseColor.rgb *= 2.0 * t * mix( 0.92 + 0.16 * oHash( id ), 1.0, smoothstep( 0.1, 0.6, far ) );
  diffuseColor.rgb *= mix( 0.80, 1.14, a.r );
  float near = min( abs( e.x ), abs( e.y ) );
  diffuseColor.rgb *= 1.0 - 0.28 * exp( - near * 2.6 ) * smoothstep( 0.35, 0.65, b.g );
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.022 ), joint * 0.85 );
  #ifndef O_YARD
    // soot and washed cement round the mount and out of the trench
    vec2 p = oW.xz - vec2( 500.0, 0.0 );
    float soot = exp( - pow( length( p ) / 11.0, 2.0 ) ) + 0.9 * exp( - pow( p.x / 9.0, 2.0 ) ) * smoothstep( 6.0, 22.0, p.y ) * smoothstep( 62.0, 40.0, p.y );
    diffuseColor.rgb *= 1.0 - 0.62 * clamp( soot * ( 0.45 + b.r ), 0.0, 1.0 );
    // sand blown in over the edges
    float edge = max( max( abs( p.x ) - 62.0, abs( p.y ) - 52.0 ), ( abs( p.x ) + abs( p.y ) - 98.0 ) * 0.707 );
    float blown = smoothstep( -9.0, 0.5, edge + ( a.g - 0.5 ) * 9.0 + ( b.g - 0.5 ) * 6.0 ) * smoothstep( 0.35, 0.6, b.r + 0.12 );
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.40, 0.345, 0.25 ) * ( 0.7 + 0.5 * b.g ), blown * 0.85 );
    // deluge tests and night dew: water lies in the low slabs and along the joints
    // water finds its level: its edge follows the slab's large shapes, not its grain
    float lie = texture2D( uBreak, oW.xz * 0.0137, 4.0 ).r * 0.75 + texture2D( uBreak, oW.zx * 0.061 + 0.4, 3.0 ).r * 0.25;
    float pool = smoothstep( 0.555, 0.60, lie + 0.05 * exp( - near * 1.6 ) + 0.09 * exp( - pow( length( p - vec2( -14.0, 10.0 ) ) / 24.0, 2.0 ) ) );
    float film = smoothstep( 0.47, 0.60, lie * 0.8 + ( a.r * 0.75 + b.r * 0.25 ) * 0.2 + 0.08 * exp( - pow( length( p - vec2( -14.0, 10.0 ) ) / 26.0, 2.0 ) ) );
    oWet = pool * ( 1.0 - blown );
    diffuseColor.rgb *= mix( 1.0, 0.62, max( film * 0.7, pool ) * ( 1.0 - blown ) );
    oRough = mix( mix( 1.0, 0.62, film ), 0.07, oWet ) + blown * 0.3;
    oFlat = smoothstep( 0.05, 0.45, oWet );
  #endif
}
`,
  land: /* glsl */ `
{
  float road = ( oUv.x - 0.5 ) * 24.0, track = abs( oUv.y - 0.5 ) * 20.0;
  vec4 a = texture2D( uBreak, oW.xz * 0.011 ), b = texture2D( uBreak, oW.zx * 0.053 + 0.21 ), c = texture2D( uBreak, oW.xz * 0.37 );
  vec2 su = oW.xz * 0.2, sx = dFdx( su ), sy = dFdy( su );
  float dist = length( oW - cameraPosition ), farther = smoothstep( 40.0, 150.0, dist );
  float k = a.g * 8.0;
  // from high up the grain is gone and only the large shapes are left: no tile shows
  float grain = 1.0 - smoothstep( 90.0, 320.0, dist );
  vec3 sand = diffuseColor.rgb * 2.0 * mix( vec3( 0.5 ), oMix( map, su, sx, sy, k ), grain ) * mix( 0.82, 1.16, a.r ) * mix( 0.93, 1.07, c.g );
  #ifdef USE_NORMALMAP
    vec3 nS = oMix( normalMap, su, sx, sy, k ) * 2.0 - 1.0;
  #else
    vec3 nS = vec3( 0.0, 0.0, 1.0 );
  #endif
  nS.xy *= grain * 0.42 * ( 1.0 - smoothstep( 14.0, 90.0, dist ) ); // wind ripples only underfoot: at a distance they line up
  float damp = vColor.b;
  sand *= mix( 1.0, 0.40, damp );
  oRough = mix( 1.0, 0.42, smoothstep( 0.35, 1.0, damp ) );
  // turf: dark litter between the tufts, and the tufts themselves once they are too small to draw
  float green = uAir.z;
  float turf = smoothstep( 0.10, 0.52, vColor.g * ( 0.55 + 0.9 * b.g ) + 0.22 * ( c.r - 0.5 ) );
  vec3 leaf = mix( vec3( 0.150, 0.118, 0.062 ), vec3( 0.062, 0.078, 0.030 ), clamp( green * 0.85 + ( b.r - 0.5 ) * 0.9, 0.0, 1.0 ) );
  leaf *= mix( 0.75, 0.50 + 1.1 * c.b * b.g, 0.7 );
  sand = mix( sand, leaf, turf * mix( 0.62, 0.94, farther ) );
  // seen from the climb: dunes, scrub and salt flats in large patches, whatever the coarse mesh out there carries
  float high = smoothstep( 260.0, 1100.0, dist );
  if ( high > 0.0 ) {
    float m1 = texture2D( uBreak, oW.xz * 0.00061 + 0.13, 1.0 ).r, m2 = texture2D( uBreak, oW.zx * 0.0023 + 0.5 ).g, m3 = texture2D( uBreak, oW.xz * 0.0091 ).r;
    float bush = smoothstep( 0.44, 0.60, m1 * 0.5 + m2 * 0.32 + m3 * 0.22 ), flat_ = smoothstep( 0.60, 0.72, texture2D( uBreak, oW.zx * 0.00034 + 0.7, 1.0 ).r );
    vec3 wide = mix( vec3( 0.34, 0.285, 0.205 ) * ( 0.65 + 0.7 * m3 ), vec3( 0.060, 0.072, 0.040 ) * ( 0.6 + 0.9 * m3 ), bush );
    wide = mix( wide, vec3( 0.115, 0.135, 0.150 ), flat_ );
    wide = mix( wide, vec3( 0.52, 0.45, 0.34 ), smoothstep( 640.0, 672.0, oW.x ) );
    sand = mix( sand, wide, high * mix( 0.75, 1.0, smoothstep( 180.0, 330.0, abs( oW.z ) ) ) );
  }
  // two wheel tracks and the crown between them
  float rut = exp( - pow( ( track - 0.95 ) / 0.26, 2.0 ) ), lane = 1.0 - smoothstep( 1.3, 2.6, track );
  sand = mix( sand, vec3( 0.36, 0.31, 0.225 ) * ( 0.75 + 0.5 * c.g ), lane * 0.65 );
  sand *= 1.0 - 0.36 * rut * ( 0.6 + 0.8 * b.r );
  // the road: a ragged edge, crumbs beside it, sand drifted over it, a paler wheel path
  float rag = road + ( b.g - 0.5 ) * 2.4 + ( c.g - 0.5 ) * 0.7;
  float aa = max( fwidth( rag ), 0.03 );
  float tar = 1.0 - smoothstep( - aa, aa, rag );
  vec2 au = oW.xz * mat2( 0.96, 0.28, -0.28, 0.96 ) * 0.2, ax = dFdx( au ), ay = dFdy( au );
  vec3 t = oMix( uAsC, au, ax, ay, a.r * 9.0 );
  vec3 asphalt = vec3( 0.112, 0.104, 0.093 ) * 2.0 * mix( vec3( 0.5 ), t, grain ) * mix( 0.90, 1.12, a.g ) * mix( 0.94, 1.06, b.r );
  // paint, worn through by tyres and sand: a line along each edge, dashes down the middle
  float worn = smoothstep( 0.34, 0.60, c.g * 0.6 + b.g * 0.4 );
  float px = max( fwidth( road ), 0.004 );
  float paint = oLine( road + 0.75, 0.14, px ) * step( abs( oW.z ), 9.0 );
  paint = max( paint, oLine( oW.z, 0.14, px ) * step( 0.55, fract( oW.x / 9.0 ) ) * step( oW.x, 430.0 ) );
  asphalt = mix( asphalt, vec3( 0.50, 0.49, 0.45 ), paint * worn * 0.8 );
  float crumbs = smoothstep( 3.4, 0.2, rag ) * smoothstep( 0.38, 0.62, c.g + 0.1 );
  sand = mix( sand, 1.7 * asphalt + 0.045, crumbs * 0.75 );
  float drift = smoothstep( -4.2, 0.6, rag + ( b.r - 0.5 ) * 3.0 ) * smoothstep( 0.20, 0.80, b.g + 0.10 );
  float cover = tar * ( 1.0 - 0.62 * drift );
  diffuseColor.rgb = mix( sand, asphalt, cover );
  oRough = mix( oRough, 0.80 - 0.18 * smoothstep( 0.5, 0.75, a.g ), cover );
  #ifdef USE_NORMALMAP
    vec3 nA = oMix( uAsN, au, ax, ay, a.r * 9.0 ) * 2.0 - 1.0;
  #else
    vec3 nA = vec3( 0.0, 0.0, 1.0 );
  #endif
  vec3 n = mix( nS * vec3( vec2( 1.0 - 0.8 * turf - 0.6 * damp ), 1.0 ), nA, cover );
  oN = vec3( n.x, 0.0, n.y );
}
`,
  grass: /* glsl */ `
{
  float green = clamp( uAir.z * 1.05 - vColor.g * 0.55 + ( oTint.x - 0.5 ) * 0.5, 0.0, 1.0 );
  vec3 c = mix( vec3( 0.46, 0.375, 0.205 ), vec3( 0.150, 0.190, 0.075 ), green );
  diffuseColor.rgb = c * ( 0.7 + 0.6 * oTint.y );
}
`,
  hull: /* glsl */ `
#if defined( O_SKIN )
{
  vec4 t = texture2D( map, vMapUv );
  vec2 q = vMapUv * O_SKIN; // metres
  vec2 fine = texture2D( uBreak, q * 0.31 ).rg;
  diffuseColor.rgb = t.rgb * t.rgb * ( 0.965 + 0.07 * fine.g );
  // ice: every spot has its own staying power; as uFrost falls the weakest let go first, in sheets
  float keep = t.a + ( fine.g - 0.5 ) * 0.16 + ( fine.r - 0.5 ) * 0.10, th = mix( 1.12, 0.20, uFrost );
  float ice = smoothstep( th, th + O_ICE, keep ) * step( 0.004, t.a );
  float n3 = texture2D( uBreak, q * 0.9 + 0.37 ).g;
  diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.72, 0.765, 0.80 ) * ( 0.84 + 0.26 * n3 ) * mix( 0.72, 1.06, smoothstep( 0.42, 0.92, t.a ) ), ice * mix( 0.45, 0.97, smoothstep( th, th + 0.42, keep ) ) );
  oIceN = ice * ( vec2( texture2D( uBreak, q * 0.9 + vec2( 0.376, 0.37 ) ).g, texture2D( uBreak, q * 0.9 + vec2( 0.37, 0.376 ) ).g ) - n3 );
  oRough = mix( 1.0, 2.1, ice );
  oFlat = ice * 0.6;
  oWet = ice; // no lacquer over ice
}
#elif defined( O_PLAIN )
  // Carbon, paint and bare metal two metres off: nothing of their weave would be seen, so it is not read.
  #ifndef O_SPACE
  {
    // legs at the pad: a tile would repeat up their length, so soot drawn out along them instead
    vec2 q = vMapUv * vec2( 0.05, 0.75 ), w = vMapUv * vec2( 0.21, 0.29 );
    float a = texture2D( uBreak, q ).g, b = texture2D( uBreak, w ).r;
    diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.075, 0.068, 0.060 ), 0.55 * smoothstep( 0.35, 0.8, a * 0.65 + b * 0.45 ) );
    oRough = 0.92 + 0.35 * b;
  }
  #endif
#elif defined( USE_MAP ) && defined( O_SPACE )
  // Under one hard light a repeated weave or crease shows as a pattern at once: broken up, and quieter.
  vec2 oS = vMapUv * O_WIDE;
  diffuseColor.rgb *= 2.0 * mix( vec3( 0.5 ), oMix( map, oS, dFdx( oS ), dFdy( oS ), texture2D( uBreak, oS * 0.171 ).r * 9.0 ), O_GRAIN ) * mix( 0.90, 1.10, texture2D( uBreak, vMapUv * 0.063 ).g );
#elif defined( USE_MAP )
  diffuseColor.rgb *= 2.0 * texture2D( map, vMapUv ).rgb;
#endif
`,
};

const COLOR: Record<Kind, string> = {
  still: 'oAO = vColor.r * vColor.r; oE = uAir.w * ( vec3( 1.0, 0.955, 0.89 ) * O_FLOOD * vColor.g * vColor.g ) + vec3( 1.0, 0.82, 0.60 ) * O_WORK * vColor.b * vColor.b;',
  apron: 'oAO = vColor.r * vColor.r; oE = uAir.w * ( vec3( 1.0, 0.955, 0.89 ) * O_FLOOD * vColor.g * vColor.g ) + vec3( 1.0, 0.82, 0.60 ) * O_WORK * vColor.b * vColor.b;',
  land: 'oAO = mix( vColor.r * vColor.r, 0.9, smoothstep( 260.0, 1100.0, length( oW - cameraPosition ) ) );',
  grass: 'oAO = vColor.r * mix( 0.72, 1.0, vColor.r ); oE = oLit * vColor.r;',
  hull: /* glsl */ `
oAO = vColor.r * vColor.r;
#ifdef O_BELL
{
  // what heat leaves on steel, from the throat to the lip: straw, purple, blue, then soot
  float b = vColor.b;
  vec3 h = mix( vec3( 1.0 ), vec3( 1.0, 0.82, 0.55 ), smoothstep( 0.05, 0.30, b ) );
  h = mix( h, vec3( 0.66, 0.46, 0.60 ), smoothstep( 0.34, 0.55, b ) );
  h = mix( h, vec3( 0.40, 0.47, 0.62 ), smoothstep( 0.55, 0.74, b ) );
  diffuseColor.rgb *= mix( h, vec3( 0.30, 0.27, 0.25 ), smoothstep( 0.76, 1.0, b ) );
}
#endif
#ifdef O_GLOW
{ float h = uHeat * vColor.g; totalEmissiveRadiance += vec3( 1.0, 0.25 + 0.20 * h, 0.05 + 0.09 * h ) * h * h * O_GLOW; }
#endif
`,
};

const NORMAL = /* glsl */ `
#ifdef O_LAND
  {
    float s = 0.85;
    vec3 w = inverseTransformDirection( normal, viewMatrix );
    normal = normalize( ( viewMatrix * vec4( normalize( w + oN * s ), 0.0 ) ).xyz );
  }
#elif defined( USE_NORMALMAP_TANGENTSPACE ) && ! defined( O_PLAIN )
  #if defined( O_SPACE ) && ! defined( O_SKIN )
    vec2 oT = vNormalMapUv * O_WIDE;
    #ifdef O_FOIL
    // Film is flat facets between sharp folds: two copies laid over each other would round them off into bumps.
    vec3 mapN = texture2D( normalMap, oT ).xyz * 2.0 - 1.0;
    #else
    vec3 mapN = oMix( normalMap, oT, dFdx( oT ), dFdy( oT ), texture2D( uBreak, oT * 0.171 ).r * 9.0 ) * 2.0 - 1.0;
    #endif
    mapN.xy *= O_CREASE;
    mapN = normalize( mapN ); // or the flattened length below would be read as grit
  #else
    vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
  #endif
  #ifdef O_SKIN
    // stored steep, or eight bits would lose it; flame and Sun rake along the hull up there, where the same dents would look like peeling paint
    #ifdef O_SPACE
      mapN = normalize( vec3( mapN.xy * 0.14, mapN.z ) );
    #else
      mapN = normalize( vec3( mapN.xy * 0.38, mapN.z ) );
    #endif
  #endif
  float oLen = clamp( length( mapN ), 0.3, 1.0 );
  roughnessFactor = pow( clamp( pow4( roughnessFactor ) + 1.6 * max( ( 1.0 - oLen ) / oLen - 0.012, 0.0 ), 0.0, 1.0 ), 0.25 );
  mapN.xy *= normalScale * ( 1.0 - oFlat );
  #ifdef O_SKIN
    mapN.xy += oIceN * 2.6;
  #endif
  normal = normalize( tbn * mapN );
  #ifdef O_SKIN
    nonPerturbedNormal = normalize( mix( nonPerturbedNormal, normal, 0.8 ) ); // lacquer follows the sheet under it
  #endif
#endif
// Bars and bolts shrink below a pixel with distance: what they would sparkle becomes a soft sheen.
#ifndef O_SKIN
roughnessFactor = max( roughnessFactor, 0.42 * smoothstep( 0.002, 0.05, length( fwidth( vViewPosition ) ) ) * ( 1.0 - oWet ) );
#endif
`;

/** The six floodlights as live light: whole for rockets and land, only the shine for things that carry it baked. */
const FLOODS = /* glsl */ `
#ifdef O_SPACE
  // The Sun's mirror image in bare metal would burn out half the picture; film rolls it off.
  reflectedLight.directSpecular /= 1.0 + 1.6 * max( reflectedLight.directSpecular.r, max( reflectedLight.directSpecular.g, reflectedLight.directSpecular.b ) );
#endif
#if defined( O_LAMPS ) && ! defined( O_SPACE )
if ( uAir.w > 0.001 && dot( oW.xz - vec2( 500.0, 0.0 ), oW.xz - vec2( 500.0, 0.0 ) ) < 48400.0 ) {
  vec3 oKeep = reflectedLight.directDiffuse;
  for ( int i = 0; i < 6; i ++ ) {
    vec3 v = uFl[i].xyz - oW; float r2 = dot( v, v ); v *= inversesqrt( r2 );
    float c = smoothstep( uFd[i].w, 0.93, dot( - v, uFd[i].xyz ) );
    if ( c <= 0.0 ) continue;
    IncidentLight oL; oL.visible = true;
    oL.direction = ( viewMatrix * vec4( v, 0.0 ) ).xyz;
    oL.color = vec3( 1.0, 0.955, 0.89 ) * uFl[i].w * uAir.w * c / r2;
    #if O_LAMPS == 1
      oL.color *= smoothstep( 0.02, 0.4, vColor.g );
    #endif
    #ifdef LK_LITE
      reflectedLight.directDiffuse += oL.color * saturate( dot( geometryNormal, oL.direction ) ) * RECIPROCAL_PI * material.diffuseColor;
    #else
      RE_Direct( oL, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
    #endif
  }
  #if O_LAMPS == 1
    reflectedLight.directDiffuse = oKeep;
  #endif
}
#endif
`;

const HAZE = /* glsl */ `
#ifndef O_SPACE
{
  vec3 v = oW - cameraPosition; float dist = length( v ); vec3 d = v / dist;
  float air = 1.0 - exp( - dist * uAir.x );
  // mist lies in the hollows: thickness from the height of the ray, patches from where it ends
  float y0 = cameraPosition.y + 1.0, y1 = oW.y + 1.0, H = 2.1;
  float m0 = exp( - max( y0, 0.0 ) / H ), m1 = exp( - max( y1, 0.0 ) / H );
  float dy = y1 - y0;
  float mean = abs( dy ) > 0.05 ? H * ( m1 - m0 ) / ( - dy ) : m0;
  vec2 drift = vec2( uTime * 0.0011, uTime * 0.0006 );
  float patches = texture2D( uBreak, oW.xz * 0.0023 + drift ).r * texture2D( uBreak, ( oW.xz - d.xz * dist * 0.3 ) * 0.0051 - drift ).r * 3.4;
  float mist = 1.0 - exp( - dist * uAir.y * max( mean, 0.0 ) * patches * patches );
  vec3 airC = padAir( d, uK );
  vec3 pad = oW - vec3( 500.0, 6.0, 0.0 );
  vec3 glow = vec3( 1.0, 0.93, 0.84 ) * 0.16 * uAir.w * exp( - dot( pad, pad ) / 3600.0 );
  vec3 fv = uFire.xyz - oW;
  glow += vec3( 1.0, 0.55, 0.26 ) * uFire.w * 0.05 / ( 900.0 + dot( fv, fv ) );
  outgoingLight = mix( outgoingLight, airC * 0.62 + vec3( 0.022, 0.03, 0.04 ) * mix( 0.12, 1.1, uK ) + glow, saturate( mist * 0.8 ) );
  // straight down there is little lit air to look through
  outgoingLight = mix( outgoingLight, airC, air * mix( 1.0, 0.22, smoothstep( 0.04, 0.6, - d.y ) ) );
  // a lamp smaller than a pixel must not leave a hole in the picture
  if ( ! ( dot( outgoingLight, outgoingLight ) < 1e6 ) ) outgoingLight = airC;
  outgoingLight = min( outgoingLight, vec3( 14.0 ) );
}
#endif
#include <opaque_fragment>
`;

const lights = (): string => {
  // The hall's spots are half a kilometre away: leave them out of this shader instead of multiplying by nothing.
  const c = ShaderChunk.lights_fragment_begin;
  const out = c.replace('#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )', '#if 0');
  if (out === c) console.warn('[pad] three\'s light chunk changed: the hall\'s spots stay in the outdoor shader');
  const at = out.indexOf('#if defined( RE_IndirectDiffuse )');
  return `${out.slice(0, at)}${FLOODS}${out.slice(at)}`;
};
const LIGHT_MAPS = /* glsl */ `
#include <lights_fragment_maps>
irradiance += oE;
{
  // Under a blue sky the eye calls sand white: most of the sky's blue is taken out of what it lights, not out of itself.
  float oL = dot( iblIrradiance, vec3( 0.2126, 0.7152, 0.0722 ) );
  iblIrradiance = mix( iblIrradiance, oL * vec3( 0.95, 1.0, 1.18 ), 0.78 ) * O_SKY * oAO;
}
{
  float oSpec = saturate( pow( saturate( dot( geometryNormal, geometryViewDir ) ) + oAO, exp2( - 16.0 * material.roughness - 1.0 ) ) - 1.0 + oAO );
  radiance *= oSpec;
  #ifdef O_LAND
    // tar and sand are too broken to mirror the low sky as a sheet of water would
    radiance = mix( radiance, vec3( dot( radiance, vec3( 0.2126, 0.7152, 0.0722 ) ) ), 0.6 ) * mix( 0.45, 1.0, vColor.b );
  #endif
  #ifdef USE_CLEARCOAT
    clearcoatRadiance *= oSpec;
  #endif
}
`;

function patch(s: WebGLProgramParametersWithUniforms, kind: Kind, extra: Record<string, IUniform>): void {
  Object.assign(s.uniforms, OUT, extra);
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VERT_PARS}`).replace('#include <worldpos_vertex>', VERT_WORLD);
  if (kind === 'grass') s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', GRASS_BEGIN);
  let f = s.fragmentShader;
  const put = (chunk: string, by: string): void => {
    if (!f.includes(`#include <${chunk}>`)) console.warn(`[pad] three's shader changed: ${chunk}`);
    f = f.replace(`#include <${chunk}>`, by);
  };
  put('clearcoat_pars_fragment', `#include <clearcoat_pars_fragment>\n${PARS}`);
  put('map_fragment', MAP[kind]);
  put('color_fragment', COLOR[kind]);
  put('roughnessmap_fragment', `float roughnessFactor = roughness;
#if defined( USE_ROUGHNESSMAP ) && ! defined( O_PLAIN )
  #if defined( O_SPACE ) && ! defined( O_SKIN )
    roughnessFactor *= mix( 1.0, 2.0 * texture2D( roughnessMap, vRoughnessMapUv ).g, O_GRAIN );
  #else
    roughnessFactor *= 2.0 * texture2D( roughnessMap, vRoughnessMapUv ).g;
  #endif
#endif
  roughnessFactor = clamp( roughnessFactor * oRough, 0.04, 1.0 );`);
  if (kind === 'grass') put('normal_fragment_begin', 'float faceDirection = 1.0; vec3 normal = normalize( vNormal ); vec3 nonPerturbedNormal = normal;');
  put('normal_fragment_maps', NORMAL);
  put('lights_fragment_begin', lights());
  put('lights_fragment_maps', LIGHT_MAPS);
  put('opaque_fragment', HAZE);
  s.fragmentShader = f;
}

const made = new Map<string, MeshStandardMaterial>();
/** Every outdoor material shares one picture of the sky. */
let sky: Texture | null = null;
export const skyNow = (): Texture | null => sky;
export function setSky(t: Texture | null): void {
  sky = t;
  for (const m of made.values()) if (!m.userData.space && m.envMap !== t) { const had = Boolean(m.envMap); m.envMap = t; if (had !== Boolean(t)) m.needsUpdate = true; }
}
/** Metres per picture of a wrapped skin, round and up (assets/blender/launch/_skin.py). */
const SKINS: Record<string, string> = { skin_heavy: 'vec2( 23.55, 37.4 )', skin_light: 'vec2( 7.72, 10.4 )' };

/** One material per name and use, kept for the session like the shared ones. */
export function outdoor(name: string, kind: Kind, x: Extra = {}): MeshStandardMaterial {
  const key = `${name}|${kind}|${x.space ? 's' : ''}|${x.fine ? 'f' : ''}${kind === 'apron' && x.yard ? 'y' : ''}`;
  let m = made.get(key);
  if (m) return m;
  const base = sharedMaterial(name) as MeshStandardMaterial;
  m = base.clone();
  m.name = name;
  m.userData = { space: Boolean(x.space) };
  m.vertexColors = true;
  m.lightMap = null;
  const defines: Record<string, string | number> = { ...m.defines, O_FLOOD: (built.floodMax * FLOOD_GAIN).toFixed(2), O_SKY: x.space ? '1.0' : '3.0', O_WORK: built.workMax.toFixed(1) };
  for (const k of Object.keys(defines)) if (k.startsWith('LK_')) delete defines[k];
  if (kind === 'land') defines.O_LAND = 1;
  if (kind === 'grass') { defines.O_GRASS = 1; m.side = DoubleSide; }
  if (kind === 'hull') {
    defines.O_HULL = 1;
    if (name in SKINS) {
      defines.O_SKIN = SKINS[name]!;
      defines.O_ICE = name === 'skin_light' ? '0.62' : '0.24';
      // carbon under lacquer: nearly all of the shine is the lacquer's, or it reads as steel
      if (name === 'skin_light') Object.assign(m, { specularIntensity: 0.25 });
      // glTF counts v from the top and these pictures are turned on loading: tiles never noticed, a wrapped picture does
      for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) { t.repeat.set(1, -1); t.offset.set(0, 1); }
    }
    if (name === 'hull_carbon') defines.O_PLAIN = 1;
    if (name === 'engine_metal') defines.O_BELL = 1;
    if (name === 'niobium') defines.O_GLOW = '2.6';
  }
  if (kind === 'hull' || kind === 'land') defines.O_LAMPS = 2;
  else if (x.fine && kind !== 'grass') defines.O_LAMPS = 1;
  if (kind === 'apron' && x.yard) defines.O_YARD = 1;
  if (x.space) {
    // Foil in space, seen from two metres: the player's own foil, its facets larger on a larger box. The silver ones are plain
    // painted panels.
    const foil = name === 'kapton_gold', panel = name === 'mli_silver';
    if (/^(hull|alu)/.test(name)) defines.O_PLAIN = 1;
    Object.assign(defines, { O_WIDE: foil ? '0.40' : '1.0', O_CREASE: foil ? '1.00' : panel ? '0.05' : '0.35', O_GRAIN: '0.14' });
    if (foil) { defines.O_FOIL = 1; m.color.set('#F2C566'); m.roughness = 0.2; }
    // Lacquer would throw the low Sun back as one white patch beside her.
    if (name === 'skin_heavy') (m as MeshStandardMaterial & { clearcoat: number }).clearcoat *= 0.6;
    if (name.startsWith('hull') && 'clearcoat' in m) (m as MeshStandardMaterial & { clearcoat: number }).clearcoat = 0;
    if (name === 'hull_carbon') { m.roughness = 0.7; m.color.multiplyScalar(0.26); }
    if (panel) { m.metalness = 0.05; m.roughness = 1; }
  }
  if (x.space) defines.O_SPACE = 1; else { m.envMap = sky; m.envMapIntensity = 1; }
  m.defines = defines;
  const own: Record<string, IUniform> = {};
  if (kind === 'hull') Object.assign(own, { uFrost: x.frost ?? { value: 1 }, uHeat: x.heat ?? { value: 0 } });
  if (kind === 'land') {
    const a = sharedMaterial('asphalt') as MeshStandardMaterial;
    own.uAsC = { value: a.map };
    own.uAsN = { value: a.normalMap };
    m.normalMap?.repeat.set(1, 1);
    m.map!.repeat.set(1, 1);
  }
  m.onBeforeCompile = (s) => patch(s, kind, own);
  m.customProgramCacheKey = () => `pad:${kind}`;
  made.set(key, m);
  return m;
}

/** Puts outdoor materials on a loaded model. Clones of the same file share geometry and material. */
export function dress(root: Object3D, kind: (material: string, node: string) => Kind, x: Extra = {}): void {
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    const name = (mesh.material as MeshStandardMaterial).name;
    mesh.material = outdoor(name, kind(name, mesh.name), x);
    mesh.castShadow = false;
    mesh.receiveShadow = Boolean(x.space);
  });
}
