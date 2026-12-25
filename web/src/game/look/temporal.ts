// The picture gathers itself over time. Every frame is drawn a fraction of a pixel to the side; this pass finds where each
// point was in the last picture and adds the new one to it. That gives clean edges for less than four-sample edges cost,
// calms the grain of soft shadows, and when nothing moves it keeps adding: a still picture ends up as clean as a photograph.
//
// A point is followed by its depth and the camera's move. Things that move by themselves are drawn once more into a small
// motion picture. What can be followed neither way (smoke, the turning Earth) is held to the colours round it now.
import { Pass } from 'postprocessing';
import {
  HalfFloatType, LinearFilter, Matrix4, Mesh, NearestFilter, NoBlending, Scene, ShaderMaterial, Vector2, WebGLRenderTarget,
  type Camera, type InstancedMesh, type Material, type Object3D, type PerspectiveCamera, type Texture, type WebGLRenderer,
} from 'three';

/** Shared by every noise that should differ from frame to frame. Stays 0 when nothing gathers the frames. */
export const FRAME = { uFrame: { value: 0 } };

const HALTON: readonly [number, number][] = (() => {
  const h = (i: number, b: number): number => { let f = 1, r = 0; for (let k = i; k > 0; k = Math.floor(k / b)) { f /= b; r += f * (k % b); } return r; };
  return Array.from({ length: 32 }, (_, i): [number, number] => [h(i + 1, 2) - 0.5, h(i + 1, 3) - 0.5]);
})();

