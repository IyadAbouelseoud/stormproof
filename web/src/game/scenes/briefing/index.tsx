// Briefing: the board on the hall's west wall. Pick a sheet, read it in one breath, take it to the bench.
import React, { useEffect, useMemo } from 'react';
import { ALL_CHALLENGES } from '../../../challenges';
import { useMission } from '../../../store';
import type { SceneModule } from '../../core/contracts';
import { dressingOf } from '../../core/dressing';
import { acceptMission, pastResult, pickMission, promiseOf, useGame, type PastFlight } from '../../core/mission';
import { useText } from '../../core/text';
import { Button, HudLayer, Icon, Prompt, Readout, Segmented, WhoseCall, goalLine, say } from '../../hud';
import { BoardFoot, Sheet, poseOn, useRoom } from '../../hud/paper';
import { preloadHall, fillHall } from '../../places/Hall';
import { Patch } from '../../hud/Patch';
import { BOARD, COLUMNS, L, WHOLE, isSmall, missionOf, useBoard, type Column } from './board';
import { BoardWorld, CALENDAR, PRINT, printsOf } from './World';
import './briefing.css';

/** Days a flight really lasted: until it fell, or until the record ends. */
const flownDays = (p: PastFlight): number => { const r = pastResult(p); const f = r.timeline.findIndex((d) => d.forecast); return f > 0 ? f : r.lifetimeDays; };

function Memory({ scenarioId }: { scenarioId: string }): React.JSX.Element | null {
  const { t, num } = useText();
  const past = useGame((s) => s.past);
  const mine = past.filter((p) => p.design.scenarioId === scenarioId);
  if (!mine.length) return null;
  return <p className="sp-paper__stamp"><Icon name="ok" size={15} /> {t('board.flown', { n: num(mine.length), days: num(Math.max(...mine.map(flownDays))) })}</p>;
}
function MissionSheet({ id, on, first, covered }: { id: string; on: boolean; first: boolean; covered: boolean }): React.JSX.Element {
  const tx = useText();
  const { t } = tx;
  const key = `mission.${id}`;
  return (
    <Sheet id={id} layout={L} max={402} covered={on && covered} onPick={on ? undefined : () => pickMission(id)} pickLabel={`${t(`${key}.title`)}. ${t(`${key}.card`)}`} pickId={`pick-${id}`} autoFocus={first} testId={on ? 'brief' : undefined} className="sp-mission">
      {on && <WhoseCall control="mission.accept" />}
      <p className="sp-engraved">{t(`${key}.place`)}</p>
      <h2 tabIndex={-1}>{t(`${key}.title`)}</h2>
      <p className="sp-mission__card">{t(`${key}.card`)}</p>
      {on && <>
        <p>{t(`${key}.danger`)}</p>
      </>}
      <Memory scenarioId={id} />
    </Sheet>
  );
}
function ChallengeSlip({ id, on, covered }: { id: string; on: boolean; covered: boolean }): React.JSX.Element {
  const tx = useText();
  const { t } = tx;
  const c = ALL_CHALLENGES.find((x) => x.id === id)!;
  return (
    <Sheet id={id} layout={L} covered={covered} onPick={on ? undefined : () => pickMission(missionOf(c), c.id)} pickLabel={`${t('mission.challenge')}: ${c.title[tx.lang]}`} pickId={`pick-${c.id}`} testId={on ? 'brief' : undefined} className="sp-slip">
      {on && <WhoseCall control="mission.accept" />}
      <div className="sp-slip__row">
        <Patch id={c.id === 'jeddah-in-time' ? 'jeddah-flood' : c.id} size={on ? 92 : 74} />
        <div><p className="sp-engraved">{t('mission.challenge')} · {t(`mission.${missionOf(c)}.short`)}</p><h3>{c.title[tx.lang]}</h3></div>
      </div>
      {on && <p>{c.text[tx.lang]}</p>}
    </Sheet>
  );
}
/** November 2022, one day ringed. */
function Calendar({ iso, covered }: { iso: string; covered: boolean }): React.JSX.Element {
  const tx = useText();
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  const lead = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return (
    <Sheet id="calendar" layout={CALENDAR.layout} className="sp-calendar" covered={covered}>
      <p className="sp-calendar__month">{tx.month(iso.slice(0, 7))}</p>
      <div className="sp-calendar__days" role="img" aria-label={tx.t('brief.event', { date: tx.date(iso) })}>
        {Array.from({ length: lead }, (_, i) => <i key={`x${i}`} />)}
        {Array.from({ length: days }, (_, i) => <span key={i} data-ring={i + 1 === d || undefined}>{tx.num(i + 1)}</span>)}
      </div>
    </Sheet>
  );
}
function Prints({ id, covered }: { id: 'angola' | 'jeddah-flood'; covered: boolean }): React.JSX.Element {
  const { t, date } = useText();
  return <>{printsOf(id).map((p) => <Sheet key={p.key} id={p.key} layout={PRINT[id].layout} photo={t(`board.photo.${p.key}`, { date: date(p.date) })} className="sp-print" covered={covered}><p>{date(p.date)}</p><small>NASA Worldview</small></Sheet>)}</>;
}
function Notes(): React.JSX.Element {
  const tx = useText();
  const { t } = tx;
  const design = useMission((s) => s.design);
  const goals = useMemo(() => promiseOf(design).requirements, [design]);
  const d = dressingOf(design.scenarioId);
  return (
    <Sheet id="notes" layout={L} max={640} testId="notes-sheet" className="sp-notes">
      <h3 tabIndex={-1}>{t('brief.objectives')}</h3>
      {goals.map((g) => <Readout key={g.id} id={`goal_${g.id}`} value={goalLine(tx, g)} />)}
      {d.eventDate && <p>{t('brief.event', { date: tx.date(d.eventDate) })}</p>}
      <h3>{t('brief.limits')}</h3>
      <ul>{Array.from({ length: d.limits }, (_, i) => <li key={i}>{t(`mission.${design.scenarioId}.limit${i + 1}`)}</li>)}</ul>
    </Sheet>
  );
}

