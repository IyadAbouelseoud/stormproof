// The dawn over the pad as one function, used by the dome, by the haze on everything outside, by the sea and by
// the reflections, so that they always agree. Brightness is scene light.
// k = 0 deep night blue .. 1 the minute before the Sun. Deep blue overhead, teal under it, then rose and gold where the Sun
// will come out of the sea; the west keeps the Earth's own shadow. Sol's pure orange never appears before the flight.
// The clouds are marched once into a panorama (clouds.ts) and only looked up here.
import { BackSide, CubeCamera, DataTexture, HalfFloatType, Mesh, PMREMGenerator, RGBAFormat, Scene, ShaderMaterial, SphereGeometry, Vector3, Vector4, WebGLCubeRenderTarget, type Texture, type WebGLRenderTarget, type WebGLRenderer } from 'three';

/** An open sky until the clouds are in: no light of their own, everything shines through. */
const clear = new DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, RGBAFormat);
clear.needsUpdate = true;
/** Shared by every outdoor shader. */
export const OUT = {
  uK: { value: 0.45 },
  uTime: { value: 0 },
  /** x haze per metre, y ground mist per metre, z how green the year is 0..1, w floodlights 0..1 */
  uAir: { value: new Vector4(1 / 5200, 0.0045, 0.5, 1) },
  uBreak: { value: null as Texture | null },
  /** Flame on the pad: where, and how strong in candela. The Rocket sets it from its own drive. */
  uFire: { value: new Vector4(500, 0, 0, 0) },
  /** Floodlights: place and candela; direction and cosine of the cone. */
  uFl: { value: Array.from({ length: 6 }, () => new Vector4()) },
  uFd: { value: Array.from({ length: 6 }, () => new Vector4(0, -1, 0, 0.5)) },
  /** The clouds: r = dawn light in the low ones, g = light of the whole sky, b = dawn light in the high ones, a = what shines through. */
  uPano: { value: clear as Texture },
  /** How far they have come in, 0..1. */
  uClouds: { value: 0 },
  /** How high the eye is: 0 on the ground .. 1 where the sky overhead turns black. */
  uHigh: { value: 0 },
};
/** The eye makes the lamps brighter against a dawn sky than they measure; baked and live light take the same step. */
export const FLOOD_GAIN = 4.2;
/** Where the Sun will rise: over the sea, a little to the right of the rocket from the road. */
export const EAST = new Vector3(1, 0, 0.15).normalize();
const E2 = `vec2( ${EAST.x.toFixed(5)}, ${EAST.z.toFixed(5)} )`;

export const SKY_GLSL = /* glsl */ `
uniform float uHigh;
vec3 padSky( vec3 d, float k ) {
  float h = max( d.y, 0.0 );
  vec2 q = d.xz / max( length( d.xz ), 1e-4 );
  float e = 0.5 + 0.5 * dot( q, ${E2} );
  float e2 = e * e, e4 = e2 * e2, core = e4 * e4 * e4;
  vec3 zen = mix( vec3( 0.013, 0.035, 0.088 ), vec3( 0.022, 0.062, 0.150 ), e2 );
  vec3 low = mix( vec3( 0.050, 0.082, 0.160 ), vec3( 0.110, 0.245, 0.380 ), e2 );
  vec3 c = mix( zen, low, exp( - h * 3.0 ) );
  float w = smoothstep( 0.02, 0.8, k );
  float a = ( h - 0.21 ) * 6.5, b = ( h - 0.085 ) * 12.0, v = ( h - 0.12 ) * 9.0;
  c += vec3( 0.030, 0.130, 0.130 ) * e4 * exp( - a * a );                                 // teal shoulder
  c += w * vec3( 0.46, 0.150, 0.155 ) * e4 * exp( - b * b );                              // rose
  c += w * vec3( 0.62, 0.300, 0.150 ) * e4 * exp( - h * 13.0 );                           // amber along the sea
  c += w * vec3( 1.30, 0.760, 0.330 ) * core * exp( - h * mix( 24.0, 13.0, k ) );         // pale gold over the place itself
  c += vec3( 0.075, 0.030, 0.045 ) * ( 1.0 - e2 ) * exp( - v * v );                       // the west: a rose belt over the Earth's shadow
  c = mix( c, vec3( 0.20, 0.13, 0.16 ) * ( 0.25 + 1.4 * e4 ), 0.42 * exp( - h * 60.0 ) );  // a bank of haze on the horizon itself
  c *= mix( vec3( 1.0 ), vec3( 0.16, 0.24, 0.42 ) + vec3( 0.84, 0.76, 0.58 ) * exp( - h * 7.0 ), uHigh );
  return c * mix( 0.12, 1.12, k );
}
/** What lies in the distance in a direction, for haze: the sky just over the horizon. */
vec3 padAir( vec3 d, float k ) { return padSky( vec3( d.x, 0.022, d.z ), k ); }
`;

