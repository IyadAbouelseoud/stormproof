// What the control room's screens show. Four pictures are drawn from the plan itself (the path over the ground, eleven years
// of the forecast Sun, height, daylight and distance along the path); two keep their drawing (assets/textures/control.py).
import { DataTexture, FloatType, NearestFilter, RGFormat, ShaderMaterial, type Texture } from 'three';
import { planSunMonths, sunMonths } from '../../../engineAdapter';
import { livedMonths, type PastFlight } from '../../core/mission';
import { G } from './globe';
import { R } from './seen';

/** Forecast and, only for months this crew has flown through, the recorded Sun: R and G, by month from January 2015. */
export function sunData(past: readonly PastFlight[]): DataTexture {
  const plan = planSunMonths() ?? [];
  const lived = livedMonths([...past]);
  const real = new Map((lived.size ? sunMonths() ?? [] : []).filter((m) => !m.forecast && lived.has(m.month)).map((m) => [m.month, m.f107]));
  const k = (f: number): number => Math.max(0, (f - 60) / 190);
  return table(Array.from({ length: 144 }, (_, i) => { const m = plan[i]; return [m ? k(m.f107) : 0, m && real.has(m.month) ? k(real.get(m.month)!) : 0]; }).flat());
}
function table(d: number[]): DataTexture {
  const t = new DataTexture(new Float32Array(d), 144, 1, RGFormat, FloatType);
  t.minFilter = t.magFilter = NearestFilter;
  t.needsUpdate = true;
  return t;
}
export const noSun = table(Array(288).fill(0) as number[]);

