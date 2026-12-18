// HTML layer over the hangar canvas (rebuild Phase 2B): frame selector, slot rail and parts rack
// (with the live 3D thumbnails drawn under transparent cells), the compact inspector, the build check,
// the tool bar, toasts, the reset dialog and the accessible mirror (A11). Every control drives the
// same controller actions as the 3D scene.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { FormFactor, PartSlot } from '@stormproof/engine';
import { tMsg, useI18n } from '../../i18n';
import { partName } from '../../content';
import { fmtNum, fmtSigned } from '../../format';
import { useMission } from '../../store';
import { partById, partsFor } from '../../engineAdapter';
import { SlotIcon, unitText } from '../../ui/components';
import { cardStats, equipPreview } from '../../ui/equipPreview';
import { useAssembly } from '../state/assemblyStore';
import { FORM_FACTORS, SLOTS, partVisual, stepsOf } from './catalog';
import { dragBus } from './dragBus';
import { beginPress } from './dragFlow';
import {
  cancelHeld,
  clearSelection,
  dismissToast,
  flip,
  hasDeployables,
  installPart,
  orientAvailability,
  pickFromRack,
  redo,
  removeSlot,
  resetBuild,
  resetView,
  rotate,
  selectInstalled,
  selectSlot,
  setFrame,
  setView,
  toggleDeploy,
  toggleExploded,
  toggleShell,
  undo,
  useHangarFeed,
  type Param,
  type Toast,
} from './hangarController';

type T = (k: string, p?: Record<string, string | number>) => string;

/** Resolve controller message params in the player's language. */
export function resolveParams(params: Record<string, Param> | undefined, t: T, lang: 'en' | 'ar'): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  const sep = lang === 'ar' ? '، ' : ', ';
  for (const [k, v] of Object.entries(params ?? {})) {
    if (typeof v === 'number') out[k] = fmtNum(lang, v);
    else if (typeof v === 'string') out[k] = v.startsWith('hangar.') ? t(v) : v;
    else if ('part' in v) out[k] = partName(v.part, lang, v.part);
    else if ('slot' in v) out[k] = t(`slot.${v.slot}`);
    else if ('slots' in v) out[k] = v.slots.map((s) => t(`slot.${s}`)).join(sep);
    else if ('parts' in v) out[k] = v.parts.map((p) => partName(p, lang, p)).join(sep);
    else if ('frame' in v) out[k] = t(`hangar.frame.${v.frame.toLowerCase()}`);
  }
  return out;
}

export function toastText(tt: Toast, t: T, lang: 'en' | 'ar'): { main: string; detail: string | null; consequence: string | null } {
  const main = t(tt.key, resolveParams(tt.params, t, lang));
  const detail = tt.detailKey ? t(tt.detailKey, resolveParams(tt.detailParams, t, lang)) : null;
  const consequence = tt.consequence?.length
    ? t('hangar.consequence', { changes: tt.consequence.map((c) => `${t(`gauge.${c.gauge}`)} ${fmtSigned(lang, c.delta, 2)} ${unitText(t, c.unit)}`).join(lang === 'ar' ? '، ' : ' · ') })
    : null;
  return { main, detail, consequence };
}

// ---- icons (one consistent 16 px stroke set) ------------------------------------------------------
const I = (d: React.ReactNode) => (
  <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);
