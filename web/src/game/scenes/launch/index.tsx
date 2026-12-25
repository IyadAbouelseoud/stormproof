// Launch: go or no-go, commit, the slip, the ascent, and the two things done by hand.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useMission } from '../../../store';
import { rocketName } from '../../../content';
import { sunNear } from '../../../skyData';
import { CONSTANTS, scenario } from '../../../engineAdapter';
import { audio, speakLabel } from '../../audio';
import type { RoleId, SceneModule, StormPolicy } from '../../core/contracts';
import { crew } from '../../core/crew';
import { director } from '../../core/director';
import { useKeys } from '../../core/input';
import { commitLaunch, promiseOf, setPhase, setStandingOrder, slipMonths, useGame } from '../../core/mission';
import { useText } from '../../core/text';
import { Button, Choice, Dock, Foot, HudLayer, Icon, Panel, Prompt, StationGlyph, Tag, Warning, WhoseCall, say } from '../../hud';
import { usePad } from '../../places/pad/site';
import { HoldButton } from './HoldButton';
import { World } from './World';
import { BEATS, ascent, useBeat } from './ascent';
import { daysTo, hurryCalendar, runCalendar, seasonOf, stopCalendar, useCalendar } from './calendar';
import { reports, type Report, type Verdict } from './go';
import { maySpeak, nextToSpeak, pollEnd, wayBack } from './poll';
import { billow } from './volume';
import './launch.css';

/** The player has seen all this once: moves are shorter, and one press goes past them. */
const flownBefore = (): boolean => useGame.getState().past.length > 0;

const ICON: Record<Verdict, string> = { go: 'ok', risk: 'warn', hold: 'fail' };

function Answers({ list, given, speaking, onAnswer, polling }: { list: Report[]; given: RoleId[]; speaking: RoleId | null; onAnswer: (r: RoleId) => void; polling: boolean }): React.JSX.Element {
  const { t, cadet } = useText();
  const names = useMission((s) => s.names);
  const team = useMission((s) => s.teamMode);
  return (
    <ul className="sp-poll">
      {list.map((r) => {
        const said = given.includes(r.role);
        return (
          <li key={r.role} data-verdict={said ? r.verdict : 'wait'} data-speaking={polling && speaking === r.role ? '' : undefined}>
            <StationGlyph role={r.role} size={36} />
            <div>
              <p className="sp-poll__who">{t(`role.${r.role}`)}{team && names[r.role] ? ` · ${names[r.role]}` : ''}</p>
              <p className="sp-poll__text" aria-live="polite">{said ? r.text : t('launch.standing_by')}</p>
              {said && !cadet && r.value && <p className="sp-read__limit"><bdi>{r.value}</bdi></p>}
            </div>
            {said ? <span className="sp-poll__lamp"><Icon name={ICON[r.verdict]} size={18} /> {t(`verdict.${r.verdict}`)}</span>
              : team ? (maySpeak(list, given, r.role)
                ? <Button control={`launch.go.${r.role}`} cue="" onClick={() => onAnswer(r.role)} testId={`go-${r.role}`}>{t(r.role === 'systems-lead' ? 'launch.final_go' : 'launch.answer')}</Button>
                : <span className="sp-poll__lamp sp-poll__lamp--last">{t('launch.lead_last')}</span>)
                : <span className="sp-poll__lamp" aria-hidden="true"><i className="sp-poll__dot" /></span>}
          </li>
        );
      })}
    </ul>
  );
}

