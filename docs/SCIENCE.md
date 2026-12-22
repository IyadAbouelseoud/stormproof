# Science reference

The physics, data and tests behind the game. Moved here word for word from the old AGENTS.md (sections 4 and 5), apart from the hackathon's 2-hour fallback rule, which no longer applies. The code is in `engine/src`; sources are in `content/sources.csv`.

## What is frozen
A mission without player operations (every `SP1-` code) must give byte-identical results: `engine/test/fixtures/angola-hashes.json` and `frozen-hashes.json`, the Angola and Jeddah demo missions, the challenges and the golden tests all stay as they are. Three NASA DAS comparisons are known to fail and are disclosed in the README. That is a limit to report, not a test to loosen.

Known state, run on 22 December 2026: engine 164 passed, 3 expected failures, 7 skipped; web 82 passed; pipeline 26 passed.

## The Jeddah event
Code: `engine/src/event.ts`. Calibration: `content/evidence/jeddah-balance.md`.
- The flood is 24 November 2022. A useful look within 2 days counts as the sixth requirement; each requirement is then worth 80/6 points.
- Cloud by day, read by eye from MODIS Terra: 23 partly, 24 cloudy, 25 clear, 26 no image, 27 clear. An optical camera needs clear or partly. Radar does not care.
- Passes in the window come from a seeded phase and the mean revisit, separate from the launch-slip and storm draws.
- Result hashes are stored for the Angola and Jeddah demos and the challenges (`engine/test/fixtures/angola-hashes.json`, `frozen-hashes.json`), recorded before operations were added.
- The radar camera is a design study, offered in Jeddah only. No 6U radar imager has flown.

## Physics and data
- Decay: da/dt = -(Cd*A/m) * rho * sqrt(mu*a), Cd = 2.2. Daily steps, hourly below 250 km, reentry at 120 km.
- Area-to-mass medians (NASA LSP): 1U 0.014, 3U 0.010, 6U 0.007 m2/kg.
- Density: pre-computed NRLMSIS 2.1 (pymsis), orbit-averaged per day x altitude 150-800 km in 10 km steps, log10 Float32; SSO (10:30/22:30) and 51.6 deg tables.
- NASA OMNI daily F10.7 is adjusted to 1 AU. NRLMSIS expects observed flux: observed = adjusted * (1 AU / r)^2 (about +3.4% on 4 Jan, -3.3% on 4 Jul; unit-test this) plus the 81-day average of observed.
- OMNI ends 29 Oct 2026. Beyond that use NASA's Oct 2026 prediction file (SSN and Ap, monthly to Oct 2041, no F10.7); convert SSN to F10.7 with a least-squares fit on 2015-2026 OMNI. Flights alive in Oct 2041 end as ">= N years" plus a debris check. Shade these days "forecast" in the UI.
- Plan mode = reconstructed 2019 panel forecast (peak SSN 115, Jul 2025). Truth mode = real OMNI.
- Storm truth correction only for Feb 2022 (Fang et al. 2022): factor 1.875 on 3-5 Feb 2022. Empirical models under-respond to storms; disclose.
- Rules: CML margins 35% on mass, power, energy; FCC disposal <= 5 y; NASA <= 25 y (NASA-STD-8719.14C, FCC 22-74).
- Constants: solar constant 1,361 W/m2; cell efficiency about 30%; GSD(h) = GSD(500 km) * h / 500; Funda ground station about 8.9 S, 13.2 E (approximate, label it); Electron 200 kg to 500 km SSO.
- Golden tests (never loosen):
  1. FACSAT-2 (6U, 497 km SSO, ballistic coefficient 72.3 kg/m2 +/-20%, launched 15 Apr 2023): reentry within +/-60 days of 27 Oct 2025; about 450 km near 29 Aug 2024, 400 km near 3 Mar 2025, 300 km near 2 Oct 2025, each +/-30 km. One Cd*A/m fit allowed, then disclose. Dry run: forecast/real ratio 1.58 vs paper 1.52; absolute life 13% long before the fit.
  2. NASA DAS 6U curves at 430 and 550 km, launch years 2021-2044 (the deck spans 2021-2044; 2027+ are the fair pass/fail points), within +/-30%.
  3. Starlink trap: a circular 210 km orbit on 3 Feb 2022 reenters within days in truth mode, sooner than plan mode; at 500 km the storm costs under 1% of life.
- NASA data used: OMNIWeb (drives NRLMSIS), DONKI storms, GIBS/Worldview images (30 m floor), NASA solar-cycle prediction, NASA LSP deck, JPL CML, Goddard MDL, CubeSat 101. NRLMSIS itself is NRL, not NASA; say "NASA OMNIWeb data drives the NRLMSIS model".

## Contracts in plain language
Types: `engine/src/contracts.ts`. New fields are additive only.

MissionDesign (input): scenario id; part choices (camera, panels, battery, radio, computer, pointing, fuel); form factor (1U/3U/6U); orbit (type SSO or 51.6 deg, altitude km); rocket id; launch date (2015-2026 real-Sun timeline); mode (plan = 2019 forecast Sun, truth = real Sun); seed; role assignments for team mode.

SimResult (output): the six gauges (mass, power, budget, data, comms, time) with limits and margins; fit-check verdicts with plain explanations for each rejection; daily timeline (altitude, density, battery state, data volume, storm flags); outcome (alive, reentered on date, or alive at end of forecast as ">= N years"); lifetime days; plan-vs-truth lifetime; disposal verdict (FCC 5 y, NASA 25 y); score; cause chain (ordered list of causes, each with a numeric effect); closest-design hint; missionCode.

Engine API: `simulate(design) -> SimResult`, `encodeMission(design) -> string`, `decodeMission(string) -> design`. Deterministic: same design and seed give an identical result.

## NASA sources for the 3D world
Fetched once by a script in `pipeline/`, bundled with the game, never called at runtime. Checked on 22 December 2026:

| Need | Source | State | Credit |
|---|---|---|---|
| Earth by day, one map per month | Blue Marble Next Generation, `https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography-bathymetry/december/world.topo.bathy.200412.3x5400x2700.jpg` (same pattern for `june/…200406…`) | Both respond | NASA Earth Observatory |
| Earth by night | Black Marble 2016, `https://assets.science.nasa.gov/content/dam/science/esd/eo/images/imagerecords/144000/144898/BlackMarble_2016_01deg.jpg` | Responds | NASA Earth Observatory |
| Clouds | GIBS layer `MODIS_Terra_Cloud_Fraction_Day` responds for a dated request. The old `cloud_combined_2048.jpg` was not found on NASA's current host | Needs work: swath gaps | NASA GIBS |
| The Sun on a date | Helioviewer API v2 `takeScreenshot`, SDO AIA 171 and HMI continuum. `watermark=false` gives a clean picture | 512 px pictures tested for 2019-12-15 and 2024-05-11 | NASA/SDO and the AIA and HMI science teams, via Helioviewer |
| Real stars | Deep Star Maps 2020, `https://svs.gsfc.nasa.gov/vis/a000000/a004800/a004851/starmap_2020_4k.exr` (36 MB) | Responds | NASA/GSFC Scientific Visualization Studio |
| Target area by season | GIBS MODIS and HLS, as `pipeline/fetch_gibs.py` already does | In use | NASA GIBS / Worldview |

Not checked: Helioviewer's rate limits and usage terms. Read them before a bulk download, keep requests slow, and send no personal details in the request.

NASA material is credited where it is shown and in the credits. No NASA insignia, and nothing that suggests NASA endorses the game.
