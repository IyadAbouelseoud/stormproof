// Per-frame interaction data shared between the HTML layer and the 3D scene, kept OUT of React and
// Zustand (brief §6.2: no 60 fps transforms in a store). The scene writes socket screen positions each
// frame it draws; the pointer handlers write the pointer; drops are resolved from both.

export interface ScreenPoint {
  x: number;
  y: number;
  /** In front of the camera and inside the canvas. */
  visible: boolean;
}

export const dragBus = {
  /** The live canvas element (for client → canvas coordinates). */
  canvas: null as HTMLCanvasElement | null,
  /** Pointer in client px while a part is dragged; null otherwise. */
  pointer: null as { x: number; y: number } | null,
  /** Socket id → canvas-relative CSS px, refreshed every drawn frame. */
  sockets: new Map<string, ScreenPoint>(),
  /** Socket id the dragged part would snap to (valid or not), or null. */
  hover: null as string | null,
  /** Ghost position in frame space (where an install travels from). */
  ghost: null as [number, number, number] | null,
  /** Rack cell elements by part id (the rack pass draws each part's 3D thumbnail inside its cell). */
  rackCells: new Map<string, HTMLElement>(),
  /** Part id pressed on the rack (pointer-down acknowledgement: its thumbnail lifts). */
  pressed: null as string | null,
  /** Ask the canvas for a frame (set by the scene). */
  invalidate: () => {},
};

/** Snap radius in CSS px: larger on touch screens. */
export const snapRadius = (): number => (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches ? 72 : 56);

/** Nearest socket to a client point within the snap radius (null = none). */
export function socketAt(clientX: number, clientY: number, accept?: (id: string) => boolean): string | null {
  const c = dragBus.canvas;
  if (!c) return null;
  const r = c.getBoundingClientRect();
  const x = clientX - r.left;
  const y = clientY - r.top;
  let best: string | null = null;
  let bestD = snapRadius();
  for (const [id, p] of dragBus.sockets) {
    if (!p.visible || (accept && !accept(id))) continue;
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestD) {
      bestD = d;
      best = id;
    }
  }
  return best;
}

/** True when a client point is over the parts rack (dropping a lifted part there removes it). */
export function overRack(clientX: number, clientY: number): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.elementFromPoint(clientX, clientY);
  return !!el?.closest('[data-drop="rack"]');
}
