// #spike3d: the Phase 1 3D test bench (dev and prod, linked nowhere). Everything under this file
// is in the lazy 3D chunk (A9). React state changes only on meaningful events (selection, pose,
// quality); transforms and animation run on refs inside the render loop.
import React, { Component, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { OrbitControls } from '@react-three/drei';
import type { WebGLRenderer } from 'three';
import { useI18n } from '../../i18n';
import { reducedMotion } from '../../format';
import { QUALITIES, useSettings, type Quality } from '../state/settingsStore';
import { DEBUG_3D, GameCanvas } from '../three/GameCanvas';
import { StudioLights } from '../three/StudioLights';
import { DebugProbe } from './DebugProbe';
import {
  FallbackSatellite,
  HIGHLIGHT_HEX,
  SatelliteModel,
  SELECTABLE_NODES,
  type DeployCommand,
  type NodeId,
  type Pose,
} from './SatelliteModel';
import './spike3d.css';

interface RendererStats {
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
  programs: number;
}

const readStats = (gl: WebGLRenderer): RendererStats => ({
  calls: gl.info.render.calls,
  triangles: gl.info.render.triangles,
  geometries: gl.info.memory.geometries,
  textures: gl.info.memory.textures,
  programs: gl.info.programs?.length ?? 0,
});

declare global {
  interface Window {
    /** Dev/test builds only (A11): never in the production bundle. */
    __spDebug?: { stats: () => RendererStats | null; setModelMounted: (on: boolean) => void };
  }
}

/** A GLB that fails to load shows a basic model and the §12.10 error.model line. */
class ModelBoundary extends Component<{ children: React.ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  componentDidCatch(): void {
    this.props.onError();
  }
  render(): React.ReactNode {
    return this.state.failed ? <FallbackSatellite /> : this.props.children;
  }
}

/**
 * Dev-only renderer stats, sampled twice a second in its own component so the canvas subtree never
 * re-renders for it, and only when a number changed (an idle scene must draw no frames).
 */
function StatsPanel({
  glRef,
  title,
  toggleLabel,
  onToggle,
}: {
  glRef: React.RefObject<WebGLRenderer | null>;
  title: string;
  toggleLabel: string;
  onToggle: () => void;
}): React.JSX.Element {
  const [stats, setStats] = useState<RendererStats | null>(null);
  useEffect(() => {
    const id = window.setInterval(() => {
      const next = glRef.current ? readStats(glRef.current) : null;
      setStats((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    }, 500);
    return () => window.clearInterval(id);
  }, [glRef]);
  return (
    <section className="spike3d__stats type-data" aria-label={title} data-testid="stats" dir="ltr">
      <h4 className="type-label">{title}</h4>
      {stats && (
        <dl>
          {(Object.keys(stats) as Array<keyof RendererStats>).map((k) => (
            <React.Fragment key={k}>
              <dt>{k}</dt>
              <dd data-stat={k}>{stats[k]}</dd>
            </React.Fragment>
          ))}
        </dl>
      )}
      <button type="button" className="sp-btn sp-btn--quiet" data-testid="toggle-model" onClick={onToggle}>
        {toggleLabel}
      </button>
    </section>
  );
}

export default function SpikeRoute({ onFallback }: { onFallback: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const quality = useSettings((s) => s.quality);
  const setQuality = useSettings((s) => s.setQuality);
  const [selected, setSelected] = useState<NodeId | null>(null);
  const [pose, setPose] = useState<Pose>('stowed');
  const [command, setCommand] = useState<DeployCommand | null>(null);
  const [nodes, setNodes] = useState<NodeId[]>([]);
  const [modelError, setModelError] = useState(false);
  const [modelMounted, setModelMounted] = useState(true);
  const glRef = useRef<WebGLRenderer | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => headingRef.current?.focus(), []);

  const onRenderer = useCallback((gl: WebGLRenderer | null) => {
    glRef.current = gl;
  }, []);
  const onNodes = useCallback((ids: NodeId[]) => setNodes(ids), []);
  const onPose = useCallback((p: Pose) => setPose(p), []);
  const onSelect = useCallback((id: NodeId) => setSelected((cur) => (cur === id ? null : id)), []);

  // dev-only test hook (A11)
  useEffect(() => {
    if (!DEBUG_3D) return undefined;
    window.__spDebug = {
      stats: () => (glRef.current ? readStats(glRef.current) : null),
      setModelMounted,
    };
    return () => {
      delete window.__spDebug;
    };
  }, []);

  useEffect(() => {
    if (modelMounted) setModelError(false);
    if (!modelMounted) {
      setNodes([]);
      setSelected(null);
      setPose('stowed');
      setCommand(null);
    }
  }, [modelMounted]);

  const moving = pose === 'deploying' || pose === 'stowing';
  const runDeploy = () =>
    setCommand((c) => ({ seq: (c?.seq ?? 0) + 1, to: pose === 'deployed' ? 'stowed' : 'deployed', instant: reducedMotion() }));

  const loaded = nodes.length > 0;
  const nameOf = (id: NodeId) => t(`node.${id}`);

  return (
    <section
      className="spike3d"
      aria-labelledby="spike3d-title"
      data-testid="spike3d"
      data-selected={selected ?? ''}
      data-pose={pose}
      data-model-nodes={nodes.join(' ')}
      data-quality={quality}
    >
      <header className="spike3d__head">
        <h2 id="spike3d-title" className="type-heading" tabIndex={-1} ref={headingRef}>
          {t('spike.title')}
        </h2>
        <p className="type-body">{t('spike.intro')}</p>
        <p className="type-small spike3d__help">
          {t('help.mouse_orbit')} {t('help.mouse_zoom')} {t('help.mouse_pan')} {t('help.touch_spike')}
        </p>
      </header>

      <div className="spike3d__stage">
        <GameCanvas label={t('spike.title')} onFallback={onFallback} onRenderer={onRenderer} camera={{ position: [0.62, 0.34, 0.8] }}>
          <StudioLights />
          <OrbitControls makeDefault target={[0, 0.07, 0]} enableDamping={false} minDistance={0.25} maxDistance={3} />
          {DEBUG_3D && <DebugProbe highlightHex={HIGHLIGHT_HEX} />}
          {modelMounted && (
            <ModelBoundary onError={() => setModelError(true)}>
              <Suspense fallback={null}>
                <SatelliteModel selected={selected} onSelect={onSelect} command={command} onPose={onPose} onNodes={onNodes} />
              </Suspense>
            </ModelBoundary>
          )}
        </GameCanvas>
        <div className="spike3d__overlay" aria-live="polite" data-testid="selection-label">
          {!loaded && modelMounted && !modelError ? t('loading.model') : selected ? t('spike.selected', { name: nameOf(selected) }) : t('spike.none_selected')}
        </div>
        {modelError && (
          <p className="spike3d__error type-small" role="status">
            {t('error.model')}
          </p>
        )}
      </div>

      <aside className="spike3d__panel" aria-label={t('spike.parts')}>
        <h3 className="type-label-l">{t('spike.parts')}</h3>
        <ul className="spike3d__nodes" data-testid="node-list">
          {SELECTABLE_NODES.map((id) => (
            <li key={id}>
              <button
                type="button"
                className={`sp-btn sp-btn--secondary spike3d__node ${selected === id ? 'sp-btn--pressed' : ''}`}
                aria-pressed={selected === id}
                data-node={id}
                disabled={!nodes.includes(id)}
                onClick={() => onSelect(id)}
              >
                {nameOf(id)}
              </button>
            </li>
          ))}
        </ul>

        <button type="button" className="sp-btn sp-btn--primary" data-testid="deploy" disabled={!loaded || moving} onClick={runDeploy}>
          {pose === 'deployed' ? t('spike.stow') : t('spike.deploy')}
        </button>
        <p className="type-small" aria-live="polite" data-testid="pose">
          {pose === 'deployed' ? t('spike.deployed') : ''}
        </p>

        <label className="spike3d__quality type-label">
          {t('settings.quality')}
          <select value={quality} onChange={(e) => setQuality(e.target.value as Quality)} data-testid="quality">
            {QUALITIES.map((q) => (
              <option key={q} value={q}>
                {t(`settings.quality_${q}`)}
              </option>
            ))}
          </select>
        </label>

        <button type="button" className="sp-btn sp-btn--quiet" onClick={onFallback}>
          {t('spike.back')}
        </button>

        {DEBUG_3D && (
          <StatsPanel
            glRef={glRef}
            title={t('spike.stats')}
            toggleLabel={modelMounted ? t('spike.unload') : t('spike.load')}
            onToggle={() => setModelMounted((m) => !m)}
          />
        )}
      </aside>
    </section>
  );
}
