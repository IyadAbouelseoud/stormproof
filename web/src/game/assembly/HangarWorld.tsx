// The hangar's 3D world (rebuild Phase 2B, QUALITY_BAR §3.1). Everything drawn here is driven by game
// state: the frame and parts come from assemblyStore (whose IDs mirror MissionDesign), sockets from
// sockets.json, deploy clips from the 2A GLBs. Rendering: one EffectComposer (RenderPass for the bench,
// a second RenderPass for the rack thumbnails with depth cleared, bloom on emissive cues only, AgX
// output). Transforms during drags and eases live in refs; React state changes only on completed
// actions (brief §6.2).
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Html, OrbitControls } from '@react-three/drei';
import {
  AgXToneMapping,
  AnimationMixer,
  BackSide,
  Box3,
  Color,
  CylinderGeometry,
  DoubleSide,
  Fog,
  Group,
  HalfFloatType,
  LoopOnce,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  OrthographicCamera,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  RepeatWrapping,
  SRGBColorSpace,
  Scene,
  TextureLoader,
  TorusGeometry,
  Vector2,
  Vector3,
  WebGLRenderTarget,
  type AnimationAction,
  type Material,
} from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { FormFactor, PartSlot } from '@stormproof/engine';
import { useI18n } from '../../i18n';
import { partName } from '../../content';
import { partsFor } from '../../engineAdapter';
import { reducedMotion } from '../../format';
import { useMission } from '../../store';
import { SlotIcon } from '../../ui/components';
import { useAssembly, type Install, type ViewPreset } from '../state/assemblyStore';
import { CATALOG, SLOTS, isInternalSlot, partVisual, socketsFor, stepsOf, type SocketSpec } from './catalog';
import { orientQuat } from './geometry';
import { dragBus, socketAt } from './dragBus';
import { beginPress } from './dragFlow';
import { dropHeld, selectInstalled, selectSlot, useHangarFeed } from './hangarController';
import { makeFrame, makePart, useHangarModels, type PartInstance } from './modelLibrary';
import { StudioLights } from '../three/StudioLights';
import { disposeObject3D } from '../three/dispose';
import type { Quality } from '../state/settingsStore';

const BASE = import.meta.env.BASE_URL;
const v3 = (a: readonly number[]) => new Vector3(a[0] ?? 0, a[1] ?? 0, a[2] ?? 0);
const q4 = (a: readonly number[]) => new Quaternion(a[0] ?? 0, a[1] ?? 0, a[2] ?? 0, a[3] ?? 1);
/** Part orientation (step, flip) as a three Quaternion. */
const oq = (deg: number, flip: boolean) => q4(orientQuat(deg, flip));
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
/** Ease with a small overshoot: the part seats, then settles (install feel). */
const easeSeat = (t: number) => {
  const c1 = 1.2;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

/** Bench height under each frame: below the deepest nadir part (camera-sharp) with room to spare. */
const BENCH_Y: Record<FormFactor, number> = { '1U': -0.25, '3U': -0.37, '6U': -0.38 };
const frameCenterY = (ff: FormFactor) => {
  const b = CATALOG.frames[ff].boundsM;
  return ((b.min[1] ?? 0) + (b.max[1] ?? 0)) / 2;
};

/** The socket's outward normal in frame space (+y of the socket frame). */
const socketNormal = (s: SocketSpec) => new Vector3(0, 1, 0).applyQuaternion(q4(s.transform.quaternion));
/** Exploded-view offset in the socket's own frame: outward on faces, forward out of the bay inside. */
function explodeOffset(s: SocketSpec, slot: PartSlot): Vector3 {
  if (s.face === 'internal') return new Vector3(0, 0, 0.16 + (slot === 'computer' ? 0.06 : 0)).applyQuaternion(q4(s.transform.quaternion).invert());
  return new Vector3(0, s.face === '-y' ? 0.12 : 0.09, 0);
}

// ---------------------------------------------------------------------------------------------
// Render pipeline

function Pipeline({ quality, rackScene, rackCamera }: { quality: Quality; rackScene: Scene; rackCamera: OrthographicCamera }): null {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);
  const bloom = quality !== 'low';
  const composer = useMemo(() => {
    gl.toneMapping = AgXToneMapping;
    gl.toneMappingExposure = 1.05;
    const rt = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: quality === 'low' ? 0 : 4 });
    const c = new EffectComposer(gl, rt);
    c.addPass(new RenderPass(scene, camera));
    const rack = new RenderPass(rackScene, rackCamera);
    rack.clear = false;
    rack.clearDepth = true;
    c.addPass(rack);
    // threshold above the lit hardware: only the emissive socket rings and LEDs bloom
    if (bloom) c.addPass(new UnrealBloomPass(new Vector2(256, 256), 0.6, 0.4, 1.0));
    c.addPass(new OutputPass());
    return c;
  }, [gl, scene, camera, rackScene, rackCamera, bloom, quality]);
  useLayoutEffect(() => {
    composer.setPixelRatio(dpr);
    composer.setSize(size.width, size.height);
  }, [composer, dpr, size.width, size.height]);
  useEffect(
    () => () => {
      composer.renderTarget1.dispose();
      composer.renderTarget2.dispose();
      for (const p of composer.passes) (p as { dispose?: () => void }).dispose?.();
    },
    [composer],
  );
  // count draw calls over the whole frame (every pass), not just the last full-screen pass
  useEffect(() => {
    const prev = gl.info.autoReset;
    gl.info.autoReset = false;
    return () => {
      gl.info.autoReset = prev;
    };
  }, [gl]);
  useFrame(() => {
    rackScene.environment = scene.environment;
    gl.info.reset();
    composer.render();
  }, 1);
  return null;
}

