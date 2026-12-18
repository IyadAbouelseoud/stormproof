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

function Fallback({ messageKey }: { messageKey: string }): React.JSX.Element {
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
class ChunkBoundary extends Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  render(): React.ReactNode {
    return this.state.failed ? <Fallback messageKey="error.offline_missing" /> : this.props.children;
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
