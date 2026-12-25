/**
 * STORMPROOF shared contracts (AGENTS.md section 4).
 * Existing fields are frozen; new ones are additive and optional (AGENTS.md, line 2).
 *
 * Engine API (implemented in index.ts):
 *   simulate(design: MissionDesign): SimResult
 *   encodeMission(design: MissionDesign): string
 *   decodeMission(code: string): MissionDesign
 * Deterministic: same design (incl. seed) gives an identical SimResult.
 */

/** Calendar date, UTC, 'YYYY-MM-DD'. */
export type ISODate = string;

/** Translatable text: UI looks up `key` in content/i18n and fills `params`; `en` is the English fallback. */
export interface Msg {
  key: string;
  params: Record<string, string | number>;
  en: string;
}

// ---------------------------------------------------------------------------
// MissionDesign (input)
// ---------------------------------------------------------------------------

export type FormFactor = '1U' | '3U' | '6U';

/** 'SSO' = Sun-synchronous (10:30/22:30 local time); 'ISS51.6' = 51.6 deg inclination. */
export type OrbitType = 'SSO' | 'ISS51.6';

/** plan = reconstructed 2019 panel forecast Sun; truth = real NASA OMNI Sun. */
export type SimMode = 'plan' | 'truth';

export type PartSlot = 'camera' | 'panels' | 'battery' | 'radio' | 'computer' | 'pointing' | 'fuel';

/** Part id per slot, ids from content/parts.json. */
export type PartChoices = Record<PartSlot, string>;

/** Team-mode roles (design brief: RoleChip). */
export type RoleId = 'systems-lead' | 'science' | 'power-spacecraft' | 'orbit-comms';

/** Role -> player display name. Omitted in solo mode. */
export type RoleAssignments = Partial<Record<RoleId, string>>;

/**
 * Team's standing response to a storm alert (events.ts resolves the vote with it).
 * 'ride-out' = keep operating; 'safe-mode' = payload off for the storm days.
 */
export type StormPolicy = 'ride-out' | 'safe-mode';

export interface OrbitChoice {
  type: OrbitType;
  /** Circular orbit altitude above mean Earth radius, km. */
  altitudeKm: number;
}

export interface MissionDesign {
  /** e.g. 'angola' (content/scenarios/angola.json). */
  scenarioId: string;
  parts: PartChoices;
  formFactor: FormFactor;
  orbit: OrbitChoice;
  /** Rocket id from content/rockets.json. */
  rocketId: string;
  /** Planned launch date on the real-Sun timeline, 2015-01-01..2026-12-31. */
  launchDate: ISODate;
  mode: SimMode;
  /** uint32 seed for all randomness (launch slip, events). */
  seed: number;
  /** Team mode only. */
  roles?: RoleAssignments;
  /** Team mode storm response; default 'ride-out'. */
  stormPolicy?: StormPolicy;
  /** v2 (additive): player operations in orbit. Absent = the frozen pre-v2 behaviour, byte for byte. */
  ops?: OperationsPlan;
  /**
   * v2 (additive): 2 = the revisit counts how the orbit's tilt crosses the target, and radar's night looks, as the event
   * replay already does. The game sets it on every design it puts on the table; absent = the frozen pre-v2 behaviour.
   * Not in the mission code: a code is an old mission until somebody flies it again.
   */
  rules?: 2;
}

// ---------------------------------------------------------------------------
// Operations in orbit (v2, additive). Rules: docs/GAME.md, "Rules in orbit".
// ---------------------------------------------------------------------------

/** After a strip is taken: keep it on board for the next one, or send what we have and close the order. */
export type StripAction = 'hold' | 'send';

/** What the player decided. Every id comes from OperationsResult. Unknown ids are refused politely, never thrown. */
export interface OperationsPlan {
  /** Applies to every storm without its own decision. */
  standingOrder: StormPolicy;
  /** Storm id -> decision for that storm. */
  storms?: Record<string, StormPolicy>;
  /** Strip id -> decision after that strip. Undecided strips are held; the last strip of an order sends by itself. */
  strips?: Record<string, StripAction>;
}

// ---------------------------------------------------------------------------
// SimResult (output)
// ---------------------------------------------------------------------------

export type GaugeId = 'mass' | 'power' | 'budget' | 'data' | 'comms' | 'time';
export type GaugeState = 'ok' | 'warn' | 'fail';

export interface Gauge {
  id: GaugeId;
  value: number;
  limit: number;
  /** Display unit, e.g. 'kg', 'W', 'USD', 'MB/day', 'min/day', 'days'. */
  unit: string;
  /** Margin in percent of value; negative means over the limit (or short of it, for 'time'). */
  marginPct: number;
  /** Required margin in percent (CML 4: 35 for mass and power; 0 where no rule applies). */
  requiredMarginPct: number;
  state: GaugeState;
}

export type Gauges = Record<GaugeId, Gauge>;

