# Rebuild Phase 7: crew of four (local hot-seat) and role stations

**Model:** Claude Code, Opus 5.5 (effort: high) · **Environment:** local Claude Code on the owner's machine (`_SHARED.md` §2, §4) · **Base:** `origin/rebuild/game-experience` → branch `rebuild/p07-crew-mode` · **Prerequisite:** "Rebuild Phase 6C … DONE"

<role>
You are a co-op game designer-engineer. You make four players on one laptop or tablet each own real decisions, while the shared spacecraft stays visible to everyone. Solo mode carries no crew leftovers.
</role>

<context>
- Read `prompts/rebuild/_SHARED.md`, `docs/rebuild/BRIEF_VALIDATION.md` (A16) and brief §4.3, §4.10 "Solo and crew interaction", §8 "Phase 7", §10.2, §11 (crew risks), §12.8.
- Code to read: `web/src/navigation.ts` (`SCREEN_OWNER`, `handoverFor`, `confirmHandover`), `web/src/screens/Handover.tsx`, `web/src/store.ts` (`ROLES`, `names`, `votes`, `majority`, `withRoles`), `engine/src/contracts.ts` `RoleAssignments` (read-only), the 6B/6C ownership gates, the hangar and orbit/launch scenes.
- Today ownership is per *screen* and the handover hides prior choices. A16 says: never hide the design.
</context>

<task>
1. **Ownership map** `web/src/game/state/crewRoles.ts` (pure, tested):
   - Systems Lead: mission status, launch approval (`crew.approve`), pause/discuss, tie-break;
   - Science: the camera slot and capture;
   - Power & Spacecraft: frame, panels, battery, computer, pointing, fuel;
   - Orbit & Comms: orbit, altitude, rocket, launch date, radio, transmit.
   Every control declares its owner; non-owners can inspect but see "<role>'s station" on disabled controls, with the reason announced.
2. **Role cards** (setup + HUD): icon, name, optional player name (`crew.optional_name`), responsibilities. No name is ever required.
3. **Hot-seat handover** (`CrewHandover.tsx`): triggered when the next required action belongs to another role. It shows `crew.handover` with the role, the action needed and the current mission context. The satellite and design stay visible (A16). Focus moves to the "ready" button; `crew.ready` on confirm. Handover never resets a scene or loses a draft (the assembly store and session persist).
4. **Flow:** assembly (Power & Spacecraft and Science take turns per slot ownership; a role can hand over on demand) → orbit/launch setup (Orbit & Comms) → launch approval (Systems Lead) → ops (capture/transmit owners; storm votes by all four) → debrief (shared).
5. **Votes:** reuse the 6B voting; `storm.votes` / `storm.tie` / `crew.all_votes`. Systems Lead tie-break; a missing Systems Lead vote → ride-out (the existing rule, unchanged). Record the crew decision with the per-role votes in the mission log and the debrief.
6. **Layouts:** a laptop (1280×800) and a tablet (1024×768 landscape, 768×1024 portrait) layout, where the role strip doesn't cover the scene; 390×844 still works (compact role chip).
7. **Solo audit:** no handover screens, no role gating, no role chips except where Settings switches to Crew.
8. **Tests:**
   - Vitest: the ownership map covers every control ID (a generated list); all 81 vote combinations; handover never mutates the design or session.
   - Playwright `qa/rebuild/e2e-crew.mjs`: four "players" (scripted) complete assembly → orbit → launch approval → a storm vote with a tie → capture/transmit → debrief, in Cadet Crew and Engineer Crew, EN/AR, at 1440×900, 1280×800, 1024×768 and 390×844. A solo run asserts there are zero handover elements.
</task>

<constraints>
- MUST NOT add accounts, networking or devices; one shared device only.
- MUST NOT change the tie rule or any engine semantics.
- Names are local only; if they go in mission codes, the existing `roles` field handles them (unchanged).
</constraints>

<steps>
1. Branch setup and gates. Skills: `superpowers:brainstorming` (turn-taking flow; decide when a handover is forced vs on demand), `guidance:wcag` (focus order, announcements), `guidance:build`.
2. Ownership map (tests) → role cards → handover → flow wiring → votes/log → layouts → solo audit → E2E → screenshots (`qa/rebuild/phase7/`).
3. Code review, verification, HANDOFF, PR.
</steps>

<quality>
Level of finish (A18; read `docs/rebuild/QUALITY_BAR.md` and look at `docs/rebuild/benchmark/quality-benchmark.webp` as a standard, not a design to copy):
- The handover overlay keeps the live scene visible and lit behind it (A16), at the same finish as the scene. The role strip and role cards use the instrument style from `QUALITY_BAR.md` §3.5.
</quality>

<acceptance>
- [ ] Four players complete assembly, orbit setup, launch and storm response on one device.
- [ ] Every role has meaningful decisions; no single role controls the whole game.
- [ ] Handover never resets a scene or loses a draft; the design stays visible.
- [ ] Vote tally correct for all combinations, including ties and missing votes.
- [ ] Solo mode contains no dead crew UI; gates green.
- [ ] A18 gate: `qa/rebuild/phase7/benchmark-compare.jpg`; HUD clarity and Composition ≥ 4 at 1440×900, 1024×768 and 390×844.
</acceptance>

<stop_conditions>Stop and ask if a role ends up with no decision in a scenario (for example, Science on a fixed-camera challenge). Propose a meaningful responsibility rather than a token button.</stop_conditions>

<output>Final report per `_SHARED.md` §9. Next: `prompts/rebuild/P08-debrief-archive.md`.</output>
