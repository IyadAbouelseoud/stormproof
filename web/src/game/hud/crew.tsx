// Crew pieces. None of these is ever mounted in solo (web/test/stage-crew.test.ts holds that).
import React, { useRef, useState } from 'react';
import { majority, useMission } from '../../store';
import { audio } from '../audio';
import type { ControlId, RoleId, StormPolicy } from '../core/contracts';
import { crew, people, stationOf, useCrew } from '../core/crew';
import { useKeys, useModalFocus } from '../core/input';
import { hasFlown, pastResult, promiseOf, useGame } from '../core/mission';
import { useText, type Text } from '../core/text';
import { Icon, StationGlyph } from './icons';
import { Button } from './kit';

export function Badge({ role, size = 'm' }: { role: RoleId; size?: 's' | 'm' }): React.JSX.Element {
  const { t } = useText();
  const name = useMission((s) => s.names[role]?.trim());
  return (
    <span className={`sp-badge sp-badge--${size}`} data-role={role}>
      <StationGlyph role={role} size={size === 's' ? 22 : 34} />
      <span className="sp-badge__text"><b>{t(`role.${role}.short`)}</b>{name && <span>{name}</span>}</span>
    </span>
  );
}

/** "Science's call": shown with every decision in flight. Nothing in solo. */
export function WhoseCall({ control }: { control: ControlId }): React.JSX.Element | null {
  const on = useMission((s) => s.teamMode);
  const { t } = useText();
  const role = stationOf(control);
  const name = useMission((s) => s.names[role]?.trim());
  if (!on) return null;
  const who = name || t(`role.${role}.short`);
  return (
    <p className="sp-whose" data-role={role} data-testid="whose-call">
      <StationGlyph role={role} size={30} />
      <span>{t('crew.call', { who })}</span>
      <small>{t('crew.pass_phone', { who })}</small>
    </p>
  );
}

/** One tap, a strip along the bottom: the satellite stays in view. */
export function Handover(): React.JSX.Element | null {
  const h = useCrew((s) => s.handover);
  const on = useMission((s) => s.teamMode);
  return on && h ? <HandoverStrip key={h.role} role={h.role} reason={h.reason.key} /> : null;
}
export function HandoverStrip({ role, reason }: { role: RoleId; reason: string }): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  useModalFocus(ref);
  useKeys({}, { modal: true });
  return (
    <div className="sp-scrim sp-scrim--low" data-testid="handover">
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="sp-handover-title">
        <HandoverCard role={role} reason={reason} onReady={() => { audio.play('ui.confirm'); crew.confirmHandover(); }} />
      </div>
    </div>
  );
}
/** What the next person needs to know, said with this mission's own numbers. A reason without a line of its own is said as it is. */
export function handoverLine(tx: Text, reason: string): string {
  const design = useMission.getState().design;
  const { past, built } = useGame.getState();
  const p = promiseOf(design);
  const gauge = (id: 'budget' | 'mass'): { value: number; limit: number } => p.gauges[id];
  const again = hasFlown(design.scenarioId, past);
  const last = past.filter((x) => x.design.scenarioId === design.scenarioId).at(-1);
  const days = last ? pastResult(last).planVsTruth.truthLifetimeDays : 0;
  switch (reason) {
    case 'handover.build': return tx.t(again && built ? 'handover.build_again' : 'handover.build', { usd: tx.usd(gauge('budget').limit), days: tx.num(days) });
    case 'handover.plan': return tx.t(again ? 'handover.plan_again' : 'handover.plan', { kg: tx.num(gauge('mass').value, 1), usd: tx.usd(gauge('budget').value), days: tx.num(days) });
    case 'handover.launch': return tx.t('handover.launch', { days: tx.num(p.lifetimeDays), km: tx.num(design.orbit.altitudeKm) });
    default: return tx.t(reason);
  }
}
export function HandoverCard({ role, reason, onReady }: { role: RoleId; reason: string; onReady: () => void }): React.JSX.Element {
  const tx = useText();
  const { t } = tx;
  const name = useMission((s) => s.names[role]?.trim());
  return (
    <div className="sp-handover" data-role={role}>
      <StationGlyph role={role} size={72} />
      <div className="sp-handover__text">
        <p className="sp-engraved">{t('crew.pass')}</p>
        <h2 id="sp-handover-title">{name || t(`role.${role}`)}</h2>
        {name && <p className="sp-handover__role">{t(`role.${role}`)}</p>}
        <p>{handoverLine(tx, reason)}</p>
      </div>
      <Button look="primary" data-autofocus onClick={onReady} testId="handover-ok">{t('crew.ready')}</Button>
    </div>
  );
}

/** Open votes on the table, one for each person whatever they run. The majority decides; the Lead breaks a tie. */
export function VotePanel(): React.JSX.Element | null {
  const v = useCrew((s) => s.vote);
  const on = useMission((s) => s.teamMode);
  const { t } = useText();
  const names = useMission((s) => s.names);
  const [last, setLast] = useState<RoleId | null>(null);
  if (!on || !v) return null;
  // One row and one vote for a person, kept under the first station they hold.
  const voters = people(names).map((p) => p[0]!);
  const cast = voters.filter((r) => v.votes[r]);
  const all = cast.length === voters.length;
  const safe = cast.filter((r) => v.votes[r] === 'safe-mode').length;
  const tie = cast.length > 0 && safe * 2 === cast.length;
  const what = t(cast.length && majority(v.votes) === 'safe-mode' ? 'storm.safe' : 'storm.ride');
  const vote = (r: RoleId, p: StormPolicy): void => { audio.play('ui.vote'); crew.castVote(r, p); setLast(r); };
  return (
    <div className="sp-vote" data-testid="vote" role="group" aria-label={t('vote.title')}>
      <p className="sp-vote__head"><span className="sp-engraved">{t('vote.title')}</span><span className="sp-num">{t('vote.count', { count: cast.length, of: voters.length })}</span></p>
      <ul>
        {voters.map((r) => (
          <li key={r} data-role={r} data-vote={v.votes[r] ?? 'none'} className={last === r ? 'is-last' : undefined}>
            <span className="sp-vote__who"><StationGlyph role={r} size={26} /><span>{names[r]?.trim() || t(`role.${r}.short`)}</span></span>
            <button type="button" aria-pressed={v.votes[r] === 'ride-out'} onClick={() => vote(r, 'ride-out')} data-testid={`vote-${r}-ride`}><Icon name="storm" />{t('storm.ride')}</button>
            <button type="button" aria-pressed={v.votes[r] === 'safe-mode'} onClick={() => vote(r, 'safe-mode')} data-testid={`vote-${r}-safe`}><Icon name="shield" />{t('storm.safe')}</button>
          </li>
        ))}
      </ul>
      <p className="sp-vote__result" aria-live="polite">
        {!cast.length ? t('vote.none') : tie ? t(v.votes['systems-lead'] ? 'vote.tie_lead' : 'vote.tie_open', { what }) : t('vote.so_far', { what })}
      </p>
      <Button look="primary" disabled={!cast.length} onClick={() => crew.closeVote()} testId="vote-close">{t(all ? 'vote.apply' : 'vote.close_early')}</Button>
    </div>
  );
}
