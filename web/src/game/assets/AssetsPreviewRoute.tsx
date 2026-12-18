// #assets3d: the owner's art-review page for the Phase 2A satellite asset family (lazy 3D chunk).
// One canvas shows every frame and every catalogue variant, grouped by family, with its exact id as an
// HTML label (A8: no troika text). Each family GLB loads lazily on its own; a family that fails shows
// basic stand-in models and the §12.10 error.model line. The accessible list mirrors what is rendered
// (A11: data-* attributes, not canvas pixels).
import React, { Component, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Html, OrbitControls, useGLTF } from '@react-three/drei';
import { AnimationMixer, LoopOnce, Vector3, type Group, type Object3D, type PerspectiveCamera, type WebGLRenderer } from 'three';
import partsVisual from '../../../../content/assembly/parts-visual.json';
import sockets from '../../../../content/assembly/sockets.json';
import { useI18n } from '../../i18n';
import { partName } from '../../content';
import { reducedMotion } from '../../format';
import { disposeObject3D } from '../three/dispose';
import { createFallbackMesh } from '../three/fallbackMeshes';
import { DEBUG_3D, GameCanvas, useContinuousFrames } from '../three/GameCanvas';
import { StudioLights } from '../three/StudioLights';
import './assets3d.css';

type Status = 'loading' | 'loaded' | 'fallback';
interface Bounds {
  min: number[];
  max: number[];
}
interface Item {
  id: string;
  node: string;
  /** Bounds that must fit the cell (deployables: their whole swept envelope). */
  fit: Bounds;
  stowed: Bounds;
  clip: string | null;
  fallbackId: string;
  triangles: number;
}
interface Block {
  key: string;
  glb: string;
  items: Item[];
}

const FAMILIES = ['camera', 'panels', 'battery', 'radio', 'computer', 'pointing', 'fuel'] as const;
const CELL_W = 0.3;
const CELL_H = 0.3;
const TITLE_H = 0.07;
const BLOCK_COLS = 4;
const BLOCK_GAP = 0.08;
const ITEM_FILL = 0.78; // largest item in a family spans this share of a cell
const YAW = -0.6; // three-quarter view of each item

const url = (rel: string) => `${import.meta.env.BASE_URL}${rel}`;

function buildBlocks(): Block[] {
  const frames: Block = {
    key: 'frames',
    glb: '',
    items: Object.entries(sockets.formFactors).map(([ff, f]) => ({
      id: `frame-${ff.toLowerCase()}`,
      node: f.node,
      fit: f.boundsM,
      stowed: f.boundsM,
      clip: null,
      fallbackId: 'fallback-battery',
      triangles: f.triangles,
    })),
  };
  const fams: Block[] = FAMILIES.map((slot) => {
    const parts = partsVisual.parts.filter((p) => p.slot === slot);
    return {
      key: slot,
      glb: parts[0]!.glb,
      items: parts.map((p) => ({
        id: p.partId,
        node: p.node,
        fit: (p.clearanceEnvelope as Bounds | null) ?? p.boundsM.stowed,
        stowed: p.boundsM.stowed,
        clip: p.deployClip,
        fallbackId: p.fallbackMeshId,
        triangles: p.triangles ?? 0,
      })),
    };
  });
  return [frames, ...fams];
}

const maxDim = (b: Bounds) => Math.max(...[0, 1, 2].map((i) => (b.max[i] ?? 0) - (b.min[i] ?? 0)));
const center = (b: Bounds) => [0, 1, 2].map((i) => ((b.max[i] ?? 0) + (b.min[i] ?? 0)) / 2) as [number, number, number];

interface Layout {
  blockCols: number;
  width: number;
  height: number;
  origins: Array<[number, number]>; // top-left of each block
}
function layout(blocks: Block[], blockCols: number): Layout {
  const bw = BLOCK_COLS * CELL_W;
  const bh = TITLE_H + CELL_H;
  const rows = Math.ceil(blocks.length / blockCols);
  const width = blockCols * bw + (blockCols - 1) * BLOCK_GAP;
  const height = rows * bh + (rows - 1) * BLOCK_GAP;
  const origins = blocks.map((_, i): [number, number] => {
    const c = i % blockCols;
    const r = Math.floor(i / blockCols);
    return [-width / 2 + c * (bw + BLOCK_GAP), height / 2 - r * (bh + BLOCK_GAP)];
  });
  return { blockCols, width, height, origins };
}

export type DeployPose = 'stowed' | 'deploying' | 'deployed' | 'stowing';
interface DeployCommand {
  seq: number;
  to: 'deployed' | 'stowed';
  instant: boolean;
}