function Hud(): React.JSX.Element {
  const { t } = useText();
  const picked = useGame((s) => s.picked);
  const challengeId = useGame((s) => s.challengeId);
  const scenarioId = useMission((s) => s.design.scenarioId);
  const { col, notes } = useBoard();
  const onId = picked ? challengeId ?? scenarioId : null;
  useRoom();
  const small = isSmall();
  const jeddahNotes = notes && onId === 'jeddah-flood';
  useEffect(() => { useBoard.setState({ notes: false }); }, [onId]);
  // The place speaks first, once it is chosen.
  useEffect(() => { if (onId) say(dressingOf(scenarioId).voice[0]!, 'ground'); }, [onId, scenarioId]);
  useEffect(() => {
    if (onId) useBoard.setState({ col: challengeId ? 'challenges' : (scenarioId as Column) });
    document.querySelector<HTMLElement>(onId ? '[data-testid="accept"]' : '.sp-paper [data-autofocus]')?.focus({ preventScroll: true });
  }, [onId, challengeId, scenarioId]);
  return (
    <HudLayer className="sp-board">
      <div data-testid={picked ? undefined : 'pick'} style={{ display: 'contents' }}>
        <Prints id="angola" covered={notes && onId === 'angola'} />
        <MissionSheet id="angola" on={onId === 'angola'} first covered={notes} />
        <Prints id="jeddah-flood" covered={jeddahNotes} />
        <Calendar iso={dressingOf('jeddah-flood').eventDate!} covered={jeddahNotes} />
        <MissionSheet id="jeddah-flood" on={onId === 'jeddah-flood'} first={false} covered={notes} />
        {ALL_CHALLENGES.map((c) => <ChallengeSlip key={c.id} id={c.id} on={onId === c.id} covered={notes && Boolean(challengeId)} />)}
        {notes && <Notes />}
      </div>
      <BoardFoot label={t('act.briefing')}>
        {onId ? (
          <>
            <Button look="primary" icon="arrow" data-autofocus control="mission.accept" onClick={() => void acceptMission()} testId="accept">{t('brief.accept')}</Button>
            <Button aria-pressed={notes} onClick={() => useBoard.setState({ notes: !notes })} testId="notes">{t(notes ? 'brief.notes_back' : 'brief.notes')}</Button>
            <Button onClick={() => useGame.setState({ picked: false })} testId="change-mission">{t('brief.change_mission')}</Button>
          </>
        ) : small ? (
          <Segmented hideLabel label={t('mission.select_title')} value={col} onChange={(c) => useBoard.setState({ col: c })} testId="column" options={COLUMNS.map((c) => ({ id: c, text: t(c === 'challenges' ? 'mission.challenges' : `mission.${c}.short`) }))} />
        ) : <Prompt k="mission.select_hint" />}
      </BoardFoot>
    </HudLayer>
  );
}

const scene: SceneModule = {
  id: 'briefing', space: 'site', mood: 'lamp', places: ['hall'], music: 'hall', next: ['hangar'],
  World: BoardWorld, Hud,
  preload: () => { fillHall(); return preloadHall(); },
  get arrival() { return poseOn(BOARD, WHOLE); },
};
export default scene;
