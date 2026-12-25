// The globe of glass on the table, lit from inside, and the pane it stands over. Both draw the same Earth, so the pane can
// mirror it by following one ray: no second picture of the room is taken.
import { CustomBlending, Matrix3, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector3, Vector4, type IUniform, type Texture } from 'three';
import { BLACK, SEA } from '../../sky/earthShader';
import type { ISODate } from '../../core/contracts';
import { R as ROOM_U, SEEN } from './seen';

const RAD = Math.PI / 180;
/** Where the Sun stands over the Earth in the middle of the day at `lon`, west of the place so that its evening shows: the season is the date's own. */
export function sunOver(date: ISODate, lon: number, out: Vector3): Vector3 {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const day = (Date.UTC(y, m - 1, d || 15) - Date.UTC(y, 0, 0)) / 864e5;
  const dec = -23.44 * Math.cos((2 * Math.PI * (day + 10)) / 365.24) * RAD;
  const l = (lon - 66) * RAD;
  return out.set(Math.cos(dec) * Math.cos(l), Math.sin(dec), -Math.cos(dec) * Math.sin(l));
}

/** One set for both. */
export const G = {
  uDay: { value: SEA as Texture }, uWater: { value: BLACK as Texture }, uCity: { value: BLACK as Texture }, uCloud: { value: BLACK as Texture },
  /** World directions to the Earth's own axes. */
  uTurn: { value: new Matrix3() },
  uSun: { value: new Vector3(1, 0, 0) },
  /** Centre, radius. */
  uBall: { value: new Vector4(0, -9, 0, 0.34) },
  /** How strongly it burns; 0 while no globe is on the table. */
  uBurn: { value: 0 },
  uDrift: { value: 0 },
  /** The planned path, for its mirror image: axis, radius; and its colour. */
  uPath: { value: new Vector4(0, 1, 0, 0) }, uPathC: { value: new Vector3(0, 0, 0) },
  /** The two rockets: x, z, height, radius. */
  uRockA: { value: new Vector4(0, 0, 0, 0) }, uRockB: { value: new Vector4(0, 0, 0, 0) },
} satisfies Record<string, IUniform>;

const EARTH = /* glsl */ `
uniform sampler2D uDay, uWater, uCity, uCloud; uniform mat3 uTurn; uniform vec3 uSun; uniform vec4 uBall; uniform float uBurn, uDrift;
/** day = the month's map, w = water, l = city lamps, cl = cloud; d = place on the Earth, f = how squarely we look at it. */
vec3 earthGlow( vec3 day, float w, float l, float cl, vec3 d, float f, float coast, float net ) {
  float lum = dot( day, vec3( 0.21, 0.72, 0.07 ) );
  // a printed map behind glass: warm earths, real greens, and the sea a deep blue glass that carries the light
  vec3 land = max( mix( vec3( lum ), day, 1.22 ), 0.0 ) * vec3( 1.10, 1.0, 0.84 ); land = land * 0.96 + 0.012;
  vec3 sea = mix( vec3( 0.006, 0.034, 0.100 ), vec3( 0.016, 0.115, 0.215 ), smoothstep( 0.0, 0.10, lum ) );
  vec3 c = mix( land, sea, w );
  c = mix( c, vec3( 0.74, 0.79, 0.82 ), cl * 0.34 );
  float s = dot( d, uSun ), lit = smoothstep( - 0.16, 0.34, s ), dusk = exp( - pow( ( s - 0.02 ) / 0.13, 2.0 ) );
  vec3 night = c * vec3( 0.050, 0.085, 0.155 ) + vec3( 0.0015, 0.004, 0.009 );
  c = mix( night, c, lit );
  c += vec3( 0.050, 0.022, 0.010 ) * dusk * ( 1.0 - 0.5 * w );
  c += vec3( 1.0, 0.70, 0.36 ) * pow( l, 1.35 ) * 1.5 * ( 1.0 - lit ) * ( 1.0 - 0.7 * cl );
  c += vec3( 0.30, 0.50, 0.55 ) * coast * mix( 0.10, 0.22, lit );
  c += vec3( 0.52, 0.62, 0.62 ) * net * mix( 0.035, 0.085, lit );
  // the lamp in the middle: brightest where we look straight through the glass
  return c * mix( 0.42, 1.12, pow( f, 0.65 ) );
}`;