/** One variant clone, centred in its cell, with its own deploy mixer. */
function PreviewItem({
  source,
  item,
  scale,
  position,
  command,
  showShell,
  onDone,
}: {
  source: Source | null; // null = stand-in model
  item: Item;
  scale: number;
  position: [number, number, number];
  command: DeployCommand | null;
  showShell: boolean;
  onDone: () => void;
}): React.JSX.Element {
  const invalidate = useThree((s) => s.invalidate);
  const [playing, setPlaying] = useState(false);
  useContinuousFrames(playing);
  const object = useMemo(() => {
    if (source) return source.object.clone(true);
    return createFallbackMesh(item.fallbackId, item.stowed);
  }, [source, item]);
  // stand-ins own their geometry; clones share the GLB's (disposed with the family)
  useEffect(() => (source ? undefined : () => void disposeObject3D(object)), [source, object]);

  const mixer = useMemo(() => new AnimationMixer(object), [object]);
  const clip = useMemo(() => {
    const anims = source?.animations ?? [];
    return item.clip ? (anims.find((a) => a.name === item.clip) ?? null) : null;
  }, [source, item.clip]);
  useFrame((_, dt) => {
    if (playing) mixer.update(Math.min(dt, 0.1));
  });

  useEffect(() => {
    const shell = object.getObjectByName('shell');
    if (shell) shell.visible = showShell;
    invalidate();
  }, [object, showShell, invalidate]);

  useEffect(() => {
    if (!command || !clip) return undefined;
    const action = mixer.clipAction(clip);
    action.setLoop(LoopOnce, 1);
    action.clampWhenFinished = true;
    action.reset();
    if (command.instant) {
      action.time = command.to === 'deployed' ? clip.duration : 0;
      action.paused = true;
      action.play();
      mixer.update(0);
      invalidate();
      onDone();
      return undefined;
    }
    action.timeScale = command.to === 'deployed' ? 1 : -1;
    action.time = command.to === 'deployed' ? 0 : clip.duration;
    action.play();
    setPlaying(true);
    const finished = () => {
      setPlaying(false);
      invalidate();
      onDone();
    };
    mixer.addEventListener('finished', finished);
    return () => mixer.removeEventListener('finished', finished);
  }, [command, clip, mixer]); // onDone/invalidate are stable
  useEffect(() => () => void mixer.stopAllAction(), [mixer]);

  const c = center(item.fit);
  return (
    <group position={position} rotation={[0, YAW, 0]} scale={scale}>
      <group position={[-c[0], -c[1], -c[2]]}>
        <primitive object={object} />
      </group>
    </group>
  );
}
type THREE_Clip = import('three').AnimationClip;
interface Source {
  object: Object3D;
  animations: THREE_Clip[];
}

function BlockTitle({ text, x, y }: { text: string; x: number; y: number }): React.JSX.Element {
  return (
    <Html position={[x, y, 0]} zIndexRange={[10, 0]} className="assets3d__html">
      <span className="assets3d__block-title type-label">{text}</span>
    </Html>
  );
}

interface BlockProps {
  block: Block;
  origin: [number, number];
  command: DeployCommand | null;
  showShell: boolean;
  onStatus: (ids: string[], status: Status) => void;
  onDone: () => void;
}

function cellPos(origin: [number, number], i: number): [number, number, number] {
  return [origin[0] + (i + 0.5) * CELL_W, origin[1] - TITLE_H - CELL_H * 0.46, 0];
}

function BlockItems({ block, origin, command, showShell, sources, onDone }: Omit<BlockProps, 'onStatus'> & { sources: Array<Source | null> }) {
  const scale = (CELL_W * ITEM_FILL) / Math.max(...block.items.map((it) => maxDim(it.fit)));
  return (
    <>
      {block.items.map((it, i) => {
        const pos = cellPos(origin, i);
        return (
          <React.Fragment key={it.id}>
            <PreviewItem source={sources[i] ?? null} item={it} scale={scale} position={pos} command={command} showShell={showShell} onDone={onDone} />
            <Html position={[pos[0], origin[1] - TITLE_H - CELL_H + 0.012, 0]} center zIndexRange={[10, 0]} className="assets3d__html">
              <span className="assets3d__label type-data" dir="ltr" data-label={it.id}>
                {it.id}
              </span>
            </Html>
          </React.Fragment>
        );
      })}
    </>
  );
}

/** Loads one GLB (meshopt, no Draco: A8) and hands out the variant roots. Frames: one GLB per item. */
function useVariantSources(urls: string[], nodes: string[]): { sources: Array<Source | null>; scenes: Group[] } {
  const gltfs = useGLTF(urls, false, true) as unknown as Array<{ scene: Group; animations: THREE_Clip[] }>;
  return useMemo(
    () => ({
      scenes: gltfs.map((g) => g.scene),
      sources: nodes.map((n, i) => {
        const g = gltfs[urls.length === 1 ? 0 : i]!;
        const object = g.scene.getObjectByName(n);
        return object ? { object, animations: g.animations } : null;
      }),
    }),
    [gltfs, nodes, urls.length],
  );
}

