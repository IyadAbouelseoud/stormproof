// What the satellite sees of the Earth: its light from below and its picture in every shiny surface. The planet that is on
// screen is drawn again, small and all round, and handed to the materials as their surroundings.
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Color, CubeCamera, HalfFloatType, Mesh, PMREMGenerator, Scene, WebGLCubeRenderTarget, type PerspectiveCamera, type ShaderMaterial } from 'three';
import { SPACE } from '../look/moods/space';
import { useDispose } from '../places/build';
import { EARTH_DETAIL, earthMaterial } from './earthShader';
import { SCREEN } from './Earth';

/** Seconds between two pictures: blurring one for the rough surfaces takes the graphics chip some milliseconds. */
const EVERY = 1.1;
/** `of`: the Earth on screen, whose maps and place are shared. */
export function useEarthLight(of: ShaderMaterial, on: boolean): void {
  const gl = useThree((s) => s.gl);
  const small = useMemo(() => { const m = earthMaterial(EARTH_DETAIL.low, 5); m.uniforms = of.uniforms; return m; }, [of]);
  useDispose(small);
  const kit = useMemo(() => {
    const cube = new WebGLCubeRenderTarget(64, { type: HalfFloatType, generateMipmaps: true });
    const scene = new Scene();
    const mesh = new Mesh(SCREEN);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { cube, cam: new CubeCamera(0.1, 10, cube), scene, mesh, pmrem: new PMREMGenerator(gl) };
  }, [gl]);
  const made = useRef<ReturnType<PMREMGenerator['fromCubemap']> | null>(null);
  const next = useRef(0);
  const own = SPACE.space.sky as { own?: unknown };
  useEffect(() => () => {
    own.own = undefined;
    made.current?.dispose();
    made.current = null;
    kit.cube.dispose();
    kit.pmrem.dispose();
  }, [kit, own]);
  // Its shaders are built while the stage still waits, so that the cut to it does not stop for them.
  useEffect(() => {
    const keep = gl.getRenderTarget();
    kit.mesh.material = small;
    gl.setRenderTarget(kit.cube);
    gl.compile(kit.scene, kit.cam.children[0] as PerspectiveCamera);
    gl.setRenderTarget(keep);
    kit.pmrem.compileCubemapShader();
  }, [gl, kit, small]);
  useFrame(({ camera, clock }) => {
    if (!on || clock.elapsedTime < next.current) return;
    next.current = clock.elapsedTime + EVERY;
    const keep = { target: gl.getRenderTarget(), clear: gl.autoClear, color: gl.getClearColor(new Color()), alpha: gl.getClearAlpha() };
    kit.mesh.material = small;
    gl.autoClear = true;
    gl.setClearColor(0x000000, 1);
    kit.cam.position.copy(camera.position);
    kit.cam.updateMatrixWorld();
    kit.cam.update(gl, kit.scene);
    made.current = kit.pmrem.fromCubemap(kit.cube.texture, made.current);
    own.own = made.current.texture;
    gl.setClearColor(keep.color, keep.alpha);
    gl.autoClear = keep.clear;
    gl.setRenderTarget(keep.target);
  });
}
