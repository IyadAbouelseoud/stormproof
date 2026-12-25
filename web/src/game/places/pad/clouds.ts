// The clouds of the dawn, marched once into a panorama of the upper half of the sky and then only looked up (sky.ts): a broken
// deck of stratocumulus that thickens towards the sea's horizon, a field of small ripples, and long high cirrus that catches
// the light first. The Sun is under the horizon, so light comes from the east and a little from below.
// Made a strip at a time, a few milliseconds a frame, while the player is still indoors.
import { ClampToEdgeWrapping, HalfFloatType, LinearFilter, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, WebGLRenderTarget, type Data3DTexture, type WebGLRenderer } from 'three';
import { billow } from '../../scenes/launch/volume';
import type { Quality } from '../../state/settingsStore';
import { EAST, OUT } from './sky';

const FRAG = /* glsl */ `
precision highp float; precision highp sampler3D;
uniform sampler3D uNoise; uniform float uSteps; varying vec2 vUv;
const vec3 E = vec3( ${EAST.x.toFixed(5)}, 0.0, ${EAST.z.toFixed(5)} ), S = vec3( ${(-EAST.z).toFixed(5)}, 0.0, ${EAST.x.toFixed(5)} );
const float R = 6371.0;
float sat( float x ) { return clamp( x, 0.0, 1.0 ); }
float hash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
float vn( vec2 p ) { vec2 i = floor( p ), f = p - i; f = f * f * f * ( f * ( f * 6.0 - 15.0 ) + 10.0 ); return mix( mix( hash( i ), hash( i + vec2( 1, 0 ) ), f.x ), mix( hash( i + vec2( 0, 1 ) ), hash( i + vec2( 1, 1 ) ), f.x ), f.y ); }
float fbm( vec2 p, int n ) { float s = 0.0, a = 0.5, t = 0.0; for ( int i = 0; i < 8; i ++ ) { if ( i >= n ) break; s += a * vn( p ); t += a; a *= 0.52; p = mat2( 1.62, 1.18, - 1.18, 1.62 ) * p + 7.3; } return s / t; }
vec2 tex( vec3 q ) { return textureLod( uNoise, q, 0.0 ).rg; }
float shell( float y, float h ) { return - R * y + sqrt( R * R * y * y + 2.0 * R * h + h * h ); } // km to a height, over a round Earth

// ---- the deck: kilometres, y = height. 'near' = how much fine structure a step can still see
const float L0 = 0.95, L1 = 1.95;
float cover( vec2 p ) { float r = length( p ); float n = fbm( p / 7.5 + 3.1, 4 ); return n - mix( 0.62, 0.505, smoothstep( 7.0, 34.0, r ) ); }
float deck( vec3 p, float fine ) {
  float h = ( p.y - L0 ) / ( L1 - L0 ); if ( h < 0.0 || h > 1.0 ) return 0.0;
  float c = cover( p.xz ); if ( c < - 0.14 ) return 0.0;
  float top = 0.30 + 2.6 * max( c, 0.0 ); // a thick cloud stands taller
  float body = smoothstep( 0.0, 0.10, h ) * ( 1.0 - smoothstep( top * 0.55, top, h ) );
  vec2 a = tex( vec3( p.x, p.y * 1.3, p.z ) / 2.9 );
  float d = c * 4.6 + ( a.r - 0.52 ) * 1.5;
  if ( fine > 0.02 ) { vec2 b = tex( vec3( p.x, p.y * 1.2, p.z ) / 0.83 + 0.37 ); d -= fine * 0.62 * ( 1.0 - b.r ); d -= fine * 0.20 * ( 1.0 - tex( p / 0.27 ).g ); }
  return sat( d * 1.35 ) * body;
}
float phase( float c, float g ) { float k = 1.0 + g * g - 2.0 * g * c; return ( 1.0 - g * g ) / ( k * sqrt( k ) ); }

void main() {
  float u = vUv.x * 2.0 - 1.0, az = ( 0.74 * u * u * u + 0.26 * u ) * 3.14159265, el = ( 0.3 * vUv.y + 0.7 * vUv.y * vUv.y ) * 1.57079633;
  vec3 d = ( E * cos( az ) + S * sin( az ) ) * cos( el ) + vec3( 0.0, sin( el ), 0.0 );
  float toSun = dot( d, E );
  vec3 L = normalize( E + vec3( 0.0, - 0.035, 0.0 ) );
  vec4 o = vec4( 0.0, 0.0, 0.0, 1.0 );

  // ---- the deck, near to far
  float t0 = shell( d.y, L0 ), t1 = min( shell( d.y, L1 ), t0 + 30.0 ), dt = ( t1 - t0 ) / uSteps, t = t0 + dt * hash( gl_FragCoord.xy );
  float glow = 0.42 * phase( toSun, 0.72 ) + 0.55 * phase( toSun, 0.1 );
  for ( int i = 0; i < 200; i ++ ) {
    if ( float( i ) >= uSteps || o.a < 0.01 ) break;
    vec3 p = d * t; p.y += ( t * t * ( 1.0 - d.y * d.y ) ) / ( 2.0 * R );
    float fine = 1.0 / ( 1.0 + pow( t / 28.0, 2.0 ) );
    float s = deck( p, fine );
    if ( s > 0.004 ) {
      float sh = 0.0, l = 0.07; for ( int j = 0; j < 5; j ++ ) { sh += deck( p + L * l, fine * 0.6 ) * l; l *= 1.75; }
      float h = ( p.y - L0 ) / ( L1 - L0 );
      float reach = mix( 0.16, 1.0, smoothstep( 6.0, 75.0, dot( p, E ) ) ); // the light has got to the far ones first
      float lit = ( 0.85 * exp( - sh * 7.0 ) + 0.15 * exp( - sh * 1.2 ) ) * glow * reach;
      float amb = 0.42 + 0.95 * smoothstep( 0.0, 0.55, h ) * ( 1.0 - 0.45 * s );
      float a = 1.0 - exp( - s * dt * 11.0 ), air = exp( - t / 95.0 );
      o.r += o.a * a * lit * air; o.g += o.a * a * amb * air; o.a *= 1.0 - a * mix( 0.35, 1.0, air );
    }
    t += dt;
  }

  // ---- ripples at five kilometres: rows of small cells in one part of the sky
  if ( el > 0.05 ) {
    vec3 p = d * shell( d.y, 5.2 ); vec2 q = mat2( 0.88, 0.47, - 0.47, 0.88 ) * p.xz;
    float patch_ = smoothstep( 0.54, 0.74, fbm( q / 15.0 + 11.7, 5 ) );
    if ( patch_ > 0.0 ) {
      vec2 w = q + 0.7 * vec2( fbm( q / 2.3, 3 ), fbm( q / 2.3 + 9.0, 3 ) );
      vec3 c = vec3( w.x * 1.0, w.y * 0.62, 0.0 ) / 3.4;
      vec2 off = mat2( 0.88, 0.47, - 0.47, 0.88 ) * E.xz * vec2( 1.0, 0.62 ) * 0.10 / 3.4;
      float a0 = tex( c ).r * 0.7 + tex( c * 2.6 + 0.3 ).g * 0.3, a1 = tex( c + vec3( off, 0.0 ) ).r * 0.7 + tex( ( c + vec3( off, 0.0 ) ) * 2.6 + 0.3 ).g * 0.3;
      float s = smoothstep( 0.62 - 0.32 * patch_, 0.98 - 0.22 * patch_, a0 ) * patch_ * smoothstep( 0.05, 0.16, el );
      float lit = sat( 0.55 + 3.2 * ( a0 - a1 ) ) * ( 0.75 + 0.35 * phase( toSun, 0.5 ) );
      float a = s * 0.62; o.b += o.a * a * lit * 0.85; o.g += o.a * a * 0.75; o.a *= 1.0 - a;
    }
  }
  // ---- cirrus at nine: hair drawn out by the wind, hooked where it falls into slower air
  {
    vec3 p = d * shell( d.y, 9.0 ); vec2 q = mat2( 0.62, - 0.785, 0.785, 0.62 ) * p.xz;
    // Drawn out, but never far: the wind turns within a few kilometres, so a thread curls, breaks up and starts again.
    vec2 w = vec2( fbm( q / 34.0, 3 ), fbm( q / 34.0 + 5.2, 3 ) ) - 0.5, z = vec2( fbm( q / 6.5, 4 ), fbm( q / 6.5 + 2.2, 4 ) ) - 0.5, y = vec2( fbm( q / 1.9 + 4.0, 3 ), fbm( q / 1.9 + 8.1, 3 ) ) - 0.5;
    vec2 a = q + w * 26.0 + z * vec2( 5.5, 5.0 ) + y * vec2( 1.1, 0.9 );
    float hair = fbm( vec2( a.x / 5.2, a.y / 1.7 ), 7 ), thread = fbm( vec2( a.x / 1.9 + 3.0, a.y / 0.55 ), 6 );
    float where = smoothstep( 0.55, 0.76, fbm( q / 21.0 + 1.7, 5 ) + 0.10 * ( fbm( q / 3.4 + 6.0, 4 ) - 0.5 ) ) * ( 1.0 - 0.45 * smoothstep( 0.5, 1.0, d.y ) );
    float s = pow( smoothstep( 0.42, 0.90, hair * 0.62 + thread * 0.38 + 0.10 * where ), 1.4 ) * 1.6 * where * smoothstep( 0.012, 0.09, el );
    s += 0.07 * where * fbm( q / 6.0, 5 ) * smoothstep( 0.02, 0.2, el ); // the veil they hang in
    float al = sat( s * 1.05 ) * 0.72, lit = 0.62 + 0.50 * phase( toSun, 0.45 );
    o.b += o.a * al * lit; o.g += o.a * al * 0.35; o.a *= 1.0 - al * 0.8;
  }
  gl_FragColor = o;
}`;