function LoadedBlock(props: BlockProps): React.JSX.Element {
  const { block, onStatus } = props;
  const urls = useMemo(
    () => (block.key === 'frames' ? Object.values(sockets.formFactors).map((f) => url(f.glb)) : [url(block.glb)]),
    [block],
  );
  const nodes = useMemo(() => block.items.map((it) => it.node), [block]);
  const { sources, scenes } = useVariantSources(urls, nodes);
  useEffect(() => {
    onStatus(
      block.items.filter((_, i) => sources[i]).map((it) => it.id),
      'loaded',
    );
    const missing = block.items.filter((_, i) => !sources[i]).map((it) => it.id);
    if (missing.length) onStatus(missing, 'fallback');
  }, [block, sources, onStatus]);
  // free the family's GPU resources when the page closes (deferred so a remount can reuse the cache)
  useEffect(
    () => () => {
      window.setTimeout(() => {
        for (const u of urls) useGLTF.clear(u);
        for (const sc of scenes) disposeObject3D(sc);
      }, 0);
    },
    [urls, scenes],
  );
  return <BlockItems {...props} sources={sources} />;
}

class FamilyBoundary extends Component<{ children: React.ReactNode; fallback: React.ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  componentDidCatch(): void {
    this.props.onError();
  }
  render(): React.ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function FamilyBlock(props: BlockProps & { title: string }): React.JSX.Element {
  const { block, origin, title, onStatus } = props;
  const fallback = <BlockItems {...props} sources={block.items.map(() => null)} />;
  return (
    <>
      <BlockTitle text={title} x={origin[0]} y={origin[1]} />
      <FamilyBoundary fallback={fallback} onError={() => onStatus(block.items.map((it) => it.id), 'fallback')}>
        <Suspense fallback={null}>
          <LoadedBlock {...props} />
        </Suspense>
      </FamilyBoundary>
    </>
  );
}

/** Fits the whole grid in view whenever the canvas changes size. */
function FitCamera({ width, height, target }: { width: number; height: number; target: Vector3 }): null {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  const controls = useThree((s) => s.controls) as unknown as { target: Vector3; update: () => void } | null;
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const aspect = size.width / Math.max(size.height, 1);
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    const dist = Math.max(height / 2 / tan, width / 2 / (tan * aspect)) * 1.06;
    const tilt = 0.12;
    camera.position.set(target.x, target.y + Math.sin(tilt) * dist, target.z + Math.cos(tilt) * dist);
    camera.near = dist / 50;
    camera.far = dist * 10;
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    if (controls) {
      controls.target.copy(target);
      controls.update();
    }
    invalidate();
  }, [camera, size.width, size.height, width, height, target, controls, invalidate]);
  return null;
}

interface RendererStats {
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
}
declare global {
  interface Window {
    __spAssets?: { stats: () => RendererStats | null };
  }
}

