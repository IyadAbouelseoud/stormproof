// The one WebGL canvas for the whole game. Every scene mounts inside it (core/Stage.tsx).
// - DPR clamp comes from the quality setting (settingsStore). Tone mapping, exposure, environment and
//   lights belong to look/LookRig; nothing here touches them after the context is made.
// - `live` (the game): frames run all the time and the context is never rebuilt when quality changes.
//   Without it (the old #classic 3D bay) the canvas draws on demand; useContinuousFrames asks for more.
// - webglcontextlost: preventDefault, pause, show error.webgl_lost with Restore / 2D buttons;
//   webglcontextrestored: re-mount the scene.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import type { WebGLRenderer } from 'three';
import { useI18n } from '../../i18n';
import { dotsFor, qualityProfile, readDeviceHints, useSettings } from '../state/settingsStore';
import { useSteady } from './steady';

/** Dev/test builds only: Vite replaces MODE statically, so the production bundle drops this code. */
export const DEBUG_3D = import.meta.env.DEV || import.meta.env.MODE === 'test';

interface FrameloopApi {
  acquire: () => () => void;
}
const FrameloopCtx = createContext<FrameloopApi | null>(null);

/** Render continuously while `active` is true (e.g. during an animation); demand rendering otherwise. */
export function useContinuousFrames(active: boolean): void {
  const api = useContext(FrameloopCtx);
  useEffect(() => {
    if (!active || !api) return undefined;
    return api.acquire();
  }, [active, api]);
}

export interface GameCanvasProps {
  children: React.ReactNode;
  /** Leave 3D for the existing 2D UI. */
  onFallback: () => void;
  /** Accessible name of the canvas region. */
  label: string;
  /** Receives the renderer once created (null when the canvas unmounts). */
  onRenderer?: (gl: WebGLRenderer | null) => void;
  camera?: { position: [number, number, number]; fov?: number; near?: number; far?: number };
  className?: string;
  /** A click on the canvas that hit no 3D object (R3F onPointerMissed). */
  onPointerMissed?: (e: MouseEvent) => void;
  /** 'img' for a picture; 'group' when the scene holds focusable HTML (hangar socket buttons). */
  role?: 'img' | 'group';
  /** The game: continuous frames, shadows on, opaque, one context for the session. */
  live?: boolean;
  /** Text of the lost-context notice; defaults to the #classic dictionary. */
  lostText?: { body: string; restore: string; leave: string };
}

interface LossWatchProps {
  onLost: () => void;
  onRestored: () => void;
  onRenderer?: (gl: WebGLRenderer | null) => void;
}

/** Hooks the context-loss events on the live renderer's canvas. */
function LossWatch({ onLost, onRestored, onRenderer }: LossWatchProps): null {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    const el = gl.domElement;
    const lost = (e: Event) => {
      e.preventDefault(); // tells the browser we want the context back
      onLost();
    };
    const restored = () => onRestored();
    el.addEventListener('webglcontextlost', lost, false);
    el.addEventListener('webglcontextrestored', restored, false);
    onRenderer?.(gl);
    return () => {
      el.removeEventListener('webglcontextlost', lost, false);
      el.removeEventListener('webglcontextrestored', restored, false);
      onRenderer?.(null);
    };
  }, [gl, onLost, onRestored, onRenderer]);
  return null;
}

