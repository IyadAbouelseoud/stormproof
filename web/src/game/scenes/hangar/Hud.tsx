// The words at the bench. Everything the hand can do in 3D is also a button here, so the keyboard reaches all of it.
import React, { useEffect, useRef } from 'react';
import { create } from 'zustand';
import { useMission } from '../../../store';
import { partName } from '../../../content';
import { partById } from '../../../engineAdapter';
import { finishBuild } from '../../core/mission';
import { useText } from '../../core/text';
import { useDirector } from '../../core/director';
import { Button, Dock, Foot, HudLayer, Panel, Prompt, Readout } from '../../hud';
import { askFor, mayUse } from './Bench';
import { canUndo, nextStep } from './corner';
import { LOOSE, act, useCorner } from './store';

/** What the screen reader hears; the same words show under the picture for a moment when a part does not fit. */
const useHeard = create<{ key: string; n: number }>(() => ({ key: '', n: 0 }));
const SPOKEN = new Set(['lifted', 'returned', 'wrong', 'home', 'removed', 'power-early', 'power', 'locked', 'power-off']);

export function HangarHud(): React.JSX.Element {
  const { t, num, lang } = useText();
  const s = useCorner((c) => c.s);
  const here = useDirector((d) => d.scene === 'hangar' && !d.travelling);
  const id = useMission((m) => m.design.parts.camera);
  const part = partById(id);
  const name = partName(id, lang, part?.name ?? '');
  const step = nextStep(s);
  const heard = useHeard();
  useEffect(() => {
    if (s.note.n > 0 && SPOKEN.has(s.note.kind)) useHeard.setState({ key: `hangar.note.${s.note.kind === 'home' ? 'latched' : s.note.kind}`, n: s.note.n });
  }, [s.note]);
  // The button that was pressed goes away with its step: keep the keyboard on the next one.
  const box = useRef<HTMLDivElement>(null);
  const byKey = useRef(false);
  useEffect(() => {
    if (byKey.current && step !== 'wait') box.current?.querySelector<HTMLButtonElement>('button.sp-key--primary')?.focus();
  }, [step]);
  const pick = (): void => { if (mayUse('part.camera')) act({ do: 'pick', slot: 'camera', by: 'key' }); else askFor('part.camera'); };
  return (
    <HudLayer className="sp-hangar">
      <Dock label={t('hangar.panel')}>
        <Panel label={t(`hangar.step.${step}.label`)} title={t(`hangar.step.${step}.title`, { part: name })} testId="bench-panel">
          <p>{t(`hangar.step.${step}.body`, { part: name })}</p>
          {part && step !== 'done' && (
            <>
              {part.gsdAt500M !== undefined && <Readout id="bench_gsd" value={t('hangar.gsd_value', { m: num(part.gsdAt500M) })} testId="bench-gsd" />}
              <Readout id="bench_mass" value={t('hangar.mass_value', { kg: num(part.massKg, 1) })} tag="balanced" testId="bench-mass" />
            </>
          )}
          <div className="sp-hangar__keys" ref={box} onKeyDownCapture={() => { byKey.current = true; }} onPointerDownCapture={() => { byKey.current = false; }}>
            {step === 'pick' && <Button look="primary" control="part.camera" cue="" onClick={pick} testId="pick-camera">{t('hangar.do.pick')}</Button>}
            {step === 'place' && <Button look="primary" control="part.camera" cue="" onClick={() => act({ do: 'place', mount: 'camera' })} testId="place-camera">{t('hangar.do.place')}</Button>}
            {(step === 'power' || (step === 'wait' && s.power === 'off')) && <Button look="primary" control="build.poweron" cue="" disabled={step === 'wait'} onClick={() => act({ do: 'power' })} testId="power-on">{t('hangar.do.power')}</Button>}
            {step === 'done' && <Button look="primary" icon="arrow" onClick={() => { void finishBuild(); }} testId="build-done">{t('hangar.do.done')}</Button>}
            {canUndo(s, LOOSE) && step !== 'wait' && <Button look="quiet" control={s.hand ? 'part.camera' : 'build.undo'} onClick={() => act({ do: 'undo' })} testId="bench-undo">{t(s.hand ? 'hangar.do.back' : 'hangar.do.undo')}</Button>}
          </div>
        </Panel>
      </Dock>
      {here && step !== 'wait' && <Foot><Prompt k={`hangar.prompt.${step}`} /></Foot>}
      <p className="sp-hidden" role="status" aria-live="polite" key={heard.n}>{heard.key && t(heard.key, { part: name })}</p>
    </HudLayer>
  );
}