export default function AssetsPreviewRoute({ onFallback }: { onFallback: () => void }): React.JSX.Element {
  const { t, lang } = useI18n();
  const blocks = useMemo(buildBlocks, []);
  const allIds = useMemo(() => blocks.flatMap((b) => b.items.map((it) => it.id)), [blocks]);
  const [status, setStatus] = useState<Record<string, Status>>(() => Object.fromEntries(allIds.map((id) => [id, 'loading'])));
  const [pose, setPose] = useState<DeployPose>('stowed');
  const [command, setCommand] = useState<DeployCommand | null>(null);
  const [showShell, setShowShell] = useState(true);
  const [narrow, setNarrow] = useState(() => window.matchMedia('(max-width: 47.99rem)').matches);
  const pending = useRef(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const glRef = useRef<WebGLRenderer | null>(null);

  useEffect(() => headingRef.current?.focus(), []);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 47.99rem)');
    const on = () => setNarrow(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  useEffect(() => {
    if (!DEBUG_3D) return undefined;
    window.__spAssets = {
      stats: () =>
        glRef.current
          ? {
              calls: glRef.current.info.render.calls,
              triangles: glRef.current.info.render.triangles,
              geometries: glRef.current.info.memory.geometries,
              textures: glRef.current.info.memory.textures,
            }
          : null,
    };
    return () => {
      delete window.__spAssets;
    };
  }, []);

  const onStatus = useCallback((ids: string[], s: Status) => {
    setStatus((cur) => {
      const next = { ...cur };
      for (const id of ids) if (next[id] !== 'fallback') next[id] = s;
      return next;
    });
  }, []);
  const deployables = useMemo(() => blocks.flatMap((b) => b.items).filter((it) => it.clip).length, [blocks]);
  const onDone = useCallback(() => {
    pending.current -= 1;
    if (pending.current <= 0) setPose((p) => (p === 'deploying' ? 'deployed' : p === 'stowing' ? 'stowed' : p));
  }, []);
  const runDeploy = () => {
    const to = pose === 'deployed' ? 'stowed' : 'deployed';
    const instant = reducedMotion();
    pending.current = deployables;
    setPose(instant ? to : to === 'deployed' ? 'deploying' : 'stowing');
    setCommand((c) => ({ seq: (c?.seq ?? 0) + 1, to, instant }));
  };

  const grid = useMemo(() => layout(blocks, narrow ? 1 : 2), [blocks, narrow]);
  const target = useMemo(() => new Vector3(0, 0, 0), []);
  const titleOf = (b: Block) => (b.key === 'frames' ? t('assets3d.frames') : t(`slot.${b.key}`));
  const nameOf = (id: string) => (id.startsWith('frame-') ? t(`hangar.frame.${id.slice(6)}`) : partName(id, lang, id));
  const loadedIds = allIds.filter((id) => status[id] === 'loaded');
  const anyFallback = allIds.some((id) => status[id] === 'fallback');
  const moving = pose === 'deploying' || pose === 'stowing';
  const allSettled = allIds.every((id) => status[id] !== 'loading');

  return (
    <section
      className={`assets3d ${narrow ? 'assets3d--scroll' : ''}`}
      aria-labelledby="assets3d-title"
      data-testid="assets3d"
      data-pose={pose}
      data-loaded={loadedIds.join(' ')}
      data-settled={allSettled ? 'true' : 'false'}
      data-shell={showShell ? 'shown' : 'hidden'}
    >
      <header className="assets3d__head">
        <h2 id="assets3d-title" className="type-heading" tabIndex={-1} ref={headingRef}>
          {t('assets3d.title')}
        </h2>
        <p className="type-body">{t('assets3d.intro')}</p>
        <div className="assets3d__actions">
          <button type="button" className="sp-btn sp-btn--primary" data-testid="deploy" disabled={!allSettled || moving} onClick={runDeploy}>
            {pose === 'deployed' ? t('assets3d.stow') : t('hangar.deploy')}
          </button>
          <button type="button" className="sp-btn sp-btn--secondary" data-testid="shell" aria-pressed={!showShell} onClick={() => setShowShell((s) => !s)}>
            {showShell ? t('hangar.hide_shell') : t('hangar.show_shell')}
          </button>
          <button type="button" className="sp-btn sp-btn--quiet" onClick={onFallback}>
            {t('spike.back')}
          </button>
        </div>
        <p className="type-small" aria-live="polite" data-testid="pose">
          {pose === 'deployed' ? t('assets3d.deployed') : ''}
        </p>
        {anyFallback && (
          <p className="assets3d__error type-small" role="status">
            {t('error.model')}
          </p>
        )}
        {narrow && <p className="type-small assets3d__hint">{t('assets3d.scroll_hint')}</p>}
      </header>

      <div className="assets3d__stage" style={{ ['--grid-aspect' as string]: String(grid.width / grid.height) }}>
        <GameCanvas label={t('assets3d.title')} onFallback={onFallback} onRenderer={(gl) => (glRef.current = gl)} camera={{ position: [0, 0.3, 3], fov: 30 }}>
          <StudioLights />
          {!narrow && <OrbitControls makeDefault enableDamping={false} minDistance={0.3} maxDistance={8} />}
          <FitCamera width={grid.width} height={grid.height} target={target} />
          {blocks.map((b, i) => (
            <FamilyBlock key={b.key} block={b} origin={grid.origins[i]!} title={titleOf(b)} command={command} showShell={showShell} onStatus={onStatus} onDone={onDone} />
          ))}
        </GameCanvas>
      </div>

      <aside className="assets3d__list" aria-label={t('assets3d.list')}>
        <h3 className="type-label-l">{t('assets3d.list')}</h3>
        {blocks.map((b) => (
          <section key={b.key} className="assets3d__group">
            <h4 className="type-label">{titleOf(b)}</h4>
            <ul data-testid={`list-${b.key}`}>
              {b.items.map((it) => (
                <li key={it.id} data-id={it.id} data-status={status[it.id]} data-clip={it.clip ?? ''}>
                  <span className="type-data" dir="ltr">
                    {it.id}
                  </span>{' '}
                  <span>{nameOf(it.id)}</span>{' '}
                  <span className="type-small assets3d__meta">
                    {t(`assets3d.status_${status[it.id]}`)} · <bdi dir="ltr">{t('assets3d.triangles', { n: it.triangles })}</bdi>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </aside>
    </section>
  );
}
