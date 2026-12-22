/**
 * Physical and game constants. Every exported number has an entry in SOURCES
 * (a citation, "AGENTS.md s5" for team-agreed values, or "game-balanced").
 */

export const MU_KM3_S2 = 398600.4418;
export const R_EARTH_KM = 6378.137;
export const J2 = 1.08262668e-3;
export const OMEGA_EARTH_RAD_S = 7.2921159e-5;
export const TROPICAL_YEAR_DAYS = 365.2422;

export const SOLAR_CONSTANT_W_M2 = 1361;
export const CELL_EFFICIENCY = 0.3;

export const CD = 2.2;
export const AREA_TO_MASS_M2_KG = { '1U': 0.014, '3U': 0.01, '6U': 0.007 } as const;
export const REENTRY_ALT_KM = 120;
export const HOURLY_BELOW_KM = 250;

export const GSD_REF_ALT_KM = 500;
export const FUNDA_LAT_DEG = -8.9;
export const FUNDA_LON_DEG = 13.2;
export const ELEVATION_MASK_DEG = 10;
export const TARGET_LAT_DEG = -16.0;
export const TARGET_LON_DEG = 13.5;
/** The Sun must stand this high over the target for an optical strip. */
export const MIN_SUN_ELEVATION_DEG = 10;

/** Photo orders per flight, strips per order, and the least days between two strips of one order (v2). */
export const ORDERS = 6;
export const STRIPS_PER_ORDER = 3;
export const STRIP_SPACING_DAYS = 21;
/** A mission with a dated event also gets this many orders in the time after it. */
export const ORDERS_AFTER_EVENT = 3;
/** Those orders are spread over this many days. */
export const AFTER_EVENT_DAYS = 730;

export const CML_MARGIN_PCT = 35;
export const FCC_DISPOSAL_YEARS = 5;
export const NASA_DISPOSAL_YEARS = 25;

export const OMNI_END = '2026-10-29';
export const STORM_ALERT_KP = 7;
export const BATTERY_DOD = 0.3;
export const REBOOST_DROP_KM = 10;
export const FORECAST_END = '2041-10-15';

/** Density table altitude range, km (read-only, for the Orbit screen; G2). */
export const DENSITY_MIN_ALT_KM = 150;
export const DENSITY_MAX_ALT_KM = 800;

export const SOURCES: Record<string, string> = {
  DENSITY_MIN_ALT_KM: 'AGENTS.md s5 (NRLMSIS 2.1 table 150-800 km, 10 km steps)',
  DENSITY_MAX_ALT_KM: 'AGENTS.md s5 (NRLMSIS 2.1 table 150-800 km, 10 km steps)',
  MU_KM3_S2: 'WGS 84 / EGM96 Earth gravitational parameter',
  R_EARTH_KM: 'WGS 84 equatorial radius',
  J2: 'EGM2008 J2 (Vallado, Fundamentals of Astrodynamics, 4th ed.)',
  OMEGA_EARTH_RAD_S: 'WGS 84 Earth rotation rate',
  TROPICAL_YEAR_DAYS: 'IAU tropical year (sun-synchronous precession rate)',
  SOLAR_CONSTANT_W_M2: 'AGENTS.md s5; Kopp & Lean 2011 total solar irradiance',
  CELL_EFFICIENCY: 'AGENTS.md s5 (triple-junction cells, about 30%)',
  CD: 'AGENTS.md s5 (standard drag coefficient)',
  AREA_TO_MASS_M2_KG: 'AGENTS.md s5; NASA LSP CubeSat area-to-mass medians',
  REENTRY_ALT_KM: 'AGENTS.md s5 (reentry interface)',
  HOURLY_BELOW_KM: 'AGENTS.md s5 (integrator step switch)',
  GSD_REF_ALT_KM: 'AGENTS.md s5 (GSD(h) = GSD(500 km) * h / 500)',
  FUNDA_LAT_DEG: 'AGENTS.md s5; Funda ground station, approximate location',
  FUNDA_LON_DEG: 'AGENTS.md s5; Funda ground station, approximate location',
  ELEVATION_MASK_DEG: 'game-balanced',
  TARGET_LAT_DEG: 'game-balanced (centre of the Cunene/Namibe drought area, approximate)',
  TARGET_LON_DEG: 'game-balanced (centre of the Cunene/Namibe drought area, approximate)',
  MIN_SUN_ELEVATION_DEG: 'game-balanced (enough light for a camera)',
  ORDERS: 'game-balanced (docs/GAME.md, Rules in orbit)',
  ORDERS_AFTER_EVENT: 'game-balanced (sources.csv ops-orders-after)',
  AFTER_EVENT_DAYS: 'game-balanced (sources.csv ops-orders-after)',
  STRIPS_PER_ORDER: 'game-balanced (docs/GAME.md, Rules in orbit)',
  STRIP_SPACING_DAYS: 'game-balanced (sources.csv ops-strip-spacing)',
  CML_MARGIN_PCT: 'AGENTS.md s5; JPL Concept Maturity Level 4 design margins',
  FCC_DISPOSAL_YEARS: 'FCC 22-74 (5-year rule)',
  NASA_DISPOSAL_YEARS: 'NASA-STD-8719.14C (25-year rule)',
  OMNI_END: 'AGENTS.md s5 (last NASA OMNI day)',
  STORM_ALERT_KP: 'game-balanced (alert at Kp >= 7, NOAA G3)',
  BATTERY_DOD: 'game-balanced (usable depth of discharge for LEO cycling)',
  REBOOST_DROP_KM: 'game-balanced (thruster raises the orbit back once it has dropped this far)',
  FORECAST_END: 'AGENTS.md s5 (NASA Oct 2026 prediction runs to Oct 2041; last monthly table row)',
};
