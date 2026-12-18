// #spike3d entry (rebuild Phase 1). Lives in the main chunk and imports no three.js code:
// it checks WebGL2 first, then lazy-loads the 3D route (A9). No WebGL2: the §12.10 message and a
// button back to the current 2D UI.
import React, { Component, Suspense, lazy, useState } from 'react';
import { useI18n } from '../i18n';
import { detectWebGL2 } from './three/webgl';
import './game.css';

const SpikeRoute = lazy(() => import('./spike/SpikeRoute'));

/** Leaves the 3D view for the existing 7-screen flow. */
export const goTo2D = (): void => {
  window.location.hash = '';
};

export function Fallback({ messageKey }: { messageKey: string }): React.JSX.Element {
  const { t } = useI18n();
  return (
    <section className="spike3d-fallback" role="alert" data-testid="webgl-fallback">
      <p className="type-body">{t(messageKey)}</p>
      <button type="button" className="sp-btn sp-btn--primary" onClick={goTo2D}>
        {t('error.try_map')}
      </button>
    </section>
  );
}

/** A chunk that fails to load (offline before it was cached) must not leave a blank screen. */
/** A failed dynamic import (chunk not cached, offline) vs any other render error in the 3D route. */
const isChunkLoadError = (e: unknown): boolean =>
  e instanceof Error && (e.name === 'ChunkLoadError' || /dynamically imported module|Importing a module script failed|Failed to fetch/i.test(e.message));

export class ChunkBoundary extends Component<{ children: React.ReactNode }, { error: unknown }> {
  state: { error: unknown } = { error: null };
  static getDerivedStateFromError(error: unknown): { error: unknown } {
    return { error: error ?? new Error('unknown') };
  }
  render(): React.ReactNode {
    if (!this.state.error) return this.props.children;
    return <Fallback messageKey={isChunkLoadError(this.state.error) ? 'error.offline_missing' : 'error.webgl'} />;
  }
}

export function Spike3DGate(): React.JSX.Element {
  const { t } = useI18n();
  const [webgl2] = useState(() => detectWebGL2());
  if (!webgl2) return <Fallback messageKey="error.webgl" />;
  return (
    <ChunkBoundary>
      <Suspense fallback={<p className="type-body spike3d-loading" role="status">{t('loading.model')}</p>}>
        <SpikeRoute onFallback={goTo2D} />
      </Suspense>
    </ChunkBoundary>
  );
}