// ---------------------------------------------------------------------------------------------
// Stage: bench, backdrop, contact shadow, fog

function Stage({ ff, quality }: { ff: FormFactor; quality: Quality }): React.JSX.Element {
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  const benchY = BENCH_Y[ff];
  const [mats] = useState(() => {
    const loader = new TextureLoader();
    const mat = loader.load(`${BASE}img/hangar/workbench-mat.jpg`, () => invalidate());
    mat.colorSpace = SRGBColorSpace;
    mat.wrapS = mat.wrapT = RepeatWrapping;
    mat.repeat.set(22, 22);
    mat.anisotropy = 4;
    const wall = loader.load(`${BASE}img/hangar/hangar-wall-soft.jpg`, () => invalidate());
    wall.colorSpace = SRGBColorSpace;
    return {
      bench: new MeshPhysicalMaterial({ map: mat, color: new Color(0.3, 0.32, 0.36), roughness: 0.58, metalness: 0.15, clearcoat: 0.35, clearcoatRoughness: 0.32 }),
      wall: new MeshBasicMaterial({ map: wall, color: new Color(0.46, 0.47, 0.52), side: BackSide, fog: false }),
      textures: [mat, wall],
    };
  });
  useEffect(() => {
    scene.background = new Color('#07090c');
    scene.fog = new Fog('#07090c', 0.9, 3.0);
    return () => {
      scene.fog = null;
      scene.background = null;
      for (const m of [mats.bench, mats.wall]) m.dispose();
      for (const t of mats.textures) t.dispose();
    };
  }, [scene, mats]);
  const wallGeo = useMemo(() => new CylinderGeometry(3.6, 3.6, 4.2, 64, 1, true), []);
  const benchGeo = useMemo(() => new PlaneGeometry(9, 9), []);
  useEffect(() => () => [wallGeo, benchGeo].forEach((g) => g.dispose()), [wallGeo, benchGeo]);
  return (
    <group>
      {/* far hangar backdrop, darkened and soft so the craft reads first */}
      <mesh geometry={wallGeo} material={mats.wall} position={[0, benchY + 1.5, 0]} renderOrder={-2} />
      {/* workbench: dark, faintly reflective mat */}
      <mesh geometry={benchGeo} material={mats.bench} rotation={[-Math.PI / 2, 0, 0]} position={[0, benchY - 0.001, 0]} receiveShadow />
      {quality !== 'low' && <ContactShadows position={[0, benchY + 0.0005, 0]} scale={1.4} blur={2.6} far={0.9} opacity={0.72} resolution={512} color="#000000" frames={Infinity} />}
    </group>
  );
}

// ---------------------------------------------------------------------------------------------
// The craft: frame + installed parts

function useDisposeOnChange(inst: PartInstance | null): void {
  useEffect(() => (inst?.fallback ? () => void disposeObject3D(inst.object) : undefined), [inst]);
}

function FrameModel({ ff, shellVisible, status }: { ff: FormFactor; shellVisible: boolean; status: string }): React.JSX.Element {
  const invalidate = useThree((s) => s.invalidate);
  const inst = useMemo(() => makeFrame(ff), [ff, status]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const shell = inst?.object.getObjectByName(CATALOG.frames[ff].shellNode);
    if (shell) shell.visible = shellVisible;
    invalidate();
  }, [inst, ff, shellVisible, invalidate]);
  useEffect(() => {
    useHangarFeed.setState((s) => ({ rendered: { ...s.rendered, frame: inst?.rendered ?? `fallback-frame-${ff.toLowerCase()}` } }));
  }, [inst, ff]);
  const env = CATALOG.frames[ff].envelopeM;
  if (!inst)
    return (
      <mesh position={[0, frameCenterY(ff), 0]}>
        <boxGeometry args={[env[0] ?? 0.1, env[1] ?? 0.1, env[2] ?? 0.1]} />
        <meshStandardMaterial color="#8a8f98" metalness={0.6} roughness={0.4} wireframe />
      </mesh>
    );
  return <primitive object={inst.object} />;
}

interface PartProps {
  slot: PartSlot;
  socket: SocketSpec;
  install: Install;
  exploded: boolean;
  deployed: boolean;
  deploySeq: number;
  status: string;
  selected: boolean;
  held: boolean;
  primary: boolean;
  setControls: (on: boolean) => void;
}

