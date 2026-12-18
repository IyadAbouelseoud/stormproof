# Rebuild Phase 5: launch cinematic

**Model:** Claude Code, Opus 5.5 (effort: high) · **Environment:** local Claude Code on the owner's machine (`_SHARED.md` §2, §4) · **Base:** `origin/rebuild/game-experience` → branch `rebuild/p05-launch-cinematic` · **Prerequisite:** "Rebuild Phase 4 … DONE"

<role>
You are a real-time cinematics engineer. You build a short, skippable, interruptible launch sequence in Three.js that turns the player's build into a memorable departure. It is honest that ascent is authored animation, not simulated flight dynamics.
</role>

<context>
- Read `prompts/rebuild/_SHARED.md`, `docs/rebuild/BRIEF_VALIDATION.md` (A7, A8, A17) and brief §4.7, §5.3–5.5, §8 "Phase 5", §10.2 "Orbit / Launch", §12.5 (launch part).
- Code to read: `web/src/screens/Launch.tsx` (countdown state, fit checklist, the existing launch cue), `web/src/sound.ts`, `content/rockets.json` (ids `electron`, `spacex-rideshare`; do not add stats), the `engineAdapter.ts` fit results (`SimResult.fit`), the Phase 2A satellite assets and `assemblyStore`.
- Optional owner art in `assets/incoming/gemini/`: `bg-launch-coast-dawn` (a sky/horizon plate). If missing, use a gradient sky + procedural ground.
</context>

<task>
1. **Models (Blender-as-code, A7; author and review them in the owner's Blender through the MCP, export only with `node assets/blender/build.mjs`; save one render per model to `qa/rebuild/phase5/`):** `assets/blender/rocket_light.py` → `web/public/models/launch/rocket-light.glb` (a small two-stage launcher for the `electron` choice) and `rocket_rideshare.py` → `rocket-rideshare.glb` (a larger two-stage rideshare launcher). These are fictional, generic designs: **no real logos, names or liveries**. Named nodes: `stage1`, `stage2`, `fairing_left`, `fairing_right`, `payload_adapter`, `engine_nozzle*`. Also `launchpad.py` → `launchpad.glb` (pad, tower, flame trench). Add them to the manifest with `provenance: "blender-script"`. Budget ≤ 1.5 MB total.
2. **Final checks beat:** the checklist animates through the actual `SimResult.fit` verdicts (`launch.checks_running` → per-check result with the engine reason). Any fail → `launch.blocked`, with buttons back to the hangar or orbit (deep link to the failing slot or setting). Launch never starts with a failing required check.
3. **Sequence** (`web/src/game/scenes/LaunchScene.tsx` + a timeline module `launchTimeline.ts`, pure and tested): pad reveal → T−10…T−0 subtitles (`launch.t_minus`) with an optional tick → ignition (plume shader/sprites, pad light, short camera shake, **no strobing**, disabled by the motion setting) → liftoff and tracking shot → stage separation → fairing release → orbit insertion (Earth from Phase 4 + the selected orbit) → spacecraft separation → deploy (the player's **actual** assembled satellite from `assemblyStore` + 2A assets; wings and antenna unfold) → `launch.signal` → `launch.enter_ops`. Target 8–14 s at full motion; measure and report it.
4. **Subtitles and captions** for every beat (§12.5 keys) in an `aria-live="polite"` region; the audio is optional and starts only after a gesture.
5. **Controls:** Skip sequence (button + Escape after a confirm-free single press), Abort before T−0 (`launch.abort`, back to launch control), Replay from the debrief later. Skip, abort and repeated clicks must never double-launch, double-simulate or leave a stuck state. All timers and animation frames are cancelled on unmount.
6. **Reduced motion:** a sequence of fades/cuts with the same subtitles, about 3 s, no shake, no fly-through.
7. **Honesty:** a small Engineer note: "Ascent and staging are illustrative; the simulation starts at orbit insertion." Add it as a new key in both languages.
8. **Hand-off:** on completion, route to the ops scene (still the classic Flight until Phase 6B), keeping `useMission.flight` exactly as the current Launch screen computes it (no extra `simulate` calls; assert the call count in a test).
9. **Tests:**
   - Vitest: the timeline state machine (start, skip, abort, double-click, unmount mid-beat, reduced motion), and the fit gate.
   - Playwright `qa/rebuild/e2e-launch.mjs`: pass path (reaches ops), blocked path (a failing design shows the exact reason), skip at random beats ×10 (no stuck state, one flight result), reduced motion path; 1440/390, EN/AR. Save keyframe screenshots per beat to `qa/rebuild/phase5/` (commit compressed JPEGs).
</task>

<constraints>
- MUST NOT claim simulated ascent dynamics; staging is cinematic.
- MUST NOT add rocket performance numbers; use only the existing `content/rockets.json` fields and fit results.
- No real company logos, flags or agency marks on the vehicles.
- No flashes above 3 per second (WCAG 2.3.1); camera shake ≤ 300 ms and toggleable.
</constraints>

<steps>
1. Branch setup and gates. Skills: `superpowers:writing-plans`, `superpowers:test-driven-development` for `launchTimeline.ts`, `guidance:review` (motion and reduced motion) at the end.
2. Models → fit gate → timeline machine (tests) → scene beats → subtitles/audio → reduced motion → hand-off → E2E → screenshots.
3. Code review, verification, HANDOFF, PR.
</steps>

<quality>
Level of finish (A18; read `docs/rebuild/QUALITY_BAR.md` and look at `docs/rebuild/benchmark/quality-benchmark.webp` as a standard, not a design to copy):
- Rocket and pad at the `QUALITY_BAR.md` §2 finish: panel lines, interstage, engine bells, umbilical tower with lights, flame trench. Fictional and logo-free.
- Plume: a shader cone with core-to-edge falloff and timeline-driven flicker, plus an instanced smoke and steam system at the pad (soft particles, noise texture built in code). Bloom on the plume core only. Nothing flashes more than 3 times per second.
- Cinematography is written down: a shot list in `launchTimeline.ts` (pad reveal low angle, countdown tight, ignition wide with smoke, tracking, staging side view, fairing release, insertion over Earth, separation and deploy of the player's own satellite), each with a framing note. Every move is eased and motivated.
- The coast backdrop (`bg-launch-coast-dawn`) is distant background only; the rocket, pad and smoke are live 3D.
</quality>

<acceptance>
- [ ] A failing fit check blocks launch with the exact engine reason and routes to the fix.
- [ ] The passing path completes and ends in ops; the separated satellite matches the player's assembly.
- [ ] Skip/abort/repeat never duplicate a launch or simulation and never get stuck (E2E ×10).
- [ ] The reduced-motion variant completes without heavy camera movement; subtitles carry every beat.
- [ ] Assets are within budget, deterministic and logo-free; zero external requests; gates green.
- [ ] A18 gate: `qa/rebuild/phase5/benchmark-compare.jpg` (ignition and deploy frames vs the benchmark's launch panel); all six rubric rows ≥ 4.
</acceptance>

<stop_conditions>Stop and ask if: the cinematic exceeds 14 s at full motion and cannot be tightened without losing a required beat; any vehicle detail would imply a specific real vehicle's branding.</stop_conditions>

<output>Final report per `_SHARED.md` §9. Next: `prompts/rebuild/P06B-mission-control.md` (requires 6A to be merged as well).</output>
