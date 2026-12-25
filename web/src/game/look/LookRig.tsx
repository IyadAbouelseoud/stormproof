// Mounted once inside the canvas by core. Owns the live lights, the reflections, exposure and the post chain,
// and draws the frame. Scenes never touch any of it: they name a mood, or take the lamp by hand (look.lamp).
import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { BloomEffect, EffectComposer, EffectPass, RenderPass, SMAAEffect, SMAAPreset, type Pass } from 'postprocessing';
import { N8AOPostPass } from 'n8ao';
import {
  BasicShadowMap, HalfFloatType, NoToneMapping, Vector3, type DirectionalLight, type Mesh, type Object3D, type PerspectiveCamera, type SpotLight, type Texture,
  type Camera, type Points, type Scene, type ShaderMaterial, type WebGLRenderTarget, type WebGLRenderer,
} from 'three';
import type { LightMood } from '../core/contracts';
import { useSettings, type Level } from '../state/settingsStore';
import { GradeEffect } from './grade';
import { setMaterialQuality } from './materials';
import { Reflections } from './reflections';
import { fitSpot, fitSun, installShadows } from './shadows';
import { MOODS, U, look } from './state';
import { reducedMotion } from '../core/settings';
import { FILM, real, usePhoto } from '../core/photo';
import { LensPass } from './lens';
import { buildPasses } from './ready';
import { TemporalPass } from './temporal';
import { waiting } from './waiting';

installShadows();

/** `gather`: edges and grain are smoothed over time (temporal.ts); without it, after the picture (smaa). */
const LEVEL: Record<Level, { gather: boolean; ao: 'Low' | 'Medium' | 'High' | null; aoHalf: boolean; bloom: boolean; smaa: boolean; shadow: number; panels: number }> = {
  low: { gather: false, ao: null, aoHalf: true, bloom: false, smaa: true, shadow: 512, panels: 0 },
  medium: { gather: true, ao: 'Low', aoHalf: true, bloom: true, smaa: false, shadow: 1024, panels: 1 },
  high: { gather: true, ao: 'Low', aoHalf: true, bloom: true, smaa: false, shadow: 2048, panels: 2 },
  ultra: { gather: true, ao: 'High', aoHalf: false, bloom: true, smaa: false, shadow: 4096, panels: 2 },
};

const ONE = [1, 1, 1] as const;
/** How far the first picture has come up out of black, 0..1: after a load or a lost context a scene can wait for it. */
export const picture = { shown: 0 };
/** Half the width in metres that the Sun's shadows cover in space. */
export const sunReach = { value: 0.7 };
interface Warm { stage: Object3D; env: Texture | null; seen: WeakMap<Mesh, unknown>; sent: WeakMap<Texture, number>; look: number }
let warm: Warm | null = null;
/** Makes a stage that is mounted but hidden ready for the cut to open space: its shaders are built for the light there and its
 *  pictures sent to the graphics chip, a little in every frame, until the cut. What arrives late is taken as it comes.
 *  `env`: any surroundings of the size it will have there. */
export function warmStage(stage: Object3D, env: Texture | null): void { warm = { stage, env, seen: new WeakMap(), sent: new WeakMap(), look: 0 }; }
/** One frame's share of it. `sun`: stands in the sky there and not here. */
function warmStep(w: Warm, gl: WebGLRenderer, scene: Scene, camera: Camera, sun: DirectionalLight, target: WebGLRenderTarget): void {
  const t0 = performance.now();
  const todo: Mesh[] = [];
  w.stage.traverse((o) => { const m = o as Mesh; if ((m.isMesh || (o as Points).isPoints) && w.seen.get(m) !== m.material) todo.push(m); });
  if (todo.length) {
    const keep = { target: gl.getRenderTarget(), env: scene.environment, sun: sun.visible, cast: sun.castShadow };
    gl.setRenderTarget(target); // shaders differ between a target and the screen
    sun.visible = sun.castShadow = true;
    scene.environment = w.env ?? scene.environment;
    for (const m of todo) {
      w.seen.set(m, m.material);
      const kids = m.children;
      m.children = []; // they have their own turn
      try { gl.compile(m, camera, scene); } finally { m.children = kids; }
      if (performance.now() - t0 > 5) break;
    }
    sun.visible = keep.sun; sun.castShadow = keep.cast;
    scene.environment = keep.env;
    gl.setRenderTarget(keep.target);
    return;
  }
  if (t0 - w.look < 60) return;
  w.look = t0;
  let next: Texture | null = null;
  const ask = (v: unknown): void => { const t = v as Texture | null; if (!next && t?.isTexture && t.version > 0 && (t.image as { width?: number } | null)?.width && w.sent.get(t) !== t.version && !(t as { isRenderTargetTexture?: boolean }).isRenderTargetTexture) next = t; };
  w.stage.traverse((o) => {
    const mat = (o as Mesh).material;
    if (next || !mat) return;
    for (const m of Array.isArray(mat) ? mat : [mat]) {
      Object.values(m).forEach(ask);
      if ((m as ShaderMaterial).isShaderMaterial) Object.values((m as ShaderMaterial).uniforms).forEach((u) => ask(u.value));
    }
  });
  if (next) { w.sent.set(next, (next as Texture).version); gl.initTexture(next); }
}
/** What stands on the ground is of no use in space: it is left out while shaders are built, or the cut waits for it. */
function withoutSite(scene: Object3D, run: () => void): void {
  const kept: [Object3D, Object3D[]][] = [];
  scene.traverse((o) => { if (o.name === 'site') kept.push([o, o.children]); });
  for (const [o] of kept) o.children = [];
  try { run(); } finally { for (const [o, c] of kept) o.children = c; }
}
const ease = (from: number, to: number, seconds: number, dt: number): number => from + (to - from) * (1 - Math.exp((-3 * dt) / seconds));

