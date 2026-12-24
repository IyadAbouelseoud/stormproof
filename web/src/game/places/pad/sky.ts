// The dawn over the pad as one function, used by the dome, by the haze on everything outside, by the sea and by
// the reflections, so that they always agree. Brightness is scene light, matched to the reference picture.
// k = 0 deep night blue .. 1 the minute before the Sun. The glow is pale: Sol's orange never appears before the flight.
import { BackSide, CubeCamera, HalfFloatType, Mesh, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, Vector3, Vector4, WebGLCubeRenderTarget, type Texture, type WebGLRenderTarget, type WebGLRenderer } from 'three';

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
};
/** The eye makes the lamps brighter against a dawn sky than they measure; baked and live light take the same step. */
export const FLOOD_GAIN = 2.4;
export const EAST = new Vector3(1, 0, 0.09).normalize();

export const SKY_GLSL = /* glsl */ `
vec3 padSky( vec3 d, float k ) {
  float h = max( d.y, 0.0 );
  vec2 q = d.xz / max( length( d.xz ), 1e-4 );
  float e = 0.5 + 0.5 * dot( q, vec2( 0.99597, 0.08964 ) );
  float e2 = e * e, e5 = e2 * e2 * e;
  vec3 zen = mix( vec3( 0.016, 0.037, 0.085 ), vec3( 0.036, 0.080, 0.172 ), e2 );
  vec3 low = mix( vec3( 0.050, 0.100, 0.178 ), vec3( 0.20, 0.32, 0.47 ), e2 );
  vec3 c = mix( low, zen, 1.0 - exp( - h * 3.1 ) );
  // the glow that climbs out of the sea: pale gold over rose, narrower the earlier it is
  float up = mix( 11.0, 5.4, k );
  c += vec3( 0.80, 0.74, 0.62 ) * exp( - h * up ) * e5 * smoothstep( 0.05, 1.0, k );
  c += vec3( 0.46, 0.23, 0.16 ) * exp( - pow( ( h - 0.045 ) * 17.0, 2.0 ) ) * e2 * smoothstep( 0.15, 1.0, k );
  // a bank of haze lies on the horizon itself
  c = mix( c, mix( vec3( 0.075, 0.115, 0.175 ), vec3( 0.36, 0.36, 0.40 ), e5 ), 0.55 * exp( - h * 46.0 ) );
  return c * mix( 0.12, 1.12, k );
}
/** What lies in the distance in a direction, for haze: the sky just over the horizon. */
vec3 padAir( vec3 d, float k ) { return padSky( vec3( d.x, 0.012, d.z ), k ); }
`;

export const DOME_VERT = 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); gl_Position = p.xyww; }';
/** `clouds` adds thin cirrus and the first or last stars; the reflections do without. */
export const domeFragment = (clouds: boolean): string => /* glsl */ `
uniform float uK, uTime; uniform vec4 uFire; uniform sampler2D uBreak; varying vec3 vD;
${SKY_GLSL}
void main() {
  vec3 d = normalize( vD );
  vec3 c = padSky( d, uK );
  ${clouds ? `
  if ( d.y > 0.004 ) {
    // long thin streaks, seen edge on low down
    vec2 p = d.xz / ( d.y + 0.11 );
    vec2 w = vec2( p.x * 0.10 + p.y * 0.035, p.y * 0.34 - p.x * 0.10 ) + uTime * 0.00035;
    float a = texture2D( uBreak, w * 0.23 ).r, b = texture2D( uBreak, w * vec2( 0.55, 1.6 ) + a * 0.12 ).g, big = texture2D( uBreak, w * 0.071 + 0.37 ).r;
    float s = smoothstep( 0.52, 0.86, a * 0.62 + b * 0.38 + ( big - 0.5 ) * 0.7 ) * smoothstep( 0.004, 0.06, d.y ) * smoothstep( 0.75, 0.18, d.y );
    float e = 0.5 + 0.5 * dot( normalize( d.xz ), vec2( 0.996, 0.09 ) );
    vec3 lit = mix( vec3( 0.06, 0.085, 0.13 ), vec3( 0.78, 0.50, 0.40 ), pow( e, 4.0 ) * exp( - d.y * 4.0 ) ) * mix( 0.12, 1.1, uK );
    c = mix( c, lit, s * 0.42 );
    float night = 1.0 - smoothstep( 0.0, 0.42, uK );
    if ( night > 0.0 ) {
      vec3 g = floor( d * 190.0 ), f = fract( d * 190.0 ) - 0.5; vec3 h = fract( sin( vec3( dot( g, vec3( 12.9, 78.2, 37.7 ) ), dot( g, vec3( 39.3, 11.1, 83.1 ) ), dot( g, vec3( 73.1, 52.2, 9.1 ) ) ) ) * 43758.5 );
      c += vec3( 0.55, 0.6, 0.7 ) * step( 0.9965, h.x ) * h.y * smoothstep( 0.32, 0.0, length( f - ( h - 0.5 ) * 0.4 ) ) * night * smoothstep( 0.02, 0.3, d.y );
    }
  }` : `
  // below the horizon: sand, turf and concrete in the light of this sky
  if ( d.y < 0.0 ) c = mix( c * 0.6, vec3( 0.050, 0.056, 0.058 ) * mix( 0.12, 1.12, uK ), smoothstep( 0.0, 0.12, - d.y ) );`}
  // the engine lights the haze over the pad
  vec3 v = normalize( uFire.xyz - cameraPosition );
  ${clouds ? 'c += vec3( 1.0, 0.52, 0.24 ) * uFire.w * 1.6e-6 * exp( - 9.0 * ( 1.0 - max( dot( d, v ), 0.0 ) ) ) * exp( - max( d.y, 0.0 ) * 1.5 );' : ''}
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
  constructor(private gl: WebGLRenderer) {
    this.pmrem = new PMREMGenerator(gl);
    const m = new Mesh(this.ball, this.mat);
    m.frustumCulled = false;
    this.scene.add(m);
  }
  get texture(): Texture { return this.target!.texture; }
  /** True when a new picture was taken. */
  update(): boolean {
    if (this.target && Math.abs(OUT.uK.value - this.at) < 0.035) return false;
    this.at = OUT.uK.value;
    const keep = this.gl.getRenderTarget();
    this.cam.update(this.gl, this.scene);
    this.target = this.pmrem.fromCubemap(this.cube.texture, this.target as WebGLCubeRenderTarget | null) as unknown as WebGLRenderTarget;
    this.gl.setRenderTarget(keep);
    return true;
  }
  dispose(): void { this.target?.dispose(); this.cube.dispose(); this.pmrem.dispose(); this.mat.dispose(); this.ball.dispose(); }
}
