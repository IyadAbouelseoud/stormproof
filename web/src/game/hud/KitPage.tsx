// #kit: every part of the interface in every state, at both depths, for the lanes that build with it.
import React, { useEffect, useState } from 'react';
import { useMission } from '../../store';
import { startInput } from '../core/input';
import { ROLES, useCrew } from '../core/crew';
import { useText } from '../core/text';
import { Badge, Button, Choice, DepthSwitch, Gauge, HandoverCard, Icon, Panel, Prompt, Readout, Segmented, Slider, SubtitleLine, Switch, Tag, VotePanel, Warning, WhoseCall } from './index';
import { askSetup, openOverlay, Shell } from './shell';

const Cell = ({ name, children, wide }: { name: string; children: React.ReactNode; wide?: boolean }): React.JSX.Element => <section className={wide ? 'kit-cell kit-cell--wide' : 'kit-cell'}><h2 className="kit-name">{name}</h2>{children}</section>;

export function KitPage(): React.JSX.Element {
  const { t } = useText();
  const [km, setKm] = useState(500);
  const [on, setOn] = useState(true);
  const [seg, setSeg] = useState('a');
  const [picked, setPicked] = useState('hold');
  const team = useMission((s) => s.teamMode);
  useEffect(() => { startInput(); }, []);
  useEffect(() => { if (team) useCrew.setState({ holder: 'systems-lead', vote: { eventId: 'x', votes: { 'systems-lead': 'ride-out', science: 'safe-mode' }, resolve: () => undefined } }); }, [team]);
  return (
    <div className="kit">
      <header className="kit-head"><h1>Kit</h1><DepthSwitch /><Segmented hideLabel label="Players" value={team ? 'crew' : 'solo'} onChange={(v) => useMission.getState().setTeamMode(v === 'crew')} options={[{ id: 'solo', text: t('setup.solo') }, { id: 'crew', text: t('setup.crew') }]} />
        <Button onClick={() => openOverlay('settings')}>{t('menu.settings')}</Button><Button onClick={() => askSetup(() => undefined)}>{t('setup.title')}</Button><Button onClick={() => openOverlay('pause')}>{t('menu.pause')}</Button></header>
      <Cell name="Panel: plate, glass, lapis, sun">
        <Panel label={t('act.planning')} title={t('plan.promise')} aside={<Tag kind="forecast" />}><p>{t('note.forecast')}</p></Panel>
        <Panel kind="glass" label={t('act.orbit')}><p>{t('ops.ghost_is')}</p></Panel>
        <Panel tone="lapis" label={t('debrief.one_change')}><p>{t('fix.none')}</p></Panel>
        <Panel tone="sun" label={t('storm.title')}><p>{t('storm.stake_board', { n: 2 })}</p></Panel>
      </Cell>
      <Cell name="Readings and gauges">
        <Panel>
          <Readout id="height" size="l" value="412.3 km" plain={t('height.lower', { x: 412 })} tone="warn" />
          <Readout id="density" value="×1.62" /><Readout id="kp" value="8" tone="sun" tag="record" /><Readout id="gap" value="−24 km" tone="forecast" />
          <Gauge id="goal_gsd" value="10 m" now={10} max={36} limit={30} sense="max" limitText="≤ 30 m" tone="good" />
          <Gauge id="goal_lifetime" value="840" now={840} max={1300} limit={1095} sense="min" limitText="≥ 1,095" />
        </Panel>
      </Cell>
      <Cell name="Choice">
        <Choice label="x" picked={picked} onPick={setPicked} options={[{ id: 'send', control: 'strip.send', icon: 'send', title: t('strip.send'), body: t('strip.send_body', { board: 2 }) }, { id: 'hold', control: 'strip.hold', icon: 'hold', title: t('strip.hold'), body: t('strip.hold_body', { next: 3 }) }]} />
        <Choice label="x" onPick={() => undefined} options={[{ id: 'a', icon: 'picture', title: t('storm.ride_out'), body: t('storm.ride_out_desc', { pct: 20 }) }, { id: 'b', icon: 'shield', title: t('storm.safe_mode'), body: t('storm.safe_mode_desc'), disabled: true }]} />
      </Cell>
      <Cell name="Buttons"><div className="sp-actions"><Button look="primary">{t('brief.accept')}</Button><Button icon="rocket">{t('orbit.continue')}</Button><Button look="quiet">{t('launch.skip')}</Button><Button disabled>{t('launch.commit')}</Button><Button control="part.camera">{t('launch.answer')}</Button></div>
        <Slider label={t('orbit.altitude')} value={km} min={300} max={700} step={10} ticks={8} text={`${km} km`} onChange={setKm} control="orbit.altitude" />
        <Switch label={t('settings.take_time')} note={t('settings.take_time_note')} on={on} onChange={setOn} />
        <Segmented label={t('settings.motion')} value={seg} onChange={setSeg} options={[{ id: 'a', text: t('settings.motion_system') }, { id: 'b', text: t('settings.motion_full') }, { id: 'c', text: t('settings.motion_reduced') }]} />
      </Cell>
      <Cell name="Warnings"><Warning level="note" title={t('debrief.challenge_won')} live={false} /><Warning level="caution" title={t('launch.blocked')} live={false}>{t('note.forecast')}</Warning><Warning level="danger" title={t('storm.stake_both', { n: 2 })} live={false} /></Cell>
      <Cell name="Subtitle, prompt, icons"><SubtitleLine from="ground" k="radio.range" /><SubtitleLine from="orbit-comms" k="launch.liftoff" /><Prompt k="launch.release_prompt" /><p className="kit-icons">{['ok', 'warn', 'fail', 'picture', 'send', 'hold', 'storm', 'shield', 'rain', 'clock', 'rocket', 'pin', 'book', 'play', 'pause', 'sound', 'mute', 'menu', 'close', 'arrow'].map((n) => <Icon key={n} name={n} size={26} />)}</p></Cell>
      <Cell name="Crew badges"><div className="kit-badges">{ROLES.map((r) => <Badge key={r} role={r} />)}</div><WhoseCall control="strip.hold" />{team ? <Panel><VotePanel /></Panel> : <p className="sp-small">Solo shows no crew interface. Switch to crew of four to see the vote and the badges.</p>}</Cell>
      <Cell name="Handover" wide><div className="kit-stage"><HandoverCard role="power-spacecraft" reason={t('handover.build')} onReady={() => undefined} /></div></Cell>
      <Shell />
    </div>
  );
}