function Poll(): React.JSX.Element {
  const tx = useText();
  const { t } = tx;
  const design = useMission((s) => s.design);
  const team = useMission((s) => s.teamMode);
  const order = useGame((s) => s.standingOrder);
  const p = useMemo(() => promiseOf(design), [design]);
  const list = useMemo(() => reports(p, tx), [p, tx]);
  const [given, setGiven] = useState<RoleId[]>([]);
  const [polling, setPolling] = useState(false);
  const [step, setStep] = useState<'poll' | 'order'>('poll');
  const end = pollEnd(list, given);
  const speaking = nextToSpeak(list, given);
  const answer = (role: RoleId): void => {
    if (!maySpeak(list, given, role)) return;
    const r = list.find((x) => x.role === role)!;
    audio.play(r.verdict === 'hold' ? 'launch.nogo' : `launch.go.${given.length + 1}`);
    if (r.verdict === 'risk') audio.play('ui.warn', { gain: 0.6 });
    speakLabel(`verdict.${r.verdict}`, role);
    setGiven((g) => (g.includes(role) ? g : [...g, role]));
  };
  // In solo the stations answer one after the other on the loop.
  useEffect(() => {
    if (!polling || team || end !== 'open' || !speaking) return undefined;
    const id = setTimeout(() => answer(speaking), given.length ? 1250 : 500);
    return () => clearTimeout(id);
  });
  // Every go brings up another bank of floodlights on the pad behind the window.
  useEffect(() => {
    const go = given.filter((g) => list.find((r) => r.role === g)?.verdict !== 'hold').length;
    usePad.setState({ floods: end === 'stopped' ? 0.12 : 0.16 + 0.21 * go });
  }, [given, list, end]);
  useEffect(() => {
    if (end !== 'go' || step === 'order') return undefined;
    const id = setTimeout(() => setStep('order'), 1700);
    return () => clearTimeout(id);
  }, [end, step]);
  useEffect(() => { if (step === 'order') document.querySelector<HTMLElement>('[data-testid="go-panel"] h2')?.focus({ preventScroll: true }); }, [step]);

  const back = (to: 'planning' | 'hangar'): void => { void crew.handTo(to === 'planning' ? 'orbit-comms' : 'power-spacecraft', { key: to === 'planning' ? 'handover.plan' : 'handover.build', params: {}, en: '' }).then(() => director.go(to)); };
  const commit = async (): Promise<void> => {
    if (useGame.getState().phase !== null && useGame.getState().phase !== 'over') return;
    const planned = design.launchDate;
    const f = commitLaunch();
    say('radio.locked', 'systems-lead');
    await runCalendar(planned, f.truth.timeline[0]!.date, () => audio.play('ui.tick'), flownBefore() ? 0.66 : 1);
  };

  if (step === 'order') {
    const risks = list.filter((r) => r.verdict === 'risk');
    return (
      <Dock wide label={t('launch.title')}>
        <Panel label={t('launch.all_go')} title={t('storm.standing')} testId="go-panel">
          <button type="button" className="sp-lamps" onClick={() => setStep('poll')} aria-label={t('launch.read_again')} data-testid="read-again">
            {list.map((r) => <span key={r.role} data-verdict={r.verdict}><StationGlyph role={r.role} size={24} /><Icon name={ICON[r.verdict]} size={16} /></span>)}
          </button>
          {risks.map((r) => <p key={r.role} className="sp-small sp-poll__risk"><Icon name="warn" size={14} /> {r.text}</p>)}
          <WhoseCall control="storm.standing" />
          <p className="sp-small">{t('storm.standing_why')}</p>
          <Choice label={t('storm.standing')} picked={order} onPick={(x) => setStandingOrder(x as StormPolicy)} options={[
            { id: 'ride-out', control: 'storm.standing', icon: 'picture', title: t('storm.ride_out'), body: t('storm.ride_out_desc', { pct: tx.num(CONSTANTS.resetChancePct) }), testId: 'standing-ride' },
            { id: 'safe-mode', control: 'storm.standing', icon: 'shield', title: t('storm.safe_mode'), body: t('storm.safe_mode_desc'), testId: 'standing-safe' },
          ]} />
          <Tag kind="balanced" />
        </Panel>
        <div className="sp-actions sp-actions--dock">
          <HoldButton control="launch.commit" onDone={() => void commit()} testId="commit">{t('launch.commit')}</HoldButton>
          <Button look="quiet" onClick={() => back('planning')} testId="back-plan">{t('launch.back_plan')}</Button>
        </div>
      </Dock>
    );
  }
  const stopped = end === 'stopped';
  const way = wayBack(list);
  return (
    <Dock wide label={t('launch.title')}>
      <Panel label={t('launch.title')} title={t(stopped ? 'launch.blocked' : 'launch.poll')} testId="poll">
        <Answers list={list} given={given} speaking={speaking} polling={polling || team} onAnswer={answer} />
        {stopped && <Warning level="caution" title={list.find((r) => r.verdict === 'hold' && given.includes(r.role))!.text}>{t('launch.blocked_why')}</Warning>}
      </Panel>
      <div className="sp-actions sp-actions--dock">
        {end === 'open' && !team && <Button look="primary" data-autofocus disabled={polling} onClick={() => setPolling(true)} testId="poll-start">{t('launch.start_poll')}</Button>}
        {end === 'go' && <Button look="primary" data-autofocus onClick={() => setStep('order')} testId="poll-next">{t('launch.next')}</Button>}
        {stopped && <Button look={way === 'hangar' ? 'primary' : 'key'} onClick={() => back('hangar')} testId="back-bench">{t('launch.back_bench')}</Button>}
        {(stopped || !polling) && <Button look={stopped && way === 'planning' ? 'primary' : stopped ? 'key' : 'quiet'} onClick={() => back('planning')} testId="back-plan">{t('launch.back_plan')}</Button>}
      </div>
    </Dock>
  );
}

