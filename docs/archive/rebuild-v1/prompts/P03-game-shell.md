# Rebuild Phase 3: game shell, welcome, setup, mission select and briefing

**Model:** Claude Code, Opus 5.5 (effort: high) · **Environment:** local Claude Code on the owner's machine (`_SHARED.md` §2, §4) · **Base:** `origin/rebuild/game-experience` → branch `rebuild/p03-game-shell` · **Prerequisite:** "Rebuild Phase 2B … DONE"

<role>
You are a game UI architect replacing a website-style wizard with a game shell: a title scene, a quick setup, mission selection, a briefing, and a persistent compact HUD with a pause menu. The player should feel they entered mission control, not a web page.
</role>

<context>
- Read `prompts/rebuild/_SHARED.md`, `docs/rebuild/BRIEF_VALIDATION.md` (A10, A13, A15, D0, D5) and brief §1, §4.1–4.4, §5.1–5.2, §6.1–6.2, §8 "Phase 3", §10.2 "Welcome / setup", §12.1–12.3, §12.10–12.11, §13.
- Code to read: `web/src/App.tsx`, `web/src/navigation.ts` (screen IDs, `SCREEN_OWNER`, handover), `web/src/store.ts`, `web/src/screens/Brief.tsx`, `web/src/ui/Challenges.tsx`, `web/src/challenges.ts`, `web/src/ui/Jeddah.tsx`, `web/src/ui/Cadet.tsx`, `web/src/i18n/index.ts`, `web/src/content.ts`, `content/text/scenarios.json`, `content/demo/challenges.json`, `web/src/sound.ts`.
- Current shell: a big header with the pitch paragraph, theme/sound/mode/language toggles, the CML progress rail, a footer with gallery/token links, and Back/Next "Screen n of 7". Baseline screenshots: `qa/rebuild/phase0/baseline/`.
- Optional owner art in `assets/incoming/gemini/`: `ui-title-backdrop`, `card-mission-angola`, `card-mission-jeddah`, `card-challenge-*`. See the Gemini asset prompts file for exact names. If missing, use the 3D Earth or the existing art; never block.
</context>

<task>
1. **Game router** (`web/src/app/GameRouter.tsx` + `web/src/game/state/gameSession.ts`): scenes `welcome → setup (first run) → missions → briefing → hangar → orbit → launch → ops → debrief`, plus `archive` and `settings` overlays. Keep the existing screen components mounted inside scenes where they are not yet rebuilt (Orbit/Launch/Flight/Report/Refly stay classic until their phases). Make the game shell the default. Keep the old shell reachable at `#classic` (A10). Never break deep links used by the scripts (`#gallery`, `#spike3d`, `#assets3d`).
2. **Welcome scene:** a full-screen night Earth (a simple placeholder globe in `GameCanvas` with a satellite crossing; Phase 4 builds the real Earth) or the owner's title backdrop as the non-WebGL fallback. Wordmark + `welcome.subtitle`. Buttons: Start mission / Continue (only with a valid local save) / Mission archive / Settings. No marketing header, no footer links in the active game flow. Credits move into Settings → About (keep every NASA credit and the NRLMSIS licence note available).
3. **First-run setup** (one compact panel, three choices, brief §4.1, §12.1): language, Cadet/Engineer, Solo/Crew of four. Then a short replayable controls tutorial (§12.11). All choices are changeable later in Settings without resetting the design. Crew names are optional and never required.
4. **Settings panel** (reachable from the HUD and the pause menu at all times): language; presentation mode; play mode; quality (low/medium/high, from Phase 1); motion (system / reduced / full); audio (master on/off, effects, ambience, volume; mute shortcut `M`; the audio context starts only on a user gesture); theme (if kept); replay tutorial; About/credits; mission code import/export.
5. **Mission select:** cards for Angola, Jeddah (honour `VITE_JEDDAH`) and the three challenges, using §12.3 copy (location, assignment, goals, event date if any, the kind of decision). Challenge cards load their start design exactly as today (`web/src/challenges.ts`; codes locked by `web/test/challenges.test.ts`).
6. **Briefing scene:** mission card, target area, objectives generated from the live `SimResult.score.requirements` (§12.3 `brief.requirement.*`), "What could go wrong", and the **Mission notes** drawer with every documented limitation (Jeddah limits 1–4 from §4.4, secondary-source note, approximate Funda, radar design study). Accept → hangar.
7. **Compact HUD + pause menu** (`web/src/game/ui/MissionHUD.tsx`, `PauseMenu.tsx`): the current objective, scene name, score preview, and buttons for pause, settings and language. Escape opens pause. The pause menu has Resume / Settings / Restart mission / Leave mission (§12.2, with `menu.quit_confirm`). Remove the pitch paragraph and the CML rail from the game flow (keep them in `#classic`). Focus moves to the scene heading on scene change; the skip link is kept.
8. **Save/continue:** a guarded local save of the design + scene + settings (versioned JSON, schema-checked on load; a malformed save is ignored with `error.save`, no crash). Archive list: a stub with real local entries (Phase 8 completes it).
9. **Copy fixes (A13):** wherever these strings appear in the shell, briefing and storm copy you touch, use the §12 wording; fix `orbit.sso_detail` ("constant illumination" is wrong: SSO has eclipses) and replace "Solar storm" labels with geomagnetic wording (§12.7). Add Arabic plural support with `Intl.PluralRules('ar')` (A15) to the i18n `t()` (format `key.one/key.two/key.few/key.many/key.other`), and test it.
10. **Mode invariants** (brief §10.2): tests prove that switching Cadet↔Engineer or Solo↔Crew never changes `MissionDesign`, `SimResult` or the score, and never resets installed parts.
11. **Tests:**
    - Vitest: router transitions, save schema (valid, missing, malformed, blocked storage), mode invariants, plural rules.
    - Playwright `qa/rebuild/e2e-shell.mjs`: first run → setup → mission → briefing → hangar for all **four** mode combinations × EN/AR × 1440/390, plus Continue after a reload, the challenge-card load, and the `#classic` capture still clean (`HASH=#classic`).
