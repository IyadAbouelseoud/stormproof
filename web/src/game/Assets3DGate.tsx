// #assets3d entry (rebuild Phase 2A art-review page). Main chunk, no three.js imports: checks WebGL2,
// then lazy-loads the preview route (A9). Families load lazily inside the route, one GLB each.
import React, { Suspense, lazy, useState } from 'react';
import { useI18n } from '../i18n';
import { ChunkBoundary, Fallback, goTo2D } from './Spike3DGate';
import { detectWebGL2 } from './three/webgl';
import './game.css';

const AssetsPreviewRoute = lazy(() => import('./assets/AssetsPreviewRoute'));

export function Assets3DGate(): React.JSX.Element {
  const { t } = useI18n();
  const [webgl2] = useState(() => detectWebGL2());
  if (!webgl2) return <Fallback messageKey="error.webgl" />;
  return (
    <ChunkBoundary>
      <Suspense fallback={<p className="type-body spike3d-loading" role="status">{t('loading.model')}</p>}>
        <AssetsPreviewRoute onFallback={goTo2D} />
      </Suspense>
    </ChunkBoundary>
  );
}
