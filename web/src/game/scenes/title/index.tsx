// Title: the live hall with one lamp on. The words sit beside the picture; the bench is the subject.
import React, { useEffect, useRef } from 'react';
import { useMission } from '../../../store';
import { camera } from '../../core/camera';
import type { CameraPose, SceneModule } from '../../core/contracts';
import { director, numbersIn } from '../../core/director';
import { resumeMission, useGame } from '../../core/mission';
import { useGameSettings } from '../../core/settings';
import { text, useText } from '../../core/text';
import { Button, HudLayer, askSetup, openOverlay } from '../../hud';
import { preloadHall } from '../../places/Hall';
import { TitleWorld } from './World';
export { lampOn } from './World';
import './title.css';

function Hud(): React.JSX.Element {
  const { t, num, lang } = useText();
  const past = useGame((s) => s.past.length);
  const resume = useGame((s) => s.resume);
  const teamMode = useMission((s) => s.teamMode);
  // The other language reads from the other side: the bench moves over to make room.
  const shown = useRef(lang);
  useEffect(() => { if (shown.current !== lang) { shown.current = lang; void camera.to(scene.arrival, { seconds: 0.9, ease: 'inOut' }); } }, [lang]);
  const start = (): void => askSetup(() => { void director.go('briefing'); });
  return (
    <HudLayer className="sp-title">
      <div className="sp-title__block">
        <h1 tabIndex={-1} lang="en" dir="ltr">STORM<br />PROOF</h1>
        <p className="sp-title__line">{t('title.line')}</p>
        <div className="sp-title__keys">
          {resume && <Button look="primary" data-autofocus icon="arrow" onClick={() => { void numbersIn().then((ok) => { const to = ok && resumeMission(); if (to) void director.go(to); }); }} testId="continue">{t('title.continue')}</Button>}
          <Button look={resume ? 'key' : 'primary'} data-autofocus={!resume || undefined} onClick={start} testId="start">{t(resume ? 'title.new' : 'title.start')}</Button>
        </div>
        <div className="sp-title__more">
          <Button look="quiet" onClick={() => void director.go('archive')} testId="title-archive">{t('act.archive')}{past > 0 && <span className="sp-num"> {num(past)}</span>}</Button>
          <Button look="quiet" onClick={() => openOverlay('settings')} testId="title-settings">{t('menu.settings')}</Button>
          <Button look="quiet" cue="ui.tick" lang={lang === 'ar' ? 'en' : 'ar'} onClick={() => useGameSettings.getState().set({ language: lang === 'ar' ? 'en' : 'ar' })} testId="title-lang">{lang === 'ar' ? 'English' : 'العربية'}</Button>
        </div>
        {resume && <p className="sp-small">{t('title.resume_at', { mission: t(`mission.${resume.scenarioId}.title`), act: t(`act.${resume.scene}`) })}{teamMode ? ` · ${t('title.crew')}` : ''}</p>}
      </div>
    </HudLayer>
  );
}

const scene: SceneModule = {
  id: 'title', space: 'site', mood: 'lamp', places: ['hall'], music: 'hall', next: ['briefing', 'hangar'], early: true,
  World: TitleWorld, Hud,
  preload: preloadHall,
  // The words stand at the reading side, so the satellite stands at the other; on a phone it stands above them.
  get arrival(): CameraPose {
    const look = { yaw: 0.16, pitch: 0.06 };
    if (window.innerWidth < window.innerHeight) return { position: [-1.62, 1.36, 1.62], target: [-2.03, 0.9, 0], fov: 46, keep: 0.24, look };
    return text().dir === 'rtl'
      ? { position: [-2.3, 1.33, 1.62], target: [-1.55, 1.25, -0.05], fov: 35, keep: 0.5, look }
      : { position: [-1.7, 1.33, 1.62], target: [-2.42, 1.25, -0.05], fov: 35, keep: 0.5, look };
  },
};
export default scene;