export type FitCheckId =
  | 'mass'
  | 'volume'
  | 'power'
  | 'energy'
  | 'budget'
  | 'data'
  | 'comms'
  | 'rocket-capacity'
  | 'rocket-orbit'
  | 'launch-window'
  | 'disposal';

export interface FitVerdict {
  check: FitCheckId;
  pass: boolean;
  /** Plain explanation; always set, and required to say why when pass is false. */
  reason: Msg;
}

export interface TimelineDay {
  date: ISODate;
  altitudeKm: number;
  /** Orbit-averaged neutral density at altitude, kg/m^3. */
  densityKgM3: number;
  /** Battery state of charge at end of day, 0..100. */
  batteryPct: number;
  /** Payload data generated this day, MB. */
  dataGeneratedMB: number;
  /** Data downlinked this day, MB. */
  dataDownlinkedMB: number;
  /** Onboard buffer at end of day, MB. */
  dataStoredMB: number;
  /** Data lost to buffer overflow this day, MB. */
  dataLostMB: number;
  /** Max Kp of a DONKI geomagnetic storm on this day, or null if none. */
  stormKp: number | null;
  /** True when the day is driven by the NASA prediction (after OMNI ends 2026-10-29); UI shades it. */
  forecast: boolean;
}

export type Outcome =
  /** Reentered (120 km) on or before the end of real data. */
  | { kind: 'reentered'; date: ISODate }
  /** Still in orbit when real data ends; reentry predicted on the forecast Sun. */
  | { kind: 'alive'; asOf: ISODate; predictedReentry: ISODate }
  /** Still in orbit at the end of the forecast (Oct 2041): life is ">= minYears". */
  | { kind: 'alive-at-forecast-end'; asOf: ISODate; minYears: number };

export interface PlanVsTruth {
  planLifetimeDays: number;
  truthLifetimeDays: number;
  /** True when that lifetime is a lower bound (alive at forecast end). */
  planIsLowerBound: boolean;
  truthIsLowerBound: boolean;
  /** planLifetimeDays - truthLifetimeDays ("the Sun took N days"); negative if the real Sun was kinder. */
  sunTookDays: number;
}

export interface DisposalRule {
  limitYears: number;
  pass: boolean;
}

export interface DisposalVerdict {
  lifetimeYears: number;
  /** 'lower-bound' when the satellite outlives the forecast. */
  basis: 'computed' | 'lower-bound';
  /** FCC 22-74: <= 5 years. */
  fcc: DisposalRule;
  /** NASA-STD-8719.14C: <= 25 years. */
  nasa: DisposalRule;
  reason: Msg;
}

/** 'event-look' added by prompt E1 (approved by Iyad 2026-11-14 11:32; ISSUES.md). Only event scenarios use it. */
export type RequirementId = 'revisit' | 'gsd' | 'data-delivered' | 'lifetime' | 'cost' | 'event-look';

export interface Requirement {
  id: RequirementId;
  met: boolean;
  value: number;
  target: number;
  unit: string;
  /** 'max' = value must be <= target; 'min' = value must be >= target. */
  sense: 'max' | 'min';
}

export interface Score {
  /** Requirements are judged first, in this order: revisit, gsd, data-delivered, lifetime, cost. */
  requirements: Requirement[];
  requirementsMet: number;
  /** 0..100. */
  total: number;
}

export interface Cause {
  id: string;
  label: Msg;
  /** Numeric effect of this cause. */
  effect: { value: number; unit: string };
  /** True if the cause is the Sun (draw in `sol`). */
  sun: boolean;
}

export interface ClosestDesign {
  /** Real mission name, e.g. 'FACSAT-2'. */
  mission: string;
  formFactor: FormFactor;
  altitudeKm: number;
  launchDate: ISODate;
  reentryDate: ISODate | null;
  /** Id of the row in content/sources.csv. */
  sourceId: string;
  hint: Msg;
}

export interface SimResult {
  /** Echo of the input design. */
  design: MissionDesign;
  gauges: Gauges;
  fit: FitVerdict[];
  /** One row per simulated day, launch to reentry or forecast end. */
  timeline: TimelineDay[];
  outcome: Outcome;
  lifetimeDays: number;
  planVsTruth: PlanVsTruth;
  disposal: DisposalVerdict;
  score: Score;
  /** Ordered 3..5 causes ending in the verdict. */
  causes: Cause[];
  closest: ClosestDesign;
  missionCode: string;
  /** Prompt E1 (additive): event replay; present only for scenarios with an event (Jeddah). Absent for Angola. */
  eventReplay?: EventReplay;
  /** G2 (additive): one day of ground track, [latDeg, lonDeg], at most 720 points (illustrative start longitude). */
  groundTrack?: [number, number][];
  /** v2 (additive): present only when design.ops is present. */
  operations?: OperationsResult;
}

