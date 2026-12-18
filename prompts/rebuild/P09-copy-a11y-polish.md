# Rebuild Phase 9: copy, accessibility, localisation, audio and game polish

**Model:** Claude Code, Opus 5.5 (effort: high) · **Environment:** local Claude Code on the owner's machine (`_SHARED.md` §2, §4) · **Base:** `origin/rebuild/game-experience` → branch `rebuild/p09-copy-a11y-polish` · **Prerequisite:** "Rebuild Phase 8 … DONE"

<role>
You are the finishing lead: copy editor, accessibility engineer, bilingual (EN/AR) localisation engineer and game-feel tuner. You remove every trace of placeholder or website language, and you make the game work for keyboard, tap-only, screen-reader and reduced-motion players in both languages.
</role>

<context>
- Read `prompts/rebuild/_SHARED.md`, `docs/rebuild/BRIEF_VALIDATION.md` (A13, A15, **A17/D0**) and brief §5.3–5.5, §8 "Phase 9", §10.4, §12 (all), §13, §14.2, §14.5.
- Code to read: `web/src/i18n/*` (en.json, ar.json, engine-ar.json, `index.ts`), `web/scripts/test-i18n.mjs`, `web/src/ui/Cadet.tsx` (glossary), `web/src/sound.ts`, `web/public/img/art/README.md`, `content/pitch-art/`, and the `.sp-si-tag` usages (`grep -rn "sp-si-tag\|SI-generated\|si_tag" web/src content`).
</context>

<task>
1. **Copy source of truth:** every §12 key is present and used verbatim (or improved in both languages with the reason logged in the PR). Remove the unused old keys from the active game (keep the ones `#classic` still needs until D5 removes the classic flow). Run the `not-ai` skill over every new or changed EN string, and apply §13: no hype, no "not X but Y" tic, no slogan stacks, few em dashes.
2. **Content validation script** `web/scripts/validate-copy.mjs`: missing keys, unused keys (static scan of `t('…')` + dynamic-key allowlist), untranslated text (Arabic value equal to English, or Latin-only Arabic values except units and acronyms), placeholder parity, and plural-form completeness for ar (A15). Add it to `pnpm test`.
3. **Arabic:** RTL audit of every scene. LTR islands for numbers, units, dates, coordinates and Kp/F10.7; plural forms via `Intl.PluralRules('ar')`; Arabic-Indic vs Western digits per the existing project convention (check `format.ts`, keep it consistent). Produce `docs/rebuild/ARABIC_REVIEW.md`: every AR string grouped by scene, with the flagged items from A15 (Cunene/Funda spellings, "game-balanced" term). **A native speaker must review this list.** Mark the review pending, do not claim it done.
4. **Remove the visible AI tags (D0/A17):** delete the `.sp-si-tag` overlay component and its CSS, the tag props and i18n keys, and any "SI-generated" text in the UI; update `web/public/img/art/README.md` (provenance stays recorded); keep the README one-line AI acknowledgement; leave `content/pitch-art/*-si.webp` files alone unless the owner says otherwise (they are pitch material, not shipped UI). Grep proves no visible tag remains in `web/dist`.
5. **Accessibility pass** (`guidance:wcag` on every scene; fix with `guidance:fix`):
   - keyboard-only: assemble, launch, fly, decide and debrief;
   - tap-only: assemble without dragging;
   - screen reader: each 3D scene has an accessible name and a structured mirror (part name, slot, equipped state, fit status, action buttons), and live regions announce install/reject/storm/capture/transmit;
   - focus restoration after dialogs/handover;
   - subtitles for all audio cues;
   - colour-independent states;
   - target sizes;
   - reduced motion, mute and low quality applied across all scenes.
   - axe: zero serious/critical across the 16-combination matrix on every scene (`@axe-core/playwright` is already a devDependency).
6. **Audio tuning** (`web/src/sound.ts`, synthesized, original): latch click, servo, confirmation tone, countdown tick, rumble, separation clack, comms chirp, geomagnetic alert; separate effects/ambience toggles and volume; the context starts on a gesture only; `M` mutes; sound default off. No downloaded sounds.
7. **Feel:** the four-part feedback (brief §5.3) on install/rotate/deploy/launch/storm/capture/transmit; tune the timings; no decorative loops; Big Shoulders/IBM Plex hierarchy; HUD density in Cadet vs Engineer.
8. **Tests:** the copy validator in `pnpm test`; Playwright `qa/rebuild/e2e-a11y.mjs` (keyboard-only full run, tap-only assembly, axe matrix, reduced motion + mute + low quality); screenshots to `qa/rebuild/phase9/`.
</task>

<constraints>
- MUST NOT change engine values or the meaning of any science copy (keep the honesty notes).
- MUST NOT claim the native Arabic review happened.
- Keep EN/AR key symmetry at 100%.
</constraints>

<steps>
1. Branch setup and gates. Skill `superpowers:dispatching-parallel-agents` is allowed here for three independent tracks: (a) the copy validator + EN copy, (b) the Arabic/RTL audit, (c) the axe/keyboard sweep. Each subagent edits disjoint files; you integrate and verify.
2. Validator → copy → Arabic → SI-tag removal → a11y fixes → audio → feel → tests → screenshots.
3. Code review, verification, HANDOFF, PR.
</steps>

<quality>
Level of finish (A18; read `docs/rebuild/QUALITY_BAR.md` and look at `docs/rebuild/benchmark/quality-benchmark.webp` as a standard, not a design to copy):
- Run the full `QUALITY_BAR.md` §6 rubric across every scene, after the copy and a11y changes. Fix any regression in finish (contrast fixes must not flatten the lighting or the hierarchy).
- Tune the feel timings (§4: eased moves, 400–900 ms for UI-driven camera moves) and confirm that low quality removes bloom, shadows and particles first, never functional content.
</quality>

<acceptance>
- [ ] No placeholder copy remains in the active game; the validator passes; EN/AR symmetric.
- [ ] A keyboard-only player can assemble and launch; a tap-only player can assemble without dragging.
- [ ] A screen reader can discover part name, selected state, fit status and actions in 3D scenes.
- [ ] axe: zero serious/critical in the 16-combination matrix.
- [ ] No visible SI tag in the shipped UI; provenance still recorded; README AI line kept.
- [ ] Reduced motion, mute and low quality work in every scene; gates green.
- [ ] A18 gate: one rubric per scene in `qa/rebuild/phase9/`; no row below 4 in any scene.
</acceptance>

<stop_conditions>Stop and ask if a §12 string is factually wrong against the engine (propose a fix in both languages), or if removing the classic-flow keys would break `#classic` before D5.</stop_conditions>

<output>Final report per `_SHARED.md` §9, plus the open native-review list. Next: `prompts/rebuild/P10-qa-release.md`.</output>
