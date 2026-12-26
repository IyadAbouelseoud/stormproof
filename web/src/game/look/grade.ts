// The last step from light to picture: exposure, the AgX film curve, a little more contrast than AgX gives by
// itself, a gentle vignette and fine grain that also hides banding in the dark.
//
// Why AgX: the hall has a lamp bulb and black foam in one frame. ACES turns the lamp's falloff to orange and
// yellow clip rings and pushes Kapton to neon; AgX lets hot things go pale the way film does.
import { BlendFunction, Effect } from 'postprocessing';
import { Uniform, Vector3 } from 'three';

const FRAG = /* glsl */ `
uniform float uExposure;
uniform float uVignette;
uniform float uGrain;
uniform vec3 uBalance;
uniform vec3 uSaltPower; // slope, power, saturation
vec3 gradeCurve( vec3 x ) {
  vec3 x2 = x * x, x4 = x2 * x2;
  return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232;
}
vec3 gradeAgx( vec3 c ) {
  const mat3 toRec = mat3( vec3( 0.6274, 0.0691, 0.0164 ), vec3( 0.3293, 0.9195, 0.0880 ), vec3( 0.0433, 0.0113, 0.8956 ) );
  const mat3 fromRec = mat3( vec3( 1.6605, -0.1246, -0.0182 ), vec3( -0.5876, 1.1329, -0.1006 ), vec3( -0.0728, -0.0083, 1.1187 ) );
  const mat3 inset = mat3( vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ), vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ), vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 ) );
  const mat3 outset = mat3( vec3( 1.1271005818144368, -0.1413297634984383, -0.14132976349843826 ), vec3( -0.11060664309660323, 1.157823702216272, -0.11060664309660294 ), vec3( -0.016493938717834573, -0.016493938717834257, 1.2519364065950405 ) );
  c = inset * ( toRec * c );
  c = clamp( ( log2( max( c, 1e-10 ) ) + 12.47393 ) / 16.499999, 0.0, 1.0 );
  c = gradeCurve( c );
  // the look: deeper blacks and truer colour, in AgX's own space
  c = pow( max( c * uSaltPower.x, 0.0 ), vec3( uSaltPower.y ) );
  float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
  c = max( l + ( c - l ) * uSaltPower.z, 0.0 );
  c = outset * c;
  c = pow( max( c, 0.0 ), vec3( 2.2 ) );
  return clamp( fromRec * c, 0.0, 1.0 );
}
float gradeHash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
#ifdef GRADE_LITE
// The whole after-work of the lite picture in one go: steps along edges are melted (after FXAA), then exposure and film. No grain.
vec3 liteAt( vec2 o ) { vec3 c = min( texture2D( inputBuffer, vUv + o * texelSize ).rgb * uExposure, 64.0 ); return c / ( 1.0 + max( c.r, max( c.g, c.b ) ) ); }
void mainImage( const in vec4 inputColor, const in vec2 uv, out vec4 outputColor ) {
  const vec3 W = vec3( 0.2126, 0.7152, 0.0722 );
  vec3 c = liteAt( vec2( 0.0 ) );
  float m = dot( c, W ), a = dot( liteAt( vec2( -1.0, -1.0 ) ), W ), b = dot( liteAt( vec2( 1.0, -1.0 ) ), W ), d = dot( liteAt( vec2( -1.0, 1.0 ) ), W ), e = dot( liteAt( vec2( 1.0, 1.0 ) ), W );
  float lo = min( m, min( min( a, b ), min( d, e ) ) ), hi = max( m, max( max( a, b ), max( d, e ) ) );
  if ( hi - lo > max( 0.02, hi * 0.10 ) ) {
    vec2 dir = vec2( - ( ( a + b ) - ( d + e ) ), ( a + d ) - ( b + e ) );
    dir = clamp( dir / ( min( abs( dir.x ), abs( dir.y ) ) + max( ( a + b + d + e ) * 0.03, 0.008 ) ), -8.0, 8.0 );
    vec3 p = 0.5 * ( liteAt( dir * -0.1667 ) + liteAt( dir * 0.1667 ) ), q = p * 0.5 + 0.25 * ( liteAt( dir * -0.5 ) + liteAt( dir * 0.5 ) );
    float l = dot( q, W ); c = l < lo || l > hi ? p : q;
  }
  vec2 r = ( uv - 0.5 ) * vec2( min( aspect, 1.6 ), 1.0 );
  c = c / max( 1.0 - max( c.r, max( c.g, c.b ) ), 1e-3 ) * uBalance * ( 1.0 - uVignette * smoothstep( 0.12, 0.85, dot( r, r ) ) );
  c = gradeAgx( any( isnan( c ) ) ? vec3( 0.0 ) : c );
  outputColor = vec4( clamp( c + ( gradeHash( uv * resolution ) - 0.5 ) / 255.0, 0.0, 1.0 ), 1.0 );
}
#else
void mainImage( const in vec4 inputColor, const in vec2 uv, out vec4 outputColor ) {
  vec2 d = ( uv - 0.5 ) * vec2( min( aspect, 1.6 ), 1.0 );
  float v = 1.0 - uVignette * smoothstep( 0.12, 0.85, dot( d, d ) );
  // A dot much brighter than all of its neighbours is a glint finer than a pixel: it would flicker, so it joins them.
  vec3 raw = texture2D( inputBuffer, uv ).rgb;
  const vec3 W = vec3( 0.2126, 0.7152, 0.0722 );
  float now = dot( raw, W ), most = 0.0;
  for ( int i = 0; i < 9; i ++ ) if ( i != 4 ) most = max( most, dot( texture2D( inputBuffer, uv + vec2( float( i % 3 ) - 1.0, float( i / 3 ) - 1.0 ) * texelSize ).rgb, W ) );
  vec3 less = raw * ( 1.0 - min( 1.0, 1.15 * most / max( now, 1e-6 ) ) );
  vec3 light = any( isnan( inputColor.rgb ) ) ? vec3( 0.0 ) : max( inputColor.rgb - less, 0.0 );
  vec3 c = gradeAgx( light * uBalance * uExposure * v );
  float n = gradeHash( uv * resolution + fract( time * 7.13 ) * 311.0 ) + gradeHash( uv * resolution + 71.7 + fract( time * 5.31 ) * 173.0 ) - 1.0;
  float l = dot( c, vec3( 0.3333 ) );
  c += n * uGrain * ( 0.35 + 0.65 * sqrt( l ) * ( 1.0 - l ) * 2.0 ) * max( sqrt( l ), 0.12 );
  outputColor = vec4( clamp( c, 0.0, 1.0 ), 1.0 );
}
#endif
`;

export class GradeEffect extends Effect {
  constructor(lite = false) {
    super('GradeEffect', FRAG, {
      defines: new Map(lite ? [['GRADE_LITE', '1']] : []),
      blendFunction: BlendFunction.SRC,
      uniforms: new Map<string, Uniform>([
        ['uExposure', new Uniform(1)], ['uBalance', new Uniform(new Vector3(1, 1, 1))], ['uVignette', new Uniform(0.55)], ['uGrain', new Uniform(0.022)],
        ['uSaltPower', new Uniform(new Vector3(1.0, 1.18, 1.16))],
      ]),
    });
  }
  /** White balance, as a camera would set it for the light of the room. */
  get balance(): Vector3 { return this.uniforms.get('uBalance')!.value as Vector3; }
  /** Contrast and saturation of the film. */
  get film(): Vector3 { return this.uniforms.get('uSaltPower')!.value as Vector3; }
  set exposure(v: number) { this.uniforms.get('uExposure')!.value = v; }
}