export function GameCanvas({ children, onFallback, label, onRenderer, camera, className, onPointerMissed, role = 'img', live = false, lostText }: GameCanvasProps): React.JSX.Element {
  const { t } = useI18n();
  const quality = useSettings((s) => s.level);
  const hints = useMemo(readDeviceHints, []);
  const profile = qualityProfile(quality, hints);
  const share = useSteady((s) => s.share);
  const [win, setWin] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  useEffect(() => {
    if (!live) return undefined;
    const on = (): void => setWin({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, [live]);
  const dots = dotsFor(quality, hints, win.w, win.h);

  const [lost, setLost] = useState(false);
  const [sceneGen, setSceneGen] = useState(0); // bump = re-mount the scene inside the same canvas
  const [canvasGen, setCanvasGen] = useState(0); // bump = a brand-new canvas and context
  const [continuous, setContinuous] = useState(0);
  const glRef = useRef<WebGLRenderer | null>(null);
  const restoreTimer = useRef<number | undefined>(undefined);
  const wrapRef = useRef<HTMLDivElement>(null);
  const restoreBtn = useRef<HTMLButtonElement>(null);
  const hadFocus = useRef(false);

  const frameloopApi = useMemo<FrameloopApi>(
    () => ({
      acquire: () => {
        setContinuous((n) => n + 1);
        let released = false;
        return () => {
          if (released) return;
          released = true;
          setContinuous((n) => Math.max(0, n - 1));
        };
      },
    }),
    [],
  );

  const handleRenderer = useCallback(
    (gl: WebGLRenderer | null) => {
      glRef.current = gl;
      onRenderer?.(gl);
    },
    [onRenderer],
  );
  const handleLost = useCallback(() => setLost(true), []);
  const handleRestored = useCallback(() => {
    window.clearTimeout(restoreTimer.current);
    setLost(false);
    setSceneGen((g) => g + 1);
  }, []);

  const restore = () => {
    // Ask the browser for the context back; if it does not come back, start a fresh canvas.
    try {
      glRef.current?.forceContextRestore();
    } catch {
      /* extension missing: fall through to the fresh canvas */
    }
    window.clearTimeout(restoreTimer.current);
    restoreTimer.current = window.setTimeout(() => {
      setLost(false);
      setCanvasGen((g) => g + 1);
    }, 1200);
  };
  useEffect(() => () => window.clearTimeout(restoreTimer.current), []);
  // focus: the Restore button when the view pauses; back to the canvas region once it is restored
  useEffect(() => {
    if (lost) {
      restoreBtn.current?.focus();
      hadFocus.current = true;
    } else if (hadFocus.current) {
      hadFocus.current = false;
      wrapRef.current?.focus();
    }
  }, [lost]);

  // antialias is a context attribute: changing it needs a new context, so it is part of the key
  const [firstAntialias] = useState(profile.antialias);
  const antialias = live ? firstAntialias : profile.antialias;
  const canvasKey = `${canvasGen}-${antialias ? 'aa' : 'noaa'}`;

  return (
    <div ref={wrapRef} tabIndex={-1} className={`game-canvas ${className ?? ''}`} data-testid="game-canvas" data-lost={lost ? 'true' : 'false'}>
      <Canvas
        key={canvasKey}
        aria-label={label}
        role={role}
        dpr={live ? dots * share : profile.dpr}
        frameloop={lost ? 'never' : live || continuous > 0 ? 'always' : 'demand'}
        shadows={live ? 'percentage' : false}
        gl={{ antialias, powerPreference: 'high-performance', alpha: !live }}
        camera={{ position: camera?.position ?? [0.6, 0.35, 0.75], fov: camera?.fov ?? 35, near: camera?.near ?? 0.01, far: camera?.far ?? 50 }}
        style={{ touchAction: 'none' }}
        onPointerMissed={onPointerMissed}
      >
        <LossWatch onLost={handleLost} onRestored={handleRestored} onRenderer={handleRenderer} />
        <FrameloopCtx.Provider value={frameloopApi}>
          <group key={sceneGen}>{children}</group>
        </FrameloopCtx.Provider>
      </Canvas>
      {lost && (
        <div className="game-canvas__lost" role="alert" data-testid="webgl-lost">
          <p className="type-body">{lostText?.body ?? t('error.webgl_lost')}</p>
          <div className="game-canvas__actions">
            <button type="button" ref={restoreBtn} className="sp-btn sp-btn--primary" onClick={restore}>
              {lostText?.restore ?? t('error.restore')}
            </button>
            <button type="button" className="sp-btn sp-btn--secondary" onClick={onFallback}>
              {lostText?.leave ?? t('error.try_map')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
