// The frame around every scene: top bar, dock, foot, and the overlays (pause, settings, first questions, credits).
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { useMission } from '../../store';
import { SKY } from '../../skyData';
import type { RoleId } from '../core/contracts';
import { useInset } from '../core/camera';
import { flightClock } from '../core/clock';
import { SEATS, people, useCrew } from '../core/crew';
import { director, useDirector } from '../core/director';
import { useKeys, useModalFocus } from '../core/input';
import { useGame } from '../core/mission';
import { LEVELS, TEXT_SCALES, VOLUMES, setPresentation, useGameSettings, useQualitySettings } from '../core/settings';
import { useText } from '../core/text';
import { Handover, Badge } from './crew';
import { Icon, StationGlyph } from './icons';
import { Button, Segmented, Slider, Subtitles, Switch } from './kit';
import { useMemories } from './memory';
import { PhotoKey, PhotoMode, PrintSheet, openPhoto, printCard, usePrint } from './photo';
import { usePhoto } from '../core/photo';

// ---- overlays as a stack ----------------------------------------------------------------------
export type Overlay = 'pause' | 'settings' | 'setup' | 'credits' | 'keys' | 'leave';
export const useShell = create<{ stack: Overlay[]; afterSetup: (() => void) | null }>(() => ({ stack: [], afterSetup: null }));
export const openOverlay = (o: Overlay): void => useShell.setState((s) => (s.stack.at(-1) === o ? s : { stack: [...s.stack, o] }));
export const closeOverlay = (): void => useShell.setState((s) => ({ stack: s.stack.slice(0, -1) }));
export const closeAll = (): void => useShell.setState({ stack: [] });
/** The first-run questions, once; later calls go straight on. */
export function askSetup(then: () => void): void {
  if (useGameSettings.getState().setupDone) then();
  else { useShell.setState({ afterSetup: then }); openOverlay('setup'); }
}

// ---- layout -----------------------------------------------------------------------------------
/** A scene's HTML. Children are Dock, Foot, or anything placed by its own class. */
export function HudLayer({ children, className }: { children?: React.ReactNode; className?: string }): React.JSX.Element {
  return <div className={`sp-layer ${className ?? ''}`}>{children}</div>;
}
/**
 * The scene's one main panel: beside the picture on a wide screen, a sheet along the bottom on a phone.
 * It tells the camera how much it covers, so the subject is always centred in what is left.
 */
