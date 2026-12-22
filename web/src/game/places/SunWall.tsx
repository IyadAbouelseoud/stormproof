// The wall screen in the control room, with the Sun on it. Before a crew has flown a stretch of time it shows
// the Sun as it was when the forecast was made (2019); afterwards, the Sun of the day itself.
import React from 'react';
import { sunNear } from '../../skyData';
import type { ISODate } from '../core/contracts';
import { livedMonths, useGame } from '../core/mission';
import { useMission } from '../../store';
import { SunScreen } from '../sky/SunDisc';
import { ROOM } from './ControlRoom';

export const FORECAST_YEAR = '2019-06-15';
export function useWallDate(date: ISODate): { date: ISODate; real: boolean } {
  const past = useGame((s) => s.past);
  const phase = useGame((s) => s.phase);
  const committed = useMission((s) => s.flight !== null) && phase !== null;
  const real = committed || livedMonths(past).has(date.slice(0, 7));
  return { date: real ? date : FORECAST_YEAR, real };
}
/** What the screen shows, for a caption: the picture's own date and whether it stands in for another day. */
export const wallPicture = (date: ISODate): ReturnType<typeof sunNear> => sunNear(date);

export function SunWall({ date }: { date: ISODate }): React.JSX.Element {
  const wall = useWallDate(date);
  const { center, size } = ROOM.sunScreen;
  return <group position={[center[0] + 0.02, center[1], center[2]]} rotation-y={Math.PI / 2}><SunScreen date={wall.date} size={size} /></group>;
}
