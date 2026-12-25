// What stands between the eye and a room: air with a little dust in it, and a lens.
//   air    the lamp's cone with the real shadows of what stands in it, moonlight falling through the high windows
//   lens   sharp at the subject, soft before and behind it, as a camera with a wide opening sees
// Both take few samples and change them every frame; temporal.ts melts them together. Indoors only.
import { Pass } from 'postprocessing';
import { Matrix4, NoBlending, ShaderMaterial, Vector2, Vector3, Vector4, type PerspectiveCamera, type SpotLight, type Texture, type WebGLRenderTarget, type WebGLRenderer } from 'three';
import { SHADOW_FAR, SHADOW_NEAR } from './shadows';
import { FRAME } from './temporal';

const FRAG = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tNow, tDepth, tShade;
uniform mat4 uInv, uLampM;
uniform vec3 uEye, uAhead, uLamp, uLampDir, uLampCol, uMoon, uMoonCol, uWork;
uniform vec4 uLens; // focus in metres, blur per metre away from it (in picture heights), most blur, how far the blur is on
uniform vec2 uTexel, uNearFar;
uniform float uFrame, uTime, uAir, uCone;
float hash( vec2 p ) { return fract( 52.9829189 * fract( dot( p + 5.588238 * uFrame, vec2( 0.06711056, 0.00583715 ) ) ) ); }
float viewZ( vec2 uv ) { float d = texture2D( tDepth, uv ).r; return uNearFar.x * uNearFar.y / ( uNearFar.y - d * ( uNearFar.y - uNearFar.x ) ); }
// What lies in front of the subject is what the player works with: it goes soft far less than a true lens would have it.
float coc( float z ) { float k = ( 1.0 / uLens.x - 1.0 / z ) * uLens.y; k = k < 0.0 ? k * 0.16 : k; return sign( k ) * clamp( abs( k ) - 0.0011, 0.0, uLens.z ); }
float h3( vec3 p ) { p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
float noise( vec3 x ) { vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( mix( h3( i ), h3( i + vec3( 1, 0, 0 ) ), f.x ), mix( h3( i + vec3( 0, 1, 0 ) ), h3( i + vec3( 1, 1, 0 ) ), f.x ), f.y ),
    mix( mix( h3( i + vec3( 0, 0, 1 ) ), h3( i + vec3( 1, 0, 1 ) ), f.x ), mix( h3( i + vec3( 0, 1, 1 ) ), h3( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
/** Moonlight at a point: back along its way to the south wall, and through a pane or not. Soft with distance. */
float moonAt( vec3 p ) {
  float t = ( 8.0 - p.z ) / - uMoon.z; if ( t < 0.0 ) return 0.0;
  vec3 q = p - uMoon * t; float s = 0.04 + 0.018 * t;
  float y = smoothstep( 7.68 - s, 7.68 + s, q.y ) * smoothstep( 9.12 + s, 9.12 - s, q.y );
  float c = abs( fract( ( q.x + 12.0 ) / 4.8 ) - 0.5 ) * 4.8; // columns stand every 4.8 m
  float x = smoothstep( 2.13 + s, 2.13 - s, c ) * step( abs( q.x ), 12.0 );
  float b = abs( fract( ( q.x + 12.0 ) / 1.42 ) - 0.5 ) * 1.42;
  return x * y * mix( 1.0, smoothstep( 0.71, 0.62, b ), exp( - t * 0.10 ) );
}
void main() {
  float z = viewZ( vUv );
  vec3 c = texture2D( tNow, vUv ).rgb;
  float jit = hash( gl_FragCoord.xy );
  // ---- lens ----
  if ( uLens.w > 0.001 ) {
    float r0 = coc( z ), most = uLens.z;
    vec3 sum = c; float w = 1.0;
    float phi = jit * 6.2831853, own = abs( r0 );
    for ( int i = 0; i < LENS_TAPS; i ++ ) {
      float k = sqrt( ( float( i ) + jit ) / float( LENS_TAPS ) ), a = float( i ) * 2.3999632 + phi;
      // look as far as the most a blurred thing in front could reach over us, but mostly within our own blur
      float reach = max( own, most * 0.55 * step( 1.0, mod( float( i ), 3.0 ) + 0.5 - step( 0.004, own ) ) );
      vec2 o = vec2( cos( a ), sin( a ) ) * k * reach * uLens.w;
      vec2 uv = vUv + o * vec2( uTexel.x / uTexel.y, 1.0 );
      float zs = viewZ( uv ), rs = abs( coc( zs ) );
      // a sample counts if its own disc reaches here; what is sharp behind us never leaks over an edge
      float dist = k * reach, take = smoothstep( dist - 0.0012, dist + 0.0012, zs > z + 0.02 * z ? min( rs, max( own, 0.0008 ) ) : rs );
      vec3 s = texture2D( tNow, uv ).rgb; if ( any( isnan( s ) ) ) s = vec3( 0.0 );
      sum += s * take; w += take;
    }
    c = sum / w;
  }
  // ---- air ----
  if ( uAir > 0.0 ) {
    vec4 q = uInv * vec4( vUv * 2.0 - 1.0, 0.0, 1.0 ); vec3 dir = normalize( q.xyz / q.w - uEye );
    float far = min( z / max( dot( dir, uAhead ), 1e-3 ), 30.0 );
    vec3 add = vec3( 0.0 );
    // the lamp: only the stretch of the ray near it is worth a step
    if ( uLampCol.r > 0.0 ) {
      float mid = clamp( dot( uLamp + uLampDir * 0.35 - uEye, dir ), 0.0, far ), a = max( mid - 1.1, 0.0 ), b = min( mid + 1.1, far ), dt = ( b - a ) / float( AIR_STEPS );
      for ( int i = 0; i < AIR_STEPS; i ++ ) {
        vec3 p = uEye + dir * ( a + ( float( i ) + jit ) * dt ), v = p - uLamp; float d2 = dot( v, v ), d = sqrt( d2 ), cs = dot( v / d, uLampDir );
        float cone = smoothstep( uCone, mix( uCone, 1.0, 0.55 ), cs ); if ( cone <= 0.0 ) continue;
        vec4 m = uLampM * vec4( p, 1.0 ); vec3 s = m.xyz / m.w; float lit = 1.0;
        if ( m.w > 0.0 && all( greaterThan( s.xy, vec2( 0.0 ) ) ) && all( lessThan( s.xy, vec2( 1.0 ) ) ) ) {
          float e = ${(SHADOW_NEAR * SHADOW_FAR).toFixed(4)} / ( ${SHADOW_FAR.toFixed(4)} - texture2D( tShade, s.xy ).r * ${(SHADOW_FAR - SHADOW_NEAR).toFixed(4)} );
          lit = step( m.w, e + 0.01 );
        }
        add += uLampCol * cone * lit * dt / ( d2 + 0.012 ) * ( 0.6 + 0.8 * noise( p * 5.0 + vec3( 0.0, - uTime * 0.05, uTime * 0.03 ) ) );
      }
    }
    if ( uMoonCol.b > 0.0 || uWork.r > 0.0 ) {
      float dt = far / float( AIR_STEPS );
      for ( int i = 0; i < AIR_STEPS; i ++ ) {
        vec3 p = uEye + dir * ( ( float( i ) + jit ) * dt );
        if ( abs( p.x ) > 11.95 || abs( p.z ) > 7.95 || p.y > 9.9 ) continue;
        float n = 0.45 + 1.1 * noise( p * vec3( 0.7, 1.1, 0.7 ) + vec3( uTime * 0.045, 0.0, uTime * 0.02 ) );
        add += uMoonCol * moonAt( p ) * n * dt;
        // the pendants: three pools of light under the roof, hazier near the lamp
        for ( int k = 0; k < 3; k ++ ) {
          vec3 l = k == 0 ? vec3( -4.8, 8.395, 3.6 ) : k == 1 ? vec3( 0.0, 8.395, -3.6 ) : vec3( 9.6, 8.395, 3.6 ), v = p - l; float d2 = dot( v, v );
          float cs = - v.y / sqrt( d2 );
          add += uWork * smoothstep( 0.42, 0.9, cs ) * n * dt / ( 1.0 + d2 );
        }
      }
    }
    c += add * uAir;
  }
  gl_FragColor = vec4( c, 1.0 );
}`;

export class LensPass extends Pass {
  /** Sharp at this many metres; `open` 0 is a pinhole. */
  focus = 1.6;
  open = 1;
  /** How much the air shows. */
  air = 1;
  moon = 0;
  work = 0;
  /** Dust in the lamp's cone. */
  beam = 0.0022;
  private mat: ShaderMaterial;
  private depth: Texture | null = null;

  constructor(private cam: PerspectiveCamera, private lamp: () => SpotLight | null, fine: boolean) {
    super('LensPass');
    this.needsDepthTexture = true;
    this.mat = new ShaderMaterial({
      depthTest: false, depthWrite: false, blending: NoBlending, toneMapped: false, defines: { LENS_TAPS: fine ? 20 : 10, AIR_STEPS: fine ? 12 : 6 },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 1.0, 1.0 ); }', fragmentShader: FRAG,
      uniforms: {
        ...FRAME, tNow: { value: null }, tDepth: { value: null }, tShade: { value: null }, uInv: { value: new Matrix4() }, uLampM: { value: new Matrix4() }, uEye: { value: new Vector3() }, uAhead: { value: new Vector3() },
        uLamp: { value: new Vector3() }, uLampDir: { value: new Vector3() }, uLampCol: { value: new Vector3() }, uMoon: { value: new Vector3(0.7447, -0.3351, -0.5772).normalize() }, uMoonCol: { value: new Vector3() }, uWork: { value: new Vector3() },
        uLens: { value: new Vector4() }, uTexel: { value: new Vector2() }, uNearFar: { value: new Vector2() }, uTime: { value: 0 }, uAir: { value: 0 }, uCone: { value: 0.6 },
      },
    });
    this.fullscreenMaterial = this.mat;
  }
  override setDepthTexture(t: Texture | null): void { this.depth = t; }
  override setSize(w: number, h: number): void { (this.mat.uniforms.uTexel!.value as Vector2).set(1 / w, 1 / h); }
  override render(renderer: WebGLRenderer, input: WebGLRenderTarget, output: WebGLRenderTarget | null, dt = 0): void {
    const u = this.mat.uniforms;
    const c = this.cam;
    const l = this.lamp();
    u.tNow!.value = input.texture;
    u.tDepth!.value = this.depth;
    (u.uInv!.value as Matrix4).multiplyMatrices(c.matrixWorld, c.projectionMatrixInverse);
    (u.uEye!.value as Vector3).setFromMatrixPosition(c.matrixWorld);
    c.getWorldDirection(u.uAhead!.value as Vector3);
    (u.uNearFar!.value as Vector2).set(c.near, c.far);
    u.uTime!.value = (u.uTime!.value as number) + dt;
    u.uAir!.value = this.air;
    const lit = l && l.shadow.map && l.intensity > 0.002;
    if (lit) {
      u.tShade!.value = l.shadow.map!.depthTexture ?? l.shadow.map!.texture;
      (u.uLampM!.value as Matrix4).copy(l.shadow.matrix);
      (u.uLamp!.value as Vector3).copy(l.position);
      (u.uLampDir!.value as Vector3).copy(l.target.position).sub(l.position).normalize();
      (u.uLampCol!.value as Vector3).set(l.color.r, l.color.g, l.color.b).multiplyScalar(l.intensity * this.beam);
      u.uCone!.value = Math.cos(l.angle);
    } else (u.uLampCol!.value as Vector3).set(0, 0, 0);
    (u.uMoonCol!.value as Vector3).set(0.42, 0.62, 1).multiplyScalar(this.moon);
    (u.uWork!.value as Vector3).set(1, 0.87, 0.71).multiplyScalar(this.work);
    // A 50 mm lens at f/2 on a small sensor, a little exaggerated, as product photographs are.
    const f = 1 / (2 * Math.tan((c.fov * Math.PI) / 360));
    (u.uLens!.value as Vector4).set(Math.max(this.focus, 0.2), 0.0125 * f * this.open, 0.011, this.open > 0.01 ? 1 : 0);
    renderer.setRenderTarget(this.renderToScreen ? null : output);
    renderer.render(this.scene, this.camera);
  }
  override dispose(): void { super.dispose(); this.mat.dispose(); }
}
