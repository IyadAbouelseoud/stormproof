// Launch: go or no-go, commit, the slip, the ascent, and the two things done by hand.
import React, { useEffect, useMemo, useState } from 'react';
import { useMission } from '../../../store';
import { rocketName } from '../../../content';
import { audio } from '../../audio';
import type { RoleId, SceneModule, StormPolicy } from '../../core/contracts';
import { crew } from '../../core/crew';
import { director } from '../../core/director';
import { useKeys } from '../../core/input';
import { commitLaunch, promiseOf, setPhase, setStandingOrder, slipMonths, useGame } from '../../core/mission';
import { useText } from '../../core/text';
import { Button, Choice, Dock, Foot, HudLayer, Icon, Panel, Prompt, StationGlyph, Tag, Warning, WhoseCall, say } from '../../hud';
import { CONSTANTS } from '../../../engineAdapter';
import { BEATS, ascent, useBeat } from './ascent';
import { runCalendar, useCalendar } from './calendar';
import { reports, type Verdict } from './go';
import { World } from './World';
import './launch.css';

const ICON: Record<Verdict, string> = { go: 'ok', risk: 'warn', hold: 'fail' };

function Poll(): React.JSX.Element {
  const tx = useText();
  const { t } = tx;
  const design = useMission((s) => s.design);
  const names = useMission((s) => s.names);
  const team = useMission((s) => s.teamMode);
  const order = useGame((s) => s.standingOrder);
  const p = useMemo(() => promiseOf(design), [design]);
  const list = useMemo(() => reports(p, tx), [p, tx]);
  const [given, setGiven] = useState<RoleId[]>([]);
  const [polling, setPolling] = useState(false);
  const all = given.length === list.length;
  const held = list.some((r) => r.verdict === 'hold' && given.includes(r.role));
  // In solo the stations answer one after the other on the loop.
  useEffect(() => {
    if (!polling || all) return undefined;
    const next = list.find((r) => !given.includes(r.role))!;
    const id = setTimeout(() => {
      audio.play(next.verdict === 'go' ? 'ui.vote' : 'ui.warn');
      setGiven((g) => [...g, next.role]);
    }, given.length ? 900 : 250);
    return () => clearTimeout(id);
  }, [polling, all, given, list]);
  const back = (to: 'planning' | 'hangar'): void => { void crew.handTo(to === 'planning' ? 'orbit-comms' : 'power-spacecraft', { key: to === 'planning' ? 'handover.plan' : 'handover.build', params: {}, en: '' }).then(() => director.go(to)); };
  const commit = async (): Promise<void> => {
    const planned = design.launchDate;
    const f = commitLaunch();
    say('radio.locked', 'systems-lead');
    await runCalendar(planned, f.truth.timeline[0]!.date, () => audio.play('ui.tick'));
  };
  return (
    <Dock wide label={t('launch.title')}>
      <Panel label={t('launch.title')} title={t('launch.poll')} testId="poll">
        <ul className="sp-poll" data-done={all || undefined}>
          {list.map((r) => {
            const said = given.includes(r.role);
            return (
              <li key={r.role} data-verdict={said ? r.verdict : 'wait'}>
                <StationGlyph role={r.role} size={36} />
                <div>
                  <p className="sp-poll__who">{t(`role.${r.role}`)}{team && names[r.role] ? ` · ${names[r.role]}` : ''}</p>
                  <p className="sp-poll__text" aria-live="polite">{said ? r.text : t('launch.standing_by')}</p>
                  {said && !tx.cadet && r.value && <p className="sp-read__limit"><bdi>{r.value}</bdi></p>}
                </div>
                {said ? <span className="sp-poll__lamp"><Icon name={ICON[r.verdict]} size={18} /> {t(`verdict.${r.verdict}`)}</span>
                  : team ? <Button control={`launch.go.${r.role}`} cue="ui.vote" onClick={() => setGiven((g) => [...g, r.role])} testId={`go-${r.role}`}>{t('launch.answer')}</Button> : <span className="sp-poll__lamp">…</span>}
              </li>
            );
          })}
        </ul>
        {all && held && <Warning level="caution" title={t('launch.blocked')} />}
        {all && !held && (
          <>
            <h3 className="sp-engraved">{t('storm.standing')}</h3>
            <WhoseCall control="storm.standing" />
            <p className="sp-small">{t('storm.standing_why')}</p>
            <Choice label={t('storm.standing')} picked={order} onPick={(x) => setStandingOrder(x as StormPolicy)} options={[
              { id: 'ride-out', control: 'storm.standing', icon: 'picture', title: t('storm.ride_out'), body: t('storm.ride_out_desc', { pct: tx.num(CONSTANTS.resetChancePct) }), testId: 'standing-ride' },
              { id: 'safe-mode', control: 'storm.standing', icon: 'shield', title: t('storm.safe_mode'), body: t('storm.safe_mode_desc'), testId: 'standing-safe' },
            ]} />
            <Tag kind="balanced" />
            <p className="sp-small">{t('launch.commit_note')}</p>
          </>
        )}
      </Panel>
      <div className="sp-actions sp-actions--dock">
        {!all && !team && <Button look="primary" data-autofocus disabled={polling} onClick={() => setPolling(true)} testId="poll-start">{t('launch.start_poll')}</Button>}
        {all && !held && <Button look="primary" data-autofocus control="launch.commit" onClick={() => void commit()} testId="commit">{t('launch.commit')}</Button>}
        {(all || team) && <Button look={held ? 'primary' : 'key'} onClick={() => back('planning')} testId="back-plan">{t('launch.back_plan')}</Button>}
        {held && <Button onClick={() => back('hangar')} testId="back-bench">{t('launch.back_bench')}</Button>}
      </div>
    </Dock>
  );
}

