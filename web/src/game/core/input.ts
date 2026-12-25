// Mouse, touch and keyboard. Buttons are real HTML buttons, so most input is the browser's; this adds
// the last-used device (for hints), a stack of key layers (only the top one listens) and focus care.
import { useEffect, useRef, type RefObject } from 'react';
import { create } from 'zustand';
import { useGameSettings } from './settings';

export type Device = 'mouse' | 'touch' | 'keyboard';
export const useDevice = create<{ device: Device }>(() => ({ device: 'mouse' }));
const setDevice = (device: Device): void => {
  if (useDevice.getState().device === device) return;
  useDevice.setState({ device });
  document.documentElement.dataset.input = device;
};

type KeyMap = Record<string, (e: KeyboardEvent) => void>;
interface Layer { map: { current: KeyMap }; modal: boolean }
const layers: Layer[] = [];
let started = false;

export function startInput(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches;
  useDevice.setState({ device: coarse ? 'touch' : 'mouse' });
  document.documentElement.dataset.input = coarse ? 'touch' : 'mouse';
  window.addEventListener('pointerdown', (e) => setDevice(e.pointerType === 'touch' ? 'touch' : 'mouse'), true);
  window.addEventListener('keydown', (e) => {
    if (['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) return;
    setDevice('keyboard');
    if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    const el = e.target as HTMLElement | null;
    const typing = Boolean(el?.closest?.('input:not([type=range]):not([type=checkbox]):not([type=radio]), textarea, [contenteditable]'));
    for (let i = layers.length - 1; i >= 0; i--) {
      const l = layers[i]!;
      const letter = e.key.length === 1 && e.key !== ' ' && !useGameSettings.getState().shortcuts;
      const fn = letter ? undefined : l.map.current[e.key] ?? l.map.current[e.code];
      if (fn && !(typing && e.key !== 'Escape')) {
        // Space and Enter belong to the focused control first.
        if ((e.key === ' ' || e.key === 'Enter') && el?.closest?.('button, a, summary, select, input, [role=button]')) return;
        e.preventDefault();
        fn(e);
        return;
      }
      if (l.modal) return;
    }
  });
}

/** Keys for as long as the component is mounted. The latest layer wins; a modal one blocks those below. */
export function useKeys(map: KeyMap, opts: { modal?: boolean; active?: boolean } = {}): void {
  const ref = useRef(map);
  ref.current = map;
  const { modal = false, active = true } = opts;
  useEffect(() => {
    if (!active) return undefined;
    const layer: Layer = { map: ref, modal };
    layers.push(layer);
    return () => { layers.splice(layers.indexOf(layer), 1); };
  }, [modal, active]);
}

const FOCUSABLE = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]';
export const focusables = (root: HTMLElement): HTMLElement[] =>
  [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.getClientRects().length > 0
    // Of a row of choices the browser stops only on the chosen one.
    && !(el instanceof HTMLInputElement && el.type === 'radio' && !el.checked && root.querySelector(`input[type=radio][name="${CSS.escape(el.name)}"]:checked`)));

/** Moves focus in when it opens, keeps Tab inside, and gives focus back when it closes. */
export function useModalFocus(ref: RefObject<HTMLElement | null>, active = true): void {
  useEffect(() => {
    if (!active) return undefined;
    const before = document.activeElement as HTMLElement | null;
    const root = ref.current;
    if (!root) return undefined;
    (root.querySelector<HTMLElement>('[data-autofocus]') ?? focusables(root)[0] ?? root).focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Tab') return;
      const list = focusables(root);
      if (!list.length) return;
      const at = list.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey ? at <= 0 : at === list.length - 1 || at < 0) {
        e.preventDefault();
        list[e.shiftKey ? list.length - 1 : 0]!.focus();
      }
    };
    root.addEventListener('keydown', onKey);
    return () => {
      root.removeEventListener('keydown', onKey);
      if (before?.isConnected) before.focus({ preventScroll: true });
    };
  }, [ref, active]);
}