/** A usable pass over the target, propagated from launch. Days count from launch (launch day = 0). */
export interface TargetPass {
  id: string;
  day: number;
  date: ISODate;
  /** Minutes after 00:00 UTC of that day. Event looks: from the orbit's local time, because the replay fixes only the day. */
  minute: number;
  /** The Sun is high enough over the target for a camera (from its real position). */
  daylight: boolean;
  /** 'orbit' = propagated here; 'event' = one of eventReplay's looks (the flood window). */
  source: 'orbit' | 'event';
  usable: boolean;
  why: Msg;
}

/** A radio contact over Funda. */
export interface GroundContact {
  id: string;
  day: number;
  date: ISODate;
  minute: number;
  durationMin: number;
}

/**
 * home = downlinked; on-board = held or waiting for contact when the flight ended; lost = wiped by a reset
 * or gone with the satellite; missed = the pass came and no picture was taken (safe mode, cloud, no power);
 * not-reached = the satellite was gone before the pass, or the order closed first.
 */
export type StripStatus = 'home' | 'on-board' | 'lost' | 'missed' | 'not-reached';

export interface Strip {
  id: string;
  orderId: string;
  /** 1-based inside the order. */
  n: number;
  passId: string | null;
  day: number | null;
  date: ISODate | null;
  /** What happened after the strip was taken: the player's choice, or the default. */
  action: StripAction;
  decided: boolean;
  status: StripStatus;
  homeDay: number | null;
  /** Storm that wiped it, if any. */
  lostToStormId: string | null;
  why: Msg;
}

export interface PhotoOrder {
  id: string;
  /** 1-based. */
  n: number;
  kind: 'routine' | 'flood';
  /** Missions with a flood only: is this routine order before the flood or after it? */
  phase?: 'before' | 'after';
  opensDay: number;
  opensDate: ISODate;
  closedDay: number | null;
  strips: Strip[];
  stripsHome: number;
  /** never = the satellite was gone before the order could be worked. */
  status: 'filled' | 'part-filled' | 'empty' | 'never';
  /**
   * 0..3. Routine: one per strip home. Flood: a useful look that came home gives 3 on the day itself, 2 the next day,
   * 1 the day after. game-balanced.
   */
  stars: number;
  /** Always set by the engine: the order's result in one line. */
  why?: Msg;
}

export interface StormMoment {
  id: string;
  day: number;
  date: ISODate;
  kp: number;
  /** Strips on board that day, before the storm. */
  stripsAtRisk: string[];
  /** Pass id: an open order's next picture is due on this day; it is lost in safe mode. */
  passAtStake: string | null;
  /** True when the clock should stop for the player (something at stake). */
  stops: boolean;
  policy: StormPolicy;
  decided: boolean;
  /**
   * Computer reset (only when riding out). Drawn from the seed and this storm's id alone.
   * Before the player decides, this holds the outcome under the standing order: do not show it until they have.
   */
  reset: boolean;
  stripsLost: string[];
  /** Everyday data wiped by the reset, MB (strips are counted apart). */
  dataLostMB: number;
}

/** One line per decision in the plan: did it do anything? */
export interface OpsCommand {
  target: string;
  command: StripAction | StormPolicy;
  status: 'accepted' | 'missed' | 'refused';
  reason: Msg;
}

export interface OperationsResult {
  passes: TargetPass[];
  contacts: GroundContact[];
  orders: PhotoOrder[];
  storms: StormMoment[];
  commands: OpsCommand[];
  totals: { stripsHome: number; stripsLost: number; stars: number; maxStars: number; ordersFilled: number };
  /** The comms gauge uses a fixed-day estimate; play uses the propagated windows. Engineer mode says so. */
  contactCheck: { gaugeMinPerDay: number; propagatedMinPerDay: number };
}

/** Something that needs the player. The flight clock runs to the next one, in day order. */
export interface OpsMoment {
  kind: 'strip' | 'storm' | 'flood-look' | 'end';
  /** Strip, storm or pass id; 'end' for the end of the flight. */
  id: string;
  day: number;
  /** Fractional days since launch: stop the clock here. Always set; two moments never share it. */
  at?: number;
  /** The player has already decided this one. */
  decided?: boolean;
}

/** One pass over the event target inside the look window (prompt E2). */
export interface EventLook {
  date: ISODate;
  /** Days after the event date (0.1 d). */
  days: number;
  camera: 'optical' | 'radar';
  usable: boolean;
  why: Msg;
}

export interface EventReplay {
  date: ISODate;
  /** In orbit on the event date. */
  alive: boolean;
  reentryBeforeEvent: boolean;
  /** Reentry date when it happened before the event, else null. */
  reentryDate: ISODate | null;
  /** Mean revisit of the target on the event day, days (null if not alive or no swath). */
  revisitDays: number | null;
  /** Days from the event date to the first usable pass, or null. */
  firstUsefulLookDays: number | null;
  looks: EventLook[];
}