const FULL = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 1.0, 1.0 ); }';
const RESOLVE = /* glsl */ `
#include <common>
varying vec2 vUv;
uniform sampler2D tNow, tPast, tDepth, tMove;
uniform mat4 uBack, uHere;   // clip of this frame (as drawn) to clip of the last one and of this one, both without the shift
uniform vec2 uTexel, uShift;
uniform float uMost, uKeep, uSky, uMoves, uExposure;
vec3 squash( vec3 c ) { return c * uExposure / ( 1.0 + uExposure * max( c.r, max( c.g, c.b ) ) ); }
vec3 unsquash( vec3 c ) { return c / max( uExposure * ( 1.0 - max( c.r, max( c.g, c.b ) ) ), 1e-6 ); }
vec3 toY( vec3 c ) { return vec3( dot( c, vec3( 0.25, 0.5, 0.25 ) ), dot( c, vec3( 0.5, 0.0, -0.5 ) ), dot( c, vec3( -0.25, 0.5, -0.25 ) ) ); }
vec3 fromY( vec3 c ) { float t = c.x - c.z; return vec3( t + c.y, c.x + c.z, t - c.y ); }
vec3 now( vec2 uv ) { vec3 c = texture2D( tNow, uv ).rgb; return any( isnan( c ) ) || any( isinf( c ) ) ? vec3( 0.0 ) : toY( squash( max( c, 0.0 ) ) ); }
/** The last picture, read sharply: five taps of a Catmull-Rom curve. */
vec4 past( vec2 uv ) {
  vec2 p = uv / uTexel, c = floor( p - 0.5 ) + 0.5, f = p - c;
  vec2 w0 = f * ( -0.5 + f * ( 1.0 - 0.5 * f ) ), w1 = 1.0 + f * f * ( -2.5 + 1.5 * f ), w2 = f * ( 0.5 + f * ( 2.0 - 1.5 * f ) ), w3 = f * f * ( -0.5 + 0.5 * f );
  vec2 w = w1 + w2, m = ( c + w2 / w ) * uTexel, a = ( c - 1.0 ) * uTexel, b = ( c + 2.0 ) * uTexel;
  vec4 s = texture2D( tPast, vec2( m.x, a.y ) ) * w.x * w0.y + texture2D( tPast, vec2( a.x, m.y ) ) * w0.x * w.y + texture2D( tPast, m ) * w.x * w.y
    + texture2D( tPast, vec2( b.x, m.y ) ) * w3.x * w.y + texture2D( tPast, vec2( m.x, b.y ) ) * w.x * w3.y;
  return vec4( max( s.rgb / ( w.x * w0.y + w0.x * w.y + w.x * w.y + w3.x * w.y + w.x * w3.y ), 0.0 ), texture2D( tPast, uv ).a );
}
void main() {
  // the nearest thing round this pixel decides where to look: an edge moves with what is in front
  vec2 at = vUv; float d = texture2D( tDepth, vUv ).r;
  for ( int i = 0; i < 4; i ++ ) {
    vec2 q = vUv + ( vec2( float( i & 1 ), float( i >> 1 ) ) * 2.0 - 1.0 ) * uTexel;
    float e = texture2D( tDepth, q ).r; if ( e < d ) { d = e; at = q; }
  }
  vec4 clip = vec4( at * 2.0 - 1.0, d * 2.0 - 1.0, 1.0 );
  vec4 a = uHere * clip, b = uBack * clip;
  vec2 move = ( a.xy / a.w - b.xy / b.w ) * 0.5;
  if ( uMoves > 0.5 ) { vec4 v = texture2D( tMove, at ); if ( v.a > 0.5 && v.z >= ( 1.0 - d ) * 0.996 - 1e-6 ) move = v.xy; }
  float sky = step( 0.9999999, d );
  vec2 uv = vUv - move;

  vec3 c = now( vUv ), m1 = c, m2 = c * c, lo = c, hi = c;
  for ( int i = 0; i < 9; i ++ ) if ( i != 4 ) {
    vec3 s = now( vUv + vec2( float( i % 3 ) - 1.0, float( i / 3 ) - 1.0 ) * uTexel );
    m1 += s; m2 += s * s; lo = min( lo, s ); hi = max( hi, s );
  }
  m1 /= 9.0; vec3 dev = sqrt( max( m2 / 9.0 - m1 * m1, 0.0 ) );
  vec4 h = past( uv );
  float speed = length( move / uTexel );
  float n = h.a, still = 1.0 - smoothstep( 0.02, 0.35, speed );
  if ( any( lessThan( uv, vec2( 0.0 ) ) ) || any( greaterThan( uv, vec2( 1.0 ) ) ) || uMost < 1.5 ) n = 0.0;
  // while things stand still the old picture may stray further from this one frame: it knows better
  float room = mix( 1.0, 2.4, still * smoothstep( 4.0, 24.0, n ) );
  vec3 p = toY( squash( h.rgb ) ), half_ = dev * room + 1e-4;
  vec3 mn = max( m1 - half_, lo - ( room - 1.0 ) * dev ), mx = min( m1 + half_, hi + ( room - 1.0 ) * dev );
  vec3 mid = 0.5 * ( mn + mx ), ext = 0.5 * ( mx - mn ) + 1e-5, off = p - mid, u = abs( off / ext );
  float over = max( u.x, max( u.y, u.z ) );
  if ( over > 1.0 ) { p = mid + off / over; n = min( n, mix( n, 5.0, saturate( ( over - 1.0 ) * 0.6 ) ) ); }
  float most = mix( mix( uKeep, uMost, still ), min( uSky, uMost ), sky );
  n = min( n, most ) + 1.0;
  vec3 r = fromY( mix( p, c, 1.0 / n ) );
  gl_FragColor = vec4( unsquash( clamp( r, 0.0, 0.9995 ) ), n );
}`;
const COPY = 'varying vec2 vUv; uniform sampler2D tNow; uniform vec2 uTexel; uniform float uSharp; void main() { vec3 c = texture2D( tNow, vUv ).rgb; if ( uSharp > 0.0 ) { vec3 a = texture2D( tNow, vUv + vec2( uTexel.x, 0.0 ) ).rgb, b = texture2D( tNow, vUv - vec2( uTexel.x, 0.0 ) ).rgb, d = texture2D( tNow, vUv + vec2( 0.0, uTexel.y ) ).rgb, e = texture2D( tNow, vUv - vec2( 0.0, uTexel.y ) ).rgb; vec3 lo = min( c, min( min( a, b ), min( d, e ) ) ), hi = max( c, max( max( a, b ), max( d, e ) ) ); c = clamp( c + ( c - 0.25 * ( a + b + d + e ) ) * uSharp, lo, hi ); } gl_FragColor = vec4( c, 1.0 ); }';

