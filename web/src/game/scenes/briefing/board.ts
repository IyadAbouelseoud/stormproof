// What hangs on the board and where, in metres from its middle. Three columns: a mission, a mission, the challenges.
// The columns change sides for a right-to-left reader.
import { create } from 'zustand';
import { ALL_CHALLENGES, JEDDAH_CHALLENGES, type Challenge } from '../../../challenges';
import { SITE } from '../../core/contracts';
import { usePapers, type BoardFrame, type Rect, scaleOf } from '../../hud/paper';

export const BOARD: BoardFrame = { center: SITE.board.center, right: [0, 0, -1], normal: [1, 0, 0] };
export const W = 0.62;
export const L = 340;
/** Metres to a layout pixel on every sheet of this board. */
export const K = W / L;
export const TOP = 0.605;
/** Top edge of the mission sheets, under their pictures. */
export const CARD_TOP = 0.105;
/** The long notes hang from the top and cover the pictures. */
export const NOTES_TOP = 0.6;
export const missionOf = (c: Challenge): string => (JEDDAH_CHALLENGES.includes(c) ? 'jeddah-flood' : 'angola');
export const COLUMNS = ['angola', 'jeddah-flood', 'challenges'] as const;
export type Column = (typeof COLUMNS)[number];
export const xOf = (c: Column, rtl: boolean): number => (COLUMNS.indexOf(c) - 1) * 0.765 * (rtl ? -1 : 1);

/** `col`: the column a small screen looks at. `notes`: the long notes are out. */
export const useBoard = create<{ col: Column; notes: boolean }>(() => ({ col: 'angola', notes: false }));

export interface Hung { id: string; col: Column; x: number; top: number; turn: number }
/** Mission sheets first, then the challenge slips one under the other. */
export function hung(rtl: boolean): Hung[] {
  const cx = xOf('challenges', rtl);
  return [
    { id: 'angola', col: 'angola', x: xOf('angola', rtl), top: CARD_TOP, turn: 0.008 },
    { id: 'jeddah-flood', col: 'jeddah-flood', x: xOf('jeddah-flood', rtl), top: CARD_TOP, turn: -0.007 },
    ...ALL_CHALLENGES.map((c, i): Hung => ({ id: c.id, col: 'challenges', x: cx + [0.008, -0.006, 0.004, -0.009][i % 4]!, top: TOP - i * 0.302, turn: [0.012, -0.01, 0.006, -0.013][i % 4]! })),
  ];
}
const READABLE = 0.82;
/** Can the words of a sheet be read when this part of the board fills the window? */
const reads = (r: Rect): boolean => scaleOf(r) * K >= READABLE;
export const WHOLE: Rect = { x: 0, y: -0.02, w: 2.5, h: 1.4 };
export const isSmall = (): boolean => !reads(WHOLE);
/** The part of the board to look at. */
export function look(onId: string | null, notes: boolean, col: Column, rtl: boolean): Rect {
  if (!onId) {
    if (reads(WHOLE)) return WHOLE;
    const x = xOf(col, rtl);
    const column = { x, y: 0, w: 0.71, h: 1.34 };
    return reads(column) ? column : { x, y: col === 'challenges' ? 0.2 : 0.02, w: 0.7, h: 0.8 };
  }
  const h = hung(rtl).find((x) => x.id === onId)!;
  const tall = (usePapers.getState().px[notes ? 'notes' : onId] ?? 380) * K;
  const pin = notes ? NOTES_TOP : h.top;
  const top = notes || h.col === 'challenges' ? pin + 0.05 : TOP + 0.03;
  const card: Rect = { x: h.x, y: pin - tall / 2 + 0.01, w: 0.7, h: tall + 0.08 };
  const withPictures: Rect = { x: h.x, y: (top + pin - tall - 0.05) / 2, w: 0.78, h: top - (pin - tall) + 0.07 };
  const r = reads({ ...withPictures, h: withPictures.h * 1.02 }) ? withPictures : card;
  // No closer than print that would look like a poster.
  const zoom = (scaleOf(r) * K) / 1.5;
  return zoom > 1 ? { ...r, w: r.w * zoom, h: r.h * zoom } : r;
}
