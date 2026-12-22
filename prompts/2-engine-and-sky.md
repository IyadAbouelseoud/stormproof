# 2. Engine and sky

Give the player real decisions in orbit without changing one old result, and bring in NASA's Sun, Earth and stars.

## Why
Today the player launches and watches. `docs/GAME.md`, "Rules in orbit", turns the flight into something played: photo orders, holding or sending strips, storm calls. The engine has to supply those moments truthfully. The other half of this job gives the sky its honesty: the Sun in the game should be the Sun of that day.

This runs beside Stage and touches none of its files.

## Read
`AGENTS.md`, `docs/GAME.md`, `docs/SCIENCE.md`, `docs/ARCHITECTURE.md`, and `engine/src/`. You own the "Engine and sky" row. Work on `v2-engine`, cut from `v2`.

## Part A: decisions in orbit
What it must do:
- An optional operations plan on the design: storm decisions by storm, a standing order, and what the player did with each strip.
- The result then also carries: usable target passes, ground contacts, orders with their strips, storms with what was at stake and what happened, and which command was accepted, missed or refused and why. Everything has a stable id.
- Passes move from day to day. The current functions restart the same day at every call; propagate from launch instead, using the same equations. Daylight comes from the Sun's position.
- A storm's reset draw depends only on the seed and that storm, so one decision never changes another storm's luck. One pair of recorded storms shares a day; handle it.
- Decisions change data, never lifetime, density or the score formula.
- A new mission code that carries the plan and leaves player names out; today's codes include them. Old `SP1-` codes keep working and mean the same thing, names and all.
- Both missions work, by the rules in `docs/GAME.md`, "Two missions". In Jeddah the orders lead up to the flood, and the flood window uses the existing `eventReplay` passes, never a second schedule. A launch after the flood, or a slip past it, is a clear result and not an error.
- A way to resume after a decision: recompute, and continue from the same day.

**Before you change anything**, record result hashes for the three Jeddah demos beside Angola's. Today only Angola is protected that way.

Two traps in today's code. The old path draws random numbers only for storms ridden out, and in order; keep that for designs without a plan. And its contact gauge assumes a fixed day, so it reads 15 to 28% above the propagated contacts. Leave the gauge alone, use the propagated windows for play, and say in Engineer mode that the two differ.

**Check the game in the numbers.** Measure how often a storm finds strips on board across the Angola and Jeddah demo and challenge designs, with a sensible player and a careless one. If a typical flight has fewer than two such storms, change the game-balanced numbers (orders, strips, spacing) until storm calls matter. Record what you chose and why in `content/sources.csv`. My own measurements are the table in `docs/GAME.md`; yours should land near them, and if they do not, find out which is wrong.

## Part B: the sky
A pipeline script that fetches once and bundles, with `docs/SCIENCE.md` listing the sources already checked:
- the Sun: one clean picture for each month from 2015 to 2026, plus the day of each storm alert and the two days before it, in AIA 171, and sunspots in HMI continuum where they earn their size;
- the Earth: twelve monthly day maps, one night map, a height or water mask if a good source exists, and a cloud layer;
- real stars, turned into a compact sky;
- both target areas, Cunene and Jeddah, through the seasons, choosing days clear enough to see the ground. Look at them;
- the flood days: Jeddah from 23 to 27 November 2022 and the rain estimates are already in `web/public/img/gibs/`. Index them with the rest, and fill in more hours of rain if that makes the build-up read better.

Each group has a manifest with source, date, link and credit, and an index the game can read by date. Read Helioviewer's usage terms first and keep requests slow. If the terms or a source do not allow what we need, use another NASA source or leave it out, and note it. Aim for about 30 MB in total, in sizes a phone can load.

Add at least one Jeddah challenge to `content/demo/challenges.json`, solved by a design you have run, beside the three for Angola.

Expose both parts through `web/src/engineAdapter.ts`, including `skyAt()`.

## How to work
Test first for part A (`superpowers:test-driven-development`). Parts A and B are independent and can run side by side.

## Done when
- Every existing test passes unchanged, including the frozen hashes, and the new behaviour has tests: same input gives the same result, storms are independent, data adds up, codes round-trip, a broken code fails politely.
- A mission with a plan simulates in under a quarter of a second on this machine.
- Both missions have a test that plays from launch to end with a plan, including Jeddah with an optical camera, with radar, with a launch that slips past the flood and with a satellite that falls before it.
- A test shows that crew or solo, Cadet or Engineer, the same design and decisions give the same outcome. Crew roles may only appear in the echoed design.
- Someone building the orbit scene can read `docs/handoff/engine.md` and know every field, with one worked example for each mission.
- You have looked at the pictures: right date, right way up, no watermark, no NASA emblem.

Check and finish as `docs/CHECKS.md` says, without stopping to ask.
