// Satellite hangar (rebuild Phase 2B): the Build screen's main view when WebGL2 is available.
// Lazy 3D chunk. Mounts the one GameCanvas with the hangar world, and the HTML layer over it.
// Keyboard (brief §12.11): Tab through rack, mounts and tools; Enter picks or installs; arrows rotate;
// F flips; Delete removes; Escape cancels; Ctrl+Z / Ctrl+Shift+Z (or Ctrl+Y) undo and redo.
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { PartSlot } from '@stormproof/engine';
import { useI18n } from '../../i18n';
import { useMission } from '../../store';
import { GameCanvas, DEBUG_3D } from '../three/GameCanvas';
import { useSettings } from '../state/settingsStore';
import { useAssembly } from '../state/assemblyStore';
import { stampOf, useHangarStatus } from '../state/hangarStatus';
import { SLOTS } from '../assembly/catalog';
import { HangarWorld } from '../assembly/HangarWorld';
import { BuildCheck, FrameSelector, HelpButton, Inspector, Mirror, Rack, ResetDialog, SlotRail, ToastLine, Toolbar } from '../assembly/HangarHud';
import {
  cancelHeld,
  clearSelection,
  docOutOfSync,
  flip,
  redo,
  removeSlot,
  rotate,
  selectSlot,
  startHangar,
  undo,
  useHangarFeed,
} from '../assembly/hangarController';
import '../assembly/hangar.css';

declare global {
  interface Window {
    __spHangar?: { stats: () => { calls: number; triangles: number; geometries: number; textures: number } | null };
  }
}