function Slip(): React.JSX.Element {
  const tx = useText();
  const { t } = tx;
  const flight = useMission((s) => s.flight)!;
  const { date, running } = useCalendar();
  const months = slipMonths(flight);
  const actual = flight.truth.timeline[0]!.date;
  const shown = date ?? actual;
  return (
    <Dock label={t('launch.date_label')}>
      <Panel label={t('launch.date_label')} tone={months ? 'brass' : 'lapis'} testId="slip">
        <p className="sp-calendar sp-num" aria-live={running ? 'off' : 'polite'}>{tx.date(shown)}</p>
        {!running && <p>{months ? t('launch.slipped', { months: tx.num(months), planned: tx.date(flight.design.launchDate) }) : t('launch.on_time')}</p>}
        {!running && <p className="sp-small">{t('launch.slip_why')}</p>}
        <p className="sp-small"><Icon name="ok" size={14} /> {t('launch.locked')}</p>
      </Panel>
      <div className="sp-actions sp-actions--dock">
        <Button look="primary" data-autofocus disabled={running} control="launch.commit" onClick={() => setPhase('ascent')} testId="rollout">{t('launch.rollout')}</Button>
      </div>
    </Dock>
  );
}

function Ascent(): React.JSX.Element {
  const tx = useText();
  const { t } = tx;
  const { beat, count } = useBeat();
  const flight = useMission((s) => s.flight)!;
  const release = (): void => { if (ascent.t >= BEATS.release && !ascent.released) ascent.released = 0.001; };
  const wings = (): void => { if (ascent.released >= 1 && !ascent.wings) { setPhase('wings'); ascent.wings = 0.001; } };
  const enter = (): void => { setPhase('orbit'); void director.go('orbit', 'cut'); };
  const act = beat === 'release' ? release : beat === 'wings' ? wings : beat === 'done' ? enter : null;
  useKeys(act ? { ' ': act } : {}, { active: Boolean(act) });
  const early = !['release', 'drift', 'wings', 'unfold', 'done'].includes(beat);
  return (
    <>
      <div className="sp-ascent" data-beat={beat}>
        {beat === 'count' && count > 0 && <p className="sp-ascent__count" aria-live="off">T−{tx.num(count)}</p>}
        <dl className="sp-ascent__facts">
          <div><dt>{t('launch.rocket')}</dt><dd>{rocketName(flight.design.rocketId, tx.lang, flight.design.rocketId)}</dd></div>
          <div><dt>{t('launch.payload')}</dt><dd><bdi>{tx.num(flight.truth.gauges.mass.value, 1)} {t('unit.kg')}</bdi></dd></div>
          <div><dt>{t('launch.to')}</dt><dd><bdi>{tx.num(flight.design.orbit.altitudeKm)} {t('unit.km')}</bdi></dd></div>
          <div><dt>{t('launch.date_label')}</dt><dd>{tx.date(flight.truth.timeline[0]!.date)}</dd></div>
        </dl>
        {!tx.cadet && <p className="sp-read__note">{t('launch.illustration')}</p>}
      </div>
      <Foot>
        {beat === 'release' && <><Prompt k="launch.release_prompt" /><Button look="primary" control="launch.release" data-autofocus onClick={release} cue="" testId="release">{t('launch.release')}</Button></>}
        {beat === 'wings' && <><Prompt k="launch.wings_prompt" /><Button look="primary" control="launch.wings" data-autofocus onClick={wings} cue="" testId="wings">{t('launch.wings')}</Button></>}
        {beat === 'done' && <><Prompt k="launch.alive" /><Button look="primary" data-autofocus onClick={enter} testId="enter-orbit">{t('launch.enter_ops')}</Button></>}
        {early && <Button look="quiet" onClick={() => { ascent.t = BEATS.release - 0.05; }} testId="skip">{t('launch.skip')}</Button>}
      </Foot>
    </>
  );
}

function Hud(): React.JSX.Element {
  const phase = useGame((s) => s.phase);
  const { beat } = useBeat();
  useEffect(() => { crew.toTable(); useCalendar.setState({ date: null, running: false }); }, []);
  // The buttons of the ascent take the focus as they appear, for the keyboard.
  useEffect(() => { document.querySelector<HTMLElement>('.sp-foot [data-autofocus]')?.focus({ preventScroll: true }); }, [beat]);
  return <HudLayer>{phase === null || phase === 'over' ? <Poll /> : phase === 'commit' ? <Slip /> : <Ascent />}</HudLayer>;
}

const scene: SceneModule = {
  id: 'launch', space: 'site', mood: 'control', places: ['control', 'pad'], next: ['orbit'],
  World, Hud, preload: () => Promise.resolve(),
  arrival: { position: [7.9, 4.42, -12.1], target: [40, 5.8, -10.9], fov: 26, look: { yaw: 0.03, pitch: 0.03 } },
};
export default scene;
