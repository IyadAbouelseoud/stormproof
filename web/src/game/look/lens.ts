// What stands between the eye and a room: air with a little dust in it, and a lens.
//   air    the lamp's cone with the real shadows of what stands in it, moonlight falling through the high windows
//   lens   sharp at the subject, soft before and behind it, as a camera with a wide opening sees
// Both are worked out at half size with few samples that change every frame; temporal.ts melts them together. Indoors only.
import { Pass } from 'postprocessing';
import { HalfFloatType, LinearFilter, Matrix4, NearestFilter, NoBlending, ShaderMaterial, Vector2, Vector3, Vector4, WebGLRenderTarget, type PerspectiveCamera, type SpotLight, type Texture, type WebGLRenderer } from 'three';
import { SHADOW_FAR, SHADOW_NEAR } from './shadows';
import { FAN } from './state';
import { FRAME } from './temporal';

const HEAD = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tNow, tDepth, tShade, tSmall, tSoft, tAirNow;
uniform mat4 uInv, uLampM;
uniform vec3 uEye, uAhead, uLamp, uLampDir, uLampCol, uMoon, uMoonCol, uWork;
uniform vec4 uLens; // focus in metres, blur per metre away from it (in picture heights), most blur, how far the blur is on
uniform vec2 uTexel, uNearFar;
uniform float uFrame, uTime, uAir, uCone, uFanCol;
uniform vec2 uFan;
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
}`;
const AIR = HEAD + /* glsl */ `
/** Yard light through the turning fan. */
float fanAt( vec3 p ) {
  vec3 f = vec3( ${FAN.at.map((x) => x.toFixed(3)).join(', ')} ), d = vec3( ${FAN.dir.map((x) => x.toFixed(3)).join(', ')} );
  float t = ( p.z - f.z ) / d.z; if ( t < 0.0 ) return 0.0;
  vec2 q = ( p - d * t - f ).xy; float r = length( q ) / uFan.x, s = 0.03 + 0.02 * t; if ( r > 1.4 ) return 0.0;
  float b = abs( fract( ( atan( q.y, q.x ) - uFan.y ) * 0.7957747 ) - 0.5 );
  return smoothstep( 1.0 + s, 1.0 - s, r ) * smoothstep( 0.1, 0.24, r ) * mix( 0.12, 1.0, smoothstep( 0.20 - s, 0.20 + s, b ) ) * exp( - t * 0.16 );
}
void main() {
  float z = viewZ( vUv ), jit = hash( gl_FragCoord.xy );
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
    // The stretch of the ray inside the hall; everything below is looked for only there.
    vec3 inv = 1.0 / ( abs( dir ) + 1e-5 ) * sign( dir + 1e-7 ), w0 = ( vec3( -11.95, 0.0, -7.95 ) - uEye ) * inv, w1 = ( vec3( 11.95, 9.9, 7.95 ) - uEye ) * inv, wa = min( w0, w1 ), wb = max( w0, w1 );
    float in0 = max( max( max( wa.x, wa.y ), wa.z ), 0.0 ), in1 = min( min( min( wb.x, wb.y ), wb.z ), far );
    vec3 drift = vec3( uTime * 0.045, 0.0, uTime * 0.02 );
    if ( uMoonCol.b > 0.0 && in1 > in0 ) {
      // Moonlight is a leaning slab: its height, traced back to the windows, changes evenly along the ray.
      float k = - uMoon.y / uMoon.z, h0 = uEye.y + k * ( uEye.z - 8.0 ), h = dir.y + k * dir.z; h = abs( h ) < 1e-4 ? 1e-4 : h;
      float t0 = ( 7.4 - h0 ) / h, t1 = ( 9.4 - h0 ) / h, a = max( min( t0, t1 ), in0 ), b = min( max( t0, t1 ), in1 );
      if ( b > a ) { float dt = ( b - a ) / float( AIR_STEPS );
        for ( int i = 0; i < AIR_STEPS; i ++ ) { vec3 p = uEye + dir * ( a + ( float( i ) + jit ) * dt ); add += uMoonCol * moonAt( p ) * dt * ( 0.45 + 1.1 * noise( p * vec3( 0.7, 1.1, 0.7 ) + drift ) ); } }
      // The light through the fan is a leaning cylinder.
      vec3 f = vec3( ${FAN.at.map((x) => x.toFixed(3)).join(', ')} ), d = vec3( ${FAN.dir.map((x) => x.toFixed(3)).join(', ')} ); vec2 o = uEye.xy - f.xy - d.xy / d.z * ( uEye.z - f.z ), v = dir.xy - d.xy / d.z * dir.z;
      float A = dot( v, v ) + 1e-6, B = dot( o, v ), R = uFan.x * 1.25, D = B * B - A * ( dot( o, o ) - R * R );
      if ( D > 0.0 ) { D = sqrt( D ); a = max( ( - B - D ) / A, in0 ); b = min( ( - B + D ) / A, in1 );
        if ( b > a ) { float dt = ( b - a ) / float( AIR_STEPS );
          for ( int i = 0; i < AIR_STEPS; i ++ ) { vec3 p = uEye + dir * ( a + ( float( i ) + jit ) * dt ); add += vec3( 0.55, 0.74, 1.0 ) * uFanCol * fanAt( p ) * dt * ( 0.45 + 1.1 * noise( p * vec3( 1.1, 1.5, 1.1 ) + drift ) ); } } }
    }
    // the pendants: three pools of light under the roof, hazier near the lamp
    if ( uWork.r > 0.0 && in1 > in0 ) {
      float dt = ( in1 - in0 ) / 5.0;
      for ( int i = 0; i < 5; i ++ ) {
        vec3 p = uEye + dir * ( in0 + ( float( i ) + jit ) * dt ); float n = 0.45 + 1.1 * noise( p * vec3( 0.7, 1.1, 0.7 ) + drift );
        for ( int k = 0; k < 3; k ++ ) {
          vec3 l = k == 0 ? vec3( -4.8, 8.395, 3.6 ) : k == 1 ? vec3( 0.0, 8.395, -3.6 ) : vec3( 9.6, 8.395, 3.6 ), v = p - l; float d2 = dot( v, v );
          add += uWork * smoothstep( 0.42, 0.9, - v.y / sqrt( d2 ) ) * n * dt / ( 1.0 + d2 );
        }
      }
    }
  gl_FragColor = vec4( add * uAir, z );
}`;
// Half size: colour, and how large its disc of blur is. The smallest of four, so thin sharp things stay out of the soft picture.
const SMALL = HEAD + /* glsl */ `
void main() {
  vec3 sum = vec3( 0.0 ); float w = 0.0, r = 1.0;
  for ( int i = 0; i < 4; i ++ ) {
    vec2 uv = vUv + ( vec2( float( i & 1 ), float( i >> 1 ) ) - 0.5 ) * uTexel; float k = abs( coc( viewZ( uv ) ) );
    vec3 s = texture2D( tNow, uv ).rgb; if ( any( isnan( s ) ) ) s = vec3( 0.0 );
    float e = ( 0.0001 + k ) / ( 1.0 + max( s.r, max( s.g, s.b ) ) ); sum += s * e; w += e; r = min( r, k );
  }
  gl_FragColor = vec4( sum / w, r );
}`;
const SOFT = HEAD + /* glsl */ `
void main() {
  vec4 me = texture2D( tSmall, vUv ); float own = abs( coc( viewZ( vUv ) ) );
  if ( own < 0.0002 ) { gl_FragColor = me; return; }
  float jit = hash( gl_FragCoord.xy ), phi = jit * 6.2831853, w = 0.05; vec3 sum = me.rgb * w;
  for ( int i = 0; i < LENS_TAPS; i ++ ) {
    float k = sqrt( ( float( i ) + jit ) / float( LENS_TAPS ) ) * own, a = float( i ) * 2.3999632 + phi;
    vec4 s = texture2D( tSmall, vUv + vec2( cos( a ) * uTexel.x / uTexel.y, sin( a ) ) * k );
    // a sample counts if its own disc reaches here: what is sharp never leaks into what is soft
    float take = smoothstep( k * 0.5 - 0.0008, k * 0.5 + 0.0008, s.a ); sum += s.rgb * take; w += take;
  }
  gl_FragColor = vec4( sum / w, own );
}`;
const JOIN = HEAD + /* glsl */ `
void main() {
  float z = viewZ( vUv ); vec3 c = texture2D( tNow, vUv ).rgb;
  if ( uLens.w > 0.001 ) c = mix( c, texture2D( tSoft, vUv ).rgb, smoothstep( 0.0004, 0.0016, abs( coc( z ) ) ) * uLens.w );
  if ( uAir > 0.0 ) { // the air was worked out at half size: take it from neighbours that lie as far away as this point
    vec2 t = uTexel * 2.0, f = fract( vUv / t - 0.5 ), o = ( floor( vUv / t - 0.5 ) + 0.5 ) * t; vec3 sum = vec3( 0.0 ); float w = 1e-5;
    for ( int i = 0; i < 4; i ++ ) {
      vec2 k = vec2( float( i & 1 ), float( i >> 1 ) ); vec4 a = texture2D( tAirNow, o + k * t );
      float e = mix( 1.0 - f.x, f.x, k.x ) * mix( 1.0 - f.y, f.y, k.y ) / ( 0.02 + abs( a.a - z ) / z ); sum += a.rgb * e; w += e;
    }
    c += sum / w;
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
  /** What the night outside is doing (look.night). */
  night = 1;
  /** Dust in the lamp's cone. */
  beam = 0.0022;
  private uniforms: Record<string, { value: unknown }>;
  private step: Record<'air' | 'small' | 'soft' | 'join', ShaderMaterial>;
  private rt = (['air', 'small', 'soft'] as const).map((n) => { const t = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: false, minFilter: n === 'air' ? NearestFilter : LinearFilter, magFilter: n === 'air' ? NearestFilter : LinearFilter }); t.texture.name = `lens.${n}`; return t; });
  private depth: Texture | null = null;

  constructor(private cam: PerspectiveCamera, private lamp: () => SpotLight | null, fine: boolean) {
    super('LensPass');
    this.needsDepthTexture = true;
    this.uniforms = {
        ...FRAME, tNow: { value: null }, tDepth: { value: null }, tShade: { value: null }, tAirNow: { value: this.rt[0]!.texture }, tSmall: { value: this.rt[1]!.texture }, tSoft: { value: this.rt[2]!.texture }, uInv: { value: new Matrix4() }, uLampM: { value: new Matrix4() }, uEye: { value: new Vector3() }, uAhead: { value: new Vector3() },
        uLamp: { value: new Vector3() }, uLampDir: { value: new Vector3() }, uLampCol: { value: new Vector3() }, uMoon: { value: new Vector3(0.7447, -0.3351, -0.5772).normalize() }, uMoonCol: { value: new Vector3() }, uWork: { value: new Vector3() },
        uLens: { value: new Vector4() }, uTexel: { value: new Vector2() }, uNearFar: { value: new Vector2() }, uTime: { value: 0 }, uAir: { value: 0 }, uCone: { value: 0.6 }, uFan: FAN.turn, uFanCol: { value: 0 },
    };
    const make = (fragmentShader: string): ShaderMaterial => new ShaderMaterial({
      depthTest: false, depthWrite: false, blending: NoBlending, toneMapped: false, defines: { LENS_TAPS: fine ? 20 : 12, AIR_STEPS: fine ? 10 : 6 }, uniforms: this.uniforms,
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 1.0, 1.0 ); }', fragmentShader,
    });
    this.step = { air: make(AIR), small: make(SMALL), soft: make(SOFT), join: make(JOIN) };
    this.fullscreenMaterial = this.step.join;
  }
  override setDepthTexture(t: Texture | null): void { this.depth = t; }
  override setSize(w: number, h: number): void { (this.uniforms.uTexel!.value as Vector2).set(1 / w, 1 / h); for (const t of this.rt) t.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); }
  override render(renderer: WebGLRenderer, input: WebGLRenderTarget, output: WebGLRenderTarget | null, dt = 0): void {
    const u = this.uniforms;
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
    (u.uMoonCol!.value as Vector3).set(0.42, 0.62, 1).multiplyScalar(this.moon * this.night);
    u.uFanCol!.value = this.moon * this.night * 1.9;
    (u.uWork!.value as Vector3).set(1, 0.87, 0.71).multiplyScalar(this.work);
    // A 50 mm lens at f/2 on a small sensor, a little exaggerated, as product photographs are.
    const f = 1 / (2 * Math.tan((c.fov * Math.PI) / 360));
    (u.uLens!.value as Vector4).set(Math.max(this.focus, 0.2), 0.0125 * f * this.open, 0.011, this.open > 0.01 ? 1 : 0);
    const draw = (m: ShaderMaterial, to: WebGLRenderTarget | null): void => { this.fullscreenMaterial = m; renderer.setRenderTarget(to); renderer.render(this.scene, this.camera); };
    if (this.air > 0) draw(this.step.air, this.rt[0]!);
    if (this.open > 0.01) { draw(this.step.small, this.rt[1]!); draw(this.step.soft, this.rt[2]!); }
    draw(this.step.join, this.renderToScreen ? null : output);
  }
  override dispose(): void { super.dispose(); for (const m of Object.values(this.step)) m.dispose(); for (const t of this.rt) t.dispose(); }
}
