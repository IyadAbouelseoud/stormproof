// Pointer drag flow shared by the rack (HTML) and installed parts (3D): press → acknowledge,
// move past a small threshold → the part is lifted and follows the pointer, release → snap to the
// socket under the pointer, back to the rack, or back where it came from. Tap (no move) is handled by
// the caller. Window listeners only live for the duration of one press.
import type { PartSlot } from '@stormproof/engine';
import { useAssembly } from '../state/assemblyStore';
import { dragBus, overRack, socketAt } from './dragBus';
import { dropHeld, liftInstalled, pickFromRack } from './hangarController';

const THRESHOLD = 6; // px before a press becomes a drag

export interface PressOptions {
  source: { kind: 'rack'; partId: string } | { kind: 'installed'; slot: PartSlot };
  clientX: number;
  clientY: number;
  /** Called when the press ends without moving (a tap/click). */
  onTap: () => void;
  /** Called when a drag starts and ends (to disable / re-enable camera controls). */
  onDragChange?: (dragging: boolean) => void;
  /** Touch on a sideways-scrolling rack: a mostly horizontal swipe scrolls the rack instead of lifting. */
  panX?: boolean;
}

let active: (() => void) | null = null;

export function beginPress(o: PressOptions): void {
  active?.();
  const sx = o.clientX;
  const sy = o.clientY;
  let dragging = false;
  const move = (e: PointerEvent) => {
    if (!dragging && Math.hypot(e.clientX - sx, e.clientY - sy) < THRESHOLD) return;
    if (!dragging && o.panX && e.pointerType !== 'mouse' && Math.abs(e.clientX - sx) > Math.abs(e.clientY - sy)) {
      // the browser scrolls the strip (touch-action: pan-x); this press is neither a tap nor a drag
      cleanup();
      dragBus.pressed = null;
      dragBus.invalidate();
      return;
    }
    if (!dragging) {
      dragging = true;
      o.onDragChange?.(true);
      if (o.source.kind === 'rack') pickFromRack(o.source.partId, 'drag');
      else liftInstalled(o.source.slot, 'drag');
    }
    dragBus.pointer = { x: e.clientX, y: e.clientY };
    dragBus.invalidate();
    e.preventDefault();
  };
  const end = (e: PointerEvent) => {
    cleanup();
    dragBus.pressed = null;
    if (!dragging) {
      dragBus.invalidate();
      if (e.type === 'pointerup') o.onTap();
      return;
    }
    const held = useAssembly.getState().ui.held;
    const onRack = overRack(e.clientX, e.clientY);
    const socket = onRack || e.type !== 'pointerup' ? null : socketAt(e.clientX, e.clientY);
    const from = dragBus.ghost;
    dragBus.pointer = null;
    dragBus.hover = null;
    o.onDragChange?.(false);
    if (held) dropHeld(socket, { onRack, from: from ?? undefined });
    dragBus.invalidate();
  };
  const cleanup = () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', end);
    window.removeEventListener('pointercancel', end);
    active = null;
  };
  window.addEventListener('pointermove', move, { passive: false });
  window.addEventListener('pointerup', end);
  window.addEventListener('pointercancel', end);
  active = cleanup;
}
