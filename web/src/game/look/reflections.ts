// What shiny things see. In the hall: the room itself, taken from the bench once per light group, so any mix
// of moon, lamp and panels is exact and a mood change needs no new picture. Outside: a painted sky.
import {
  BackSide, Color, CubeCamera, HalfFloatType, Mesh, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, Vector3,
  WebGLCubeRenderTarget, type Object3D, type PerspectiveCamera, type Texture, type WebGLRenderTarget, type WebGLRenderer,
} from 'three';
import { U, look, type MoodDef } from './state';

export interface RoomProbe { night: Texture; lamp: Texture; work: Texture; workSoft: Texture }

const SHOTS: { key: keyof RoomProbe; groups: [number, number, number]; glow: [number, number, number] }[] = [
  { key: 'night', groups: [1, 0, 0], glow: [1, 0, 0] },
  { key: 'lamp', groups: [0, 1, 0], glow: [0, 0, 0] }, // the bulb is a live light: it makes its own highlight
  { key: 'work', groups: [0, 0, 1], glow: [0, 0, 1] },
  { key: 'workSoft', groups: [0, 0, 1], glow: [0, 0, 0] },
];

/** Takes the room one shot per call, or one side of a shot (`gentle`), so no frame pays for all of it. The lite picture
 *  (small `size`) makes do with one shot of the work lights. */
export class Reflections {
  private pmrem: PMREMGenerator;
  private cube: WebGLCubeRenderTarget;
  private cam: CubeCamera;
  private targets: Partial<Record<keyof RoomProbe | 'sky', WebGLRenderTarget | WebGLCubeRenderTarget>> = {};
  private next: number;
  private side = 0;
  private readonly shots: typeof SHOTS;
  private skyKey = '';
  readonly room: Partial<RoomProbe> = {};
  sky: Texture | null = null;
  /** Stands in for the room until it has been seen. Same size as the real ones, so shaders are built once. */
  readonly black: Texture;
  private blackTarget: WebGLRenderTarget;

  constructor(private gl: WebGLRenderer, private size = 256) {
    this.shots = size < 256 ? SHOTS.slice(0, 3) : SHOTS;
    this.next = this.shots.length;
    this.pmrem = new PMREMGenerator(gl);
    this.cube = new WebGLCubeRenderTarget(size, { type: HalfFloatType, generateMipmaps: true });
    this.cam = new CubeCamera(0.24, 60, this.cube);
    const color = new Color();
    const alpha = gl.getClearAlpha();
    gl.getClearColor(color);
    gl.setClearColor(0x000000, 1);
    this.cube.clear(gl, true, true, false);
    gl.setClearColor(color, alpha);
    this.blackTarget = this.pmrem.fromCubemap(this.cube.texture);
    this.black = this.blackTarget.texture;
  }
  start(): void { this.next = this.side = 0; }
  get busy(): boolean { return this.next < this.shots.length; }

