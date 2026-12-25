// The shaders of the picture chain (contact shadows, lens, smoothing, glow, grade) are found and built side by side while
// the room is being loaded. Without this each one is built when it is first drawn, one after another, before the first picture.
import type { Pass } from 'postprocessing';
import { BufferGeometry, Float32BufferAttribute, Material, Mesh, OrthographicCamera, Scene, type Camera, type WebGLRenderer, type WebGLRenderTarget } from 'three';

const isShader = (x: unknown): x is Material => x instanceof Material && (x as unknown as { isShaderMaterial?: boolean }).isShaderMaterial === true;

/** Every shader material a pass holds, in itself or in the passes and quads it is made of. */
function shadersOf(x: unknown, found: Set<Material>, seen: Set<unknown>, deep = 0): void {
  if (typeof x !== 'object' || x === null || seen.has(x) || deep > 4) return;
  seen.add(x);
  if (isShader(x)) { found.add(x); return; }
  const o = x as { isObject3D?: boolean; isTexture?: boolean; isRenderTarget?: boolean; isWebGLRenderer?: boolean };
  if (o.isObject3D) { shadersOf((x as Mesh).material, found, seen, deep); return; }
  if (o.isTexture || o.isRenderTarget || o.isWebGLRenderer || ArrayBuffer.isView(x)) return;
  for (const v of x instanceof Map || x instanceof Set ? x.values() : Object.values(x)) shadersOf(v, found, seen, deep + 1);
}

/** Starts building them. The last pass draws to the screen, the others into a picture: shaders differ between the two. */
export function buildPasses(gl: WebGLRenderer, passes: readonly Pass[], into: WebGLRenderTarget): Promise<unknown> {
  const flat = new BufferGeometry().setAttribute('position', new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)).setAttribute('uv', new Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const eye: Camera = new OrthographicCamera();
  const keep = gl.getRenderTarget();
  const jobs = [false, true].map((screen) => {
    const found = new Set<Material>();
    for (const p of passes) if (p.renderToScreen === screen && p.name !== 'RenderPass') shadersOf(p, found, new Set());
    const scene = new Scene();
    for (const m of found) { const q = new Mesh(flat, m); q.frustumCulled = false; scene.add(q); }
    gl.setRenderTarget(screen ? null : into);
    return gl.compileAsync(scene, eye);
  });
  gl.setRenderTarget(keep);
  return Promise.all(jobs).finally(() => flat.dispose());
}
