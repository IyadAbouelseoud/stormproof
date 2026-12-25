// What hangs on the board and where, in metres from its middle. At first everything: two missions side by side and the
// challenges as slips. Once a mission is taken up the rest is taken down and the board becomes that mission's own corner,
// with more of its pictures. Mirrored for a right-to-left reader.
import { create } from 'zustand';
import { ALL_CHALLENGES, JEDDAH_CHALLENGES, type Challenge } from '../../../challenges';
import { SITE } from '../../core/contracts';
import { dressingOf } from '../../core/dressing';
import { useGame } from '../../core/mission';
import { usePapers, type BoardFrame, type Rect, scaleOf } from '../../hud/paper';

export const BOARD: BoardFrame = { center: SITE.board.center, right: [0, 0, -1], normal: [1, 0, 0] };
export const W = 0.62;
export const L = 340;
/** Metres to a layout pixel on every sheet of this board. */
export const K = W / L;
const TOP = 0.6;
/** Top edge of the mission sheets, under their pictures. */
const CARD_TOP = 0.095;
export const missionOf = (c: Challenge): string => (JEDDAH_CHALLENGES.includes(c) ? 'jeddah-flood' : 'angola');
export const COLUMNS = ['angola', 'jeddah-flood', 'challenges'] as const;
export type Column = (typeof COLUMNS)[number];
export type MissionId = 'angola' | 'jeddah-flood';

/** `col`: the column a small screen looks at. `notes`: the long notes are out. `open`: a newcomer has opened the envelope of challenges. */
export const useBoard = create<{ col: Column; notes: boolean; open: boolean }>(() => ({ col: 'angola', notes: false, open: false }));
/** Until the first flight the challenges wait in one envelope and the two missions have the board. */
export const useFolded = (): boolean => { const open = useBoard((s) => s.open); const flown = useGame((s) => s.past.length > 0); return !flown && !open; };
export const BUNDLE_L = 220;

export interface PrintSpec { key: string; src: string; date: string; credit: string; mission: MissionId; layout: number; rain?: boolean; /** What somebody wrote on it: text key board.note.<note>. */ note: string }
const PICK: { mission: MissionId; date: string; place: string; layout: number; note: string }[] = [
  { mission: 'angola', place: 'river', date: '2017-10-07', layout: 200, note: 'dry' },
  { mission: 'angola', place: 'river', date: '2018-03-11', layout: 200, note: 'green' },
  { mission: 'angola', place: 'river', date: '2016-08-23', layout: 200, note: 'dry' },
  { mission: 'angola', place: 'river', date: '2024-01-29', layout: 200, note: 'green_again' },
  { mission: 'jeddah-flood', place: 'target', date: '2018-06-16', layout: 176, note: 'clear' },
  { mission: 'jeddah-flood', place: 'region', date: '2022-11-24', layout: 200, note: 'flood' },
];
export const PRINTS: PrintSpec[] = PICK.flatMap((p, i) => {
  const all = dressingOf(p.mission).targetImages.filter((x) => x.place === p.place && x.date === p.date);
  const x = all[Math.floor(all.length / 2)];
  return x ? [{ key: `print-${i}`, src: x.src, date: x.date, credit: x.credit, mission: p.mission, layout: p.layout, rain: x.kind === 'rain', note: p.note }] : [];
});
export const CALENDAR = 220;
/** From one challenge slip to the next: eight of them fill the column. */
const SLIP = 0.151;

