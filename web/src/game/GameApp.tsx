// The game: one canvas, one shell, one scene at a time.
import React, { Suspense, lazy, useEffect, useState } from 'react';
import '../styles/fonts.css';
import './hud/hud.css';
import { loadEngine, useEngineStatus } from '../engineAdapter';
import { useMission } from '../store';
import { startAudio, audio } from './audio';
import { useDirector, director, onScene, setBackRule, setGate, setResting, startHistory } from './core/director';
import { startInput, focusables } from './core/input';
import { enteredScene, fixtureMission, startMission } from './core/mission';
import { parseRoute, type DeepLink } from './core/route';
import { startSettings, useGameSettings } from './core/settings';
import { useText } from './core/text';
import { chipName, detectWebGL2 } from './core/webgl';
import { useSettings } from './state/settingsStore';
import { openOverlay, Shell } from './hud/shell';
import type { SceneId } from './core/contracts';

// Asked for before anything else runs: the browser can fetch while it wakes the graphics chip.
const stage = import('./core/Stage');
stage.catch(() => undefined);
if (!window.location.hash) for (const m of [import('./scenes/title'), import('./places/Hall')]) (m as Promise<unknown>).catch(() => undefined);
const Stage = lazy(() => stage.then((m) => ({ default: m.Stage })));
const Kit = lazy(() => import('./hud/KitPage').then((m) => ({ default: m.KitPage })));

/** Before the launch every step can be undone with the back button. After it, back opens the menu. */
const LOCKED: readonly SceneId[] = ['launch', 'orbit'];

let booted: Promise<boolean> | null = null;
function boot(link: DeepLink | null): Promise<boolean> {
  booted ??= (async () => {
    startInput();
    startAudio();
    startHistory();
    setBackRule((from, to) => !LOCKED.includes(from) && !LOCKED.includes(to) && !(from === 'debrief' && to !== 'archive'), () => openOverlay('pause'));
    onScene((id) => {
      enteredScene(id);
      const music = useDirector.getState().mods[id]?.music;
      if (music) audio.music(music);
      document.documentElement.dataset.arrived = id;
      if (id !== 'title') void import('./places/Hall').then((m) => m.fillHall());
    });
    const font = document.fonts?.load("800 80px 'Big Shoulders Display'").catch(() => undefined);
    const numbers = async (): Promise<boolean> => {
      await loadEngine();
      // Never show stand-in numbers as if they were real.
      if (useEngineStatus.getState().status !== 'ready') return false;
      useMission.getState().refresh();
      return true;
    };
    if (link && link.scene !== 'title') {
      await font;
      if (!(await numbers())) return false;
      startMission({ fixture: true });
      fixtureMission(link.scene, link.mission, { challenge: link.challenge, crew: link.crew, day: link.day, flown: link.flown });
      void director.replace(link.scene, 'cut');
      return true;
    }
    // The title is only the bench, the satellite and the save. The engine's tables and the far end of the hall follow
    // once the lamp is on, or at once when the player is quicker than that.
    let asked: Promise<boolean> | undefined;
    const ask = (): Promise<boolean> => (asked ??= numbers());
    setGate(ask);
    const lamp = import('./scenes/title').then((m) => m.lampOn);
    setResting(lamp);
    await font;
    startMission({ fixture: Boolean(link) });
    void director.replace('title', 'cut');
    await lamp;
    void import('./places/Hall').then((m) => m.fillHall());
    return ask();
  })();
  return booted;
}

export default function GameApp(): React.JSX.Element {
  const { t } = useText();
  const [route] = useState(() => parseRoute(window.location.hash));
  const [webgl, setWebgl] = useState(true);
  const [awake, setAwake] = useState(false);
  const [data, setData] = useState<'loading' | 'ready' | 'failed'>('loading');
  const { scene, travelling, veil, mods, waiting, coming } = useDirector();
  const presentation = useGameSettings((s) => s.presentation);
  const link = route.kind === 'game' ? route.link : null;
  const playing = webgl && route.kind === 'game';

  useEffect(() => {
    if (link) startSettings({ ...(link.lang && { language: link.lang }), ...(link.mode && { presentation: link.mode }), ...(link.motion && { motion: link.motion }), quality: link.quality, setupDone: true });
    else startSettings();
    document.documentElement.dataset.theme = 'night';
    if (playing) void boot(link).then((ok) => setData(ok ? 'ready' : 'failed'));
  }, [link, playing]);

  // Waking the graphics chip stops everything for a moment, on a slow phone for a second or two. The title's words are on
  // the screen before that; every other scene has nothing to show without it.
  const words = Boolean(scene) && !travelling;
  useEffect(() => {
    if (!playing || awake || !(words || (link && link.scene !== 'title'))) return undefined;
    let on = true;
    const wake = (): void => {
      if (!on) return;
      on = false;
      const ok = detectWebGL2();
      if (ok) useSettings.getState().meet(chipName());
      setWebgl(ok);
      setAwake(ok);
    };
    if (!words) { wake(); return undefined; }
    requestAnimationFrame(() => setTimeout(wake, 0)); // after the words have been painted
    const hidden = setTimeout(wake, 300); // a hidden tab paints nothing
    return () => { on = false; clearTimeout(hidden); };
  }, [playing, awake, words, link]);

  // Keyboard and screen readers land on the new scene's heading or first control.
  useEffect(() => {
    if (!scene || travelling) return;
    const layer = document.querySelector<HTMLElement>('.sp-layer');
    if (!layer || layer.contains(document.activeElement) || document.querySelector('[aria-modal=true]')) return;
    (layer.querySelector<HTMLElement>('[data-autofocus]') ?? layer.querySelector<HTMLElement>('h1, h2') ?? focusables(layer)[0])?.focus({ preventScroll: true });
  }, [scene, travelling]);

  if (route.kind === 'kit') return <main className="sp-game"><Suspense fallback={null}><Kit /></Suspense></main>;
  if (!webgl) {
    return (
      <main className="sp-game sp-plain" data-testid="no-webgl">
        <h1>STORMPROOF</h1>
        <p>{t('error.webgl')}</p>
        <p>{t('error.webgl_how')}</p>
        <button type="button" className="sp-key" onClick={() => window.location.reload()}>{t('common.retry')}</button>
      </main>
    );
  }
  const Hud = scene && !travelling ? mods[scene]?.Hud : undefined;
  return (
    <main className="sp-game" data-scene={scene ?? 'boot'} data-depth={presentation}>
      {awake && <Suspense fallback={null}><Stage onLeave={() => setWebgl(false)} /></Suspense>}
      <div className="sp-veil" data-on={veil > 0} />
      {/* The page's own first sight (index.html) stays until there is a scene to put in its place. */}
      {!scene && data === 'loading' && <p className="boot">STORMPROOF</p>}
      {(waiting || (coming && scene)) && <div className="sp-coming" aria-hidden="true" />}
      {data === 'failed' ? (
        <div className="sp-plain" role="alert"><p>{t('error.data')}</p><button type="button" className="sp-key" onClick={() => window.location.reload()}>{t('common.retry')}</button></div>
      ) : (
        <>
          {Hud && <Suspense fallback={null}><Hud key={scene} /></Suspense>}
          <Shell />
        </>
      )}
    </main>
  );
}
