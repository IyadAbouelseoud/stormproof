# STORMPROOF

*Build it on the forecast. Fly it under the real Sun.*

A 3D browser game. You build a small satellite by hand, launch it at dawn on a forecast made in 2019, and then the real Sun, day by day from NASA's own record, decides how long it lives.

**Play:** https://iyadabouelseoud.github.io/stormproof/ · free, no account, English and Arabic, mouse, touch or keyboard. It asks for a browser with WebGL 2.

![The bench at night](docs/look/title.jpg)

| | |
|---|---|
| ![Launch](docs/look/launch.jpg) | ![The fairing opens](docs/look/fairing.jpg) |
| ![In orbit](docs/look/orbit.jpg) | ![Planning](docs/look/plan.jpg) |

## The game
1. **Take a mission.** *Watch the Cunene*: three years of pictures of a river region in southern Angola. *Jeddah After Rain*: be overhead, able to see, on 24 November 2022. There are challenges for both, and free flights in any month of the record.
2. **Build.** Seven parts, fitted by hand on a bench. Each one tells you what it fixed and what it cost.
3. **Plan.** Pull the orbit ring, stand a rocket on the table, choose a date along eleven years of Sun. Before your first flight you see only the forecast.
4. **Launch.** Go or no-go, dawn, the climb. You let go of the satellite and open its wings yourself.
5. **Fly.** A pale ghost flies where the forecast said you would be. Storms come on the dates they really came. Hold your pictures for one more, or send them home before the next one.
6. **Look back.** What was promised, what the Sun allowed, and one change worth flying.

Play as **Cadet** (plain words) or **Engineer** (the real terms and values), alone or as a **crew of four** on one device. All of them share one engine, one set of goals and one score. Press **P** anywhere to stop the world and take a photograph; each finished flight can be printed as a card.

## Run it
Node 22 or later and pnpm 10.

```sh
pnpm install
pnpm --filter @stormproof/web build
pnpm --filter @stormproof/web preview    # http://localhost:4173, works with no network
```

For work on the game: `pnpm --filter @stormproof/web dev`, and the checks below.

```sh
pnpm --filter @stormproof/engine test
pnpm --filter @stormproof/web test
cd pipeline && uv run pytest -q          # Python 3.12 with uv; checks the shipped data files
```

The game makes no network request while it runs: fonts, models, textures, sound and data are all in the build. There is no service worker, so a hosted copy needs a connection to load a scene for the first time.

| Folder | What is in it |
|---|---|
| `engine/` | The simulation: deterministic TypeScript, golden tests |
| `web/` | The game: React, three.js |
| `pipeline/` | Python that fetched the NASA data and pre-computed the air density tables |
| `content/` | Parts, rockets, missions, and `sources.csv`, where every number comes from |
| `assets/` | Scripts that make the models (Blender), textures and sound |
| `docs/` | How it is designed, built and checked. Start with `docs/GAME.md` |

## What is real
Every number in the game is computed by the engine or listed in `content/sources.csv`, or it is marked *game-balanced*.

- **The Sun's strength and the magnetic record:** NASA/GSFC SPDF OMNIWeb, daily F10.7 and Ap, 2015 to 29 October 2026 (Ap from GFZ Potsdam). After that, NASA's solar cycle prediction (MSFC, October 2026), shown as a forecast.
- **Storms:** NASA CCMC DONKI, 2015 to 2026.
- **The Sun's face:** courtesy of NASA/SDO and the AIA, EVE, and HMI science teams, via Helioviewer.org. In flight you see the picture nearest to that day.
- **The air:** NRLMSIS 2.1 (U.S. Naval Research Laboratory), as pre-computed tables.
- **The Earth:** NASA Earth Observatory, Blue Marble Next Generation and Black Marble 2016.
- **The stars:** NASA/Goddard Space Flight Center Scientific Visualization Studio, Deep Star Maps 2020. Gaia DR2: ESA/Gaia/DPAC.
- **Pictures of the mission areas:** NASA EOSDIS GIBS / Worldview (MODIS; HLS: NASA/USGS Harmonized Landsat Sentinel-2). A picture that comes home is a real one of that area with its own date. It is never presented as taken by your satellite.
- **Rain over Jeddah:** NASA GPM IMERG 30-minute estimates.
- **Design rules:** NASA Launch Services Program CubeSat area-to-mass medians, JPL design margins, NASA-STD-8719.14C and the FCC 5-year rule for disposal.

The launch site, the rooms, the rockets' paint and the coast seen during the climb are drawn, not places. The clouds and the aurora are drawn too; the days on which the aurora comes are real storm days.

## How far to trust the physics
Golden tests compare the engine with real missions (`engine/test/golden.test.ts`).