  /** One group of the room. `lit` sets the live lights for that group alone and returns how to put them back. */
  step(scene: Scene, lit: (groups: [number, number, number]) => () => void, gentle = false): void {
    const shot = this.shots[this.next];
    if (!shot) return;
    const keep = {
      groups: U.uGroups.value.clone(), glow: U.uGlow.value.clone(), probe: U.uProbe.value.w,
      env: scene.environment, background: scene.background, target: this.gl.getRenderTarget(), clear: this.gl.autoClear,
    };
    const hidden: Object3D[] = [];
    for (const o of look.hideFromCapture) if (o.visible) { o.visible = false; hidden.push(o as Object3D); }
    U.uGroups.value.set(...shot.groups);
    U.uGlow.value.set(...shot.glow);
    U.uProbe.value.w = 0;
    scene.environment = this.black;
    this.gl.autoClear = true;
    const back = lit(shot.groups);
    this.cam.position.set(U.uProbe.value.x, U.uProbe.value.y, U.uProbe.value.z);
    this.cam.updateMatrixWorld();
    if (gentle) this.one(scene); else { this.cam.update(this.gl, scene); this.side = 6; }
    back();
    for (const o of hidden) o.visible = true;
    U.uGroups.value.copy(keep.groups);
    U.uGlow.value.copy(keep.glow);
    U.uProbe.value.w = keep.probe;
    scene.environment = keep.env;
    scene.background = keep.background;
    if (this.side >= 6) {
      const old = this.targets[shot.key];
      const made = this.pmrem.fromCubemap(this.cube.texture);
      old?.dispose();
      this.targets[shot.key] = made;
      this.room[shot.key] = made.texture;
      if (this.shots.length < SHOTS.length && shot.key === 'work') this.room.workSoft = made.texture;
      this.side = 0;
      this.next++;
    }
    this.gl.setRenderTarget(keep.target);
    this.gl.autoClear = keep.clear;
  }
  /** One of the six sides, as CubeCamera.update draws them. */
  private one(scene: Scene): void {
    const eye = this.cam.children[this.side] as PerspectiveCamera;
    if (this.cam.coordinateSystem !== this.gl.coordinateSystem) {
      this.cam.coordinateSystem = this.gl.coordinateSystem;
      this.cam.updateCoordinateSystem();
      this.cam.updateMatrixWorld();
    }
    const t = this.cube.texture as Texture & { mipmapsAutoUpdate: boolean };
    const auto = t.mipmapsAutoUpdate;
    t.mipmapsAutoUpdate = this.side === 5 && auto; // the smaller sizes are made with the last side
    this.gl.setRenderTarget(this.cube, this.side);
    this.gl.render(scene, eye);
    t.mipmapsAutoUpdate = auto;
    this.side++;
  }

  /** A soft sky for the pad and for orbit: zenith, horizon, ground, and a glow round the Sun's bearing. */
  paintSky(def: NonNullable<MoodDef['sky']>, from: Vector3): Texture {
    const key = JSON.stringify(def) + from.toArray().map((n) => n.toFixed(1)).join();
    if (this.sky && key === this.skyKey) return this.sky;
    const scene = new Scene();
    const mat = new ShaderMaterial({
      side: BackSide, depthWrite: false,
      uniforms: {
        a: { value: new Color(def.zenith) }, b: { value: new Color(def.horizon) }, c: { value: new Color(def.ground) },
        g: { value: new Color(def.glow ?? '#000000') }, s: { value: from.clone().normalize() }, k: { value: def.intensity },
      },
      vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
      fragmentShader: `uniform vec3 a, b, c, g, s; uniform float k; varying vec3 d;
        void main() { vec3 n = normalize( d ); float h = n.y;
          vec3 col = h > 0.0 ? mix( b, a, pow( clamp( h * 1.6, 0.0, 1.0 ), 0.55 ) ) : mix( b, c, smoothstep( 0.0, 0.25, -h ) );
          col += g * 3.0 * pow( max( dot( normalize( vec3( n.x, n.y * 2.2, n.z ) ), normalize( vec3( s.x, s.y * 2.2, s.z ) ) ), 0.0 ), 14.0 );
          gl_FragColor = vec4( col * k, 1.0 ); }`,
    });
    const ball = new Mesh(new SphereGeometry(5, 32, 16), mat);
    scene.add(ball);
    const made = this.pmrem.fromScene(scene, 0, 0.1, 20, { size: this.size });
    ball.geometry.dispose();
    mat.dispose();
    this.targets.sky?.dispose();
    this.targets.sky = made;
    this.sky = made.texture;
    this.skyKey = key;
    return this.sky;
  }

  dispose(): void {
    for (const t of Object.values(this.targets)) t?.dispose();
    this.blackTarget.dispose();
    this.cube.dispose();
    this.pmrem.dispose();
    U.uEnvLamp.value = U.uEnvWork.value = U.uEnvWorkSoft.value = null;
  }
}
