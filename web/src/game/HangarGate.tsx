// Build screen switch (rebuild Phase 2B). Main chunk, imports no three.js code (A9).
// WebGL2 and not #classic: the lazy 3D hangar. Otherwise, or if the 3D chunk fails, the 2D
// equipment bay that shipped in v1.0.1 (A10). The player can switch either way; the choice is
// remembered for the session.
import React, { Component, Suspense, lazy, useEffect, useState } from 'react';
import { useI18n } from '../i18n';
import { detectWebGL2 } from './three/webgl';
import { useHangarStatus } from './state/hangarStatus';
import './game.css';

const HangarScene = lazy(() => import('./scenes/HangarScene'));
const MODE_KEY = 'sp-build-mode';

const isClassic = (): boolean => {
  if (window.location.hash === '#classic') return true;
  try {
    return window.sessionStorage.getItem(MODE_KEY) === '2d';
  } catch {
    return false;
  }
};
const remember = (mode: '2d' | '3d'): void => {
  try {
    window.sessionStorage.setItem(MODE_KEY, mode);
  } catch {
    /* storage blocked: the switch still works for this visit */
  }
};

class HangarBoundary extends Component<{ children: React.ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  componentDidCatch(): void {
    this.props.onError();
  }
  render(): React.ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}

export function HangarGate({ classic }: { classic: React.ReactNode }): React.JSX.Element {
  const { t } = useI18n();
  const [webgl2] = useState(() => detectWebGL2());
  const [mode, setMode] = useState<'2d' | '3d'>(() => (webgl2 && !isClassic() ? '3d' : '2d'));
  const [failed, setFailed] = useState<string | null>(null);
  const show3d = webgl2 && mode === '3d' && !failed;
  // the 2D bay always holds a full design: nothing gates Launch there
  useEffect(() => {
    if (!show3d) useHangarStatus.setState({ missing: [] }); // the stamp stays: the hangar uses it to see 2D changes
  }, [show3d]);

  const to2d = (reason: string | null) => {
    remember('2d');
    setFailed(reason);
    setMode('2d');
  };
  if (show3d) {
    return (
      <HangarBoundary onError={() => to2d('error.webgl')}>
        <Suspense
          fallback={
            <p className="type-body hangar-boot" role="status">
              {t('loading.model')}
            </p>
          }
        >
          <HangarScene onFallback={() => to2d('error.webgl')} />
        </Suspense>
        <p className="hangar-switch">
          <button type="button" className="sp-btn sp-btn--quiet" data-testid="use-2d" onClick={() => to2d(null)}>
            {t('hangar.classic_bay')}
          </button>
        </p>
      </HangarBoundary>
    );
  }
  return (
    <>
      {failed && (
        <p className="type-small hangar-fallback-note" role="alert" data-testid="webgl-fallback">
          {t(failed)}
        </p>
      )}
      {webgl2 && (
        <p className="hangar-switch">
          <button
            type="button"
            className="sp-btn sp-btn--quiet"
            data-testid="use-3d"
            onClick={() => {
              remember('3d');
              setFailed(null);
              setMode('3d');
              if (window.location.hash === '#classic') window.history.replaceState(null, '', window.location.pathname + window.location.search);
            }}
          >
            {t('hangar.view_3d')}
          </button>
        </p>
      )}
      {classic}
    </>
  );
}
