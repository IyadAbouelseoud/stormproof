// The bench as the player left it: one reducer (corner.ts) in one store, kept while we walk from room to room.
import { create } from 'zustand';
import type { PartSlot } from '../../core/contracts';
import { useMission } from '../../../store';
import { corner, start, type Act, type Corner } from './corner';

/** What is still in a tray when a build begins. The full build fills this list. */
export const LOOSE: readonly PartSlot[] = ['camera'];
export const SLOTS: readonly PartSlot[] = ['panels', 'battery', 'radio', 'computer', 'pointing', 'fuel', 'camera'];
const others = (loose: readonly PartSlot[]): PartSlot[] => SLOTS.filter((x) => !loose.includes(x));

export const useCorner = create<{ s: Corner; key: string }>(() => ({ s: start(LOOSE, others(LOOSE)), key: '' }));
export const act = (a: Act): void => useCorner.setState((c) => { const s = corner(c.s, a); return s === c.s ? c : { ...c, s }; });

/** A new mission, or one that comes back already built, sets the bench up afresh. The same one is left as it was. */
export function dressBench(built: boolean): void {
  const d = useMission.getState().design;
  const c = useCorner.getState();
  // Finishing the build must not pull the wings back in: a satellite that is already awake stays as it is.
  const key = d.scenarioId;
  if (c.key === key && (c.s.fitted.length === SLOTS.length || !built)) return;
  const loose = built ? [] : LOOSE;
  act({ do: 'reset', tray: loose, fitted: others(loose) });
  useCorner.setState({ key });
}