/** The same picture as a camera with an open shutter takes it: what moves is drawn out along its way. */
const SMEAR = /* glsl */ `
varying vec2 vUv;
uniform sampler2D tNow, tDepth, tMove; uniform mat4 uBack, uHere; uniform vec2 uTexel; uniform float uMoves, uOpen, uFrame;
vec2 way( vec2 uv, out float d ) {
  d = texture2D( tDepth, uv ).r; vec4 clip = vec4( uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0 ), a = uHere * clip, b = uBack * clip; vec2 m = ( a.xy / a.w - b.xy / b.w ) * 0.5;
  if ( uMoves > 0.5 ) { vec4 v = texture2D( tMove, uv ); if ( v.a > 0.5 && v.z >= ( 1.0 - d ) * 0.996 - 1e-6 ) m = v.xy; }
  m *= uOpen; float l = length( m / uTexel ); return l > 36.0 ? m * 36.0 / l : m;
}
void main() {
  vec3 c = texture2D( tNow, vUv ).rgb; float d, e; vec2 mine = way( vUv, d ), far = mine; float most = length( mine / uTexel );
  // something quick next to a still point is drawn out over it
  for ( int i = 0; i < 4; i ++ ) { vec2 m = way( vUv + ( vec2( float( i & 1 ), float( i >> 1 ) ) * 2.0 - 1.0 ) * uTexel * 9.0, e ); float l = length( m / uTexel ); if ( l > most + 1.0 && l > 3.0 ) { most = l; far = m; } }
  if ( most > 1.0 ) {
    float jit = fract( 52.9829189 * fract( dot( gl_FragCoord.xy + 5.588238 * uFrame, vec2( 0.06711056, 0.00583715 ) ) ) ), own = length( mine / uTexel ), w = 1.0; vec3 sum = c;
    for ( int i = 0; i < 10; i ++ ) {
      float k = ( float( i ) + jit ) / 10.0 - 0.5; vec2 uv = vUv + far * k; float ds; vec2 ms = way( uv, ds );
      float reach = abs( k ) * most, take = max( step( reach, length( ms / uTexel ) * 0.5 + 0.5 ) * step( ds, d + ( 1.0 - d ) * 0.02 ), step( reach, own * 0.5 + 0.5 ) * step( d, ds + ( 1.0 - ds ) * 0.02 ) );
      sum += texture2D( tNow, uv ).rgb * take; w += take;
    }
    c = sum / w;
  }
  gl_FragColor = vec4( c, 1.0 );
}`;

/** Draws how far each moving thing has come since the last frame, and how near it is (1 - depth: fine steps far away). */
const MOVE_VERT = /* glsl */ `
uniform mat4 uWas, uIs, uPrevVP, uNowVP; varying vec4 vA, vB;
void main() {
  vec4 p = vec4( position, 1.0 );
  #ifdef USE_INSTANCING
    p = instanceMatrix * p;
  #endif
  vA = uNowVP * uIs * p; vB = uPrevVP * uWas * p;
  gl_Position = projectionMatrix * viewMatrix * uIs * p;
}`;
const MOVE_FRAG = 'varying vec4 vA, vB; void main() { gl_FragColor = vec4( ( vA.xy / vA.w - vB.xy / vB.w ) * 0.5, 1.0 - gl_FragCoord.z, 1.0 ); }';

const same = (a: Matrix4, b: Matrix4): boolean => { for (let i = 0; i < 16; i++) if (Math.abs(a.elements[i]! - b.elements[i]!) > 1e-5 * (1 + Math.abs(a.elements[i]!))) return false; return true; };

interface Known { was: Matrix4; seen: number }

export class TemporalPass extends Pass {
  /** Exposure of the film: the weights are set by what the eye will see. */
  exposure = 1;
  /** Frames kept of what moves on screen, of what stands still, and of things without depth (sky, stars, Earth). */
  keep = 9;
  most = 48;
  sky = 6;
  sharp = 0.22;
  /** How long the shutter stands open, in seconds. 0 = every frame is frozen. */
  shutter = 0;
  private past: WebGLRenderTarget[];
  private flip = 0;
  private count = 0;
  private fresh = true;
  private depth: Texture | null = null;
  private resolve: ShaderMaterial;
  private copy: ShaderMaterial;
  private smear: ShaderMaterial;
  private move: WebGLRenderTarget;
  private moving = new Scene();
  private pool: Mesh[] = [];
  private known = new WeakMap<Object3D, Known>();
  private shift = new Vector2();
  private prevVP = new Matrix4();
  private nowVP = new Matrix4();
  private had = false;
  private keepP = new Matrix4();
  private keepI = new Matrix4();
  private tick = 0;