</task>

<constraints>
- MUST NOT change engine values, scenario numbers, challenge codes or demo codes.
- Copy MUST come from brief §12. New strings beyond §12 follow §13 (plain, specific, no hype) and go into both languages.
- MUST NOT hide NASA credits from the product; they move to Settings → About and stay one tap away from the debrief.
- Keyboard: every scene is navigable; Escape always means back/pause; there are no focus traps except modal dialogs (which trap focus correctly and restore it on close).
</constraints>

<steps>
1. Branch setup and gates. Skills: `superpowers:brainstorming` (scene-routing model; decide how classic screens embed), `guidance:build`, `not-ai` on any new copy, `guidance:review` at the end.
2. Router + session → HUD/pause/settings → welcome → setup → missions → briefing → save/continue → copy fixes → tests.
3. Screenshots of every new scene for the 16-combination matrix (extend the capture script or write `qa/rebuild/phase3-capture.mjs`); commit a curated JPEG set to `qa/rebuild/phase3/`.
4. Code review, verification, HANDOFF, PR.
</steps>

<quality>
Level of finish (A18; read `docs/rebuild/QUALITY_BAR.md` and look at `docs/rebuild/benchmark/quality-benchmark.webp` as a standard, not a design to copy):
- The welcome scene's main view is live 3D (Earth + a satellite crossing, inside `GameCanvas`). The owner's title art is the non-WebGL fallback only (`QUALITY_BAR.md` §1, §3.2).
- HUD, pause and settings panels follow the instrument style in `QUALITY_BAR.md` §3.5: glass panels, brass hairlines, one primary action per panel, no glow-everywhere. Use `frontend-design`/`impeccable` for the HTML layer.
- Mission cards may use owner art, but no card or HUD element shows a number without an engine or content source.
</quality>

<acceptance>
- [ ] Title → setup → mission → briefing → hangar works in all four mode combinations, EN and AR, 1440 and 390.
- [ ] Mode switching never alters the design, values or score (tests); play-mode switching never loses parts.
- [ ] Continue and archive work with no login; corrupt or blocked storage does not crash.
- [ ] Settings are reachable from every scene; credits and the licence note are reachable.
- [ ] `#classic` still passes the Phase 0 capture with zero problems; the gates are unchanged or higher; i18n is symmetric.
- [ ] A18 gate: `qa/rebuild/phase3/benchmark-compare.jpg`; rubric rows Composition, HUD clarity and Functional honesty ≥ 4.
</acceptance>

<stop_conditions>Stop and ask if: removing the classic header would break an existing test that guards a legal/credit requirement (move it, don't delete it); a §12 string conflicts with an engine fact (report it, propose a fix).</stop_conditions>

<output>Final report per `_SHARED.md` §9. Next: `prompts/rebuild/P04-orbit-planning.md`.</output>