export default function HangarScene({ onFallback }: { onFallback: () => void }): React.JSX.Element {
  const { t, lang } = useI18n();
  const quality = useSettings((s) => s.quality);
  const ff = useAssembly((s) => s.doc.formFactor);
  const ui = useAssembly((s) => s.ui);
  const canUndo = useAssembly((s) => s.canUndo);
  const canRedo = useAssembly((s) => s.canRedo);
  const saveNotice = useAssembly((s) => s.saveNotice);
  const designFrame = useMission((s) => s.design.formFactor);
  const [status, setStatus] = useState<Record<string, string>>({});
  const [resetOpen, setResetOpen] = useState(false);
  const [gl, setGl] = useState<import('three').WebGLRenderer | null>(null);

  // set up from the design (and a matching draft); follow external design changes (codes, scenario)
  useLayoutEffect(() => {
    startHangar();
    return useMission.subscribe((s, p) => {
      if (s.design !== p.design && docOutOfSync()) startHangar();
    });
  }, []);
  // main-chunk mirror of empty sockets (Launch gate, rule G1), stamped with the design it describes
  useEffect(() => {
    const publish = () => {
      const missing = SLOTS.filter((k) => !useAssembly.getState().doc.installed[k]);
      useHangarStatus.setState({ missing, stamp: stampOf(useMission.getState().design) });
    };
    publish();
    const a = useAssembly.subscribe((s, p) => s.doc !== p.doc && publish());
    const m = useMission.subscribe((s, p) => s.design !== p.design && publish());
    return () => {
      a();
      m();
    };
  }, []);
  // the goal tracker's "go to" buttons pick a slot
  useEffect(() => {
    const on = (e: Event) => {
      const s = (e as CustomEvent<string>).detail as PartSlot;
      if (SLOTS.includes(s)) selectSlot(s);
    };
    window.addEventListener('sp-slot', on);
    return () => window.removeEventListener('sp-slot', on);
  }, []);
  // a part in hand never survives leaving the screen
  useEffect(() => () => void (useAssembly.getState().ui.held && useAssembly.getState().setUi({ held: null })), []);
  useEffect(() => {
    if (!DEBUG_3D) return undefined;
    window.__spHangar = {
      stats: () => (gl ? { calls: gl.info.render.calls, triangles: gl.info.render.triangles, geometries: gl.info.memory.geometries, textures: gl.info.memory.textures } : null),
    };
    return () => {
      delete window.__spHangar;
    };
  }, [gl]);

  // Shortcuts listen on the window: after a click on the 3D view focus is on the page body, and the keys
  // must still work. Keys typed anywhere else on the page (another control, a field) are left alone.
  const sectionRef = useRef<HTMLElement>(null);
  const onKeyDown = useCallback(
    (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      const inHangar = !!sectionRef.current?.contains(el);
      if (!inHangar && el !== document.body && el !== document.documentElement) return;
      if (e.defaultPrevented || resetOpen || el.closest('input, textarea, select, [role="alertdialog"]')) return;
      const s = useAssembly.getState();
      const hasTarget = !!s.ui.held || !!(s.ui.selected && s.doc.installed[s.ui.selected]);
      const mod = e.ctrlKey || e.metaKey;
      if (mod && (e.key === 'z' || e.key === 'Z')) {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && (e.key === 'y' || e.key === 'Y')) {
        e.preventDefault();
        redo();
        return;
      }
      if (mod || e.altKey) return;
      switch (e.key) {
        case 'Escape':
          if (s.ui.held) cancelHeld();
          else if (s.ui.selected || s.ui.inspectPart) clearSelection();
          else return;
          e.preventDefault();
          return;
        case 'ArrowRight':
        case 'ArrowUp':
        case 'ArrowLeft':
        case 'ArrowDown':
          if (!hasTarget || el.closest('[role="toolbar"]')) return;
          e.preventDefault();
          rotate(e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : -1);
          return;
        case 'f':
        case 'F':
          // a single-letter shortcut only while focus is in the hangar (WCAG 2.1.4)
          if (!hasTarget || !inHangar) return;
          e.preventDefault();
          flip();
          return;
        case 'Delete':
        case 'Backspace':
          if (s.ui.held && s.ui.held.from !== 'rack') {
            e.preventDefault();
            const from = s.ui.held.from;
            s.setUi({ held: null });
            removeSlot(from);
          } else if (s.ui.selected && s.doc.installed[s.ui.selected]) {
            e.preventDefault();
            removeSlot(s.ui.selected);
          }
          return;
        default:
      }
    },
    [resetOpen],
  );
  useEffect(() => {
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onKeyDown]);

  const loading = Object.values(status).some((v) => v === 'loading') || Object.keys(status).length === 0;
  const failed = Object.values(status).some((v) => v === 'failed');
  const onMissed = useCallback(() => {
    const s = useAssembly.getState();
    if (s.ui.held && s.ui.held.via !== 'drag') cancelHeld();
    else if (s.ui.selected || s.ui.inspectPart) clearSelection();
  }, []);

  return (
    <section
      className={`hangar ${ui.held ? 'hangar--holding' : ''} ${ui.held?.via === 'drag' ? 'hangar--dragging' : ''} ${ui.selected || ui.inspectPart || ui.held ? 'hangar--inspecting' : ''}`}
      data-theme="night"
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      aria-labelledby="hangar-h"
      data-testid="hangar"
      data-frame={ff}
      data-design-frame={designFrame}
      data-held={ui.held?.partId ?? ''}
      data-held-from={ui.held?.from ?? ''}
      data-selected={ui.selected ?? ''}
      data-active-slot={ui.activeSlot}
      data-deployed={String(ui.deployed)}
      data-exploded={String(ui.exploded)}
      data-shell={ui.hideShell ? 'hidden' : 'shown'}
      data-view={ui.view}
      data-loading={String(loading)}
      data-can-undo={String(canUndo)}
      data-can-redo={String(canRedo)}
      ref={sectionRef}
    >
      <h3 id="hangar-h" className="pd-sr">
        {t('hangar.title')}. {t('hangar.subtitle')}
      </h3>
      <GameCanvas
        label={t('hangar.canvas_label', { frame: t(`hangar.frame.${ff.toLowerCase()}`) })}
        onFallback={onFallback}
        onRenderer={setGl}
        onPointerMissed={onMissed}
        camera={{ position: [0.7, 0.35, 1.1], fov: 32, near: 0.01, far: 30 }}
        className="hangar-canvas"
        role="group"
      >
        <HangarWorld quality={quality} onStatus={setStatus} />
      </GameCanvas>

      <div className="hangar-hud">
        <div className="hangar-hole" data-stage-hole aria-hidden="true" />
        <header className="hangar-top">
          <div className="hangar-titleblock">
            <p className="type-label hangar-kicker">{t('hangar.title')}</p>
            <FrameSelector />
          </div>
          <div className="hangar-top-end">
            <BuildCheck />
            <HelpButton />
          </div>
        </header>
        <div className="hangar-start">
          <SlotRail />
          <Rack />
        </div>
        <div className="hangar-end">
          <Inspector />
        </div>
        <footer className="hangar-bottom">
          <ToastLine />
          <Toolbar onReset={() => setResetOpen(true)} />
        </footer>
        {loading && (
          <p className="hangar-loading type-small" role="status">
            {t('loading.model')}
          </p>
        )}
        {(failed || saveNotice) && (
          <p className="hangar-error type-small" role="alert">
            {failed ? t('error.model') : null} {saveNotice ? t(saveNotice) : null}
            {saveNotice && (
              <button type="button" className="hangar-icon-btn" aria-label={t('hangar.dismiss')} onClick={() => useAssembly.getState().dismissSaveNotice()}>
                ×
              </button>
            )}
          </p>
        )}
      </div>
      <Mirror />
      {resetOpen && <ResetDialog onClose={() => setResetOpen(false)} />}
    </section>
  );
}

export { useHangarFeed };
