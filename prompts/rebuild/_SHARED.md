# Shared rules for every rebuild phase session

Every phase prompt tells you to read this file first. It holds the rules common to all phases. The phase prompt holds the phase-specific work. If the two conflict, the phase prompt wins, and `docs/rebuild/BRIEF_VALIDATION.md` amendments win over `docs/rebuild/GAME_REBUILD_BRIEF.md`.

## 1. Read before touching anything (in this order)
1. `AGENTS.md` (hard rules; CLAUDE.md imports it)
2. `docs/rebuild/BRIEF_VALIDATION.md` (amendments A1–A18, local workflow L1–L3, decisions D0–D8, and the status of each)
   - then `docs/rebuild/QUALITY_BAR.md` (A18) and look at `docs/rebuild/benchmark/quality-benchmark.webp`. It is the owner's level of finish for every visual phase: a standard, not a design to copy.
3. The brief sections your phase prompt names, in `docs/rebuild/GAME_REBUILD_BRIEF.md`. Read §0, §6 and §12 fully every time; read the rest as named.
4. `HANDOFF.md`: the top "Done" lines from the rebuild, and "Next (resume prompt)"
5. `ISSUES.md`: newest sections first
6. The code files your phase prompt lists

## 2. Branch and session protocol (A1, local workflow L1)
From Phase 1 the owner runs every phase in **Claude Code on their own computer**, in a git clone of `IyadAbouelseoud/stormproof` (see `prompts/rebuild/README.md`, "One-time local setup").
- Check the clone first: `git rev-parse --is-inside-work-tree` must print `true`, and `git remote get-url origin` must point at `IyadAbouelseoud/stormproof`. If the folder is not a git clone (for example an unzipped download), STOP and tell the owner: work there cannot be pushed.
- Check the tree is clean: `git status --porcelain` must be empty, except for new files under `assets/incoming/` (the owner's art drops; commit the ones your phase uses). Anything else: STOP and show the owner the list. Never stash, reset or discard the owner's changes.
- Base: `git fetch origin && git switch -c rebuild/p<NN>-<slug> origin/rebuild/game-experience`. Name the branch after the phase file, e.g. `rebuild/p01-3d-foundation`, `rebuild/p06a-engine-operations`. If the branch already exists from an earlier chat, switch to it and continue from its HANDOFF line.
- If `origin/rebuild/game-experience` does not exist, STOP and tell the owner.
- Check the prerequisite: the previous phase's `HANDOFF.md` line ("Rebuild Phase N … DONE") must be on the base branch. If it is missing, STOP and report.
- Parallel chats (6A next to 1–5) each use their own **git worktree**, never the same folder: `git worktree add ../stormproof-p06a -b rebuild/p06a-engine-operations origin/rebuild/game-experience` (skill `superpowers:using-git-worktrees`). Run `pnpm install --frozen-lockfile` inside the new worktree.
- Push only your phase branch: `git push -u origin rebuild/p<NN>-<slug>`. Never push to `main` or `rebuild/game-experience`. Never force-push. Never rewrite history.
- Finish with a PR from your branch into `rebuild/game-experience`, titled `Rebuild Phase <N>: <name>`. If `gh` is installed and `gh auth status` succeeds, use `gh pr create --base rebuild/game-experience --head rebuild/p<NN>-<slug> --title … --body-file …`. Otherwise print the compare link `https://github.com/IyadAbouelseoud/stormproof/compare/rebuild/game-experience...rebuild/p<NN>-<slug>?expand=1` and the PR body for the owner to paste. The owner reviews and merges.
- If a push is refused for credentials, STOP and tell the owner (they run `gh auth login`, or set up their Git credential manager or SSH key). Never ask for, type or store a token yourself.

## 3. Hard rules (summary; AGENTS.md is authoritative)
- **Science stays the engine's.** Every number on screen comes from `SimResult`, an `engineAdapter.ts` function, a shipped data file, or is tagged `game-balanced` in `content/sources.csv`. `web/src/engineAdapter.ts` is the only UI-to-engine gateway. No second physics in the UI.
- **The engine is frozen** (`engine/src/**`) except in Phase 6A. Golden tests, `angola-hashes.json`, demo codes (`content/demo/*.json`) and challenge codes must stay byte-identical. Never loosen, skip or delete a test.
- **Offline-first.** No runtime network calls, remote fonts, CDNs, analytics or APIs. These are banned (A8): drei `<Environment preset>`, drei `<Text>` without a local font file, CDN Draco decoder paths, and any `https://` asset URL. Use meshopt (bundled decoder) or self-hosted decoders.
- **Credit NASA data where it is used.** No NASA logos, flags or insignia, and no real organisation's logo on fictional hardware. NRLMSIS: ship pre-computed tables only.
- **AI images:** no visible SI-generated tag (D0). Record provenance in the asset manifest. Never present an illustration as real imagery or data.
- **No people** in any image, and no likeness of a minor.
- **Dependencies:** only those on the AGENTS.md approved list, plus those a phase prompt explicitly authorizes. Pin exact versions and record their licenses.
- **Secrets:** never read or print `pipeline/.env` or the NASA key. Agents may not `Read` `web/public/data/**`; use engine/test loaders that print aggregates only.
- **Accessibility:** every drag has a tap/click and keyboard alternative; no information by colour alone; reduced motion is respected; focus is managed; EN/AR keys stay symmetric; RTL uses CSS logical properties; telemetry/number islands are LTR on purpose.
- **Copy:** use brief §12 strings exactly, unless a phase prompt or A13/A15 says otherwise. No hype, no exclamation spam, no invented quotes.
- **Functional visuals (A18):** every visual element corresponds to a real implemented interaction or simulation state. The main subject of each 3D scene is a live 3D object driven by game state, never a static illustration. Nothing from `QUALITY_BAR.md` §1.2 (for example temperature readouts or a flaming Sun) appears in the game.

## 4. Local machine facts (A12, L1–L3)
- Toolchain: git, Node 22 LTS, pnpm 10.34.6 (`corepack enable`), uv. Install: `pnpm install --frozen-lockfile` (after a dependency change, `pnpm install` and commit the lockfile). Pipeline: `cd pipeline && uv sync`.
- Shell: commands in these prompts are POSIX. On Windows, run them in Git Bash. Write new scripts in Node (`.mjs`) or Python, not bash, so they run on macOS, Linux and Windows alike.
- Playwright: install the pinned browser once with `pnpm --filter @stormproof/web exec playwright install chromium`; scripts then launch it with no options. `PW_CHROMIUM=<path>` stays supported for machines that need another Chromium binary. When you touch a script that uses `channel: 'chrome'`, apply the same fallback.
- Headed runs open a real browser window (`headless: false`); no `xvfb-run` is needed. WebGL runs on the machine's real GPU, so FPS and frame-time numbers taken here **are** valid performance evidence. Record the machine (OS, CPU, GPU, browser) next to every number.
- **Blender (L2): the owner's local Blender with the Blender MCP server.**
  - The committed Python scripts in `assets/blender/*.py` stay the single source of truth for every GLB. The MCP is how you run, inspect and art-direct them in the owner's live Blender: run a repo script in the open session, inspect the scene, render viewport screenshots (EEVEE works locally), try a change, then **copy every kept change back into the repo script** before you commit.
  - Export production GLBs only through the repo build runner `node assets/blender/build.mjs`. It runs `"$BLENDER_BIN" --background --factory-startup --python-exit-code 1 --python <script>`; set `BLENDER_BIN` to the owner's Blender executable. Without `BLENDER_BIN` it falls back to `uv run --no-project --python 3.11 --with bpy==5.0.1 python <script>`. Never commit a GLB exported by hand or through an ad-hoc MCP call.
  - Record the Blender version that built the GLBs in `web/public/models/manifests/models.json`. A rebuild with the same Blender version must produce identical files.
  - MUST NOT use the MCP's asset-download or AI-generation features (Poly Haven, Sketchfab, Hyper3D/Rodin or similar). Only meshes made by the repo scripts, the owner's Gemini textures and NASA imagery are allowed (offline, provenance, licensing).
  - If the Blender MCP is not connected, say so once and continue with `build.mjs`. Ask the owner to open Blender and start the MCP add-on before any step that needs a viewport look.
  - A hand-polished `.blend` the owner makes is allowed only if it is saved under `assets/blender/source/` and marked `provenance: "hand-authored"` in `models.json` (A7).
- Network: the machine can reach the internet, but the game must not. Download data only in `pipeline/` scripts that write committed files; never fetch at runtime.
- Secrets: `pipeline/.env` may exist on this machine. The deny rules in `.claude/settings.json` still apply; never read, print or commit it.
- Video: stitch screenshots with `ffmpeg` if it is installed. Otherwise, run `pnpm --filter @stormproof/web exec playwright install ffmpeg` and use Playwright's video recorder.
- Kill only the processes you started (preview servers on fixed ports).

## 5. Gates: run before every commit that ends a task, and all of them before the PR
```bash
pnpm test
```
```bash
cd pipeline && uv run pytest -q
```
```bash
pnpm --filter @stormproof/web build
```
```bash
node qa/rebuild/phase0-capture.mjs
```
Expected baseline (Phase 0): engine **164 passed + 3 expected fail + 7 skipped**, web **19/19** (742 i18n keys, rising as keys are added), pipeline **26/26**. New tests add to these numbers; existing ones never drop. The capture script walks the classic 7-screen flow. From Phase 3 onwards, when the game shell is the default, run it with `HASH=#classic` (it must still pass), and also run the phase's own E2E script for the new flow (`qa/rebuild/e2e-*.mjs`).

## 6. Ways of working
- Use the skills your phase prompt names (superpowers process skills first, then domain skills). Use `worker` subagents only for bounded mechanical jobs (fixtures, boilerplate, screenshot sweeps). Do not spawn verifier agents for routine checks; run the real commands.
- After each task: run the gates for that area, commit with a clear message, and print `✅ <task> — <evidence: command + result>`.
- Visual work is not done until you have looked at screenshots at 1440×900 and 390×844, in EN and AR.
- **Quality gate (A18, `QUALITY_BAR.md` §6), in every visual phase:** build `qa/rebuild/<phase>/benchmark-compare.jpg` (your best 1440×900 shots next to the matching benchmark crop), score the six rubric rows 1–5 in the PR body with a screenshot path each, and fix any row below 4 before the PR. If you cannot, list it under "Not done" and ask the owner. Judge your own screenshots honestly: "it renders" is not "it is finished". Use the art-direction skills (`frontend-design`, `impeccable`) for the HTML layers, and the Blender MCP for asset look-dev.
- Measure; don't guess. Bundle sizes come from `vite build` output, model sizes from file sizes, draw calls from `renderer.info`.

## 7. Stop and ask the owner before
- changing anything under `engine/src/**` outside Phase 6A, or any contract in `engine/src/contracts.ts`;
- adding any dependency not authorized in your phase prompt;
- deleting or renaming existing files outside your phase scope, or removing the `#classic` flow;
- any change that alters an Angola hash, a demo code outcome or a golden test;
- any step that would make a visible control do nothing (brief §4.11).

## 8. Checkpoint and limit protocol
- `HANDOFF.md`: add a line to the top of **Done**: `- **<date> Rebuild Phase <N> (<name>) DONE on <branch> (PR …, machine <OS / GPU>):** <what shipped>; tests <numbers>; evidence <paths>; not done <list>.` Update **Next (resume prompt)** with the next phase's prompt path. Add open limits to **Blocked / disclosed limits**.
- At about 85% of the usage window, or on a usage warning: finish the current task, commit `checkpoint: <task>`, write the resume prompt into HANDOFF.md, push the phase branch, stop. Nothing may stay only on the local disk at the end of a session: every commit is pushed.

## 9. Final report format (end of every phase)
1. **Shipped:** bullets, each with evidence (test name, screenshot path, command output).
2. **Gates:** the exact counts from §5, and for visual phases the A18 rubric scores with the path of the benchmark sheet.
3. **Not done / deviations:** with reasons.
4. **Decisions needed:** numbered, each with a recommendation.
5. **PR link** and the next phase prompt path.