export interface Spot { at: [number, number]; w: number; turn: number; over?: number; away?: boolean }
export const SHEET_IDS = ['angola', 'jeddah-flood', ...ALL_CHALLENGES.map((c) => c.id)] as const;
/** Every sheet's place for what is taken up now. */
export function spots(onId: string | null, small: boolean, rtl: boolean, notes = false, folded = false): Record<string, Spot> {
  const s = rtl ? -1 : 1;
  const out: Record<string, Spot> = {};
  const put = (id: string, x: number, y: number, w: number, turn: number, more: Partial<Spot> = {}): void => { out[id] = { at: [x * s, y], w, turn: turn * s, ...more }; };
  const c = ALL_CHALLENGES.find((x) => x.id === onId);
  const mission = (c ? missionOf(c) : onId) as MissionId | null;
  const gone = { away: true };
  // the whole board
  const aw: Partial<Spot> = mission && mission !== 'angola' ? gone : {};
  const jw: Partial<Spot> = mission && mission !== 'jeddah-flood' ? gone : {};
  put('angola', -0.765, CARD_TOP, W, 0.008, { ...aw, away: Boolean(c) || Boolean(aw.away) });
  put('jeddah-flood', 0, CARD_TOP, W, -0.007, { ...jw, away: Boolean(c) || Boolean(jw.away) });
  ALL_CHALLENGES.forEach((x, i) => put(x.id, 0.765 + [0.008, -0.006, 0.004, -0.009][i % 4]!, TOP - i * SLIP, W, [0.008, -0.007, 0.005, -0.009][i % 4]!, { away: (Boolean(mission) || folded) && x.id !== onId }));
  put('bundle', small ? 0.765 : 1.0, small ? 0.36 : 0.22, small ? 0.5 : 0.38, 0.03, { away: Boolean(mission) || !folded });
  put('print-0', -0.94, TOP, 0.352, 0.014, aw);
  put('print-1', -0.592, TOP - 0.045, 0.352, -0.022, { over: 0.003, ...aw });
  put('print-2', -0.765, TOP, 0.3, 0.02, gone);
  put('print-3', -0.765, TOP, 0.3, -0.02, gone);
  put('print-4', -0.2, TOP, 0.3, 0.011, jw);
  put('print-5', 0.1, TOP, 0.3, -0.02, gone);
  put('calendar', 0.155, TOP - 0.03, 0.372, -0.012, jw);
  if (!mission && folded && !small) {
    // a newcomer's board: two missions, large, each under its own pictures
    put('angola', -0.745, 0.005, 0.84, 0.008);
    put('jeddah-flood', 0.175, -0.015, 0.84, -0.007);
    put('print-0', -0.955, TOP + 0.02, 0.45, 0.016);
    put('print-1', -0.53, TOP - 0.01, 0.45, -0.02, { over: 0.003 });
    put('print-4', -0.03, TOP + 0.02, 0.40, 0.011);
    put('calendar', 0.385, TOP - 0.02, 0.43, -0.014, { over: 0.003 });
    return out;
  }
  if (!mission || !onId) return out;
  // one mission's corner
  if (small) {
    put(onId, 0, CARD_TOP + 0.01, W, 0.004);
    // The long notes lie where the pictures hang.
    if (notes) { for (const k of ['print-0', 'print-1', 'print-4', 'calendar']) out[k] = { ...out[k]!, away: true }; return out; }
    if (mission === 'angola') { put('print-0', -0.17, TOP, 0.35, 0.014); put('print-1', 0.17, TOP - 0.04, 0.35, -0.02, { over: 0.003 }); }
    else { put('print-4', -0.2, TOP, 0.3, 0.011); put('calendar', 0.155, TOP - 0.03, 0.372, -0.012); }
    return out;
  }
  put(onId, -0.5, 0.52, W, 0.005);
  if (mission === 'angola') {
    put('print-0', 0.075, TOP - 0.02, 0.43, 0.012);
    put('print-1', 0.53, TOP - 0.05, 0.43, -0.014, { over: 0.003 });
    put('print-2', 0.1, 0.012, 0.35, -0.02, { over: 0.005 });
    put('print-3', 0.49, -0.025, 0.35, 0.016, { over: 0.007 });
  } else {
    put('print-4', 0.12, TOP - 0.02, 0.52, 0.007);
    put('calendar', 0.6, TOP - 0.035, 0.36, -0.016, { over: 0.003 });
    put('print-5', 0.58, 0.16, 0.39, 0.02, { over: 0.005 });
  }
  return out;
}
const READABLE = 0.82;
/** Can the words of a sheet be read when this part of the board fills the window? */
const reads = (r: Rect): boolean => scaleOf(r) * K >= READABLE;
const WHOLE: Rect = { x: 0, y: -0.02, w: 2.52, h: 1.42 };
export const wholeBoard = WHOLE;
export const isSmall = (): boolean => !reads(WHOLE);
/** The part of the board to look at. */
export function look(onId: string | null, notes: boolean, col: Column, rtl: boolean, folded = false): Rect {
  const small = isSmall();
  const s = rtl ? -1 : 1;
  if (!onId) {
    if (!small) return folded ? { x: 0.02 * s, y: 0.0, w: 2.8, h: 1.3 } : WHOLE;
    const x = (COLUMNS.indexOf(col) - 1) * 0.765 * s;
    const column = { x, y: 0, w: 0.71, h: 1.34 };
    return reads(column) ? column : { x, y: col === 'challenges' ? 0.2 : 0.02, w: 0.7, h: 0.8 };
  }
  if (!small) return { x: 0, y: 0.035, w: 1.75, h: 1.2 };
  const at = notes ? TOP : CARD_TOP + 0.01;
  const tall = (usePapers.getState().px[notes ? 'notes' : onId] ?? 380) * K;
  const all = { x: 0, y: (TOP + 0.05 + at - tall - 0.04) / 2, w: 0.72, h: TOP + 0.05 - (at - tall) + 0.04 };
  return reads(all) ? all : { x: 0, y: at - tall / 2 + 0.01, w: 0.7, h: tall + 0.08 };
}