/** Directions on the panorama: finest round the east and along the horizon, where the long lenses look. */
export const PANO_GLSL = /* glsl */ `
uniform sampler2D uPano; uniform float uClouds;
const float PA = 0.74, PB = 0.26;
vec2 panoUv( vec3 d ) {
  float s = atan( dot( d.xz, vec2( ${(-EAST.z).toFixed(5)}, ${EAST.x.toFixed(5)} ) ), dot( d.xz, ${E2} ) ) / 3.14159265;
  float q = abs( s ) / PA * 0.5, p = PB / PA / 3.0;
  float w = pow( q + sqrt( q * q + p * p * p ), 0.33333333 );
  float u = sign( s ) * ( w - p / w );
  float e = asin( clamp( d.y, 0.0, 1.0 ) ) / 1.57079633;
  return vec2( 0.5 + 0.5 * u, ( - 0.3 + sqrt( 0.09 + 2.8 * e ) ) / 1.4 );
}
vec4 panoAt( vec3 d ) { vec4 s = texture2D( uPano, panoUv( d ) ); return mix( vec4( 0.0, 0.0, 0.0, 1.0 ), s, uClouds ); }
/** Lays the clouds over a sky. */
vec3 overcast( vec3 c, vec4 s, vec3 d, float k ) {
  float e = 0.5 + 0.5 * dot( d.xz / max( length( d.xz ), 1e-4 ), ${E2} ); e *= e;
  vec3 low = mix( vec3( 0.95, 0.33, 0.22 ), vec3( 1.70, 0.80, 0.36 ), e * e * exp( - d.y * 7.0 ) );
  vec3 high = mix( vec3( 0.48, 0.33, 0.36 ), vec3( 1.50, 0.76, 0.46 ), e * exp( - d.y * 1.5 ) );
  vec3 amb = mix( vec3( 0.050, 0.070, 0.125 ), vec3( 0.120, 0.130, 0.190 ), e );
  return c * s.a + ( s.r * low * smoothstep( 0.05, 0.75, k ) + s.b * high * smoothstep( 0.02, 0.6, k ) + s.g * amb ) * mix( 0.12, 1.12, k );
}
/** The sheet drifts as a flat layer would: hardly at the horizon, more overhead. */
vec3 drift( vec3 d, float t ) { return normalize( vec3( d.xz + vec2( - 0.10, 0.17 ) * sin( t * 0.0065 ) * max( d.y, 0.0 ), d.y ).xzy ); }
`;

