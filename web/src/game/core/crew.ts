// Crew of four on one device: who owns which control, who holds the device, handovers and votes.
// In solo everything answers "yes" and nothing here is ever on screen.
import { create } from 'zustand';
import { ROLES, majority, useMission, type Votes } from '../../store';
import type { ControlId, Crew, Msg, RoleId, StationUse, StormPolicy } from './contracts';

export { ROLES };

/** One table for the whole game, from docs/GAME.md, "Crew of four". The longest matching prefix wins. */
export const STATIONS: Record<string, RoleId> = {
  // Systems Lead: the mission, signing off the build, the final go, the standing order, the tie, the one change
  mission: 'systems-lead',
  'mission.pick': 'systems-lead',
  'mission.accept': 'systems-lead',
  'build.signoff': 'systems-lead',
  'launch.commit': 'systems-lead',
  'launch.skip': 'systems-lead',
  'launch.go.systems-lead': 'systems-lead',
  'storm.standing': 'systems-lead',
  'storm.vote': 'systems-lead',
  'storm.tie': 'systems-lead',
  'flight.speed': 'systems-lead',
  'flight.pause': 'systems-lead',
  'flight.end': 'systems-lead',
  debrief: 'systems-lead',
  'debrief.fix': 'systems-lead',
  archive: 'systems-lead',
  // Science: the camera, when to take a strip, whether to hold
  'part.camera': 'science',
  'launch.go.science': 'science',
  'strip.take': 'science',
  'strip.hold': 'science',
  'flood.look': 'science',
  'sun.read': 'science',
  'order.read': 'science',
  // Power and Spacecraft: frame, panels, battery, computer, pointing, fuel, power-on, wings
  part: 'power-spacecraft',
  frame: 'power-spacecraft',
  build: 'power-spacecraft',
  'build.poweron': 'power-spacecraft',
  'build.undo': 'power-spacecraft',
  'launch.go.power-spacecraft': 'power-spacecraft',
  'launch.wings': 'power-spacecraft',
  'sat.power': 'power-spacecraft',
  // Orbit and Comms: orbit, rocket, date, radio, sending, release
  'part.radio': 'orbit-comms',
  orbit: 'orbit-comms',
  'orbit.altitude': 'orbit-comms',
  'orbit.type': 'orbit-comms',
  'orbit.rocket': 'orbit-comms',
  'orbit.date': 'orbit-comms',
  'plan.done': 'orbit-comms',
  'launch.go.orbit-comms': 'orbit-comms',
  'launch.release': 'orbit-comms',
  'strip.send': 'orbit-comms',
  contact: 'orbit-comms',
};

export function stationOf(control: ControlId): RoleId {
  let k = control;
  while (k) {
    const r = STATIONS[k];
    if (r) return r;
    k = k.includes('.') ? k.slice(0, k.lastIndexOf('.')) : '';
  }
  if (import.meta.env?.DEV) console.warn(`[crew] no station for ${control}`);
  return 'systems-lead';
}

export interface PendingVote { eventId: string; votes: Votes; resolve: (v: { policy: StormPolicy; votes: Votes }) => void }
export interface PendingHandover { role: RoleId; reason: Msg; resolve: () => void }
interface CrewState {
  /** Who holds the device, or 'table' when it lies in the middle (in flight). */
  holder: RoleId | 'table';
  handover: PendingHandover | null;
  vote: PendingVote | null;
  /** Handovers since the mission was picked: the promise is at most five before launch. */
  handovers: number;
}
export const useCrew = create<CrewState>(() => ({ holder: 'systems-lead', handover: null, vote: null, handovers: 0 }));

const team = (): boolean => useMission.getState().teamMode;
const nameOf = (role: RoleId): string => useMission.getState().names[role]?.trim() ?? '';
/** The same person at two stations: same name typed twice. */
export const samePlayer = (a: RoleId, b: RoleId): boolean => a === b || (nameOf(a) !== '' && nameOf(a).toLocaleLowerCase() === nameOf(b).toLocaleLowerCase());

/** Who sits where when fewer than four share the stations. Each seat has something to hold in every act before the flight. */
export const SEATS: Record<2 | 3 | 4, readonly (readonly RoleId[])[]> = {
  2: [['systems-lead', 'orbit-comms'], ['science', 'power-spacecraft']],
  3: [['systems-lead', 'science'], ['power-spacecraft'], ['orbit-comms']],
  4: ROLES.map((r) => [r]),
};
/** The people at the stations, read from the names: the same name twice is one person. */
export function people(names: Partial<Record<RoleId, string>> = useMission.getState().names): RoleId[][] {
  const out: RoleId[][] = [];
  const key = (r: RoleId): string => names[r]?.trim().toLocaleLowerCase() ?? '';
  for (const r of ROLES) { const mate = key(r) ? out.find((p) => key(p[0]!) === key(r)) : undefined; if (mate) mate.push(r); else out.push([r]); }
  return out;
}

export function useStation(control: ControlId): StationUse {
  const crewOn = useMission((s) => s.teamMode);
  const names = useMission((s) => s.names);
  const holder = useCrew((s) => s.holder);
  const role = stationOf(control);
  if (!crewOn) return { mine: true, role };
  return { mine: holder === 'table' || samePlayer(holder, role), role, playerName: names[role]?.trim() || undefined };
}

export const crew: Crew & {
  /** Lay the device on the table: from here on anybody may reach in. */
  toTable(): void;
  confirmHandover(): void;
  castVote(role: RoleId, p: StormPolicy): void;
  /** The Lead ends the vote before everybody has voted. */
  closeVote(): void;
  reset(): void;
} = {
  handTo: (role, reason) => {
    if (!team()) return Promise.resolve();
    const { holder, handover } = useCrew.getState();
    handover?.resolve();
    if (holder === role) { useCrew.setState({ handover: null }); return Promise.resolve(); }
    if (holder !== 'table' && samePlayer(holder, role)) { useCrew.setState({ holder: role, handover: null }); return Promise.resolve(); }
    return new Promise<void>((resolve) => { useCrew.setState({ handover: { role, reason, resolve } }); });
  },
  confirmHandover: () => {
    const h = useCrew.getState().handover;
    if (!h) return;
    useCrew.setState((s) => ({ holder: h.role, handover: null, handovers: s.handovers + 1 }));
    h.resolve();
  },
  toTable: () => { if (team()) useCrew.setState({ holder: 'table' }); },
  vote: (eventId) => new Promise((resolve) => { useCrew.setState({ vote: { eventId, votes: {}, resolve } }); }),
  castVote: (role, p) => {
    const v = useCrew.getState().vote;
    if (!v) return;
    // Solo: one choice. No votes are recorded because nobody voted.
    if (!team()) { useCrew.setState({ vote: null }); v.resolve({ policy: p, votes: {} }); return; }
    const votes = { ...v.votes, [role]: p };
    useCrew.setState({ vote: { ...v, votes } });
  },
  closeVote: () => {
    const v = useCrew.getState().vote;
    if (!v || !Object.keys(v.votes).length) return;
    useCrew.setState({ vote: null });
    v.resolve({ policy: majority(v.votes), votes: v.votes });
  },
  reset: () => {
    const s = useCrew.getState();
    s.handover?.resolve();
    useCrew.setState({ holder: 'systems-lead', handover: null, vote: null, handovers: 0 });
  },
};