function PartOnSocket({ slot, socket, install, exploded, deployed, deploySeq, status, held, primary, setControls }: PartProps): React.JSX.Element | null {
  const invalidate = useThree((s) => s.invalidate);
  const inst = useMemo(() => makePart(install.partId), [install.partId, status]); // eslint-disable-line react-hooks/exhaustive-deps
  useDisposeOnChange(inst);
  const v = partVisual(install.partId)!;
  const deg = stepsOf(v)[install.step] ?? 0;
  const orient = useMemo(() => oq(deg, install.flip), [deg, install.flip]);
  const outer = useRef<Group>(null);
  const inner = useRef<Group>(null);
  const offset = useRef(new Vector3());
  const offsetTarget = useMemo(() => (exploded ? explodeOffset(socket, slot) : new Vector3()), [exploded, socket, slot]);
  const travel = useRef<{ from: Vector3; t0: number } | null>(null);
  const qNow = useRef(new Quaternion().copy(orient));

  // install travel: from the drop point (or from just outside the socket) into the seat
  useLayoutEffect(() => {
    const c = useHangarFeed.getState().cue;
    if (c.kind === 'install' && c.slot === slot && !reducedMotion()) {
      const sq = q4(socket.transform.quaternion);
      const sp = v3(socket.transform.position);
      const from = c.from ? v3(c.from).sub(sp).applyQuaternion(sq.clone().invert()) : new Vector3(0, 0.1, 0);
      travel.current = { from, t0: performance.now() };
      invalidate();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // deploy clip (wings, antenna); reduced motion = final pose
  const mixer = useMemo(() => (inst ? new AnimationMixer(inst.object) : null), [inst]);
  const action = useRef<AnimationAction | null>(null);
  const playing = useRef(false);
  useEffect(() => {
    if (!mixer || !inst || !v.deployClip) return;
    const clip = inst.clips.find((c) => c.name === v.deployClip);
    if (!clip) return;
    const a = mixer.clipAction(clip);
    a.setLoop(LoopOnce, 1);
    a.clampWhenFinished = true;
    action.current = a;
    a.reset();
    a.time = deployed ? clip.duration : 0;
    a.paused = true;
    a.play();
    mixer.update(0);
    invalidate();
    return () => {
      mixer.stopAllAction();
      action.current = null;
    };
  }, [mixer, inst]); // eslint-disable-line react-hooks/exhaustive-deps
  const lastSeq = useRef(deploySeq);
  useEffect(() => {
    const a = action.current;
    if (!a || !mixer || lastSeq.current === deploySeq) return;
    lastSeq.current = deploySeq;
    const dur = a.getClip().duration;
    if (reducedMotion()) {
      a.paused = true;
      a.time = deployed ? dur : 0;
      mixer.update(0);
      invalidate();
      return;
    }
    a.paused = false;
    a.timeScale = deployed ? 1 : -1.6;
    a.time = deployed ? Math.min(a.time, dur) : Math.max(a.time, 0.0001);
    a.play();
    playing.current = true;
    invalidate();
  }, [deploySeq, deployed, mixer, invalidate]);

  useEffect(() => {
    if (primary && inst) useHangarFeed.setState((s) => ({ rendered: { ...s.rendered, [slot]: inst.rendered } }));
  }, [primary, inst, slot]);

  useFrame((_, dt) => {
    const g = outer.current;
    const n = inner.current;
    if (!g || !n) return;
    let busy = false;
    // exploded offset ease
    const k = reducedMotion() ? 1 : 1 - Math.exp(-dt * 9);
    offset.current.lerp(offsetTarget, k);
    if (offset.current.distanceToSquared(offsetTarget) > 1e-8) busy = true;
    else offset.current.copy(offsetTarget);
    // rotation ease (rotate/flip are visual, eased 220 ms)
    qNow.current.slerp(orient, reducedMotion() ? 1 : 1 - Math.exp(-dt * 14));
    if (qNow.current.angleTo(orient) > 1e-3) busy = true;
    else qNow.current.copy(orient);
    n.quaternion.copy(qNow.current);
    // install travel and seat
    const p = offset.current.clone();
    if (travel.current) {
      const t = Math.min(1, (performance.now() - travel.current.t0) / 420);
      p.add(travel.current.from.clone().multiplyScalar(1 - easeSeat(t)));
      if (t >= 1) travel.current = null;
      busy = true;
    }
    g.position.copy(p);
    if (mixer && playing.current) {
      mixer.update(Math.min(dt, 0.05));
      const a = action.current;
      if (a && (a.paused || (a.timeScale > 0 && a.time >= a.getClip().duration) || (a.timeScale < 0 && a.time <= 0))) playing.current = false;
      busy = true;
    }
    if (busy) invalidate();
  });

  if (!inst) return null;
  return (
    <group position={v3(socket.transform.position)} quaternion={q4(socket.transform.quaternion)}>
      <group
        ref={outer}
        visible={!held}
        onPointerDown={(e) => {
          if (e.button !== 0 && e.pointerType === 'mouse') return;
          e.stopPropagation();
          setControls(false);
          dragBus.pressed = install.partId;
          beginPress({
            source: { kind: 'installed', slot },
            clientX: e.clientX,
            clientY: e.clientY,
            onTap: () => {
              setControls(true);
              selectInstalled(slot);
            },
            onDragChange: (d) => {
              if (!d) setControls(true);
            },
          });
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = 'grab';
        }}
        onPointerOut={() => {
          document.body.style.cursor = '';
        }}
      >
        <group ref={inner}>
          <primitive object={inst.object} />
        </group>
      </group>
    </group>
  );
}

/** A removed part lifts out along its socket normal and fades (state change made visible). */
function Departing({ partId, socket, step, flip, onDone }: { partId: string; socket: SocketSpec; step: number; flip: boolean; onDone: () => void }): React.JSX.Element | null {
  const invalidate = useThree((s) => s.invalidate);
  const inst = useMemo(() => makePart(partId), [partId]);
  const g = useRef<Group>(null);
  const t0 = useRef(performance.now());
  const mats = useRef<Material[]>([]);
  useEffect(() => {
    if (!inst) return;
    // fade on cloned materials only: the GLB's shared materials stay untouched
    inst.object.traverse((o) => {
      const m = o as Mesh;
      if (m.isMesh && m.material) {
        const c = (Array.isArray(m.material) ? m.material : [m.material]).map((x) => {
          const y = x.clone();
          y.transparent = true;
          mats.current.push(y);
          return y;
        });
        m.material = Array.isArray(m.material) ? c : c[0]!;
      }
    });
    invalidate();
    return () => {
      for (const m of mats.current) m.dispose();
      if (inst.fallback) disposeObject3D(inst.object);
    };
  }, [inst, invalidate]);
  useFrame(() => {
    const t = Math.min(1, (performance.now() - t0.current) / 360);
    if (g.current) g.current.position.set(0, easeOut(t) * 0.1, 0);
    for (const m of mats.current) (m as MeshStandardMaterial).opacity = 1 - t;
    if (t >= 1) onDone();
    else invalidate();
  });
  if (!inst || reducedMotion()) {
    queueMicrotask(onDone);
    return null;
  }
  const v = partVisual(partId)!;
  return (
    <group position={v3(socket.transform.position)} quaternion={q4(socket.transform.quaternion)}>
      <group ref={g} quaternion={oq(stepsOf(v)[step] ?? 0, flip)}>
        <primitive object={inst.object} />
      </group>
    </group>
  );
}

function Craft({ status, setControls }: { status: Record<string, string>; setControls: (on: boolean) => void }): React.JSX.Element {
  const doc = useAssembly((s) => s.doc);
  const ui = useAssembly((s) => s.ui);
  const ff = doc.formFactor;
  const focusInternal = (ui.held && isInternalSlot(partVisual(ui.held.partId)?.slot ?? '', ff)) || (ui.selected && isInternalSlot(ui.selected, ff));
  const shellVisible = !ui.hideShell && !ui.exploded && !focusInternal;
  const frameStatus = status[CATALOG.frames[ff].glb] ?? 'loading';

  // removed parts animate out
  const prev = useRef(doc);
  const [departing, setDeparting] = useState<{ key: number; partId: string; socket: SocketSpec; step: number; flip: boolean }[]>([]);
  const seq = useRef(0);
  useEffect(() => {
    const before = prev.current;
    prev.current = doc;
    if (before.formFactor !== doc.formFactor) return;
    const gone: typeof departing = [];
    for (const s of SLOTS) {
      const a = before.installed[s];
      const b = doc.installed[s];
      if (a && !b) for (const sock of socketsFor(ff, s)) gone.push({ key: ++seq.current, partId: a.partId, socket: sock, step: a.step, flip: a.flip });
    }
    if (gone.length) setDeparting((d) => [...d, ...gone]);
  }, [doc, ff]);
  useEffect(() => {
    useHangarFeed.setState((s) => {
      const r = { ...s.rendered };
      for (const sl of SLOTS) if (!doc.installed[sl]) delete r[sl];
      return { rendered: r };
    });
  }, [doc]);

  return (
    <group>
      <FrameModel ff={ff} shellVisible={shellVisible} status={frameStatus} />
      {SLOTS.map((slot) => {
        const ins = doc.installed[slot];
        if (!ins) return null;
        const st = status[partVisual(ins.partId)?.glb ?? ''] ?? 'loading';
        return socketsFor(ff, slot).map((sock, i) => (
          <PartOnSocket
            key={`${ff}-${slot}-${sock.id}-${ins.partId}`}
            slot={slot}
            socket={sock}
            install={ins}
            exploded={ui.exploded}
            deployed={ui.deployed}
            deploySeq={ui.deploySeq}
            status={st}
            selected={ui.selected === slot}
            held={ui.held?.from === slot}
            primary={i === 0}
            setControls={setControls}
          />
        ));
      })}
      {departing.map((d) => (
        <Departing key={d.key} partId={d.partId} socket={d.socket} step={d.step} flip={d.flip} onDone={() => setDeparting((x) => x.filter((y) => y.key !== d.key))} />
      ))}
    </group>
  );
}

// ---------------------------------------------------------------------------------------------
// Sockets: emissive rings (bloom) + HTML buttons (keyboard, tap, screen readers)

type SocketState = 'idle' | 'empty' | 'valid' | 'occupied' | 'wrong' | 'selected';

const RING_GEO = new TorusGeometry(0.014, 0.0013, 8, 40);
const TICK_GEO = new PlaneGeometry(0.0016, 0.007);

function SocketMarker({ socket, state, hover, label, onActivate, flashSeq }: { socket: SocketSpec; state: SocketState; hover: boolean; label: string; onActivate: () => void; flashSeq: number }): React.JSX.Element {
  const invalidate = useThree((s) => s.invalidate);
  const n = useMemo(() => socketNormal(socket), [socket]);
  const pos = useMemo(() => v3(socket.transform.position).add(n.clone().multiplyScalar(0.004)), [socket, n]);
  const q = useMemo(() => new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), n), [n]);
  const mat = useMemo(() => new MeshStandardMaterial({ color: '#0d1016', emissive: new Color('#93a6ff'), emissiveIntensity: 0, roughness: 0.4, metalness: 0.2, side: DoubleSide, transparent: true }), []);
  useEffect(() => () => mat.dispose(), [mat]);
  const g = useRef<Group>(null);
  const flash = useRef({ seq: flashSeq, t0: 0 });
  useFrame(() => {
    // ring colour and strength by state (shape and label carry the same information)
    const base: Record<SocketState, [string, number, number]> = {
      idle: ['#c9a15a', 0.0, 0.0],
      empty: ['#ff8a5c', 1.6, 0.9],
      valid: ['#93a6ff', hover ? 6 : 3.2, 1],
      occupied: ['#c9a15a', 1.0, 0.7],
      wrong: ['#5b6170', 0.0, 0.0],
      selected: ['#e8c983', 2.4, 1],
    };
    const [col, inten, op] = base[state];
    let i = inten;
    let s = hover && state === 'valid' ? 1.35 : 1;
    if (flash.current.seq !== flashSeq) flash.current = { seq: flashSeq, t0: performance.now() };
    const ft = (performance.now() - flash.current.t0) / 650;
    if (flash.current.t0 && ft < 1 && !reducedMotion()) {
      i = Math.max(i, 7 * (1 - ft));
      s = 1 + 0.6 * easeOut(ft);
      mat.emissive.set('#e8c983');
      mat.opacity = 1 - ft * 0.5;
      invalidate();
    } else {
      mat.emissive.set(col);
      mat.opacity = op;
    }
    mat.emissiveIntensity = i;
    if (g.current) {
      g.current.scale.setScalar(s);
      g.current.visible = mat.opacity > 0.01;
    }
  });
  const showTicks = state === 'valid';
  return (
    <group position={pos} quaternion={q}>
      <group ref={g}>
        <mesh geometry={RING_GEO} material={mat} />
        {showTicks &&
          [0, 1, 2, 3].map((k) => (
            <mesh key={k} geometry={TICK_GEO} material={mat} rotation={[0, 0, (k * Math.PI) / 2]} position={[Math.sin((k * Math.PI) / 2) * -0.021, Math.cos((k * Math.PI) / 2) * 0.021, 0]} />
          ))}
      </group>
      <Html center zIndexRange={[30, 10]} wrapperClass="hangar-socket-wrap">
        <button
          type="button"
          className={`hangar-socket hangar-socket--${state} ${hover ? 'hangar-socket--hover' : ''}`}
          data-socket={socket.id}
          data-slot={socket.slot}
          data-state={state}
          aria-label={label}
          onClick={onActivate}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <span className="hangar-socket-pin" aria-hidden="true">
            {state === 'valid' ? '+' : state === 'occupied' ? <LockGlyph /> : state === 'empty' ? '!' : <SlotIcon slot={socket.slot} />}
          </span>
          <span className="hangar-socket-text type-label" aria-hidden="true">
            {label}
          </span>
        </button>
      </Html>
    </group>
  );
}

function LockGlyph(): React.JSX.Element {
  return (
    <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
      <rect x="2.5" y="5.5" width="7" height="5" rx="1" fill="currentColor" />
      <path d="M4 5.5V4a2 2 0 0 1 4 0v1.5" fill="none" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  );
}

function SocketLayer(): React.JSX.Element {
  const { t, lang } = useI18n();
  const doc = useAssembly((s) => s.doc);
  const ui = useAssembly((s) => s.ui);
  const cue = useHangarFeed((s) => s.cue);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const ff = doc.formFactor;
  const sockets = CATALOG.frames[ff].sockets;
  const held = ui.held;
  const heldSlot = held ? (partVisual(held.partId)?.slot as PartSlot) : null;
  const [hover, setHover] = useState<string | null>(null);
  const shellHidden = ui.hideShell || ui.exploded;
  const name = (id: string) => partName(id, lang, id);

  const stateOf = (s: SocketSpec): SocketState => {
    const slot = s.slot as PartSlot;
    const occ = doc.installed[slot];
    if (held) {
      if (!s.accepts.includes(heldSlot ?? '')) return 'wrong';
      if (occ && held.from !== slot) return 'occupied';
      return 'valid';
    }
    if (ui.selected === slot) return 'selected';
    if (!occ) return 'empty';
    return 'idle';
  };

  // project sockets to screen each drawn frame; track the snap target while dragging
  const tmp = useMemo(() => new Vector3(), []);
  useFrame(() => {
    for (const s of sockets) {
      tmp.copy(v3(s.transform.position)).project(camera);
      const visible = tmp.z < 1 && Math.abs(tmp.x) <= 1.05 && Math.abs(tmp.y) <= 1.05;
      dragBus.sockets.set(s.id, { x: (tmp.x * 0.5 + 0.5) * size.width, y: (-tmp.y * 0.5 + 0.5) * size.height, visible });
    }
    for (const id of [...dragBus.sockets.keys()]) if (!sockets.some((s) => s.id === id)) dragBus.sockets.delete(id);
    const p = dragBus.pointer;
    const h = p && held ? socketAt(p.x, p.y) : null;
    dragBus.hover = h;
    if (h !== hover) setHover(h);
  });

  return (
    <group>
      {sockets.map((s) => {
        const slot = s.slot as PartSlot;
        const occ = doc.installed[slot];
        const st = stateOf(s);
        // internal mounts only show when the bay is open (shell hidden, exploded or the part is in hand)
        const internal = s.face === 'internal';
        if (internal && !shellHidden && !(held && heldSlot === slot) && ui.selected !== slot && st !== 'empty') return null;
        const slotName = t(`slot.${slot}`);
        const label =
          held && st === 'valid'
            ? t('hangar.install_here', { part: name(held.partId) })
            : st === 'occupied'
              ? `${t('hangar.mount_filled', { slot: slotName, part: name(occ!.partId) })}. ${t('hangar.socket_blocked')}`
              : st === 'wrong'
                ? t('hangar.mount_wrong', { slot: slotName, part: name(held!.partId) })
                : occ
                  ? t('hangar.mount_filled', { slot: slotName, part: name(occ.partId) })
                  : `${t('hangar.mount_empty', { slot: slotName })}. ${t('hangar.not_installed')}`;
        // panels have two wing mounts: the label goes on the first, both rings show
        const flashSeq = cue.kind === 'install' && cue.slot === slot ? cue.seq : 0;
        return (
          <SocketMarker
            key={s.id}
            socket={s}
            state={st}
            hover={hover === s.id}
            label={label}
            flashSeq={flashSeq}
            onActivate={() => {
              if (useAssembly.getState().ui.held) dropHeld(s.id, { from: dragBus.ghost ?? undefined });
              else {
                selectSlot(slot);
                if (useAssembly.getState().doc.installed[slot]) selectInstalled(slot);
              }
            }}
          />
        );
      })}
    </group>
  );
}

// ---------------------------------------------------------------------------------------------
// Ghost: the part in hand (translucent), following the pointer or parked at its mount

function Ghost(): React.JSX.Element | null {
  const held = useAssembly((s) => s.ui.held);
  const ff = useAssembly((s) => s.doc.formFactor);
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);
  const g = useRef<Group>(null);
  const inst = useMemo(() => (held ? makePart(held.partId) : null), [held?.partId]); // eslint-disable-line react-hooks/exhaustive-deps
  const mats = useRef<Material[]>([]);
  useEffect(() => {
    if (!inst) return;
    inst.object.traverse((o) => {
      const m = o as Mesh;
      if (m.isMesh && m.material) {
        const c = (Array.isArray(m.material) ? m.material : [m.material]).map((x) => {
          const y = x.clone() as MeshStandardMaterial;
          y.transparent = true;
          y.opacity = 0.62;
          y.depthWrite = false;
          if (y.emissive) {
            y.emissive = new Color('#93a6ff');
            y.emissiveIntensity = 0.18;
          }
          mats.current.push(y);
          return y;
        });
        m.material = Array.isArray(m.material) ? c : c[0]!;
      }
    });
    invalidate();
    return () => {
      for (const m of mats.current) m.dispose();
      mats.current = [];
      if (inst.fallback) disposeObject3D(inst.object);
    };
  }, [inst, invalidate]);

  const slot = held ? partVisual(held.partId)?.slot : undefined;
  const home = slot ? socketsFor(ff, slot)[0] : undefined;
  const v = held ? partVisual(held.partId) : undefined;
  const orient = useMemo(() => oq(v ? (stepsOf(v)[held!.step] ?? 0) : 0, !!held?.flip), [v, held]);
  const tmp = useMemo(() => ({ ray: new Vector3(), dir: new Vector3(), q: new Quaternion(), target: new Vector3(), pos: new Vector3() }), []);
  useFrame(() => {
    const node = g.current;
    if (!node || !held || !home) {
      dragBus.ghost = null;
      return;
    }
    const sq = q4(home.transform.quaternion);
    const sp = v3(home.transform.position);
    const snap = dragBus.hover ? CATALOG.frames[ff].sockets.find((s) => s.id === dragBus.hover) : undefined;
    if (held.via === 'drag') {
      const p = dragBus.pointer;
      const c = dragBus.canvas;
      if (!p || !c) {
        node.visible = false;
        return;
      }
      node.visible = true;
      if (snap && snap.accepts.includes(slot!)) {
        // snap preview: sits on the target mount, just proud of the face
        tmp.target.copy(v3(snap.transform.position)).add(socketNormal(snap).multiplyScalar(0.012));
        tmp.q.copy(q4(snap.transform.quaternion)).multiply(orient);
      } else {
        const r = c.getBoundingClientRect();
        const ndc = new Vector2(((p.x - r.left) / r.width) * 2 - 1, -((p.y - r.top) / r.height) * 2 + 1);
        tmp.ray.set(ndc.x, ndc.y, 0.5).unproject(camera).sub(camera.position).normalize();
        camera.getWorldDirection(tmp.dir);
        const planeD = tmp.dir.dot(new Vector3(0, frameCenterY(ff), 0).sub(camera.position));
        const tt = planeD / Math.max(tmp.ray.dot(tmp.dir), 1e-3);
        tmp.target.copy(camera.position).addScaledVector(tmp.ray, tt);
        tmp.q.copy(sq).multiply(orient);
      }
      node.position.lerp(tmp.target, 0.6);
      node.quaternion.slerp(tmp.q, 0.5);
      if (node.position.distanceToSquared(tmp.target) > 1e-8) invalidate();
    } else {
      // tap / keyboard: hover just outside its mount, so the player sees where it goes
      node.visible = true;
      tmp.target.copy(sp).add(socketNormal(home).multiplyScalar(home.face === 'internal' ? 0 : 0.085));
      if (home.face === 'internal') tmp.target.z += 0.17;
      tmp.q.copy(sq).multiply(orient);
      const k = reducedMotion() ? 1 : 0.25;
      node.position.lerp(tmp.target, k);
      node.quaternion.slerp(tmp.q, k);
      if (node.position.distanceToSquared(tmp.target) > 1e-8 || node.quaternion.angleTo(tmp.q) > 1e-3) invalidate();
    }
    dragBus.ghost = [node.position.x, node.position.y, node.position.z];
  });
  if (!inst || !held) return null;
  return (
    <group ref={g} position={home ? v3(home.transform.position).add(socketNormal(home).multiplyScalar(0.2)) : undefined}>
      <primitive object={inst.object} />
    </group>
  );
}