  constructor(private cam: Camera, private stage: Scene) {
    super('TemporalPass');
    this.needsDepthTexture = true;
    const target = (): WebGLRenderTarget => new WebGLRenderTarget(1, 1, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, depthBuffer: false });
    this.past = [target(), target()];
    this.move = new WebGLRenderTarget(1, 1, { type: HalfFloatType, minFilter: NearestFilter, magFilter: NearestFilter, depthBuffer: true });
    const plain = { depthTest: false, depthWrite: false, blending: NoBlending, toneMapped: false };
    this.resolve = new ShaderMaterial({
      ...plain, vertexShader: FULL, fragmentShader: RESOLVE,
      uniforms: { tNow: { value: null }, tPast: { value: null }, tDepth: { value: null }, tMove: { value: this.move.texture }, uBack: { value: new Matrix4() }, uHere: { value: new Matrix4() }, uTexel: { value: new Vector2() }, uShift: { value: this.shift }, uMost: { value: 1 }, uKeep: { value: 8 }, uSky: { value: 4 }, uMoves: { value: 0 }, uExposure: { value: 1 } },
    });
    this.copy = new ShaderMaterial({ ...plain, vertexShader: FULL, fragmentShader: COPY, uniforms: { tNow: { value: null }, uTexel: { value: new Vector2() }, uSharp: { value: 0 } } });
    const r = this.resolve.uniforms;
    this.smear = new ShaderMaterial({ ...plain, vertexShader: FULL, fragmentShader: SMEAR, uniforms: { ...FRAME, tNow: { value: null }, tDepth: r.tDepth!, tMove: r.tMove!, uBack: r.uBack!, uHere: r.uHere!, uTexel: r.uTexel!, uMoves: r.uMoves!, uOpen: { value: 0 } } });
    this.moving.matrixWorldAutoUpdate = false;
  }

  /** Before the scene is drawn: moves the camera's window by a part of a pixel. `after` puts it back. */
  before(): void {
    const c = this.cam as PerspectiveCamera;
    c.updateMatrixWorld();
    this.nowVP.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    this.keepP.copy(c.projectionMatrix); this.keepI.copy(c.projectionMatrixInverse);
    const [x, y] = HALTON[this.count % HALTON.length]!;
    const { width, height } = this.past[0]!;
    this.shift.set(x / width, y / height);
    // clip.xy += shift * 2 * clip.w, and clip.w = -z of the view
    const e = c.projectionMatrix.elements;
    e[8]! -= this.shift.x * 2; e[9]! -= this.shift.y * 2;
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    FRAME.uFrame.value = this.count % 64;
  }
  after(): void {
    const c = this.cam as PerspectiveCamera;
    c.projectionMatrix.copy(this.keepP); c.projectionMatrixInverse.copy(this.keepI);
    this.prevVP.copy(this.nowVP);
    this.had = true;
    this.count++;
  }
  /** Forgets the past: a new place, or a lost picture. */
  reset(): void { this.fresh = true; }

  override setDepthTexture(t: Texture | null): void { this.depth = t; }

  /** Finds what has moved since the last frame and draws it into the motion picture. Returns how many things. */
  private motions(renderer: WebGLRenderer): number {
    const tick = ++this.tick;
    let n = 0;
    const visit = (o: Object3D): void => {
      if (!o.visible) return;
      const m = o as Mesh;
      if (m.isMesh && m.layers.mask) {
        let k = this.known.get(m);
        if (!k) { k = { was: m.matrixWorld.clone(), seen: tick }; this.known.set(m, k); return kids(o); }
        const a = m.matrixWorld.elements, b = k.was.elements;
        let same = true;
        for (let i = 0; i < 16; i++) if (Math.abs(a[i]! - b[i]!) > 1e-7) { same = false; break; }
        const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as Material;
        if (!same && k.seen === tick - 1 && mat.depthWrite && !(mat as ShaderMaterial).isShaderMaterial && n < 400) this.proxy(n++, m, k.was);
        if (!same) k.was.copy(m.matrixWorld);
        k.seen = tick;
      }
      kids(o);
    };
    const kids = (o: Object3D): void => { const c = o.children; for (let i = 0; i < c.length; i++) visit(c[i]!); };
    visit(this.stage);
    for (let i = n; i < this.pool.length; i++) this.pool[i]!.visible = false;
    if (!n) return 0;
    const alpha = renderer.getClearAlpha();
    const auto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.move);
    renderer.setClearAlpha(0);
    renderer.clear(true, true, false);
    const keepAuto = renderer.autoClear;
    renderer.autoClear = false;
    renderer.render(this.moving, this.cam);
    renderer.autoClear = keepAuto;
    renderer.setClearAlpha(alpha);
    renderer.shadowMap.autoUpdate = auto;
    return n;
  }
  private proxy(i: number, of: Mesh, was: Matrix4): void {
    let p = this.pool[i];
    if (!p) {
      const mat = new ShaderMaterial({ vertexShader: MOVE_VERT, fragmentShader: MOVE_FRAG, blending: NoBlending, uniforms: { uWas: { value: new Matrix4() }, uIs: { value: new Matrix4() }, uPrevVP: { value: this.prevVP }, uNowVP: { value: this.nowVP } } });
      p = new Mesh(of.geometry, mat);
      p.frustumCulled = false; p.matrixAutoUpdate = false; p.matrixWorldAutoUpdate = false;
      this.pool[i] = p;
      this.moving.add(p);
    }
    const inst = of as InstancedMesh;
    const q = p as unknown as InstancedMesh & { isInstancedMesh?: boolean };
    // three asks the object whether it is drawn many times; the proxy answers for whatever it stands in for
    q.isInstancedMesh = inst.isInstancedMesh || undefined as unknown as true;
    q.instanceMatrix = inst.isInstancedMesh ? inst.instanceMatrix : (undefined as never);
    q.count = inst.isInstancedMesh ? inst.count : (undefined as never);
    q.instanceColor = null;
    p.geometry = of.geometry;
    p.visible = true;
    const u = (p.material as ShaderMaterial).uniforms;
    (u.uWas!.value as Matrix4).copy(was);
    (u.uIs!.value as Matrix4).copy(of.matrixWorld);
    (p.material as ShaderMaterial).side = (Array.isArray(of.material) ? of.material[0]! : of.material).side;
  }

  override render(renderer: WebGLRenderer, inputBuffer: WebGLRenderTarget, outputBuffer: WebGLRenderTarget | null, dt = 0): void {
    const u = this.resolve.uniforms;
    const c = this.cam as PerspectiveCamera;
    const a = this.past[this.flip]!;
    const b = this.past[1 - this.flip]!;
    this.flip = 1 - this.flip;
    if (!this.had) this.prevVP.copy(this.nowVP);
    const moved = this.motions(renderer);
    // clip as drawn -> world -> clip then and now
    const world = new Matrix4().multiplyMatrices(c.matrixWorld, c.projectionMatrixInverse);
    (u.uBack!.value as Matrix4).multiplyMatrices(this.prevVP, world);
    (u.uHere!.value as Matrix4).multiplyMatrices(this.nowVP, world);
    u.tNow!.value = inputBuffer.texture;
    u.tPast!.value = a.texture;
    u.tDepth!.value = this.depth;
    u.uMoves!.value = moved > 0 ? 1 : 0;
    u.uMost!.value = this.fresh || !this.depth ? 1 : this.most;
    u.uKeep!.value = this.keep;
    u.uSky!.value = this.sky;
    u.uExposure!.value = Math.max(this.exposure, 1e-3);
    const open = this.fresh || !this.depth || dt <= 0 || dt > 0.1 ? 0 : Math.min(this.shutter / dt, 1);
    this.fresh = false;
    this.fullscreenMaterial = this.resolve;
    renderer.setRenderTarget(b);
    renderer.render(this.scene, this.camera);
    const last = open > 0 && (moved > 0 || !same(this.prevVP, this.nowVP)) ? this.smear : this.copy;
    last.uniforms.tNow!.value = b.texture;
    this.smear.uniforms.uOpen!.value = open;
    this.copy.uniforms.uSharp!.value = this.sharp;
    this.fullscreenMaterial = last;
    renderer.setRenderTarget(this.renderToScreen ? null : outputBuffer);
    renderer.render(this.scene, this.camera);
  }
  override setSize(w: number, h: number): void {
    for (const t of this.past) t.setSize(w, h);
    this.move.setSize(w, h);
    (this.resolve.uniforms.uTexel!.value as Vector2).set(1 / w, 1 / h);
    (this.copy.uniforms.uTexel!.value as Vector2).set(1 / w, 1 / h);
    this.fresh = true;
  }
  override dispose(): void {
    super.dispose();
    for (const t of this.past) t.dispose();
    this.move.dispose();
    this.resolve.dispose(); this.copy.dispose(); this.smear.dispose();
    for (const p of this.pool) (p.material as Material).dispose();
    FRAME.uFrame.value = 0;
  }
}