export function LookRig({ mood }: { mood: LightMood }): React.JSX.Element {
  const gl = useThree((s) => s.gl);
  const get = useThree((s) => s.get);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);
  const quality = useSettings((s) => s.quality);
  const level = LEVEL[useSettings((s) => s.level)];

  const lamp = useRef<SpotLight>(null);
  const panelA = useRef<SpotLight>(null);
  const panelB = useRef<SpotLight>(null);
  const moon = useRef<SpotLight>(null);
  const sun = useRef<DirectionalLight>(null);
  const taken = useRef(0);
  const first = useRef(true);
  const shown = useRef(0);
  const room = useRef(1);
  const film0 = useRef({ balance: new Vector3(1, 1, 1), film: new Vector3(1.0, 1.18, 1.16) });
  const refl = useRef<Reflections | null>(null);
  const extra = useRef<{ pass: Pass | null; of: EffectComposer | null }>({ pass: null, of: null });
  /** Shaders of everything on stage, built before they are drawn: for which set of meshes, whether it is going on, and since when. */
  const built = useRef({ key: -1, busy: false, at: 0, first: 0 });

  useEffect(() => {
    gl.debug.checkShaderErrors = import.meta.env.DEV; // asking the driver for its log makes every shader wait its turn
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = BasicShadowMap;
    gl.toneMapping = NoToneMapping;
    refl.current = new Reflections(gl);
    scene.environment = refl.current.black;
    built.current = { key: -1, busy: false, at: 0, first: 0 };
    ready.current = null;
    const done = waiting(gl.domElement);
    picture.shown = shown.current = 0;
    taken.current = 0; // after a context loss the room is taken again
    return () => { done(); refl.current?.dispose(); refl.current = null; scene.environment = null; };
  }, [gl, scene]);
  const ready = useRef<unknown>(null);
  const chosen = useSettings((s) => s.level);
  useEffect(() => setMaterialQuality(chosen), [chosen]);

  const post = useMemo(() => {
    const composer = new EffectComposer(gl, { frameBufferType: HalfFloatType, multisampling: 0, stencilBuffer: false });
    const render = new RenderPass(scene, camera);
    composer.addPass(render);
    let ao: N8AOPostPass | null = null;
    if (level.ao) {
      ao = new N8AOPostPass(scene, camera, 1, 1);
      ao.setQualityMode(level.ao);
      Object.assign(ao.configuration, { aoRadius: 0.16, distanceFalloff: 0.35, intensity: 2.2, halfRes: level.aoHalf, gammaCorrection: false });
      ao.autoDetectTransparency = false; // set by hand, below
      composer.addPass(ao);
    }
    const bloom = level.bloom ? new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1.6, luminanceSmoothing: 0.5, intensity: 0.4, radius: 0.72, levels: 6 }) : null;
    if (bloom) {
      // One not-a-number pixel would spread through the blur into a black square.
      const m = bloom.luminanceMaterial;
      const read = 'vec4 texel=texture2D(inputBuffer,vUv);';
      if (!m.fragmentShader.includes(read)) console.warn('[look] the bloom shader has changed: its input is no longer guarded');
      m.fragmentShader = m.fragmentShader.replace(read, `${read}if(any(isnan(texel))||any(isinf(texel)))texel=vec4(0.0);`);
      m.needsUpdate = true;
    }
    const lens = level.gather ? new LensPass(camera as PerspectiveCamera, () => lamp.current, quality === 'high') : null;
    if (lens) composer.addPass(lens);
    const temporal = level.gather ? new TemporalPass(camera, scene) : null;
    if (temporal) composer.addPass(temporal);
    const grade = new GradeEffect();
    const finish = new EffectPass(camera, ...(bloom ? [bloom] : []), grade);
    composer.addPass(finish);
    let last: EffectPass | null = null;
    if (level.smaa) { last = new EffectPass(camera, new SMAAEffect({ preset: SMAAPreset.MEDIUM })); composer.addPass(last); }
    return { composer, render, ao, lens, temporal, bloom, grade, finish, last };
  }, [gl, scene, camera, level, quality]);
  // For the capture scripts, in development only.
  useEffect(() => { if (import.meta.env.DEV || import.meta.env.VITE_QA) Object.assign(window, { __three: { gl, get, post } }); }, [gl, get, post]);
  useEffect(() => () => { if (look.extra && post.composer.passes.includes(look.extra)) post.composer.removePass(look.extra); post.composer.dispose(); }, [post]);
  useEffect(() => { post.composer.setSize(size.width, size.height); }, [post, size, dpr]);

  const tmp = useMemo(() => new Vector3(), []);
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const def = MOODS[mood];
    const L = lamp.current;
    const A = panelA.current;
    const B = panelB.current;
    const S = sun.current;
    if (!L || !A || !B || !S) return;

    // ---- where we are going ----
    const g = look.now.groups;
    const snap = first.current;
    first.current = false;
    const to = (from: number, goal: number, s: number): number => (snap ? goal : ease(from, goal, s, dt));
    // While a scene holds the lamp down, the room is as dark as the dark mood says, by as much as the lamp is missing.
    const D = MOODS.dark;
    const dusk = look.lamp === null ? 0 : 1 - Math.min(1, look.lamp / 0.6);
    const mix = (a: number, b: number): number => a + (b - a) * dusk;
    g.x = look.lamp === null ? to(g.x, def.groups[0], 1.0) : mix(def.groups[0], D.groups[0]);
    g.y = look.lamp === null ? to(g.y, def.groups[1], 0.7) : look.lamp;
    g.z = to(g.z, def.groups[2], 0.9);
    // An eye closes down faster than it opens up.
    const goal = def.exposure * look.exposure;
    look.now.exposure = snap ? goal : Math.exp(ease(Math.log(look.now.exposure), Math.log(goal), goal < look.now.exposure ? 0.9 : 1.6, dt));
    U.uGroups.value.copy(g);
    U.uGroups.value.x *= look.night;
    U.uGlow.value.set(Math.max(g.x, 0.25) * look.night, g.y, g.z);
    U.uWind.value = reducedMotion() ? 0 : U.uWind.value + dt;

    // ---- live lights ----
    const place = (l: SpotLight, at: readonly number[], aim: readonly number[]): void => {
      l.position.set(at[0]!, at[1]!, at[2]!);
      l.target.position.set(aim[0]!, aim[1]!, aim[2]!);
      l.target.updateMatrixWorld();
    };
    place(L, look.bulb, look.aim);
    const pa = look.panels[0]!;
    const pb = look.panels[1] ?? pa;
    place(A, pa, [-2, 0.9, 0]);
    place(B, pb, [-2, 0.9, 0]);
    const live = (l: SpotLight, cd: number, color: readonly number[]): void => {
      if (cd > 0.002 && l.intensity <= 0.002) l.shadow.needsUpdate = true;
      l.intensity = cd;
      l.color.setRGB(color[0]!, color[1]!, color[2]!);
      l.shadow.autoUpdate = cd > 0.002 && !look.still;
    };
    const LAMP_CD = look.lampLight.cd;
    const PANEL_CD = look.panelLight.cd;
    const site = !def.sun || mood === 'dawn';
    live(L, site ? LAMP_CD * g.y : 0, look.lampLight.color);
    live(A, site ? PANEL_CD * g.z : 0, look.panelLight.color);
    // The cold edge from behind. It has no shadow, and rooms do not see it: it is for what stands on the bench.
    const R = refl.current;
    const M = moon.current;
    if (M) {
      place(M, look.moon.from, look.aim);
      M.intensity = site && mood !== 'dawn' && !R?.busy ? look.moon.cd * Math.min(1, (2.5 / look.now.exposure) ** 1.3) : 0; // an eye used to the dark needs less
      M.color.setRGB(look.moon.color[0], look.moon.color[1], look.moon.color[2]);
    }
    U.uGlass.value.set(look.bulb[0], look.bulb[1], look.bulb[2], site && mood !== 'dawn' ? Math.min(1, 2.5 / look.now.exposure) : 0);
    live(B, site ? PANEL_CD * g.z : 0, look.panelLight.color);
    fitSpot(L, 0.028, level.shadow);
    fitSpot(A, 0.22, Math.min(1024, level.shadow));
    fitSpot(B, 0.22, Math.min(1024, level.shadow));

    const cam = camera as PerspectiveCamera;
    if (def.sun) {
      // Follows the view so the shadow map is always spent on what is on screen.
      const half = mood === 'space' ? sunReach.value : 26;
      cam.getWorldDirection(tmp);
      const f = mood === 'space' ? new Vector3(0, 0, 0) : tmp.multiplyScalar(half * 0.7).add(cam.position).setY(0);
      const from = look.sunFrom ?? def.sun.from;
      S.position.set(...from).normalize().multiplyScalar(half * 5).add(f);
      S.target.position.copy(f);
      S.target.updateMatrixWorld();
      S.color.set(def.sun.color);
      S.intensity = def.sun.intensity * look.sunGain;
      fitSun(S, half, level.shadow);
    }
    // Contact shadows look through smoke and spray only outdoors: it draws everything see-through a second time (2 ms at the bench).
    if (post.ao && post.ao.configuration.transparencyAware !== Boolean(def.sun)) post.ao.configuration.transparencyAware = Boolean(def.sun);
    S.visible = Boolean(def.sun);
    S.castShadow = quality !== 'low' || mood === 'space';

    // ---- reflections ----
    U.uPeak.value = 1e4;
    U.uRoomWork.value = 1;
    // Whatever is new on stage, and every new set of lights, needs shaders. They are built side by side in the driver
    // while the last picture (or the black before the first) stands, instead of one by one in the middle of a frame.
    let key = S.visible ? 0.5 : 0;
    scene.traverse((o) => { if ((o as Mesh).isMesh) key += o.id * 1.618 + 1; });
    const c = built.current;
    if (warm) {
      if (mood === 'space' || !warm.stage.parent) warm = null;
      else if (!c.busy) warmStep(warm, gl, scene, camera, S, post.composer.inputBuffer);
    }
    if (!c.busy && key !== c.key) {
      c.key = key;
      const keep = gl.getRenderTarget();
      const had = gl.info.programs?.length ?? 0;
      gl.setRenderTarget(post.composer.inputBuffer); // shaders differ between a target and the screen
      let job: Promise<unknown> = Promise.resolve();
      if (mood === 'space') withoutSite(scene, () => { job = gl.compileAsync(scene, camera); });
      else job = gl.compileAsync(scene, camera);
      if (ready.current !== post) { ready.current = post; job = Promise.all([job, buildPasses(gl, post.composer.passes, post.composer.inputBuffer)]); }
      gl.setRenderTarget(keep);
      c.busy = (gl.info.programs?.length ?? 0) > had;
      c.at = performance.now();
      void job.catch(() => undefined).then(() => { c.busy = false; });
    }
    if (c.busy && performance.now() - c.at < 8000) return;
    // Scenes without the hall have nobody to say that the room is in: they wait a moment and go on.
    c.first ||= performance.now();
    if (site && look.captured === 0 && look.captureWanted < 2 && performance.now() - c.first < 1500) return;
    if (R) {
      if (look.captureWanted !== taken.current && !R.busy && site) { taken.current = look.captureWanted; R.start(); }
      if (R.busy && site) {
        R.step(scene, (only) => {
          const keep = [L.intensity, A.intensity, B.intensity, S.visible] as const;
          L.intensity = LAMP_CD * only[1];
          A.intensity = B.intensity = PANEL_CD * only[2];
          L.shadow.needsUpdate = only[1] > 0;
          A.shadow.needsUpdate = B.shadow.needsUpdate = only[2] > 0;
          return () => { L.intensity = keep[0]; A.intensity = keep[1]; B.intensity = keep[2]; S.visible = keep[3]; };
        });
        if (!R.busy) look.captured++;
      }
      const outside = Boolean(def.sky);
      if (def.sky) {
        scene.environment = def.sky.own ?? R.paintSky(def.sky, new Vector3(...(look.sunFrom ?? def.sun?.from ?? [1, 0.2, 0])));
        U.uGroups.value.x = 1;
      } else if (R.room.night) scene.environment = R.room.night;
      U.uEnvLamp.value = R.room.lamp ?? scene.environment;
      U.uEnvWork.value = R.room.work ?? scene.environment;
      U.uEnvWorkSoft.value = R.room.workSoft ?? scene.environment;
      U.uProbe.value.w = outside || !R.room.work ? 0 : 1;
    }

    // ---- draw ----
    // In the dark nothing but a light may be bright: a bevel's glint there would be a white crumb.
    U.uPeak.value = mix(2.6, D.peak ?? 2.6) / look.now.exposure;
    room.current = to(room.current, def.room ?? 1, 0.9);
    U.uRoomWork.value = room.current;
    // Black until the room has been seen once: nothing may stand there without its reflections.
    shown.current = look.captured > 0 || !site ? Math.min(1, shown.current + Math.max(dt, real.dt) / 0.5) : 0;
    picture.shown = shown.current;
    const photo = usePhoto.getState();
    const roll = FILM[photo.on ? photo.film : 'game'];
    post.grade.exposure = look.now.exposure * shown.current * shown.current * (photo.on ? 2 ** photo.light : 1);
    const b = def.balance ?? ONE;
    const db = D.balance ?? ONE;
    const w = film0.current.balance;
    w.set(to(w.x, mix(b[0], db[0]), 0.5), to(w.y, mix(b[1], db[1]), 0.5), to(w.z, mix(b[2], db[2]), 0.5));
    post.grade.balance.set(...roll.balance).multiply(w);
    const film = film0.current.film;
    film.y = to(film.y, mix(def.contrast ?? 1.18, D.contrast ?? 1.18), 0.5);
    film.z = to(film.z, mix(def.saturation ?? 1.16, D.saturation ?? 1.16), 0.5);
    post.grade.film.set(film.x, film.y * roll.contrast, film.z * roll.colour);
    if (post.bloom) {
      post.bloom.intensity = def.bloom;
      // The threshold is a brightness on film, so it moves with the exposure.
      post.bloom.luminanceMaterial.threshold = 1.7 / look.now.exposure;
      post.bloom.luminanceMaterial.smoothing = 0.8 / look.now.exposure;
    }
    // A scene's own pass goes in behind the contact shadows and before bloom.
    if (extra.current.pass !== look.extra || extra.current.of !== post.composer) {
      if (extra.current.pass && extra.current.of === post.composer) post.composer.removePass(extra.current.pass);
      if (look.extra) post.composer.addPass(look.extra, post.composer.passes.indexOf(post.temporal ?? post.finish));
      extra.current = { pass: look.extra, of: post.composer };
    }
    if (post.ao) post.ao.enabled = look.contact;
    const n = post.lens;
    if (n) {
      const indoors = site && mood !== 'dawn';
      n.enabled = indoors || (photo.on && photo.blur > 0.01);
      n.focus = look.focus;
      // Far things would hardly blur: in photo mode the lens grows with the distance, as if everything were a model.
      n.open = look.open * (def.open ?? 1) * (photo.on ? Math.max(1, look.focus / 1.6) : 1);
      n.air = indoors ? look.air : 0;
      n.night = look.night;
      n.moon = to(n.moon, mix(def.shafts?.moon ?? 0, D.shafts?.moon ?? 0) , 1);
      n.work = to(n.work, def.shafts?.work ?? 0, 1);
    }
    const t = post.temporal;
    if (t) {
      t.exposure = look.now.exposure;
      // The Earth turns under a standing camera: what it showed long ago is of no use.
      const turning = mood === 'space' && !photo.on;
      t.most = turning ? 10 : photo.on ? 64 : 48;
      t.keep = turning ? 6 : 9;
      t.shutter = reducedMotion() ? 0 : look.shutter;
      t.before();
    }
    post.composer.render(dt);
    t?.after();
  }, 1);

  return (
    <>
      <spotLight ref={lamp} name="look_lamp" angle={0.92} penumbra={0.55} decay={2} castShadow />
      <spotLight ref={panelA} name="look_panel_a" angle={0.95} penumbra={1} decay={2} castShadow={level.panels > 0} />
      <spotLight ref={panelB} name="look_panel_b" angle={0.95} penumbra={1} decay={2} castShadow={level.panels > 1} />
      {/* Last of the spots: the shader knows it by its place. */}
      <spotLight ref={moon} name="look_moon" angle={0.5} penumbra={0.8} decay={2} />
      <directionalLight ref={sun} name="look_sun" visible={false} castShadow />
    </>
  );
}