1. **FACSAT-2** (6U, 497 km SSO, launched 15 Apr 2023): truth-mode reentry 26 Oct 2025 vs real 27 Oct 2025 (tolerance +/-60 days); 450 / 400 / 300 km waypoints within +/-30 km. Plan/truth lifetime ratio 1.44 (paper: 1.52).
2. **NASA DAS 6U curves** at 430 and 550 km, 51.6 deg (NASA LSP, "Variation in Predicted Orbital Lifetime Due to Launch Year", NTRS 20240003618; values read from the charts by eye): **18 of 21 checkable points within +/-30%, 3 fail** (see Limits). No parameter was fitted. All three shape checks pass: the 430 km life peaks near 2029 and is lowest in 2035; the 550 km life rises from 2033 to 2034; 550 km always outlives 430 km.
3. **Starlink trap** (210 km, 3 Feb 2022): reenters in 1.3 days on the real Sun vs 2.8 days on the forecast; at 500 km the same storm costs 0.066% of life (under 1%).

Independent check (`qa/independent_check.py`, `qa/TRACK1.md`): a separate Python implementation of period, sun-synchronous inclination, eclipse fraction, drag decay on the shipped tables (RK4, different step) and the launch-fit check agrees with the engine on 51 values; the largest difference is 0.34%. The Sun-data rules (adjusted to observed F10.7, 81-day mean, forecast join, the Feb 2022 factor) are re-checked on the shipped files by `qa/track1/pipeline_check.py`.

**Known limits**
- **One value was fitted.** FACSAT-2's ballistic coefficient was moved once, from 72.3 to 68.43 kg/m2 (-5.3%, inside the allowed 20%). Unfitted, the satellite came down 60 days late.
- **Its reference numbers are from a preprint** (Vargas Dominguez, Angel, Buitrago, arXiv:2609.24534v1, September 2026, not peer-reviewed), which uses NRLMSISE-00. We use NRLMSIS 2.1, so our plan-to-truth ratio is 1.44 and theirs is 1.52. The launch date is from a satellite catalogue.
- **Three points of the NASA DAS comparison fail**, and are kept as marked failures with the tolerance as it was: 430 km launched 2039 (2.57 against 3.87 years), 550 km launched 2033 (4.76 against 6.85) and 2034 (5.25 against 9.58). Our 550 km lives also run 12 to 31% short of DAS for launches in 2027 to 2032. DAS used a 2023 prediction of the Sun and we use the 2026 one; that is a likely reason, not a tested one.
- **The tables end in October 2041.** A satellite still up then is reported as "at least N years". Ten comparison points only give a lower bound and six are not checked.
- **Storms are under-stated.** Models of this kind respond too weakly to them. Only February 2022 is corrected (density x1.875 on 3 to 5 February, Fang et al. 2022).
- **The forecast is a reconstruction** of the 2019 panel forecast. Cycle 26 in it repeats the shape of cycle 25 (game-balanced).
- **Density is averaged over 12 points of each orbit.** The position of the Funda ground station is approximate.
- **Game-balanced:** part masses and costs, launch delays of 0 to 12 months, the 1 in 5 chance of a computer reset in a storm, photo orders, stars and score weights.

**About Jeddah**
- Rain caused the flood of 24 November 2022, never the Sun. The Sun only decides whether your satellite is still up.
- One small satellite passes every few days. It cannot warn of a flood that lasts hours; it shows what happened afterwards.
- No 6U radar imager has flown. The radar is a game-balanced design study, and the game never shows a radar picture as real.
- Cloud for 23 to 27 November was read by eye from one MODIS Terra picture a day. There was none on the 26th, which counts as not usable. Rain estimates here are about 10 km coarse. Reported figures come from GDACS quoting the National Center of Meteorology.

## Licences and credits
- **NRLMSIS 2.1 is licensed for non-commercial use only.** We ship only pre-computed density tables, never the model. NRLMSIS is NRL's, not NASA's.
- NASA data and imagery are free of copyright in the United States and credited here and in the game. **NASA did not make this game and does not endorse it.** It uses no NASA logo or insignia, and no company's logo stands on a rocket.
- Fonts under the SIL Open Font License 1.1: Big Shoulders Display, IBM Plex Sans, IBM Plex Sans Arabic, IBM Plex Mono (texts in `web/public/fonts/`).
- Code packages and their licences: `docs/DEPENDENCIES.md`. Where each model, texture, sound and picture came from: the manifests beside them in `web/public/`.
- AI tools (Claude, Gemini, ChatGPT, Antigravity) helped write the code, text and sound and draw the art, and the radio voices are synthetic; all of it under our review.

Made by **Iyad**, with **Renad** (first interface) and **Dua** (first content and art). It began at the NASA Space Apps Challenge 2026 in Jeddah; the deck shown there is in `pitch/`.