// ---------------------------------------------------------------------------------------------
// Camera: presets (eased), close-up on selection, free orbit

const PRESET_DIR: Record<ViewPreset, [number, number, number]> = {
  front: [0.18, 0.14, 1],
  top: [0, 1, 0.04],
  side: [1, 0.14, 0],
  orbit: [0.85, 0.36, 1],
};

function CameraRig({ controlsOn }: { controlsOn: boolean }): React.JSX.Element {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const controls = useRef<React.ComponentRef<typeof OrbitControls>>(null);
  const ff = useAssembly((s) => s.doc.formFactor);
  const view = useAssembly((s) => s.ui.view);
  const viewSeq = useAssembly((s) => s.ui.viewSeq);
  const selected = useAssembly((s) => s.ui.selected);
  const held = useAssembly((s) => s.ui.held);
  const doc = useAssembly((s) => s.doc);
  const anim = useRef<{ fromP: Vector3; toP: Vector3; fromT: Vector3; toT: Vector3; t0: number; dur: number } | null>(null);
  // The HUD panels overlay the canvas: centre the craft in the free stage area ([data-stage-hole])
  // with a projection view offset, and fit it to that area rather than to the whole canvas.
  const [hole, setHole] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const domEl = useThree((s) => s.gl.domElement);
  useLayoutEffect(() => {
    const c = domEl;
    const el = c?.closest('.hangar')?.querySelector<HTMLElement>('[data-stage-hole]');
    if (!c || !el) return undefined;
    const measure = () => {
      const cr = c.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      if (r.width < 40 || r.height < 40) return setHole(null);
      const next = { x: r.left - cr.left, y: r.top - cr.top, w: r.width, h: r.height };
      setHole((p) => (p && Math.abs(p.x - next.x) < 1 && Math.abs(p.y - next.y) < 1 && Math.abs(p.w - next.w) < 1 && Math.abs(p.h - next.h) < 1 ? p : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    ro.observe(c);
    return () => ro.disconnect();
  }, [domEl, size.width, size.height]);
  useLayoutEffect(() => {
    const W = size.width;
    const H = size.height;
    if (hole && W > 0 && H > 0) camera.setViewOffset(W, H, W / 2 - (hole.x + hole.w / 2), H / 2 - (hole.y + hole.h / 2), W, H);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    invalidate();
  }, [hole, size.width, size.height, camera, invalidate]);

  const goal = (): { pos: Vector3; target: Vector3 } => {
    const target = new Vector3(0, frameCenterY(ff), 0);
    const env = CATALOG.frames[ff].envelopeM;
    // fit the craft with its parts: about 72% of the free stage height (A18: >= 50% of the canvas)
    const h = (env[1] ?? 0.3) + 0.08;
    const w = Math.max(env[0] ?? 0.1, env[2] ?? 0.1) + 0.2;
    const aspect = size.width / Math.max(size.height, 1);
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    const fh = hole ? Math.max(0.5, hole.h / Math.max(size.height, 1)) : 0.9;
    const fw = hole ? Math.max(0.4, hole.w / Math.max(size.width, 1)) : 1;
    let dist = Math.max(h / (0.8 * fh) / 2 / tan, w / (0.8 * fw) / 2 / (tan * aspect));
    if (selected && !held) {
      const ins = doc.installed[selected];
      const sock = socketsFor(ff, selected)[0];
      const v = ins ? partVisual(ins.partId) : undefined;
      if (sock && v) {
        const b = v.boundsM.stowed;
        const c = v3([(b.min[0]! + b.max[0]!) / 2, (b.min[1]! + b.max[1]!) / 2, (b.min[2]! + b.max[2]!) / 2]).applyQuaternion(q4(sock.transform.quaternion)).add(v3(sock.transform.position));
        const n = sock.face === 'internal' ? new Vector3(0.35, 0.3, 1) : socketNormal(sock);
        const cur = camera.position.clone().sub(controls.current?.target ?? target).normalize();
        const dir = n.clone().multiplyScalar(0.6).add(cur.multiplyScalar(0.4)).normalize();
        // never straight down or up: keep a three-quarter look so the part reads as a solid
        if (Math.abs(dir.y) > 0.8) {
          dir.y = Math.sign(dir.y) * 0.8;
          const flat = Math.hypot(dir.x, dir.z) || 1;
          const k = Math.sqrt(1 - 0.64) / flat;
          dir.x = (dir.x || 0.6) * k;
          dir.z = (dir.z || 0.8) * k;
        }
        // close-up: the part fills about 40% of the free stage, never closer than the craft allows
        const md = Math.max(b.max[0]! - b.min[0]!, b.max[1]! - b.min[1]!, b.max[2]! - b.min[2]!, 0.04);
        dist = Math.min(0.9, Math.max(0.24, md / (0.3 * fh) / 2 / tan, md / (0.4 * fw) / 2 / (tan * aspect)));
        return { pos: c.clone().add(dir.normalize().multiplyScalar(dist)), target: c };
      }
    }
    const d = v3(PRESET_DIR[view]).normalize();
    return { pos: target.clone().add(d.multiplyScalar(dist)), target };
  };

  const start = (instant: boolean) => {
    const g = goal();
    const c = controls.current;
    if (instant || reducedMotion() || !c) {
      camera.position.copy(g.pos);
      c?.target.copy(g.target);
      camera.lookAt(g.target);
      c?.update();
      anim.current = null;
      invalidate();
      return;
    }
    anim.current = { fromP: camera.position.clone(), toP: g.pos, fromT: c.target.clone(), toT: g.target, t0: performance.now(), dur: 700 };
    invalidate();
  };

  const first = useRef(true);
  useLayoutEffect(() => {
    start(first.current);
    first.current = false;
    // refit when the free stage changes size (phone inspector row opening, window resize), not per pixel
  }, [ff, view, viewSeq, selected, hole ? Math.round(hole.w / 24) : -1, hole ? Math.round(hole.h / 24) : -1]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    camera.near = 0.01;
    camera.far = 30;
    camera.updateProjectionMatrix();
  }, [camera]);

  useFrame(() => {
    const a = anim.current;
    const c = controls.current;
    if (!a || !c) return;
    const t = Math.min(1, (performance.now() - a.t0) / a.dur);
    const k = easeInOut(t);
    camera.position.lerpVectors(a.fromP, a.toP, k);
    c.target.lerpVectors(a.fromT, a.toT, k);
    c.update();
    if (t >= 1) anim.current = null;
    invalidate();
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enabled={controlsOn}
      enableDamping={false}
      minDistance={0.12}
      maxDistance={2.6}
      maxPolarAngle={Math.PI * 0.94}
      onStart={() => {
        anim.current = null;
      }}
      onChange={() => invalidate()}
    />
  );
}
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// ---------------------------------------------------------------------------------------------
// Rack thumbnails: the real GLB variants, drawn in the rack pass inside the HTML rack cells

function RackItem({ partId, status }: { partId: string; status: string }): React.JSX.Element | null {
  const inst = useMemo(() => makePart(partId), [partId, status]); // eslint-disable-line react-hooks/exhaustive-deps
  useDisposeOnChange(inst);
  const g = useRef<Group>(null);
  const bg = useRef<Mesh>(null);
  const v = partVisual(partId)!;
  const center = useMemo(() => {
    const b = v.boundsM.stowed;
    return v3([(b.min[0]! + b.max[0]!) / 2, (b.min[1]! + b.max[1]!) / 2, (b.min[2]! + b.max[2]!) / 2]);
  }, [v]);
  const maxDim = useMemo(() => {
    const b = new Box3(v3(v.boundsM.stowed.min), v3(v.boundsM.stowed.max));
    const s = b.getSize(new Vector3());
    return Math.max(s.x, s.y, s.z, 0.02);
  }, [v]);
  const lift = useRef(0);
  const invalidate = useThree((s) => s.invalidate);
  useFrame((_, dt) => {
    const el = dragBus.rackCells.get(partId);
    const c = dragBus.canvas;
    const node = g.current;
    if (!node) return;
    if (!el || !c || !el.isConnected) {
      node.visible = false;
      if (bg.current) bg.current.visible = false;
      return;
    }
    const cr = c.getBoundingClientRect();
    const r = (el.querySelector('[data-thumb]') ?? el).getBoundingClientRect();
    const w = r.width;
    const h = r.height;
    const visible = w > 4 && h > 4 && r.bottom > cr.top && r.top < cr.bottom;
    node.visible = visible;
    const x = r.left - cr.left + w / 2;
    const y = r.top - cr.top + h / 2;
    const held = useAssembly.getState().ui.held;
    const inHand = held?.partId === partId && held.from === 'rack';
    const target = dragBus.pressed === partId ? 1 : 0;
    lift.current += (target - lift.current) * Math.min(1, dt * 18);
    if (Math.abs(target - lift.current) > 0.01) invalidate();
    const s = (Math.min(w, h) * 0.74 * (1 + lift.current * 0.08)) / maxDim;
    node.position.set(x, -y + lift.current * 4, 0);
    node.scale.setScalar(s);
    node.visible = visible && !inHand;
    if (bg.current) {
      bg.current.visible = visible;
      bg.current.position.set(x, -y, -600);
      bg.current.scale.set(w, h, 1);
    }
  });
  if (!inst) return null;
  return (
    <>
      <mesh ref={bg} geometry={PLANE} material={RACK_BG} />
      <group ref={g}>
        <group>
          <group rotation={[0.42, -0.62, 0]}>
            <group position={center.clone().multiplyScalar(-1)}>
              <primitive object={inst.object} />
            </group>
          </group>
        </group>
      </group>
    </>
  );
}
const PLANE = new PlaneGeometry(1, 1);
const RACK_BG = new MeshBasicMaterial({ color: new Color('#0c0f15'), toneMapped: false });

function RackLayer({ rackScene, rackCamera, status }: { rackScene: Scene; rackCamera: OrthographicCamera; status: Record<string, string> }): React.JSX.Element {
  const size = useThree((s) => s.size);
  const activeSlot = useAssembly((s) => s.ui.activeSlot);
  const scenarioId = useMission((s) => s.design.scenarioId);
  useLayoutEffect(() => {
    rackCamera.left = 0;
    rackCamera.right = size.width;
    rackCamera.top = 0;
    rackCamera.bottom = -size.height;
    rackCamera.near = -2000;
    rackCamera.far = 2000;
    rackCamera.position.set(0, 0, 0);
    rackCamera.updateProjectionMatrix();
  }, [rackCamera, size.width, size.height]);
  const ids = partsFor(activeSlot, scenarioId).map((p) => p.id);
  return createPortal(
    <>
      <ambientLight intensity={0.35} />
      <directionalLight position={[-300, 600, 800]} intensity={2.4} color={0xffe6c7} />
      <directionalLight position={[600, 100, 400]} intensity={0.8} color={0xb8d1ff} />
      <directionalLight position={[200, 400, -800]} intensity={1.4} color={0xffc98a} />
      {ids.map((id) => (
        <RackItem key={id} partId={id} status={status[partVisual(id)?.glb ?? ''] ?? 'loading'} />
      ))}
    </>,
    rackScene,
  );
}

// ---------------------------------------------------------------------------------------------

export interface HangarWorldProps {
  quality: Quality;
  onStatus: (s: Record<string, string>) => void;
}

export function HangarWorld({ quality, onStatus }: HangarWorldProps): React.JSX.Element {
  const status = useHangarModels();
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const [rackScene] = useState(() => new Scene());
  const [rackCamera] = useState(() => new OrthographicCamera(0, 1, 0, -1, -2000, 2000));
  const [controlsOn, setControlsOn] = useState(true);
  const ff = useAssembly((s) => s.doc.formFactor);
  useEffect(() => onStatus(status), [status, onStatus]);
  useEffect(() => {
    dragBus.canvas = gl.domElement;
    dragBus.invalidate = invalidate;
    return () => {
      if (dragBus.canvas === gl.domElement) dragBus.canvas = null;
      dragBus.invalidate = () => {};
    };
  }, [gl, invalidate]);
  // any store change re-draws (completed actions only; drags invalidate through the bus)
  useEffect(() => useAssembly.subscribe(() => invalidate()), [invalidate]);
  useEffect(() => useHangarFeed.subscribe(() => invalidate()), [invalidate]);
  return (
    <>
      <Pipeline quality={quality} rackScene={rackScene} rackCamera={rackCamera} />
      <StudioLights />
      <Stage ff={ff} quality={quality} />
      <Craft status={status} setControls={setControlsOn} />
      <SocketLayer />
      <Ghost />
      <CameraRig controlsOn={controlsOn} />
      <RackLayer rackScene={rackScene} rackCamera={rackCamera} status={status} />
    </>
  );
}

