# Build plan

Seven prompts in three waves. The old plan had thirteen, one after another.

```
You start wave 1        1 Stage │ 2 Engine and sky                    ► you get told
You start wave 2        3 Hangar │ 4 Launch │ 5 Orbit │ 6 Story       ► you get told
You start wave 3        7 Finish                                      ► you get told
```

| # | Prompt | Makes | Waits for |
|---|---|---|---|
| 1 | [Stage](1-stage.md) | The frame everything hangs on, and one corner of the game at final quality | Nothing |
| 2 | [Engine and sky](2-engine-and-sky.md) | Photo orders, storm decisions, and NASA's Sun, Earth and stars | Nothing |
| 3 | [Hangar](3-hangar.md) | The new satellite, the hall, building by hand | 1 |
| 4 | [Launch](4-launch.md) | Pad, rockets, takeoff, separation | 1 |
| 5 | [Orbit](5-orbit.md) | Planning table, Earth, Sun, storms, the flight, the end | 1 and 2 |
| 6 | [Story](6-story.md) | Title, briefing, control room, debrief, black box, crew, voice, music | 1 |
| 7 | [Finish](7-finish.md) | The whole game taken far past wave 2: picture, life, sound, more to play; then checked and ready to ship | 3, 4, 5, 6 |

Every lane builds its scenes for both missions, Angola and Jeddah, and for all four ways to play: Cadet or Engineer, solo or crew of four.

**Nobody stops to ask you anything.** Each session decides, builds, checks itself against the rules, the game skills and the references, puts its work on `v2` and tells you. How they do that is in [`docs/CHECKS.md`](../docs/CHECKS.md). You start a wave, and you hear back when it is finished.

## Running a wave
1. Open one new Claude Code session for each prompt in the wave: this repository, Claude Opus 5.6, its own worktree, starting from `v2`. Set the permission mode to **auto**, or the app itself will stop to ask you about commands.
2. Medium effort is the place to start. If wave 1 looks thin to you, use high for wave 2.
3. Send one line: `Read prompts/1-stage.md and do it.`
4. Leave it. The last session in a wave to finish joins everything, plays it, and tells you the wave is done. Then start the next one.

If a session stops because of a usage limit or a crash, send it `carry on`. If you feel like saying something while they work, say it; they fold it in and keep going.

After wave 3, saying "release" puts the game on the live site. That is the only thing kept for you.

Branches: `v2-stage`, `v2-engine`, `v2-hangar`, `v2-launch`, `v2-orbit`, `v2-story`. Each session cuts its branch from the newest `origin/v2` and merges it back itself. The live site stays as it is until you say "release".

**Four lanes on one computer** is heavy, since each runs a browser and Blender. If the machine struggles, run Launch with Orbit, then Hangar with Story. Blender runs from Python scripts without a window, so lanes never wait for each other and use fewer tool calls.

## Your pictures and sounds
[`gemini/`](gemini/README.md) has four pictures and eight voice recordings for you to make. None of them holds up a lane. The hall and satellite pictures help most before wave 1, the pad, control room and voices before wave 2. The sessions make everything else.
