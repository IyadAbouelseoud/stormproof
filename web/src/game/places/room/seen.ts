// What a polished thing in the control room sees: the pad window, the hall window, the lamps, the Sun screen. Worked out
// from where they really stand, so a reflection slides over glass and brass as the eye moves. And which lamps are on.
import { Vector3 } from 'three';
import { audio } from '../../audio';

/** Bulbs of the four desk lamps (Science, Power, Orbit, the Lead) and the middles of the two picture lights. */
export const LAMP_AT: readonly (readonly [number, number, number])[] = [
  [2.4566, 3.9669, -9.265], [3.078, 3.9888, -14.5017], [10.4441, 3.9876, -10.9487], [8.1261, 4.2606, -13.1508], [5.25, 5.33, -14.6], [7.55, 5.33, -14.6],
];
/** 1 = lit. `goal` is what the switch says, `now` follows it as a filament does. `level`: a scene's own hand on all of them. `wall`: only the cork is looked at, and the evening outside is forgotten. */
export const lamps = { goal: [1, 1, 1, 1, 1, 1], now: [1, 1, 1, 1, 1, 1], level: 1, levelNow: 1, wall: false };
export function toggleLamp(i: number): void {
  lamps.goal[i] = lamps.goal[i] ? 0 : 1;
  audio.play('lamp.switch');
}
/** The room's own uniforms; every surface in it reads the same ones. */
export const R = {
  uOn: { value: [1, 1, 1, 1, 1, 1] },
  /** The one strength of all lamps, or -1 while they differ: then, and only then, each spot works out whose light it has. */
  uEven: { value: 1 },
  uLampAt: { value: LAMP_AT.map((p) => new Vector3(...p)) },
  /** Light outside the pad window: 1 = blue dusk. */
  uDusk: { value: 1 },
  uClock: { value: 0 },
};
export function lampStep(dt: number): void {
  lamps.levelNow += (lamps.level - lamps.levelNow) * (1 - Math.exp(-dt * 1.6));
  lamps.goal.forEach((g, i) => {
    lamps.now[i]! += (g - lamps.now[i]!) * (1 - Math.exp(-dt * (g ? 14 : 9)));
    R.uOn.value[i] = lamps.now[i]! * lamps.levelNow;
  });
  const first = R.uOn.value[0]!;
  R.uEven.value = R.uOn.value.every((x) => Math.abs(x - first) < 0.004) ? first : -1;
}

export const SEEN = /* glsl */ `
uniform float uOn[6]; uniform vec3 uLampAt[6]; uniform float uDusk;
float seenBox( vec2 p, vec2 a, vec2 b, float s ) { vec2 k = smoothstep( a - s, a + s, p ) * smoothstep( b + s, b - s, p ); return k.x * k.y; }
vec3 roomSeen( vec3 p, vec3 r, float soft ) {
  vec3 t3 = max( ( vec3( 11.0, 5.65, -8.12 ) - p ) / r, ( vec3( 2.0, 2.75, -15.0 ) - p ) / r );
  float t = min( min( t3.x, t3.y ), t3.z ); vec3 h = p + r * t;
  float s = 0.012 + soft * t;
  vec3 c = vec3( 0.0115, 0.0110, 0.0118 ) * ( 0.6 + 0.8 * smoothstep( 5.6, 3.2, h.y ) );
  if ( t3.x <= t3.y && t3.x <= t3.z ) {
    if ( r.x > 0.0 ) { // the pad window: blue, paler to the horizon, two mullions
      float w = seenBox( h.zy, vec2( -14.15, 3.62 ), vec2( -9.05, 4.98 ), s ), m = abs( fract( ( h.z + 14.2 ) / 1.7333 + 0.5 ) - 0.5 ) * 1.7333;
      c = mix( c, mix( vec3( 0.150, 0.200, 0.290 ), vec3( 0.040, 0.085, 0.190 ), smoothstep( 3.7, 4.9, h.y ) ) * uDusk * smoothstep( 0.02, 0.05 + s, m ), w );
    } else { // the Sun on its screen
      float d = length( h.zy - vec2( -11.5, 4.35 ) ); c += vec3( 0.34, 0.17, 0.035 ) * smoothstep( 0.56 + s, 0.50 - s, d );
    }
  } else if ( t3.z < t3.y && r.z > 0.0 ) c = mix( c, vec3( 0.020, 0.026, 0.036 ), seenBox( h.xy, vec2( 3.4, 3.6 ), vec2( 9.6, 5.15 ), s ) );
  for ( int i = 0; i < 6; i ++ ) {
    vec3 v = uLampAt[ i ] - p; float a = max( dot( v, r ), 0.0 ); vec3 o = v - r * a;
    if ( i > 3 ) o.x = sign( o.x ) * max( abs( o.x ) - 0.36, 0.0 );
    float d = length( o ) / ( 0.030 + soft * a );
    c += vec3( 1.0, 0.66, 0.34 ) * uOn[ i ] * ( 2.2 * exp( - d * d ) + 0.06 * exp( - d * 0.55 ) ) * step( 0.01, a );
  }
  return c;
}`;