export const screens = new ShaderMaterial({
  name: 'monitor_pic',
  uniforms: { uPage: { value: null as Texture | null }, uSunData: { value: noSun as Texture }, uWater: G.uWater, uT: R.uClock, uInc: { value: 1.7 }, uMonth: { value: 60 }, uLon: { value: 0.2 }, uLat: { value: 0 }, uSun: { value: G.uSun.value }, uGain: { value: 0.5 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D uPage, uSunData, uWater; uniform float uT, uInc, uMonth, uLon, uLat, uGain; uniform vec3 uSun; varying vec2 vUv;
    float ln( float d, float w, float px ) { return 1.0 - smoothstep( w * px, ( w + 1.0 ) * px, abs( d ) ); }
    const vec3 LAP = vec3( 0.29, 0.38, 1.0 ), BONE = vec3( 0.83, 0.79, 0.68 ), BRASS = vec3( 0.58, 0.36, 0.10 );
    void main() {
      vec2 g = vec2( vUv.x * 3.0, vUv.y * 2.0 ), id = floor( g ), q = fract( g ), px = fwidth( g ), dx = dFdx( vUv ), dy = dFdy( vUv );
      vec3 c = vec3( 0.0022, 0.0032, 0.0062 ), page = texture2D( uPage, vUv ).rgb;
      float n = id.x + 3.0 * id.y;
      if ( q.y < 0.058 ) c = page; // the bar at the top of every screen
      else if ( n < 0.5 ) { // where the planned path runs over the ground: the next three turns, and the satellite on it
        vec2 m = vec2( q.x, ( q.y - 0.08 ) / 0.88 ); float lat = ( 0.5 - m.y ) * 3.14159, lon = ( m.x - 0.5 ) * 6.28318;
        float w = texture2D( uWater, vec2( m.x, 1.0 - m.y ) ).r, on = step( 0.0, m.y ) * step( m.y, 1.0 );
        vec3 d = vec3( cos( lat ) * cos( lon ), sin( lat ), - cos( lat ) * sin( lon ) ); float day = smoothstep( -0.08, 0.10, dot( d, uSun ) );
        c += on * ( mix( vec3( 0.020, 0.032, 0.085 ), vec3( 0.002, 0.004, 0.010 ), w ) * mix( 0.45, 1.5, day ) + vec3( 0.05, 0.08, 0.20 ) * ( 1.0 - smoothstep( 0.0, 1.2, abs( w - 0.5 ) / max( fwidth( w ), 0.02 ) ) ) );
        vec2 gr = abs( fract( m * vec2( 12.0, 6.0 ) + 0.5 ) - 0.5 ) / vec2( 12.0, 6.0 ); c += on * vec3( 0.006, 0.009, 0.020 ) * max( ln( gr.x, 0.4, px.x ), ln( gr.y, 0.4, px.y ) );
        float s = sin( lat ) / sin( uInc ), ph = uT * 0.05;
        if ( abs( s ) < 0.9999 ) for ( int k = 0; k < 2; k ++ ) { float f = k == 0 ? asin( s ) : 3.14159 - asin( s ), l0 = atan( cos( uInc ) * sin( f ), cos( f ) );
          // how fast the track runs sideways here, so that the line keeps its width where it turns
          float slope = 3.14159 * px.y / 0.88 * ( 1.0 / max( sqrt( max( sin( uInc ) * sin( uInc ) - sin( lat ) * sin( lat ), 0.0 ) ), 0.04 ) ) * abs( cos( uInc ) ) / max( cos( lat ), 0.05 ) + 6.28318 * px.x;
          for ( int j = 0; j < 3; j ++ ) { float l = l0 - ( f + 6.28318 * float( j ) ) * 0.0655 + uLon, e = mod( lon - l + 3.14159, 6.28318 ) - 3.14159; c += on * LAP * ln( e, 0.6, slope ) * ( j == 0 ? 0.9 : j == 1 ? 0.35 : 0.14 ); } }
        float f = mod( ph, 6.28318 ), la = asin( sin( uInc ) * sin( f ) ), lo = mod( atan( cos( uInc ) * sin( f ), cos( f ) ) - f * 0.0655 + uLon + 3.14159, 6.28318 ) / 6.28318;
        c = mix( c, BONE, smoothstep( 0.017, 0.013, length( ( m - vec2( lo, 0.5 - la / 3.14159 ) ) * vec2( 1.6, 0.88 ) ) ) );
      } else if ( n < 1.5 ) { // eleven years of the Sun: forecast as a curve, lived months as strokes, the launch month as a line
        float x = ( q.x - 0.05 ) / 0.90, y = ( 0.92 - q.y ) / 0.80, i = floor( x * 144.0 );
        if ( x > 0.0 && x < 1.0 ) {
          vec2 a = textureLod( uSunData, vec2( ( i + 0.5 ) / 144.0, 0.5 ), 0.0 ).rg, b = textureLod( uSunData, vec2( min( i + 1.5, 143.5 ) / 144.0, 0.5 ), 0.0 ).rg;
          float h = mix( a.r, b.r, fract( x * 144.0 ) ), yr = abs( fract( x * 12.0 + 0.5 ) - 0.5 ) / 12.0;
          c += vec3( 0.008, 0.012, 0.028 ) * max( ln( yr, 0.4, px.x / 0.9 ), ln( abs( fract( y * 4.0 + 0.5 ) - 0.5 ) / 4.0, 0.4, px.y / 0.8 ) );
          c += LAP * ( 0.10 * step( 0.0, y ) * step( y, h ) + 0.95 * ln( y - h, 0.9, px.y / 0.8 ) );
          if ( a.g > 0.0 ) c = mix( c, vec3( 0.9, 0.12, 0.014 ), step( 0.0, y ) * step( y, a.g ) * step( 0.22, fract( x * 144.0 ) ) * 0.85 );
          c += BONE * 0.8 * ln( x - ( uMonth + 0.5 ) / 144.0, 0.6, px.x / 0.9 );
        }
      } else if ( n < 2.5 ) { // along the planned path, now running: how far north or south, Sun or shadow, how near the target
        float x = ( q.x - 0.04 ) / 0.92, y = ( q.y - 0.10 ) / 0.86, r = floor( y * 3.0 ), v = 1.0 - fract( y * 3.0 );
        if ( x > 0.0 && x < 1.0 && y > 0.0 && y < 1.0 ) {
          float f = uT * 0.05 + ( min( x, 0.86 ) - 0.86 ) * 14.0, la = asin( sin( uInc ) * sin( f ) ), lo = atan( cos( uInc ) * sin( f ), cos( f ) ) - f * 0.0655 + uLon;
          vec3 d = vec3( cos( la ) * cos( lo ), sin( la ), - cos( la ) * sin( lo ) ), t = vec3( cos( uLat ) * cos( uLon ), sin( uLat ), - cos( uLat ) * sin( uLon ) );
          float sd = dot( d, uSun ), lit = max( smoothstep( -0.02, 0.02, sd ), smoothstep( 0.93, 0.96, length( d - uSun * sd ) ) );
          float h = r < 0.5 ? 0.5 + la / 3.6 : r < 1.5 ? 0.16 + 0.68 * lit : 0.12 + 0.76 * ( 0.5 + 0.5 * dot( d, t ) );
          vec3 col = r < 0.5 ? LAP : r < 1.5 ? BRASS * 1.5 : BONE * 0.8; float e = v - h, w = clamp( length( vec2( dFdx( h ), px.y * 3.5 ) ), 1e-4, 0.045 );
          c += col * ln( e, 0.7, w ) * smoothstep( 0.0, 0.5, x ) * step( x, 0.86 ) + vec3( 0.010, 0.015, 0.032 ) * ln( v - 0.04, 0.4, px.y * 3.0 );
          c += BONE * smoothstep( 0.022, 0.016, length( vec2( ( x - 0.86 ) * 1.5, e * 0.30 ) ) );
        }
      } else {
        // the log moves up a line now and then
        if ( n > 4.5 ) { vec2 u = vec2( vUv.x, 0.534 + mod( vUv.y - 0.534 + floor( uT * 0.22 ) * 0.02535, 0.4309 ) ); page = textureGrad( uPage, u, dx, dy ).rgb; }
        c = page;
      }
      vec2 o = q - 0.5; c = c * ( 1.12 - 0.5 * dot( o, o ) ) + vec3( 0.0010, 0.0013, 0.0024 );
      gl_FragColor = vec4( c * uGain, 1.0 );
    }`,
});