function SunOfDay({ date }: { date: string }): React.JSX.Element | null {
  const { t, date: say_ } = useText();
  const near = sunNear(date);
  // However fast the days go by, the picture never changes more than three times a second.
  const [pic, setPic] = useState(near);
  const last = useRef(0);
  useEffect(() => {
    const show = (): void => { last.current = performance.now(); setPic(near); };
    const id = setTimeout(show, Math.max(0, last.current + 340 - performance.now()));
    return () => clearTimeout(id);
  }, [near?.src]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!pic) return null;
  return (
    <figure className="sp-slip__sun">
      <img src={`${import.meta.env.BASE_URL}${pic.src}`} alt={t('launch.sun_alt', { date: say_(pic.date as never) })} width={132} height={132} decoding="async" />
      <figcaption>{t(pic.standIn ? 'launch.sun_near' : 'launch.sun_on', { date: say_(pic.date as never) })}<small>{t('launch.sun_credit')}</small></figcaption>
    </figure>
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
  const event = scenario(flight.design.scenarioId)?.event;
  const gap = event ? daysTo(shown, event.date) : null;
  // The year goes by outside too.
  useEffect(() => { usePad.setState({ season: seasonOf(shown), floods: 1 }); }, [shown]);
  // The pictures along the way, before the calendar needs them.
  useEffect(() => {
    const seen = new Set<string>();
    for (let k = 0; k <= daysTo(flight.design.launchDate, actual); k += 25) { const s = sunNear(new Date(Date.parse(flight.design.launchDate) + k * 86_400_000).toISOString().slice(0, 10))?.src; if (s && !seen.has(s)) { seen.add(s); new Image().src = `${import.meta.env.BASE_URL}${s}`; } }
  }, [flight, actual]);
  // The poll's keys are gone: the keyboard waits at the date, and moves on to the button when it can be pressed.
  const slip = useRef<HTMLDivElement>(null);
  useEffect(() => { (running ? slip.current : document.querySelector<HTMLElement>('[data-testid="rollout"]'))?.focus({ preventScroll: true }); }, [running]);
  return (
    <Dock label={t('launch.date_label')}>
      <Panel label={t('launch.date_label')} tone={months ? 'brass' : 'lapis'} testId="slip">
        <div className="sp-slip" ref={slip} tabIndex={-1}>
          <div>
            <p className="sp-calendar sp-num" aria-live={running ? 'off' : 'polite'}>{tx.date(shown)}</p>
            {months > 0 && <p className="sp-small">{t('launch.planned', { planned: tx.date(flight.design.launchDate) })}</p>}
          </div>
          <SunOfDay date={shown} />
        </div>
        {event && gap !== null && (
          <div className="sp-untilflood" data-late={gap <= 0 ? '' : undefined} data-testid="event-gap">
            <p className="sp-untilflood__date">{t('launch.event_day', { date: tx.date(event.date as never) })}</p>
            <p className="sp-untilflood__days">{gap > 0 ? t('launch.event_left', { days: gap }) : t('launch.event_past', { days: -gap })}</p>
            {/* A year of road: the marker walks towards the day that cannot move. */}
            <span className="sp-untilflood__bar" aria-hidden="true"><i style={{ inlineSize: `${Math.max(0, Math.min(100, (gap / 730) * 100))}%` }} /></span>
          </div>
        )}
        {!running && <p>{months ? t('launch.slipped', { months, planned: tx.date(flight.design.launchDate) }) : t('launch.on_time')}</p>}
        {!running && gap !== null && gap <= 0 && <Warning level="danger" title={t('launch.event_missed')}>{t('launch.event_missed_why')}</Warning>}
        {!running && <p className="sp-small">{t('launch.slip_why')}</p>}
        <p className="sp-small"><Icon name="ok" size={14} /> {t('launch.locked')}</p>
      </Panel>
      <div className="sp-actions sp-actions--dock">
        <Button look="primary" data-autofocus disabled={running} control="launch.commit" onClick={() => setPhase('ascent')} testId="rollout">{t('launch.rollout')}</Button>
        {running && flownBefore() && <Button look="quiet" onClick={hurryCalendar} testId="cut-days">{t('launch.cut')}</Button>}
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
  const enter = (): void => { if (useGame.getState().phase !== 'wings') return; setPhase('orbit'); void director.go('orbit', 'cut'); };
  const cut = (beat === 'drift' || beat === 'unfold') && flownBefore() ? (): void => { ascent.hurry = true; } : null;
  const act = beat === 'release' ? release : beat === 'wings' ? wings : beat === 'done' ? enter : cut;
  useKeys(act ? { ' ': act } : {}, { active: Boolean(act) });
  const early = !['release', 'drift', 'wings', 'unfold', 'done'].includes(beat);
  return (
    <>
      <div className="sp-ascent" data-beat={beat}>
        {beat === 'count' && count > 0 && <p className="sp-ascent__count" aria-live="off"><span>T−</span>{tx.num(count)}</p>}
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
        {cut && <Button look="quiet" onClick={cut} testId="cut-move">{t('launch.cut')}</Button>}
        {early && <Button look="quiet" onClick={() => { ascent.t = BEATS.release - 0.05; }} testId="skip">{t('launch.skip')}</Button>}
      </Foot>
    </>
  );
}

function Hud(): React.JSX.Element {
  const phase = useGame((s) => s.phase);
  const { beat } = useBeat();
  useEffect(() => {
    crew.toTable();
    stopCalendar();
    // The clock of the climb belongs to this visit. The World may be built anew in between, after a lost picture.
    return () => { stopCalendar(); Object.assign(ascent, { t: 0, released: 0, wings: 0, hurry: false }); useBeat.setState({ beat: 'dawn', count: 10 }); };
  }, []);
  // The buttons of the ascent take the focus as they appear, for the keyboard.
  useEffect(() => { document.querySelector<HTMLElement>('.sp-foot [data-autofocus]')?.focus({ preventScroll: true }); }, [beat]);
  return <HudLayer>{phase === null || phase === 'over' ? <Poll /> : phase === 'commit' ? <Slip /> : <Ascent />}</HudLayer>;
}

const scene: SceneModule = {
  id: 'launch', space: 'site', mood: 'control', places: ['control', 'pad', 'hall'], next: ['orbit'],
  World, Hud,
  // The smoke's billows; without them the pass draws plain fog, so a failure is not worth stopping for.
  preload: () => billow().then(() => undefined, () => undefined),
  arrival: { position: [7.9, 4.42, -12.1], target: [40, 5.8, -10.9], fov: 26, look: { yaw: 0.03, pitch: 0.03 } },
};
export default scene;