const SIZE: Record<Quality, { w: number; h: number; steps: number }> = { high: { w: 4096, h: 1024, steps: 150 }, medium: { w: 2048, h: 512, steps: 56 }, low: { w: 1024, h: 256, steps: 32 } };

export class CloudBake {
  private readonly target: WebGLRenderTarget;
  private readonly mat = new ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }', fragmentShader: FRAG, depthTest: false, depthWrite: false, uniforms: { uNoise: { value: null as Data3DTexture | null }, uSteps: { value: 64 } } });
  private readonly scene = new Scene();
  private readonly eye = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly geo = new PlaneGeometry(2, 2);
  private readonly w: number;
  private readonly h: number;
  private at = 0;
  private ready = false;
  private gone = false;
  /** `now`: they are there at once, for the calm version. */
  constructor(quality: Quality) {
    const s = SIZE[quality];
    this.w = s.w; this.h = s.h;
    this.mat.uniforms.uSteps!.value = s.steps;
    this.target = new WebGLRenderTarget(s.w, s.h, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, wrapS: ClampToEdgeWrapping, wrapT: ClampToEdgeWrapping, depthBuffer: false, generateMipmaps: false });
    const m = new Mesh(this.geo, this.mat);
    m.frustumCulled = false;
    this.scene.add(m);
    void billow().then((t) => { if (!this.gone) { this.mat.uniforms.uNoise!.value = t; this.ready = true; } }, () => undefined);
  }
  /** One frame's share. Tiles, so that no single one is long. */
  step(gl: WebGLRenderer, dt: number): void {
    const across = 8, down = this.h / 64, all = across * down;
    if (this.at >= all) { OUT.uClouds.value = Math.min(1, OUT.uClouds.value + dt / 1.2); return; }
    if (!this.ready) return;
    const x = this.at % across, y = Math.floor(this.at / across), tw = this.w / across;
    const keep = gl.getRenderTarget(), auto = gl.autoClear;
    this.target.scissorTest = true;
    this.target.scissor.set(x * tw, y * 64, tw, 64);
    gl.autoClear = false;
    gl.setRenderTarget(this.target);
    gl.render(this.scene, this.eye);
    gl.setRenderTarget(keep);
    gl.autoClear = auto;
    if (++this.at >= all) OUT.uPano.value = this.target.texture;
  }
  dispose(): void { this.gone = true; if (OUT.uPano.value === this.target.texture) OUT.uClouds.value = 0; this.target.dispose(); this.mat.dispose(); this.geo.dispose(); }
}