export const DOME_VERT = 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); gl_Position = p.xyww; }';
/** `full` adds the first or last stars and the glow of the flame; the reflections do without. */
export const domeFragment = (full: boolean): string => /* glsl */ `
uniform float uK, uTime; uniform vec4 uFire; uniform sampler2D uBreak; varying vec3 vD;
${SKY_GLSL}
${PANO_GLSL}
void main() {
  vec3 d = normalize( vD );
  vec3 c = padSky( d, uK );
  ${full ? `
  float night = 1.0 - smoothstep( 0.0, 0.42, uK );
  if ( night > 0.0 && d.y > 0.02 ) {
    vec3 g = floor( d * 190.0 ), f = fract( d * 190.0 ) - 0.5; vec3 h = fract( sin( vec3( dot( g, vec3( 12.9, 78.2, 37.7 ) ), dot( g, vec3( 39.3, 11.1, 83.1 ) ), dot( g, vec3( 73.1, 52.2, 9.1 ) ) ) ) * 43758.5 );
    c += vec3( 0.55, 0.6, 0.7 ) * step( 0.9965, h.x ) * h.y * ( 1.0 - smoothstep( 0.0, 0.32, length( f - ( h - 0.5 ) * 0.4 ) ) ) * night * smoothstep( 0.02, 0.3, d.y );
  }` : ''}
  vec4 s = vec4( 0.0, 0.0, 0.0, 1.0 );
  if ( d.y > 0.0 ) { s = panoAt( drift( d, uTime ) );${full ? ` // a long lens sees further into them than the panorama does: ragged edges, finer than its dots
    { vec2 q = drift( d, uTime ).xz / ( d.y + 0.08 ); float m = 1.0 - s.a, n = texture2D( uBreak, q * 0.42 ).r * 0.45 + texture2D( uBreak, q.yx * 1.3 + 0.3 ).g * 0.33 + texture2D( uBreak, q * 4.1 + 0.6 ).r * 0.22;
      float g = clamp( 1.0 + ( n - 0.5 ) * 2.6 * ( 1.0 - 0.75 * m ) * smoothstep( 0.04, 0.25, d.y ), 0.0, 1.7 ); s = vec4( s.rgb * g, 1.0 - min( m * g, 1.0 ) ); }` : ''}
    s = mix( vec4( 0.0, 0.0, 0.0, 1.0 ), s, smoothstep( 0.0, 0.006, d.y ) * ( 1.0 - 0.55 * uHigh ) ); c = overcast( c, s, d, uK ); }
  ${full ? `
  // the engine lights the haze and the undersides of the clouds
  vec3 v = normalize( uFire.xyz - cameraPosition );
  c += vec3( 1.0, 0.52, 0.24 ) * uFire.w * ( 1.1e-6 + 2.2e-6 * ( 1.0 - s.a ) ) * exp( - 9.0 * ( 1.0 - max( dot( d, v ), 0.0 ) ) ) * exp( - max( d.y, 0.0 ) * 1.5 );` : `
  // below the horizon: sand, turf and concrete in the light of this sky
  if ( d.y < 0.0 ) c = mix( c * 0.6, vec3( 0.050, 0.056, 0.062 ) * mix( 0.12, 1.12, uK ), smoothstep( 0.0, 0.12, - d.y ) );`}
  gl_FragColor = vec4( max( c, 0.0 ), 1.0 );
}`;

/** The sky as reflections see it. Taken again when the light has moved on; one small cube, one target, kept. */
export class DawnProbe {
  private cube = new WebGLCubeRenderTarget(64, { type: HalfFloatType, generateMipmaps: true });
  private cam = new CubeCamera(0.1, 20, this.cube);
  private scene = new Scene();
  private mat = new ShaderMaterial({ side: BackSide, depthWrite: false, uniforms: OUT, vertexShader: DOME_VERT, fragmentShader: domeFragment(false) });
  private ball = new SphereGeometry(5, 32, 24);
  private pmrem: PMREMGenerator;
  private target: WebGLRenderTarget | null = null;
  private at = -1;
  private seen = -1;
  constructor(private gl: WebGLRenderer) {
    this.pmrem = new PMREMGenerator(gl);
    const m = new Mesh(this.ball, this.mat);
    m.frustumCulled = false;
    this.scene.add(m);
  }
  get texture(): Texture { return this.target!.texture; }
  /** True when a new picture was taken. */
  update(): boolean {
    if (this.target && Math.abs(OUT.uK.value - this.at) < 0.035 && Math.abs(OUT.uClouds.value - this.seen) < 0.3) return false;
    this.at = OUT.uK.value;
    this.seen = OUT.uClouds.value;
    const keep = this.gl.getRenderTarget();
    this.cam.update(this.gl, this.scene);
    this.target = this.pmrem.fromCubemap(this.cube.texture, this.target as WebGLCubeRenderTarget | null) as unknown as WebGLRenderTarget;
    this.gl.setRenderTarget(keep);
    return true;
  }
  dispose(): void { this.target?.dispose(); this.cube.dispose(); this.pmrem.dispose(); this.mat.dispose(); this.ball.dispose(); }
}