export const Icons = {
  undo: I(<path d="M5 3 2 6l3 3M2.5 6H10a3.5 3.5 0 0 1 0 7H7" />),
  redo: I(<path d="m11 3 3 3-3 3M13.5 6H6a3.5 3.5 0 0 0 0 7h3" />),
  reset: I(<path d="M3 4h10M6 4V2.5h4V4M4.5 4l.7 9.5h5.6l.7-9.5" />),
  rotCw: I(<path d="M13 8a5 5 0 1 1-1.5-3.6M13 2.5v3h-3" />),
  rotCcw: I(<path d="M3 8a5 5 0 1 0 1.5-3.6M3 2.5v3h3" />),
  flip: I(<path d="M8 2v12M5.5 4 2 12h3.5zM10.5 4 14 12h-3.5z" />),
  remove: I(<path d="M8 13V5M4.5 8.5 8 5l3.5 3.5M3 2.5h10" />),
  explode: I(<path d="M6 6 2.5 2.5M10 6l3.5-3.5M6 10l-3.5 3.5M10 10l3.5 3.5M2.5 5V2.5H5M11 2.5h2.5V5M2.5 11v2.5H5M11 13.5h2.5V11M6.5 6.5h3v3h-3z" />),
  shell: I(<path d="M3 4.5 8 2l5 2.5v7L8 14l-5-2.5zM3 4.5 8 7l5-2.5M8 7v7" />),
  deploy: I(<path d="M6.5 5.5h3v5h-3zM6.5 8H2.5V3.5M9.5 8h4V3.5M8 5.5V2" />),
  front: I(<path d="M3.5 3.5h9v9h-9zM6 6h4v4H6z" />),
  top: I(<path d="M2 8c2-3 10-3 12 0-2 3-10 3-12 0zM8 6.5v3" />),
  side: I(<path d="M2.5 4h7v8h-7zM9.5 6l4-1.5v7l-4-1.5" />),
  orbit: I(<path d="M8 3c3.6 0 6 2.2 6 5s-2.4 5-6 5-6-2.2-6-5M2 8l-1-1.5M2 8l1.5-1M6 8a2 2 0 1 0 4 0 2 2 0 1 0-4 0" />),
  recenter: I(<path d="M8 1.5v3M8 11.5v3M1.5 8h3M11.5 8h3M5.5 8a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0" />),
  view: I(<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8zM6 8a2 2 0 1 0 4 0 2 2 0 1 0-4 0" />),
  install: I(<path d="M8 3v8M4.5 7.5 8 11l3.5-3.5M3 13.5h10" />),
  close: I(<path d="m4 4 8 8M12 4l-8 8" />),
  help: I(<path d="M6 6a2 2 0 1 1 2.6 1.9c-.4.2-.6.5-.6.9V10M8 12.5v.01M8 14.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13z" />),
  check: I(<path d="m3 8.5 3 3 7-7" />),
  alert: I(<path d="M8 2 1.5 13.5h13zM8 6.5V9.5M8 11.5v.01" />),
};

function ToolButton({ icon, label, onClick, pressed, disabled, title, className = '', testid }: { icon: React.ReactNode; label: string; onClick: () => void; pressed?: boolean; disabled?: boolean; title?: string; className?: string; testid?: string }): React.JSX.Element {
  return (
    <button
      type="button"
      className={`hangar-tool ${pressed ? 'hangar-tool--on' : ''} ${className}`}
      onClick={onClick}
      aria-pressed={pressed}
      disabled={disabled}
      title={title ?? label}
      data-testid={testid}
    >
      {icon}
      <span className="hangar-tool-label type-label">{label}</span>
    </button>
  );
}

// ---- frame selector -------------------------------------------------------------------------------
export function FrameSelector(): React.JSX.Element {
  const { t } = useI18n();
  const ff = useAssembly((s) => s.doc.formFactor);
  return (
    <div className="hangar-frames" role="group" aria-label={t('hangar.frame')}>
      <span className="type-label hangar-frames-label">{t('hangar.frame')}</span>
      {FORM_FACTORS.map((f: FormFactor) => (
        <button key={f} type="button" className={`hangar-frame ${ff === f ? 'hangar-frame--on' : ''}`} aria-pressed={ff === f} aria-label={t(`hangar.frame.${f.toLowerCase()}`)} data-frame={f} onClick={() => setFrame(f)}>
          <span className="type-data">{f}</span>
        </button>
      ))}
    </div>
  );
}

// ---- slot rail + rack ---------------------------------------------------------------------------
export function SlotRail(): React.JSX.Element {
  const { t } = useI18n();
  const active = useAssembly((s) => s.ui.activeSlot);
  const installed = useAssembly((s) => s.doc.installed);
  return (
    <div className="hangar-slots" role="group" aria-label={t('hangar.slots')}>
      {SLOTS.map((s) => (
        <button
          key={s}
          type="button"
          className={`hangar-slot ${active === s ? 'hangar-slot--on' : ''} ${installed[s] ? '' : 'hangar-slot--empty'}`}
          aria-pressed={active === s}
          data-slot={s}
          aria-label={installed[s] ? t(`slot.${s}`) : `${t(`slot.${s}`)}: ${t('hangar.not_installed')}`}
          onClick={() => selectSlot(s)}
        >
          <SlotIcon slot={s} />
          <span className="hangar-slot-name type-label">{t(`slot.${s}`)}</span>
          {!installed[s] && (
            <span className="hangar-slot-flag" aria-hidden="true">
              !
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

function RackCell({ partId, slot }: { partId: string; slot: PartSlot }): React.JSX.Element {
  const { t, lang } = useI18n();
  const installedId = useAssembly((s) => s.doc.installed[slot]?.partId ?? null);
  const held = useAssembly((s) => s.ui.held);
  const inspect = useAssembly((s) => s.ui.inspectPart);
  const ref = useRef<HTMLButtonElement>(null);
  const name = partName(partId, lang, partById(partId)?.name ?? partId);
  const inHand = held?.partId === partId && held.from === 'rack';
  const isInstalled = installedId === partId;
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    dragBus.rackCells.set(partId, el);
    dragBus.invalidate();
    return () => {
      if (dragBus.rackCells.get(partId) === el) dragBus.rackCells.delete(partId);
      dragBus.invalidate();
    };
  }, [partId]);
  const state = inHand ? t('hangar.in_hand') : isInstalled ? t('hangar.installed') : '';
  return (
    <button
      ref={ref}
      type="button"
      className={`hangar-cell ${isInstalled ? 'hangar-cell--installed' : ''} ${inHand ? 'hangar-cell--held' : ''} ${inspect === partId ? 'hangar-cell--inspect' : ''}`}
      data-part={partId}
      aria-pressed={inHand}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        dragBus.pressed = partId;
        dragBus.invalidate();
        beginPress({
          source: { kind: 'rack', partId },
          clientX: e.clientX,
          clientY: e.clientY,
          panX: window.matchMedia('(max-width: 760px)').matches,
          onTap: () => {
            if (inHand) cancelHeld();
            else pickFromRack(partId, 'tap');
          },
        });
      }}
      onClick={(e) => {
        // keyboard (Enter / Space): pick; pointer clicks are handled on pointer-up above
        if (e.detail !== 0) return;
        if (inHand) cancelHeld();
        else pickFromRack(partId, 'key');
      }}
    >
      <span className="hangar-cell-thumb" data-thumb aria-hidden="true" />
      {/* the name is the visible text, so speech users can say it (WCAG 2.5.3) */}
      <span className="hangar-cell-name type-small">{name}</span>
      {state ? (
        <>
          <span className="pd-sr">: </span>
          <span className={`hangar-cell-badge type-label ${inHand ? 'hangar-cell-badge--held' : ''}`}>{state}</span>
        </>
      ) : (
        <span className="pd-sr">. {t('help.part_tap')}</span>
      )}
    </button>
  );
}

export function Rack(): React.JSX.Element {
  const { t } = useI18n();
  const slot = useAssembly((s) => s.ui.activeSlot);
  const scenarioId = useMission((s) => s.design.scenarioId);
  const parts = partsFor(slot, scenarioId);
  return (
    <section className="hangar-rack" data-drop="rack" aria-labelledby="hangar-rack-h">
      <h3 id="hangar-rack-h" className="type-label hangar-rack-h">
        <span className="pd-sr">{t('hangar.rack')}: </span>
        {t('hangar.rack_for', { slot: t(`slot.${slot}`) })}
      </h3>
      <div className="hangar-cells">
        {parts.map((p) => (
          <RackCell key={p.id} partId={p.id} slot={slot} />
        ))}
      </div>
    </section>
  );
}

// ---- inspector ----------------------------------------------------------------------------------
export function Inspector(): React.JSX.Element | null {
  const { t, lang, cadet } = useI18n();
  const ui = useAssembly((s) => s.ui);
  const doc = useAssembly((s) => s.doc);
  const design = useMission((s) => s.design);
  const result = useMission((s) => s.result);
  const held = ui.held;
  const sel = !held && ui.selected ? doc.installed[ui.selected] : null;
  const partId = held?.partId ?? sel?.partId ?? ui.inspectPart;
  const part = partId ? partById(partId) : undefined;
  const v = partId ? partVisual(partId) : undefined;
  const slot = (v?.slot ?? null) as PartSlot | null;
  const occupant = slot ? doc.installed[slot] : null;
  const isInstalled = !!occupant && occupant.partId === partId;
  const showPreview = !!part && !!slot && !isInstalled && (!held || held.from === 'rack');
  const preview = useMemo(() => (showPreview && part && slot ? equipPreview(design, result, slot, part.id) : null), [showPreview, part, slot, design, result]);
  const headRef = useRef<HTMLHeadingElement>(null);
  if (!part || !v || !slot) return null;
  const name = partName(part.id, lang, part.name);
  const avail = orientAvailability();
  const install = held ? { step: held.step, flip: held.flip } : sel ?? (isInstalled ? occupant : null);
  const deg = install ? stepsOf(v)[install.step] ?? 0 : null;
  const stats = cardStats(part, cadet, design);
  const mode: 'held' | 'installed' | 'rack' = held ? 'held' : isInstalled ? 'installed' : 'rack';
  return (
    <aside className={`hangar-inspector hangar-inspector--${mode}`} aria-labelledby="hangar-insp-h" data-testid="hangar-inspector" data-part={part.id} data-mode={mode}>
      <header className="hangar-insp-head">
        <span className="hangar-insp-slot">
          <SlotIcon slot={slot} />
          <span className="type-label">{t(`slot.${slot}`)}</span>
        </span>
        <h3 id="hangar-insp-h" ref={headRef} className="type-heading hangar-insp-name" tabIndex={-1}>
          {name}
        </h3>
        <span className="type-label hangar-insp-state">{mode === 'held' ? t('hangar.in_hand') : mode === 'installed' ? t('hangar.installed') : occupant ? '' : t('hangar.not_installed')}</span>
        <button type="button" className="hangar-icon-btn hangar-insp-close" aria-label={t('hangar.close')} onClick={() => (held ? cancelHeld() : clearSelection())}>
          {Icons.close}
        </button>
      </header>
      <dl className="hangar-insp-stats">
        {stats.slice(0, 6).map(([label, val, unit]) => (
          <div key={label}>
            <dt className="type-label">{t(label)}</dt>
            <dd className="type-data" dir="ltr">
              {fmtNum(lang, val, 4)} <span className="sp-unit">{unitText(t, unit)}</span>
            </dd>
          </div>
        ))}
      </dl>
      {preview && (
        <div className="hangar-insp-preview" data-testid="hangar-preview">
          <p className="type-label">{t('bench.if_equip')}</p>
          <ul className="bench-chips">
            {preview.score !== 0 && (
              <li className={`bench-chip bench-chip--${preview.score > 0 ? 'ok' : 'fail'}`}>
                {fmtSigned(lang, preview.score, 0)} {t('bench.pts')}
              </li>
            )}
            {preview.goals.map((g) => (
              <li key={g.id} className={`bench-chip bench-chip--${g.fixes ? 'ok' : 'fail'}`}>
                {t(g.fixes ? 'bench.fixes' : 'bench.breaks', { goal: t(`req.${g.id}`) })}
              </li>
            ))}
            {preview.gauges.slice(0, 3).map((c) => (
              <li key={c.gauge} className={`bench-chip bench-chip--${c.state === 'ok' ? 'plain' : c.state}`}>
                {t(`gauge.${c.gauge}`)} {fmtSigned(lang, c.delta, 2)} {unitText(t, c.unit)}
              </li>
            ))}
            {preview.goals.length === 0 && preview.gauges.length === 0 && preview.score === 0 && <li className="bench-chip bench-chip--plain">{t('bench.no_change')}</li>}
          </ul>
        </div>
      )}
      {(mode === 'held' || mode === 'installed') && (
        <div className="hangar-insp-orient">
          <span className="type-small" dir="auto">
            {deg !== null ? t('hangar.orientation', { deg: fmtNum(lang, deg) }) : ''}
            {install?.flip ? ` · ${t('hangar.flipped_tag')}` : ''}
          </span>
          <div className="hangar-insp-row">
            <ToolButton icon={Icons.rotCcw} label={t('hangar.rotate_ccw')} onClick={() => rotate(-1)} disabled={!avail.rotate} title={avail.rotate ? undefined : t('hangar.rotate_fixed')} testid="rotate-ccw" />
            <ToolButton icon={Icons.rotCw} label={t('hangar.rotate_cw')} onClick={() => rotate(1)} disabled={!avail.rotate} title={avail.rotate ? undefined : t('hangar.rotate_fixed')} testid="rotate-cw" />
            <ToolButton icon={Icons.flip} label={t('hangar.flip')} onClick={() => flip()} disabled={!avail.flip} title={avail.flip ? undefined : t('hangar.flip_fixed')} testid="flip" />
          </div>
          <p className="type-small hangar-insp-note">{!avail.rotate ? t('hangar.rotate_fixed') : t('hangar.visual_only')}</p>
        </div>
      )}
      <div className="hangar-insp-actions">
        {mode === 'installed' && (
          <button type="button" className="sp-btn sp-btn--secondary hangar-insp-btn" onClick={() => removeSlot(slot)} data-testid="insp-remove">
            {Icons.remove} {t('hangar.detach')}
          </button>
        )}
        {mode === 'rack' && !occupant && (
          <button type="button" className="sp-btn sp-btn--primary hangar-insp-btn" onClick={() => installPart(part.id)} data-testid="insp-install">
            {Icons.install} {t('hangar.attach')}
          </button>
        )}
        {mode === 'rack' && occupant && (
          <>
            <p className="type-small hangar-insp-blocked">{t('hangar.socket_blocked')}</p>
            <button type="button" className="sp-btn sp-btn--secondary hangar-insp-btn" onClick={() => removeSlot(slot, part.id)} data-testid="insp-remove-occupant">
              {Icons.remove} {t('hangar.remove_named', { part: partName(occupant.partId, lang, occupant.partId) })}
            </button>
          </>
        )}
        {mode === 'held' && <p className="type-small hangar-insp-hint">{t('hangar.hint.rotate')}</p>}
      </div>
    </aside>
  );
}

// ---- build check --------------------------------------------------------------------------------
export function BuildCheck(): React.JSX.Element {
  const { t } = useI18n();
  const result = useMission((s) => s.result);
  const installed = useAssembly((s) => s.doc.installed);
  const [open, setOpen] = useState(false);
  const missing = SLOTS.filter((s) => !installed[s]);
  const fails = result.fit.filter((f) => !f.pass);
  const n = missing.length + fails.length;
  const ready = n === 0;
  return (
    <section className={`hangar-check ${ready ? 'hangar-check--ok' : 'hangar-check--issues'}`} aria-labelledby="hangar-check-h" data-testid="build-check" data-ready={ready ? 'true' : 'false'} data-issues={n}>
      <button type="button" className="hangar-check-head" aria-expanded={open} onClick={() => setOpen(!open)} disabled={ready}>
        <span className="hangar-check-icon">{ready ? Icons.check : Icons.alert}</span>
        <span id="hangar-check-h" className="type-label">
          {t('hangar.fit_title')}
        </span>
        <span className="type-small hangar-check-sum">{ready ? t('hangar.fit_ready') : t('hangar.fit_issues')}</span>
        {!ready && <span className="hangar-check-count type-data">{n}</span>}
      </button>
      {!ready && open && (
        <ul className="hangar-check-list">
          {missing.map((s) => (
            <li key={s}>
              <button type="button" className="hangar-check-item" onClick={() => selectSlot(s)}>
                <SlotIcon slot={s} />
                <span className="type-small">
                  <strong>{t(`slot.${s}`)}</strong> {t('hangar.not_installed')}
                </span>
              </button>
            </li>
          ))}
          {fails.map((f) => (
            <li key={f.check} className="hangar-check-fit">
              <span className="type-small">
                <strong>{t(`check.${f.check}`)}</strong> {tMsg(f.reason)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ---- toolbar ------------------------------------------------------------------------------------
export function Toolbar({ onReset }: { onReset: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const canUndo = useAssembly((s) => s.canUndo);
  const canRedo = useAssembly((s) => s.canRedo);
  const ui = useAssembly((s) => s.ui);
  const anyInstalled = useAssembly((s) => SLOTS.some((k) => s.doc.installed[k]));
  const deployables = useAssembly((s) => SLOTS.some((k) => s.doc.installed[k] && partVisual(s.doc.installed[k]!.partId)?.deployClip)) && hasDeployables();
  const [camOpen, setCamOpen] = useState(false);
  const views = [
    ['front', Icons.front],
    ['top', Icons.top],
    ['side', Icons.side],
    ['orbit', Icons.orbit],
  ] as const;
  return (
    <div className="hangar-toolbar" role="toolbar" aria-label={t('hangar.tools')}>
      <div className="hangar-tool-group" role="group" aria-label={t('hangar.history')}>
        <ToolButton icon={Icons.undo} label={t('hangar.undo')} onClick={undo} disabled={!canUndo} title={canUndo ? undefined : t('hangar.nothing_undo')} testid="undo" />
        <ToolButton icon={Icons.redo} label={t('hangar.redo')} onClick={redo} disabled={!canRedo} title={canRedo ? undefined : t('hangar.nothing_redo')} testid="redo" />
        <ToolButton icon={Icons.reset} label={t('hangar.reset_design')} onClick={onReset} disabled={!anyInstalled} testid="reset-build" />
      </div>
      <div className="hangar-tool-group" role="group" aria-label={t('hangar.mounts')}>
        <ToolButton icon={Icons.explode} label={ui.exploded ? t('hangar.collapse') : t('hangar.explode')} pressed={ui.exploded} onClick={toggleExploded} testid="explode" />
        <ToolButton icon={Icons.shell} label={ui.hideShell ? t('hangar.show_shell') : t('hangar.hide_shell')} pressed={ui.hideShell} onClick={toggleShell} testid="shell" />
        <ToolButton icon={Icons.deploy} label={ui.deployed ? t('hangar.stow') : t('hangar.deploy')} pressed={ui.deployed} onClick={toggleDeploy} disabled={!deployables} title={deployables ? undefined : t('hangar.deploy_none')} testid="deploy" />
      </div>
      <div className={`hangar-tool-group hangar-views ${camOpen ? 'hangar-views--open' : ''}`} role="group" aria-label={t('hangar.views')}>
        <button type="button" className="hangar-tool hangar-views-toggle" aria-expanded={camOpen} onClick={() => setCamOpen(!camOpen)}>
          {Icons.view}
          <span className="hangar-tool-label type-label">{t('hangar.views')}</span>
        </button>
        {views.map(([v, icon]) => (
          <ToolButton
            key={v}
            icon={icon}
            label={t(`hangar.camera.${v}`)}
            pressed={ui.view === v && !ui.selected}
            onClick={() => {
              setView(v);
              setCamOpen(false);
            }}
            className="hangar-view-btn"
            testid={`view-${v}`}
          />
        ))}
        <ToolButton
          icon={Icons.recenter}
          label={t('hangar.reset_view')}
          onClick={() => {
            resetView();
            setCamOpen(false);
          }}
          className="hangar-view-btn hangar-reset-view"
          testid="reset-view"
        />
      </div>
    </div>
  );
}

// ---- toast + live region -------------------------------------------------------------------------
export function ToastLine(): React.JSX.Element {
  const { t, lang } = useI18n();
  const toast = useHangarFeed((s) => s.toast);
  const held = useAssembly((s) => s.ui.held);
  const [coarse] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches);
  useEffect(() => {
    if (!toast) return undefined;
    const id = window.setTimeout(() => {
      if (useHangarFeed.getState().toast?.id === toast.id) dismissToast();
    }, toast.action ? 9000 : 5200);
    return () => window.clearTimeout(id);
  }, [toast]);
  const text = toast ? toastText(toast, t, lang) : null;
  const hint = held ? t('hangar.picked', { part: partName(held.partId, lang, held.partId) }) : coarse ? t('hangar.hint.touch') : t('hangar.hint.start');
  return (
    <>
      <div className="hangar-feedback" data-testid="hangar-feedback">
        {text && toast ? (
          <div className={`hangar-toast hangar-toast--${toast.tone}`} data-key={toast.key} data-testid="hangar-toast">
            <span className="hangar-toast-icon" aria-hidden="true">
              {toast.tone === 'warn' ? Icons.alert : toast.tone === 'ok' ? Icons.check : Icons.help}
            </span>
            <div className="hangar-toast-body">
              <p className="type-small hangar-toast-main">{text.main}</p>
              {text.detail && <p className="type-small hangar-toast-detail">{text.detail}</p>}
              {text.consequence && (
                <p className="type-small hangar-toast-cons" dir="auto">
                  {text.consequence}
                </p>
              )}
            </div>
            {toast.action && (
              <button type="button" className="sp-btn sp-btn--secondary hangar-toast-act" onClick={() => removeSlot(toast.action!.slot, toast.action!.then)} data-testid="toast-remove">
                {t('hangar.remove_named', { part: partName(useAssembly.getState().doc.installed[toast.action.slot]?.partId ?? '', lang, '') })}
              </button>
            )}
            <button type="button" className="hangar-icon-btn" aria-label={t('hangar.dismiss')} onClick={dismissToast}>
              {Icons.close}
            </button>
          </div>
        ) : (
          <p className="type-small hangar-hint">{hint}</p>
        )}
      </div>
      <p className="pd-sr" role="status" aria-live="polite" data-testid="hangar-live">
        {text ? [text.main, text.detail, text.consequence].filter(Boolean).join(' ') : ''}
      </p>
    </>
  );
}

// ---- reset dialog -------------------------------------------------------------------------------
export function ResetDialog({ onClose }: { onClose: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    return () => {
      if (opener?.isConnected) opener.focus();
    };
  }, []);
  return (
    <div className="hangar-dialog-backdrop" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        className="hangar-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="hangar-reset-h"
        data-testid="reset-dialog"
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Escape') onClose();
          if (e.key === 'Tab') {
            // keep focus inside the two buttons
            const first = cancelRef.current;
            const last = confirmRef.current;
            if (e.shiftKey && document.activeElement === first) {
              e.preventDefault();
              last?.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
              e.preventDefault();
              first?.focus();
            }
          }
        }}
      >
        <p id="hangar-reset-h" className="type-body">
          {t('hangar.reset_confirm')}
        </p>
        <div className="hangar-dialog-actions">
          <button ref={cancelRef} type="button" className="sp-btn sp-btn--secondary" onClick={onClose}>
            {t('hangar.cancel')}
          </button>
          <button
            ref={confirmRef}
            type="button"
            className="sp-btn sp-btn--primary"
            data-testid="reset-confirm"
            onClick={() => {
              resetBuild();
              onClose();
            }}
          >
            {t('hangar.confirm_reset')}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---- accessible mirror (A11) ---------------------------------------------------------------------
export function Mirror(): React.JSX.Element {
  const { t, lang } = useI18n();
  const doc = useAssembly((s) => s.doc);
  const held = useAssembly((s) => s.ui.held);
  const selected = useAssembly((s) => s.ui.selected);
  const design = useMission((s) => s.design);
  const rendered = useHangarFeed((s) => s.rendered);
  const name = (id: string) => partName(id, lang, id);
  const heldSlot = held ? partVisual(held.partId)?.slot : null;
  return (
    <section className="hangar-mirror" aria-labelledby="hangar-mirror-h" data-testid="hangar-mirror" data-frame={doc.formFactor} data-design-frame={design.formFactor} data-rendered-frame={rendered.frame ?? ''}>
      <h3 id="hangar-mirror-h" className="type-label">
        {t('hangar.mounts')}
      </h3>
      <ul>
        {SLOTS.map((s) => {
          const ins = doc.installed[s];
          return (
            <li
              key={s}
              data-slot={s}
              data-installed={ins?.partId ?? ''}
              data-design={design.parts[s]}
              data-rendered={rendered[s] ?? ''}
              data-step={ins?.step ?? ''}
              data-flip={ins ? String(ins.flip) : ''}
              data-selected={selected === s ? 'true' : 'false'}
            >
              <span className="type-small">
                {ins ? t('hangar.mount_filled', { slot: t(`slot.${s}`), part: name(ins.partId) }) : `${t('hangar.mount_empty', { slot: t(`slot.${s}`) })}. ${t('hangar.not_installed')}`}
              </span>
              {held && heldSlot === s && !(ins && held.from !== s) ? (
                <button type="button" className="sp-btn sp-btn--secondary" onClick={() => installPart(held.partId)}>
                  {t('hangar.install_here', { part: name(held.partId) })}
                </button>
              ) : (
                <button type="button" className="sp-btn sp-btn--quiet" onClick={() => (ins ? selectInstalled(s) : selectSlot(s))} aria-pressed={selected === s}>
                  {ins ? t('hangar.part_details') : t('hangar.empty_hint', { slot: t(`slot.${s}`) })}
                </button>
              )}
              {ins && (
                <button type="button" className="sp-btn sp-btn--quiet" onClick={() => removeSlot(s)}>
                  {t('hangar.remove_named', { part: name(ins.partId) })}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ---- controls help ------------------------------------------------------------------------------
export function HelpButton(): React.JSX.Element {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <div className="hangar-help">
      <button type="button" className="hangar-icon-btn" aria-expanded={open} aria-label={t('hangar.help_title')} onClick={() => setOpen(!open)} data-testid="hangar-help">
        {Icons.help}
      </button>
      {open && (
        <div className="hangar-help-pop" role="note">
          <p className="type-label">{t('hangar.help_title')}</p>
          <ul className="type-small">
            <li>{t('help.part_drag')}</li>
            <li>{t('help.part_tap')}</li>
            <li>{t('help.mouse_orbit')}</li>
            <li>{t('help.mouse_zoom')}</li>
            <li>{t('help.keyboard_rotate')}</li>
            <li>{t('help.keyboard_confirm')}</li>
            <li>{t('help.keyboard_escape')}</li>
            <li>{t('hangar.help_keys')}</li>
          </ul>
        </div>
      )}
    </div>
  );
}

export { cancelHeld, clearSelection };
