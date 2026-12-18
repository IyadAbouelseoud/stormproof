# Shared rules for every rebuild phase session

Every phase prompt tells you to read this file first. It holds the rules common to all phases. The phase prompt holds the phase-specific work. If the two conflict, the phase prompt wins, and `docs/rebuild/BRIEF_VALIDATION.md` amendments win over `docs/rebuild/GAME_REBUILD_BRIEF.md`.

## 1. Read before touching anything (in this order)
1. `AGENTS.md` (hard rules; CLAUDE.md imports it)
2. `docs/rebuild/BRIEF_VALIDATION.md` (amendments A1–A17, decisions D0–D8, and the status of each)
3. The brief sections your phase prompt names, in `docs/rebuild/GAME_REBUILD_BRIEF.md`. Read §0, §6 and §12 fully every time; read the rest as named.
4. `HANDOFF.md`: the top "Done" lines from the rebuild, and "Next (resume prompt)"
5. `ISSUES.md`: newest sections first
6. The code files your phase prompt lists

## 2. Branch and session protocol (A1)
- Base: `git fetch origin rebuild/game-experience && git checkout -B <your session branch> origin/rebuild/game-experience`. Your session branch is the `claude/*` branch the harness assigned you; push only there.
- If `origin/rebuild/game-experience` does not exist, STOP and tell the owner (decision D2 is pending).
- Check the prerequisite: the previous phase's `HANDOFF.md` line ("Rebuild Phase N … DONE") must be on the base branch. If it is missing, STOP and report.
- Never push to `main` or `rebuild/game-experience`. Never force-push. Never rewrite history.
- Finish with a PR from your branch into `rebuild/game-experience`, titled `Rebuild Phase <N>: <name>`. The owner merges it.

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

## 4. Container facts (A12)
- Node 22, pnpm 10.34.6, uv. Install: `pnpm install --frozen-lockfile` (after a dependency change, `pnpm install` and commit the lockfile).
- Playwright: the project pins 1.65, but the container ships a different Chromium build. Launch with `executablePath: process.env.PW_CHROMIUM` and run with `PW_CHROMIUM=/opt/pw-browsers/chromium`. When you touch a script that uses `channel: 'chrome'`, apply the same fallback.
- "Headed" runs: `xvfb-run -a node <script>` with `headless: false`. WebGL runs on SwiftShader (software), so cloud FPS is not performance evidence.
- Headless Blender: `uv run --no-project --python 3.11 --with bpy==5.0.1 python assets/blender/<script>.py` (A7).
- Video: stitch screenshots with the system `ffmpeg` (Playwright's own ffmpeg is not installed).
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
PW_CHROMIUM=/opt/pw-browsers/chromium node qa/rebuild/phase0-capture.mjs
```
Expected baseline (Phase 0): engine **164 passed + 3 expected fail + 7 skipped**, web **19/19** (742 i18n keys, rising as keys are added), pipeline **26/26**. New tests add to these numbers; existing ones never drop. The capture script walks the classic 7-screen flow. From Phase 3 onwards, when the game shell is the default, run it with `HASH=#classic` (it must still pass), and also run the phase's own E2E script for the new flow (`qa/rebuild/e2e-*.mjs`).

## 6. Ways of working
- Use the skills your phase prompt names (superpowers process skills first, then domain skills). Use `worker` subagents only for bounded mechanical jobs (fixtures, boilerplate, screenshot sweeps). Do not spawn verifier agents for routine checks; run the real commands.
- After each task: run the gates for that area, commit with a clear message, and print `✅ <task> — <evidence: command + result>`.
- Visual work is not done until you have looked at screenshots at 1440×900 and 390×844, in EN and AR.
- Measure; don't guess. Bundle sizes come from `vite build` output, model sizes from file sizes, draw calls from `renderer.info`.

## 7. Stop and ask the owner before
- changing anything under `engine/src/**` outside Phase 6A, or any contract in `engine/src/contracts.ts`;
- adding any dependency not authorized in your phase prompt;
- deleting or renaming existing files outside your phase scope, or removing the `#classic` flow;
- any change that alters an Angola hash, a demo code outcome or a golden test;
- any step that would make a visible control do nothing (brief §4.11).

## 8. Checkpoint and limit protocol
- `HANDOFF.md`: add a line to the top of **Done**: `- **<date> Rebuild Phase <N> (<name>) DONE on <branch> (PR …):** <what shipped>; tests <numbers>; evidence <paths>; not done <list>.` Update **Next (resume prompt)** with the next phase's prompt path. Add open limits to **Blocked / disclosed limits**.
- At about 85% of the usage window, or on a usage warning: finish the current task, commit `checkpoint: <task>`, write the resume prompt into HANDOFF.md, push, stop.

## 9. Final report format (end of every phase)
1. **Shipped:** bullets, each with evidence (test name, screenshot path, command output).
2. **Gates:** the exact counts from §5.
3. **Not done / deviations:** with reasons.
4. **Decisions needed:** numbered, each with a recommendation.
5. **PR link** and the next phase prompt path.