export function Dock({ side = 'end', children, wide, label }: { side?: 'start' | 'end'; children: React.ReactNode; wide?: boolean; label?: string }): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = (): void => {
      const r = el.getBoundingClientRect();
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (!r.width || !w) return;
      if (r.width > w * 0.7) useInset.setState({ left: 0, right: 0, top: 56 / h, bottom: Math.min(0.62, (h - r.top) / h) });
      else {
        const onRight = r.left + r.width / 2 > w / 2;
        useInset.setState({ left: onRight ? 0 : r.right / w, right: onRight ? (w - r.left) / w : 0, top: 0, bottom: 0 });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
      useInset.setState({ left: 0, right: 0, top: 0, bottom: 0 });
    };
  }, [side]);
  return <div ref={ref} className={`sp-dock sp-dock--${side}${wide ? ' sp-dock--wide' : ''}`} role="region" aria-label={label}>{children}</div>;
}
/** Bottom centre: prompts and one main action. */
export function Foot({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <div className="sp-foot">{children}</div>;
}

export function DepthSwitch(): React.JSX.Element {
  const { t } = useText();
  const p = useGameSettings((s) => s.presentation);
  return <Segmented hideLabel label={t('setup.presentation')} value={p} onChange={setPresentation} testId="depth" options={[{ id: 'cadet', text: t('setup.cadet') }, { id: 'engineer', text: t('setup.engineer') }]} />;
}
export function TopBar(): React.JSX.Element | null {
  const { t } = useText();
  const scene = useDirector((s) => s.scene);
  const picked = useGame((s) => s.picked);
  const muted = useGameSettings((s) => s.muted);
  const on = useMission((s) => s.teamMode);
  const holder = useCrew((s) => s.holder);
  const id = useMission((s) => s.design.scenarioId);
  if (!scene) return null;
  return (
    <header className="sp-top">
      <div className="sp-top__where">
        {scene !== 'title' && <p className="sp-top__act">{t(`act.${scene}`)}</p>}
        {scene !== 'title' && picked && <p className="sp-top__mission">{t(`mission.${id}.title`)}</p>}
      </div>
      {on && holder !== 'table' && scene !== 'title' && <span className="sp-top__holder"><Badge role={holder} size="s" /></span>}
      <DepthSwitch />
      {scene !== 'title' && <PhotoKey />}
      <button type="button" className="sp-round" aria-label={t(muted ? 'sound.off' : 'sound.on')} onClick={() => useGameSettings.getState().set({ muted: !muted })} data-testid="mute"><Icon name={muted ? 'mute' : 'sound'} /></button>
      <button type="button" className="sp-round" aria-label={t('menu.open')} onClick={() => openOverlay('pause')} data-testid="menu"><Icon name="menu" /></button>
    </header>
  );
}

// ---- overlays ---------------------------------------------------------------------------------
function Sheet({ title, children, onClose, testId, wide }: { title: string; children: React.ReactNode; onClose?: () => void; testId: string; wide?: boolean }): React.JSX.Element {
  const { t } = useText();
  const ref = useRef<HTMLDivElement>(null);
  useModalFocus(ref);
  useKeys(onClose ? { Escape: onClose } : {}, { modal: true });
  return (
    <div className="sp-scrim" data-testid={testId}>
      <div className={`sp-sheet${wide ? ' sp-sheet--wide' : ''}`} ref={ref} role="dialog" aria-modal="true" aria-labelledby={`${testId}-title`} tabIndex={-1}>
        <header className="sp-sheet__head">
          <h2 id={`${testId}-title`}>{title}</h2>
          {onClose && <button type="button" className="sp-round" aria-label={t('common.close')} onClick={onClose}><Icon name="close" /></button>}
        </header>
        <div className="sp-sheet__body">{children}</div>
      </div>
    </div>
  );
}

type Size = '1' | '2' | '3' | '4';
/** How many people sit here, from the way the names are shared out. */
const sizeOf = (on: boolean, names: Partial<Record<RoleId, string>>): Size => (on ? String(Math.max(2, people(names).length)) as Size : '1');
function seat(n: Size, callsign: (i: number) => string): void {
  const m = useMission.getState();
  m.setTeamMode(n !== '1');
  if (n === '1') return;
  // Two or three people share stations, and the game must know who: they get a callsign until they type a name.
  const old = people(m.names).map((p) => m.names[p[0]!]?.trim() ?? '');
  SEATS[Number(n) as 2 | 3 | 4].forEach((roles, i) => { for (const r of roles) m.setName(r, old[i] || (n === '4' ? '' : callsign(i))); });
}
/** One line for each person: the badges of the stations they run, and a name if they like. */
export function CrewNames(): React.JSX.Element {
  const { t, lang } = useText();
  const and = lang === 'ar' ? ` ${t('crew.and')}` : ` ${t('crew.and')} `;
  const names = useMission((s) => s.names);
  const setName = useMission((s) => s.setName);
  const n = Number(sizeOf(true, names)) as 2 | 3 | 4;
  const [size, setSize] = useState(n);
  const typing = useRef(false);
  // While somebody types, two names can be equal for a moment: the seats stay as they were chosen.
  useEffect(() => { if (!typing.current) setSize(n); }, [n]);
  return (
    <div className="sp-names" data-testid="seats">
      {SEATS[size].map((roles, i) => (
        <label key={`${size}-${i}`} data-role={roles[0]}>
          <span className="sp-names__glyphs">{roles.map((r) => <StationGlyph key={r} role={r} size={34} />)}</span>
          <span className="sp-names__role">{roles.map((r) => t(`role.${r}.short`)).join(and)}<small>{roles.map((r) => t(`role.${r}.does`)).join(' ')}</small></span>
          <input
            type="text" maxLength={24} autoComplete="off" value={names[roles[0]!] ?? ''} placeholder={size === 4 ? t('crew.name') : t(`crew.callsign.${i + 1}`)} aria-label={`${roles.map((r) => t(`role.${r}`)).join(and)}: ${t('crew.name')}`} data-testid={`name-${roles[0]}`}
            onFocus={() => { typing.current = true; }} onChange={(e) => { for (const r of roles) setName(r, e.target.value); }}
            onBlur={() => {
              typing.current = false;
              const now = useMission.getState().names;
              const mine = now[roles[0]!]?.trim() ?? '';
              const taken = SEATS[size].some((o, k) => k !== i && mine && now[o[0]!]?.trim().toLocaleLowerCase() === mine.toLocaleLowerCase());
              if ((!mine && size !== 4) || taken) for (const r of roles) setName(r, taken ? `${mine} ${i + 1}` : t(`crew.callsign.${i + 1}`));
            }}
          />
        </label>
      ))}
      <p className="sp-small">{t('crew.names_note')}</p>
    </div>
  );
}
function PlayersChoice(): React.JSX.Element {
  const { t, num } = useText();
  const on = useMission((s) => s.teamMode);
  const names = useMission((s) => s.names);
  return <Segmented label={t('setup.players')} value={sizeOf(on, names)} testId="players" onChange={(v) => seat(v, (i) => t(`crew.callsign.${i + 1}`))} options={[{ id: '1', text: t('setup.solo'), testId: 'solo' }, { id: '2', text: num(2) }, { id: '3', text: num(3) }, { id: '4', text: num(4), testId: 'crew' }]} />;
}
function LanguageChoice(): React.JSX.Element {
  const { t } = useText();
  const lang = useGameSettings((s) => s.language);
  return <Segmented label={t('settings.language')} value={lang} testId="lang" onChange={(language) => useGameSettings.getState().set({ language })} options={[{ id: 'en', text: 'English', lang: 'en' }, { id: 'ar', text: 'العربية', lang: 'ar' }]} />;
}

/** Two questions, one tap each. Everything else has a good answer already and can be changed later. */
function Setup(): React.JSX.Element {
  const { t } = useText();
  const s = useGameSettings();
  const on = useMission((m) => m.teamMode);
  const done = (): void => {
    s.set({ setupDone: true });
    const then = useShell.getState().afterSetup;
    useShell.setState({ afterSetup: null });
    closeOverlay();
    then?.();
  };
  return (
    <Sheet title={t('setup.title')} testId="setup" onClose={closeOverlay}>
      <div>
        <PlayersChoice />
        <p className="sp-small">{t(on ? 'setup.crew_desc' : 'setup.solo_desc')}</p>
      </div>
      {on && <CrewNames />}
      <div>
        <Segmented label={t('setup.presentation')} value={s.presentation} testId="setup-depth" onChange={setPresentation} options={[{ id: 'cadet', text: t('setup.cadet') }, { id: 'engineer', text: t('setup.engineer') }]} />
        <p className="sp-small">{t(`setup.${s.presentation}_desc`)}</p>
      </div>
      <div className="sp-setup__small"><LanguageChoice /><Switch label={t('setup.sound')} on={!s.muted} onChange={(v) => s.set({ muted: !v })} testId="setup-sound" /></div>
      <div className="sp-actions">
        <Button look="primary" data-autofocus onClick={done} testId="setup-done">{t('setup.confirm')}</Button>
        <p className="sp-small">{t('setup.change_later')}</p>
      </div>
    </Sheet>
  );
}

function Settings(): React.JSX.Element {
  const { t, num } = useText();
  const s = useGameSettings();
  const quality = useQualitySettings((q) => q.level);
  const on = useMission((m) => m.teamMode);
  return (
    <Sheet title={t('menu.settings')} onClose={closeOverlay} testId="settings" wide>
      <section>
        <LanguageChoice />
        <Segmented label={t('setup.presentation')} value={s.presentation} onChange={setPresentation} options={[{ id: 'cadet', text: t('setup.cadet') }, { id: 'engineer', text: t('setup.engineer') }]} />
        <PlayersChoice />
        {on && <CrewNames />}
      </section>
      <section>
        <h3 className="sp-engraved">{t('settings.sound')}</h3>
        <Switch label={t('settings.sound_on')} on={!s.muted} onChange={(v) => s.set({ muted: !v })} />
        {VOLUMES.map((v) => (
          <Slider key={v} label={t(`bus.${v}`)} value={Math.round(s.volumes[v] * 100)} min={0} max={100} step={5} text={`${num(s.volumes[v] * 100)}%`} onChange={(x) => s.set({ volumes: { ...s.volumes, [v]: x / 100 } })} testId={`vol-${v}`} />
        ))}
        <Switch label={t('settings.subtitles')} on={s.subtitles} onChange={(subtitles) => s.set({ subtitles })} />
      </section>
      <section>
        <h3 className="sp-engraved">{t('settings.comfort')}</h3>
        <Switch label={t('settings.take_time')} note={t('settings.take_time_note')} on={s.takeYourTime} onChange={(takeYourTime) => s.set({ takeYourTime })} testId="take-time" />
        <Segmented label={t('settings.motion')} value={s.motion} onChange={(motion) => s.set({ motion })} testId="motion" options={[{ id: 'system', text: t('settings.motion_system') }, { id: 'full', text: t('settings.motion_full') }, { id: 'reduced', text: t('settings.motion_reduced') }]} />
        <Switch label={t('settings.shake')} on={s.shake} onChange={(shake) => s.set({ shake })} />
        <Switch label={t('settings.flashes')} on={s.flashes} onChange={(flashes) => s.set({ flashes })} />
        <Switch label={t('settings.shortcuts')} note={t('settings.shortcuts_note')} on={s.shortcuts} onChange={(shortcuts) => s.set({ shortcuts })} testId="shortcuts" />
        <Segmented label={t('settings.text_size')} value={String(s.textScale)} onChange={(v) => s.set({ textScale: Number(v) })} options={TEXT_SCALES.map((x) => ({ id: String(x), text: `${num(x * 100)}%` }))} />
        <Segmented label={t('settings.quality')} value={quality} onChange={(q) => useQualitySettings.getState().setQuality(q)} testId="quality" options={LEVELS.map((q) => ({ id: q, text: t(`quality.${q}`) }))} />
      </section>
    </Sheet>
  );
}

function Pause(): React.JSX.Element {
  const tx = useText();
  const { t } = tx;
  const flown = useGame((s) => s.past.length);
  const picked = useGame((s) => s.picked);
  const scene = useDirector((s) => s.scene);
  return (
    <Sheet title={t('menu.pause')} onClose={closeOverlay} testId="pause">
      <div className="sp-menu">
        <Button look="primary" data-autofocus onClick={closeOverlay} testId="resume">{t('menu.resume_game')}</Button>
        <Button onClick={() => { closeAll(); openPhoto(); }} testId="pause-photo">{t('photo.open')}</Button>
        {flown > 0 && <Button onClick={() => { closeAll(); void printCard(flown, tx); }} testId="pause-card">{t('card.make')}</Button>}
        <Button onClick={() => openOverlay('settings')} testId="open-settings">{t('menu.settings')}</Button>
        <Button onClick={() => openOverlay('keys')}>{t('menu.controls')}</Button>
        {scene !== 'archive' && <Button onClick={() => { closeAll(); void director.go('archive'); }} testId="open-archive">{t('act.archive')}</Button>}
        <Button onClick={() => openOverlay('credits')}>{t('menu.credits')}</Button>
        {picked && scene !== 'title' && <Button look="quiet" onClick={() => openOverlay('leave')} testId="leave">{t('menu.quit')}</Button>}
      </div>
    </Sheet>
  );
}
function Leave(): React.JSX.Element {
  const { t } = useText();
  return (
    <Sheet title={t('menu.quit')} onClose={closeOverlay} testId="leave-sheet">
      <p>{t('menu.quit_confirm')}</p>
      <div className="sp-menu">
        <Button data-autofocus look="primary" onClick={closeOverlay}>{t('menu.stay')}</Button>
        <Button onClick={() => { closeAll(); window.location.hash = ''; window.location.reload(); }} testId="leave-yes">{t('menu.to_title')}</Button>
      </div>
    </Sheet>
  );
}
function Keys(): React.JSX.Element {
  const { t } = useText();
  return (
    <Sheet title={t('menu.controls')} onClose={closeOverlay} testId="keys">
      <dl className="sp-keys">
        {['look', 'tab', 'enter', 'space', 'arrows', 'photo', 'escape'].map((k) => <div key={k}><dt>{t(`keys.${k}`)}</dt><dd>{t(`keys.${k}.does`)}</dd></div>)}
      </dl>
    </Sheet>
  );
}
function Credits(): React.JSX.Element {
  const { t } = useText();
  const pics = [...SKY.sun, ...SKY.earthDay, SKY.earthNight, SKY.earthClouds, SKY.earthRelief, SKY.earthWater, SKY.stars, SKY.milkyWay, SKY.starList, ...Object.values(SKY.target).flat()];
  const lines = [...new Set(pics.flatMap((p) => (p ? [p.credit] : [])))];
  return (
    <Sheet title={t('menu.credits')} onClose={closeOverlay} testId="credits">
      <p>{t('credits.data')}</p>
      <p>{t('credits.model')}</p>
      <h3 className="sp-engraved">{t('credits.pictures')}</h3>
      <ul className="sp-credits">{lines.map((l) => <li key={l}><bdi lang="en">{l}</bdi></li>)}</ul>
      <p>{t('credits.independent')}</p>
      <p>{t('credits.art')}</p>
    </Sheet>
  );
}
const SHEETS: Record<Overlay, React.ComponentType> = { pause: Pause, settings: Settings, setup: Setup, credits: Credits, keys: Keys, leave: Leave };

/** Mounted once by the app: top bar, subtitles, handover, overlays, and short notices. */
export function Shell(): React.JSX.Element {
  const { t } = useText();
  const top = useShell((s) => s.stack.at(-1));
  const trouble = useGame((s) => s.saveTrouble);
  const failed = useDirector((s) => s.failed);
  const [hidden, setHidden] = useState<string | null>(null);
  useEffect(() => (top ? flightClock.holdFor('menu') : undefined), [top]);
  useMemories();
  const photo = usePhoto((s) => s.on);
  const print = usePrint((s) => s.print !== null);
  useKeys({ Escape: () => openOverlay('pause'), p: openPhoto, P: openPhoto }, { active: !top && !photo && !print });
  const Top = top && SHEETS[top];
  return (
    <>
      <TopBar />
      <Subtitles />
      {trouble && hidden !== trouble && (
        <div className="sp-notice" role="status" data-testid="save-trouble"><p>{t(`save.${trouble}`)}</p><button type="button" className="sp-round" aria-label={t('common.close')} onClick={() => setHidden(trouble)}><Icon name="close" /></button></div>
      )}
      {failed && (
        <div className="sp-notice" role="alert"><p>{t('error.scene')}</p><Button onClick={() => { useDirector.setState({ failed: null }); void director.go(failed); }}>{t('common.retry')}</Button></div>
      )}
      <Handover />
      {Top && <Top />}
      <PhotoMode />
      <PrintSheet />
    </>
  );
}
