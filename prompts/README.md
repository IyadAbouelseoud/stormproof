# Build plan

Seven prompts in three waves. The old plan had thirteen, one after another.

```
Wave 1        1 Stage ───────────► you look ──┐
              2 Engine and sky ───────────────┤
                                              ▼
Wave 2        3 Hangar │ 4 Launch │ 5 Orbit │ 6 Story     (all four at once)
                                              │
Wave 3        7 Finish ──► you play ──► live site
```

| # | Prompt | Makes | Waits for |
|---|---|---|---|
| 1 | [Stage](1-stage.md) | The frame everything hangs on, and one corner of the game at final quality | Nothing |
| 2 | [Engine and sky](2-engine-and-sky.md) | Photo orders, storm decisions, and NASA's Sun, Earth and stars | Nothing |
| 3 | [Hangar](3-hangar.md) | The new satellite, the hall, building by hand | 1 |
| 4 | [Launch](4-launch.md) | Pad, rockets, takeoff, separation | 1 |
| 5 | [Orbit](5-orbit.md) | Planning table, Earth, Sun, storms, the flight, the end | 1 and 2 |
| 6 | [Story](6-story.md) | Title, briefing, control room, debrief, black box, crew, voice, music | 1 |
| 7 | [Finish](7-finish.md) | Everything joined, played, tuned, shipped | 3, 4, 5, 6 |

Every lane builds its scenes for both missions, Angola and Jeddah, and for all four ways to play: Cadet or Engineer, solo or crew of four.

You are needed twice: to look at the corner Stage builds, because every lane copies its look, and to play the game before it goes live.

## Running a prompt
1. Open a new Claude Code session in this repository with Claude Opus 5.6, in its own worktree, starting from `v2`. (The first wave starts from the commit that holds this plan.)
2. Start at **medium** effort. Go up to high for 1, 3, 4 and 5 only if the first result looks thin.
3. Send one line: `Read prompts/3-hangar.md and do it.`
4. When it is done, tell that session to merge its branch into `v2`. Wave 1 merges before wave 2 starts. In wave 2 the order does not matter, because each lane has its own folders.

Branches: `v2-stage`, `v2-engine`, `v2-hangar`, `v2-launch`, `v2-orbit`, `v2-story`. `main` stays as it is, and so does the live site, until Finish.

**Four lanes on one computer** is heavy, since each runs a browser and Blender. If the machine struggles, run Launch with Orbit, then Hangar with Story. Only one session at a time can use the Blender window through the MCP: Stage, then Hangar. The others run Blender without a window.

## Your pictures and sounds
[`gemini/`](gemini/README.md) has a ready prompt for every reference picture, texture, decal, card, patch, voice line and piece of music that would help. None of them holds up a lane. What arrives gets used; what does not gets made another way. The hall and pad references help most, so do those before wave 2.
