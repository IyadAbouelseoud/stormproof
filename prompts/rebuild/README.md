# STORMPROOF game rebuild: phase prompts

Run one phase per fresh Claude Code chat, so each chat starts with clean context. Each prompt is self-contained: the chat reads the prompt from the repo and starts working.

## How to start a phase chat
1. Start a new Claude Code session on repo `IyadAbouelseoud/stormproof`, **environment `stormproof`** (it allows the live site and NASA GIBS and preinstalls dependencies).
2. Paste this, with the phase file name:
   ```
   Read prompts/rebuild/_SHARED.md, then prompts/rebuild/P01-3d-foundation.md, and execute that phase exactly. Base your branch on origin/rebuild/game-experience.
   ```
3. When the chat finishes, review its PR into `rebuild/game-experience`, merge it, then start the next phase.

The rules every chat follows (branching, gates, offline, science honesty, stop conditions, final report) live once in `_SHARED.md`. The phase files add the phase-specific work.

## Order and dependencies
| # | Prompt | Depends on | Model (effort) | What it ships |
|---|---|---|---|---|
| 0 | (done in the planning chat) | – | Opus 5.5 | baseline, capture script, brief validation, these prompts |
| 1 | `P01-3d-foundation.md` | 0 | Opus 5.5 (high) | three/R3F/drei, GameCanvas, WebGL fallback and context loss, Blender-as-code, lazy chunk, AGENTS updates |
| 2A | `P02A-satellite-assets.md` | 1 | Opus 5.5 (high) | 3 frames + 7 part families (21 IDs), sockets, parts-visual.json, asset tests |
| 2B | `P02B-hangar-assembly.md` | 2A | Opus 5.5 (high) | 3D hangar: pick, snap, rotate, flip, detach, deploy, undo, tap and keyboard routes |
| 3 | `P03-game-shell.md` | 2B | Opus 5.5 (high) | title, setup, settings, mission select, briefing, HUD, pause, save; `#classic` kept |
| 4 | `P04-orbit-planning.md` | 3 | Opus 5.5 (high) | NASA-textured 3D Earth, orbit path, bands, rocket and date in-scene |
| 5 | `P05-launch-cinematic.md` | 4 | Opus 5.5 (high) | rocket and pad models, fit gate, 8–14 s skippable launch, reduced-motion variant |
| 6A | `P06A-engine-operations.md` | 0 only (**can run in parallel with 1–5**) | Opus 5.5 (xhigh) or Fable 5.2 | measurement spike → **owner gate** → per-event storms, windows, SP2 codes |
| 6B | `P06B-mission-control.md` | 5 + 6A | Opus 5.5 (high) | Mission Control scene, HUD, time controls, per-event storm flow, 2D fallback |
| 6C | `P06C-operations-slice.md` | 6B | Opus 5.5 (high) | capture/transmit loop, Jeddah cloud case, replay determinism |
| 7 | `P07-crew-mode.md` | 6C | Opus 5.5 (high) | four-role hot-seat with real ownership, votes, handover that keeps the design visible |
| 8 | `P08-debrief-archive.md` | 7 | Opus 5.5 (high) | debrief scene, rewards, archive, export/import, best next fix |
| 9 | `P09-copy-a11y-polish.md` | 8 | Opus 5.5 (high) | §12 copy, validator, Arabic and RTL, SI-tag removal, axe matrix, audio, feel |
| 10 | `P10-qa-release.md` | 9 | Fable 5.2 (high) | full QA matrix, offline, performance doc, verification pass, release PR |

**Suggested schedule:** run 6A as early as possible, in a second chat next to Phase 1. Its owner gate (data economy, D1) is the biggest open design question, and it touches only `engine/`.

## Before Phase 1 (owner checklist)
- [ ] **D2:** create the integration branch `rebuild/game-experience` (the Phase 0 chat can push it on your go-ahead).
- [ ] **D3:** approve the dev tools `bpy==5.0.1` (Blender, run through uv, never shipped) and `@gltf-transform/cli` (devDependency).
- [ ] **Gemini art:** generate the images in `assets/GEMINI_ASSET_PROMPTS.md` and drop them into `assets/incoming/gemini/` with the exact file names. Priority 1 (textures) is used first, by Phase 2A. Missing files never block a phase.
- [ ] Optional: say whether Phase 2A runs on your own computer (to drive your local Blender MCP) or in the cloud (headless Blender; the default).
- [ ] Decisions D1, D5, D6 and D7 can wait: Phase 6A asks for D1/D6/D7 at its gate; D5 is asked in Phase 10. All decisions are listed in `docs/rebuild/BRIEF_VALIDATION.md`.

## Where things live
- Brief (source of truth): `docs/rebuild/GAME_REBUILD_BRIEF.md`
- Amendments and decisions: `docs/rebuild/BRIEF_VALIDATION.md`
- Baseline (tests, screenshots, defects): `docs/rebuild/PHASE0_BASELINE.md`, `qa/rebuild/phase0/`
- Progress log: `HANDOFF.md` (the single checkpoint log; no other status files)
- Contract proposals and owner decisions: `ISSUES.md`

> These prompts drive an agentic tool with real repository access. Each one has scope locks, forbidden actions and stop conditions. Read them before pasting, and confirm that the branch and environment match.
