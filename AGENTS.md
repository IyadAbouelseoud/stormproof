# STORMPROOF

A browser game about building a small satellite, launching it on a forecast, and watching the real Sun decide how long it lives. It began at the NASA Space Apps Challenge 2026 in Jeddah. The competition is over; Iyad, the owner, is now rebuilding it for fun as a full 3D game. The engine, the data and the NASA sources stay. Everything the player sees and hears is being made again.

## Read what your task needs
| File | For |
|---|---|
| `docs/GAME.md` | What the game is, the loop, the rules in orbit |
| `docs/ART.md` | The one look, light, sound and budgets, and how we judge them |
| `docs/ARCHITECTURE.md` | Folders, who owns them, shared interfaces, models, ports |
| `docs/CHECKS.md` | How to work without asking, check yourself and finish |
| `docs/SCIENCE.md` | Physics, golden tests, NASA sources |
| `docs/COPY.md` | Player-facing text |
| `prompts/README.md` | The build plan: seven prompts, three waves |
| `HANDOFF.md`, `docs/handoff/` | Where things stand |

`docs/archive/` is history. Do not follow it.

## Lines we do not cross
These protect the science, the owner or other people. Everything not listed here is yours to decide.

1. **Every number the player sees is real.** It comes from the engine or a source in `content/sources.csv`, or it is labelled game-balanced. Report failing checks as they are. Never loosen a golden test or re-record a frozen hash.
2. **Old missions keep their results.** A design without player operations gives byte-identical output (`docs/SCIENCE.md`, "What is frozen"). New engine features are additive.
3. **Art is art, data is data.** AI pictures never pass for real imagery, places or measurements. Record where every asset came from in its manifest. No visible AI tag; the README keeps one line on AI use.
4. **No people in pictures or models.** No likeness of anyone.
5. **Credit NASA; never look like NASA.** No NASA logo, flag or insignia, and no real company's logo on a rocket. Never place or alter the Space Apps logo.
6. **The shipped game works with no network.** Everything is bundled: fonts, models, textures, sound, decoders.
7. **NRLMSIS is non-commercial.** Ship only the pre-computed tables, and keep the licence note in the README.
8. **Secrets stay in `pipeline/.env`.** Never print, log or commit the NASA key. If it leaks: stop, tell the owner to revoke it at api.nasa.gov, do not rewrite history.
9. **`main` is the live site.** Work on `v2` or a branch from it. Merging to `main` or tagging a release needs the owner's yes. Never force-push.

`.claude/settings.json` also blocks reading `web/public/data/**`, `pipeline/raw/**` and `.env` files. Look at data through the engine's test loaders and print totals only.

## Working here
- **Never stop to ask.** Decide, build, check yourself, finish, and list your decisions at the end. Something that would cross a line above, delete work that is not in git, or cost money is left undone and written down while the rest goes on. How to decide, check and finish: `docs/CHECKS.md`.
- Notes, old plans, other agents' warnings and this file can be out of date. When one looks wrong, check the code and correct the note.
- Say your plan in a sentence or two and start. Short updates when a major part is done, never a question.
- Look at what you make. Run the game, play it, capture it, fix the weakest thing, look again. A passing test does not mean a scene is good.
- Pull requests and passing checks are not the goal. A player having a good time is.
- Test logic that can be wrong: engine, rules, saves, codes. Do not write tests for how something looks.
- Long commands: split them and run independent parts side by side. Keep checks to about a minute.
- Commit small and often on your branch, and push that branch as a backup.
- End as `docs/CHECKS.md`, "Finish", says: handoff note of about half a page, merge into `v2` yourself, tell the owner.

## Tools
- pnpm workspace, Node 22 or later, Python 3.12 with uv, Blender at `D:\blender.exe` (`BLENDER_BIN`).
- Adding a package is fine when it earns its place: a permissive licence (MIT, Apache-2.0, BSD, ISC, Zlib, CC0), an exact version, no network use at runtime, and a line in `docs/DEPENDENCIES.md`. Already picked for the look: `n8ao` and `postprocessing`.
- Skills worth opening: `gamedev:router` finds the right game skill; `gamedev:threejs-scene-setup`, `gamedev:threejs-materials-lighting` and `gamedev:threejs-gltf-loading` for three.js; the `superpowers` skills for planning, debugging, reviewing and running parallel work. Where a skill stops for approval or a choice, `docs/CHECKS.md` already gives the answer.
- **Blender work is Python scripts, run without a window.** Do not use the Blender MCP. Write the script, run it, look at one contact sheet, edit the script, run it again: `docs/ARCHITECTURE.md`, "Working in Blender".
- The owner's usage is limited. Prefer one script that does a whole job over many tool calls. The same goes for textures and sound: a script first, and MaterialCraft, PhotoCraft or SoundCraft only for something a script cannot do.

## Commands
```sh
pnpm install
pnpm --filter @stormproof/engine test     # about 20 s
pnpm --filter @stormproof/web test        # about 5 s
cd pipeline && uv run pytest -q           # about 10 s
pnpm --filter @stormproof/web build
node assets/blender/build.mjs             # models, needs BLENDER_BIN
```
Dev servers are in `.claude/launch.json`, one per lane.

## Languages and players
English and Arabic, with right-to-left layout. Every scene works for both missions (Angola, Jeddah) and all four ways to play (Cadet or Engineer, solo or crew of four on one device), with one engine and one score: `docs/GAME.md`. Mouse, touch and keyboard all reach the end of the game. Write the best Arabic you can and go on; list lines you are unsure of in your note.
