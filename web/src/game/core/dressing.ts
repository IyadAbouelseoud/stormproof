// Everything that differs by mission, by scenario id. Scenes look here and never test for a mission by name.
// `props` name the set dressing the Story and Hangar lanes model (docs/ART.md, "Each mission leaves its mark").
import { scenario } from '../../engineAdapter';
import { SKY, rainFrames, targetInSeason, type TargetPicture } from '../../skyData';
import type { MissionDressing } from './contracts';

export interface Dressing extends MissionDressing {
  /** Text key prefix: mission.<text>.title, .card, .brief, .breath, .limit1.. */
  text: string;
  limits: number;
  target: { lat: number; lon: number };
  /** The day the mission is about, if it has one. */
  eventDate?: string;
}

const pictures = (id: string): MissionDressing['targetImages'] =>
  (SKY.target[id] ?? []).map((p) => ({ src: p.src, date: p.date, kind: p.kind, credit: p.credit, place: p.place }));

const TABLE: Record<string, Omit<Dressing, 'targetImages' | 'target' | 'eventDate'>> = {
  angola: {
    scenarioId: 'angola', text: 'angola', limits: 2,
    props: ['print_river_dry', 'print_river_green', 'jar_red_soil', 'acacia_pods', 'rain_gauge'],
    voice: ['radio.angola.1', 'radio.angola.2'],
  },
  'jeddah-flood': {
    scenarioId: 'jeddah-flood', text: 'jeddah', limits: 3,
    props: ['print_city_coast', 'print_valleys', 'coral_stone', 'tide_chart', 'calendar_ringed'],
    voice: ['radio.jeddah.1', 'radio.jeddah.2'],
  },
};
export function dressingOf(scenarioId: string): Dressing {
  const sc = scenario(scenarioId);
  return {
    ...(TABLE[scenarioId] ?? TABLE.angola!),
    targetImages: pictures(scenarioId),
    target: { lat: sc?.targetLatDeg ?? 0, lon: sc?.targetLonDeg ?? 0 },
    eventDate: sc?.event?.date,
  };
}

/** The real picture of the target nearest a date in the year's turn. It has its own date: always show it. */
export const pictureFor = (scenarioId: string, date: string): TargetPicture | null => targetInSeason(scenarioId, date);
/** Pictures of the event's own days: the wide flood frames, and the rain of the day itself. */
export const floodPicture = (scenarioId: string, date: string): TargetPicture | null => (SKY.target[scenarioId] ?? []).find((p) => p.kind === 'optical' && p.place === 'flood' && p.date === date) ?? null;
export const rainOn = (scenarioId: string, date: string): TargetPicture | null => { const day = rainFrames(scenarioId).filter((p) => p.date === date); return day[Math.floor(day.length / 2)] ?? null; };