export const globeMaterial = (fine: boolean): ShaderMaterial => new ShaderMaterial({
  defines: fine ? { FINE: 1, NET: '1.0' } : { NET: '0.45' },
  uniforms: { ...G, ...ROOM_U },
  vertexShader: 'varying vec2 vUv; varying vec3 vN, vW, vD; void main(){ vUv = uv; vD = normal; vN = mat3(modelMatrix) * normal; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `varying vec2 vUv; varying vec3 vN, vW, vD;
    ${EARTH}
    ${SEEN}
    float thin( float x, float px ) { return ( 1.0 - smoothstep( px * 0.5, px * 1.5, abs( x ) ) ); }
    void main(){
      vec3 n = normalize( vN ), e = normalize( cameraPosition - vW ), d = normalize( vD );
      float f = max( dot( n, e ), 0.0 );
      vec3 day = texture2D( uDay, vUv ).rgb; float w = texture2D( uWater, vUv ).r;
      float city = texture2D( uCity, vUv ).r, cl = 0.0, coast = 0.0;
      #ifdef FINE
        cl = smoothstep( 0.52, 1.0, texture2D( uCloud, vUv + vec2( uDrift, 0.0 ) ).r );
        coast = 1.0 - smoothstep( 0.4, 1.6, abs( w - 0.5 ) / max( fwidth( w ), 0.03 ) );
      #endif
      // a net of 15 degrees, engraved
      vec2 q = vUv * vec2( 24.0, 12.0 ), px = fwidth( q ); px.x = min( px.x, 0.5 );
      vec2 g = abs( fract( q + 0.5 ) - 0.5 );
      float net = NET * max( thin( g.x, px.x ) * smoothstep( 0.985, 0.90, abs( d.y ) ), thin( g.y, px.y ) );
      vec3 c = earthGlow( day, w, city, cl, d, f, coast, net ) * uBurn;
      // the air: a breath at the rim, on the day side
      float rim = 1.0 - f; c += vec3( 0.10, 0.23, 0.40 ) * pow( rim, 4.0 ) * mix( 0.12, 0.55, smoothstep( -0.2, 0.4, dot( d, uSun ) ) ) * uBurn;
      // and the glass itself: the room in its polished outside, once more, fainter, in the inside of the shell
      vec3 r = reflect( - e, n ); float fr = 0.045 + 0.955 * pow( rim, 5.0 );
      c += roomSeen( vW, r, 0.004 ) * min( fr, 0.55 ) * 0.85;
      gl_FragColor = vec4( c, 1.0 );
    }`,
});

/** The pane: thick, a little green at its edges, handled every night. */
export const tableGlass = new ShaderMaterial({
  name: 'table_pane', transparent: true, depthWrite: true, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
  defines: { FINE: 1 },
  uniforms: { ...G, ...ROOM_U },
  vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `varying vec3 vW;
    ${EARTH}
    ${SEEN}
    uniform vec4 uPath, uRockA, uRockB; uniform vec3 uPathC;
    float h2( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
    float v2( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h2( i ), h2( i + vec2( 1, 0 ) ), f.x ), mix( h2( i + vec2( 0, 1 ) ), h2( i + vec2( 1, 1 ) ), f.x ), f.y ); }
    // the mirror image of an upright body on the glass
    void rocket( vec4 k, vec3 p, vec3 r, vec3 skin, inout vec3 c ) {
      if ( k.z <= 0.0 ) return; vec2 o = p.xz - k.xy; float a = dot( r.xz, r.xz ), b = dot( o, r.xz ), t = max( - b / a, 0.0 );
      float y = r.y * t; vec2 v = o + r.xz * t; float wide = k.w * mix( 1.0, 0.25, smoothstep( 0.86, 1.0, y / k.z ) );
      float in1 = smoothstep( wide + 0.003, wide - 0.001, length( v ) ) * step( 0.03, y ) * smoothstep( k.z + 0.004, k.z, y );
      float side = dot( normalize( v + 1e-5 ), normalize( vec2( uBall.xz - k.xy ) ) );
      c = mix( c, skin * ( 0.10 + 0.14 * max( side, 0.0 ) ), in1 );
    }
    void main(){
      vec3 e = normalize( cameraPosition - vW ), p = vW; vec2 o = p.xz - vec2( 6.5, -11.5 ); float rad = length( o );
      float cs = max( e.y, 0.02 ), fr = 0.04 + 0.96 * pow( 1.0 - cs, 5.0 );
      // it is flat, but not perfectly: rolled glass
      vec3 r = vec3( - e.x, e.y, - e.z );
      r = normalize( r + vec3( v2( o * 3.1 ) - 0.5, 0.0, v2( o * 3.1 + 9.0 ) - 0.5 ) * 0.010 );
      vec3 c = roomSeen( p, r, 0.006 );
      #ifdef FINE
      { // the globe, hanging in the depth of the pane
        vec3 q = p - uBall.xyz; float b = dot( q, r ), k = b * b - dot( q, q ) + uBall.w * uBall.w;
        float edge = sqrt( max( dot( q, q ) - b * b, 0.0 ) );
        if ( uBurn > 0.0 ) {
          if ( k > 0.0 && b < 0.0 ) {
            vec3 n = normalize( q + r * ( - b - sqrt( k ) ) ), d = uTurn * n;
            vec2 uv = vec2( atan( - d.z, d.x ) * 0.1591549 + 0.5, asin( clamp( d.y, -1.0, 1.0 ) ) * 0.3183099 + 0.5 );
            c = mix( c, earthGlow( textureLod( uDay, uv, 2.5 ).rgb, textureLod( uWater, uv, 2.0 ).r, textureLod( uCity, uv, 2.5 ).r, 0.0, d, max( dot( n, - r ), 0.0 ), 0.0, 0.0 ) * uBurn, smoothstep( uBall.w, uBall.w - 0.004, edge ) );
          }
          // the path in the mirror
          float t = - dot( q, uPath.xyz ) / dot( r, uPath.xyz ); vec3 h = q + r * t; float dl = abs( length( h ) - uPath.w );
          float hid = k > 0.0 && t > - b - sqrt( max( k, 0.0 ) ) ? 0.0 : 1.0;
          c += uPathC * hid * step( 0.0, t ) * smoothstep( 0.0055, 0.0015, dl ) * 0.7;
        }
        rocket( uRockA, p, r, vec3( 0.95, 0.93, 0.88 ), c ); rocket( uRockB, p, r, vec3( 0.16, 0.17, 0.20 ), c );
      }
      #endif
      float shine = mix( 0.30, 1.0, fr ); // two faces, polished
      // what hands and years leave: a film that the light catches, thin wiped arcs, a few prints, dust
      float film = v2( o * 5.0 ) * 0.55 + v2( o * 13.0 + 4.0 ) * 0.30 + v2( o * 41.0 ) * 0.15;
      float arc = v2( vec2( length( o - vec2( 0.35, 0.95 ) ) * 90.0, 3.0 ) ) * smoothstep( 0.45, 0.75, v2( o * 2.3 + 1.0 ) );
      float marks = 0.0;
      for ( int i = 0; i < 5; i ++ ) { float a = 0.35 + float( i ) * 0.33 + 0.2 * h2( vec2( i, 2 ) ); vec2 q = o - vec2( cos( a ), sin( a ) ) * ( 0.62 + 0.27 * h2( vec2( i, 7 ) ) ); q = mat2( cos( a ), - sin( a ), sin( a ), cos( a ) ) * q * vec2( 1.0, 0.72 );
        float l = length( q ); marks += smoothstep( 0.0105, 0.0075, l ) * ( 0.5 + 0.5 * sin( length( q + vec2( 0.003, 0.002 ) ) * 6200.0 + 2.0 * v2( q * 500.0 ) ) ) ; }
      float speck = step( 0.9955, h2( floor( o * 460.0 ) ) ) * h2( floor( o * 460.0 ) + 3.0 );
      vec3 q = uBall.xyz - p; float gl = uBurn / ( dot( q, q ) + 0.10 );
      vec3 fall = vec3( 0.55, 0.85, 1.0 ) * gl * 0.0052; // the globe's light lying on the film
      for ( int i = 0; i < 6; i ++ ) { vec3 v = uLampAt[ i ] - p; float d2 = dot( v, v ); fall += vec3( 1.0, 0.68, 0.38 ) * uOn[ i ] * 0.012 * max( v.y, 0.0 ) / ( d2 * sqrt( d2 ) ); }
      fall += vec3( 0.20, 0.36, 0.70 ) * uDusk * 0.0026;
      float dirt = film * 0.55 + arc * 0.35 + marks * 1.5 + speck * 9.0;
      c = c * shine * ( 1.0 - 0.28 * film ) + fall * dirt * ( 1.0 + 2.5 * fr );
      // cut and polished edges, inside and outside: the light that runs in the pane comes out here, green
      float lip = max( smoothstep( 0.557, 0.5465, rad ), smoothstep( 0.941, 0.9525, rad ) );
      vec2 al = normalize( o ); float run = 0.35 + 0.65 * pow( 0.5 + 0.5 * dot( al, normalize( vec2( 0.8, 0.6 ) ) ), 2.0 );
      c += vec3( 0.045, 0.150, 0.110 ) * lip * run * ( 0.35 + 0.65 * uBurn ) * ( 0.75 + 0.5 * v2( al * 60.0 ) );
      float line = smoothstep( 0.0016, 0.0, abs( rad - 0.5575 ) ) + smoothstep( 0.0016, 0.0, abs( rad - 0.9405 ) );
      c += vec3( 0.12, 0.26, 0.22 ) * line * run * 0.5;
      float a = 0.44 + 0.3 * lip;
      gl_FragColor = vec4( c + vec3( 0.0010, 0.0032, 0.0030 ), min( a + fr * 0.5, 0.95 ) );
    }`,
});
