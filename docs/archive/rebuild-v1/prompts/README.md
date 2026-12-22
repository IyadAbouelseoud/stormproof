# STORMPROOF game rebuild: phase prompts

Run one phase per fresh Claude Code chat, so each chat starts with clean context. Each prompt is self-contained: the chat reads the prompt from the repo and starts working.

## Where the phases run
From Phase 1, every phase runs in **Claude Code on your own computer** (decision L1, 18 Dec 2026). That gives the chats your local **Blender MCP**, a real GPU and a real browser window. Phase 0 ran in the cloud; its record stays valid.

## One-time local setup
1. **Clone the repo; don't download the ZIP.** A ZIP has no git history and no remote, so nothing done in it can be pushed.
   ```bash
   git clone https://github.com/IyadAbouelseoud/stormproof.git
   ```
   ```bash
   cd stormproof && git switch rebuild/game-experience
   ```
2. **Let git push as you.** Any one of these works: `gh auth login` (GitHub CLI; it also lets the chat open PRs), Git Credential Manager (ships with Git for Windows and GitHub Desktop) or an SSH key. Test it once with a dry run:
   ```bash
   git push --dry-run origin rebuild/game-experience
   ```
   It must print "Everything up-to-date" with no password prompt.
3. **Toolchain:** Node 22 LTS, `corepack enable` (gives pnpm 10.34.6), uv, then:
   ```bash
   pnpm install --frozen-lockfile
   ```
   ```bash
   cd pipeline && uv sync && cd ..
   ```
   ```bash
   pnpm --filter @stormproof/web exec playwright install chromium
   ```
   ```bash
   pnpm test
   ```
   Expected: engine 164 passed + 3 expected fail + 7 skipped, web 19/19.
4. **Blender:** install Blender 5.0.x (any 5.0 patch), start the Blender MCP add-on and connect it to Claude Code. Tell the chats where Blender lives by setting `BLENDER_BIN` in your shell profile before you start Claude Code:
   - macOS: `export BLENDER_BIN=/Applications/Blender.app/Contents/MacOS/Blender`
   - Windows (PowerShell, once, then open a new terminal): `setx BLENDER_BIN "C:\Program Files\Blender Foundation\Blender 5.0\blender.exe"`
   - Linux: `export BLENDER_BIN=$(which blender)`
5. **Playwright MCP** connected in Claude Code (used for headed checks). Optional: `gh` and `ffmpeg`.
6. If `pipeline/.env` with the NASA key is not on this machine, that is fine: no phase needs it. If you copy it over, keep it only there (it is git-ignored).

## How to start a phase chat
1. Pull the latest integration branch, then start Claude Code in the repo folder:
   ```bash
   git switch rebuild/game-experience && git pull --ff-only
   ```
2. Paste this, with the phase file name:
   ```
   Read prompts/rebuild/_SHARED.md, then prompts/rebuild/P01-3d-foundation.md, and execute that phase exactly. Work locally on branch rebuild/p01-3d-foundation from origin/rebuild/game-experience, push only that branch and open a PR into rebuild/game-experience.
   ```
3. The chat pushes its phase branch and opens the PR (or prints the compare link if `gh` is not set up). Review it on GitHub, merge it into `rebuild/game-experience`, run `git pull` again, then start the next phase.
4. **Phase 6A in parallel:** start it in a second Claude Code window in its own worktree, so two chats never share one folder:
   ```bash
   git worktree add ../stormproof-p06a -b rebuild/p06a-engine-operations origin/rebuild/game-experience
   ```
   Then open Claude Code in `../stormproof-p06a`, run `pnpm install --frozen-lockfile` there, and paste the 6A line.

**Nothing is lost between machines:** every chat commits and pushes its branch at each checkpoint, and HANDOFF.md carries the resume prompt. If a chat stops mid-phase, the next chat (on any machine) switches to the same `rebuild/p<NN>-…` branch and continues from it.

The rules every chat follows (branching, gates, offline, science honesty, Blender, stop conditions, final report) live once in `_SHARED.md`. The phase files add the phase-specific work, including a `<quality>` block that applies the A18 visual bar (`docs/rebuild/QUALITY_BAR.md`) to that phase.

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

**Suggested schedule:** run 6A as early as possible, in a second chat next to Phase 1. Its owner gate (the measured data economy and the contract change) is the biggest design risk, and it touches only `engine/`.

## Before Phase 1 (owner checklist)
- [x] **D2:** integration branch `rebuild/game-experience` created and pushed (18 Dec 2026, from `main` with the Phase 0 docs).
- [x] **D3:** dev tools approved (18 Dec 2026): Blender (your local install via the MCP and `BLENDER_BIN`, or `bpy==5.0.1` through uv as a fallback; never shipped) and `@gltf-transform/cli` (devDependency).
- [x] **L1:** phases run locally (above). Do the one-time local setup once.
- [ ] **Gemini art:** generate the images in `assets/GEMINI_ASSET_PROMPTS.md` and drop them into `assets/incoming/gemini/` with the exact file names. You don't need to commit them: the phase chat that uses them commits them on its branch. Priority 1 (textures) is used first, by Phase 2A. Missing files never block a phase.
- [x] **D1, D4–D7:** recommendations approved (18 Dec 2026). Phase 6A still stops once, after its measurement spike, to show you the numbers and the engine contract change (AGENTS.md rule 9 needs your OK for any contract change). All decisions: `docs/rebuild/BRIEF_VALIDATION.md`.

## Where things live
- Brief (source of truth): `docs/rebuild/GAME_REBUILD_BRIEF.md`
- Amendments and decisions: `docs/rebuild/BRIEF_VALIDATION.md`
- Visual quality bar (A18, binding): `docs/rebuild/QUALITY_BAR.md` + `docs/rebuild/benchmark/quality-benchmark.webp`
- Baseline (tests, screenshots, defects): `docs/rebuild/PHASE0_BASELINE.md`, `qa/rebuild/phase0/`
- Progress log: `HANDOFF.md` (the single checkpoint log; no other status files)
- Contract proposals and owner decisions: `ISSUES.md`

> These prompts drive an agentic tool with real repository access. Each one has scope locks, forbidden actions and stop conditions. Read them before pasting, and confirm that you are in a git clone on `rebuild/game-experience` with a clean tree.
