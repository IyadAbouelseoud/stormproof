# STORMPROOF trailer: the plan

Status: approved by Iyad and being built. How it is made and rebuilt: `trailer/README.md`. The locked cut runs ninety seconds; the exact times are the lists at the top of `trailer/edit.py`.

## The idea
**You watch her die first. Then you find out you built her.**

The trailer opens on the satellite burning up and calling home, cut off in the middle of a word. Black. "833 DAYS EARLIER". From there it is the game in the order a player meets it: build, promise, launch, Sun, storm, fall. Then the thing that makes it a game: change one thing and fly again. The last voice finishes the word that was cut off in the first seconds.

The story is a real flight from the engine (`content/demo/angola-demo.json`), so every number is true:

| | First flight (`angola-fail`) | Second flight (`angola-fix-refly`) |
|---|---|---|
| Orbit | 480 km | 497 km. That is the one change |
| The forecast promised | 1,219 days | 1,637 days |
| The real Sun gave | **833 days** | **1,202 days** |

The satellite launches on 15 April 2023, so day 391 falls on the great storm of 10 to 11 May 2024. Check date, Kp and the gap to the forecast in the engine before any of them goes on screen.

## Goals
1. Somebody scrolling stops within two seconds.
2. After one viewing they can say: "you build a satellite, and the real Sun decides how long it lives".
3. They feel the loss, and then want another go.
4. They know it is free and in the browser, now.

It fails if it looks like a tech demo, if the loop is not understood with the sound off, or if anything in it is not in the game.

## Length and grid
90 seconds as cut (this plan said 82), 120 beats a minute. A beat is half a second (30 frames), a bar is two seconds, and every cut lands on the grid.

## Shot by shot
The order is as filmed; the times are the first plan's. The exact ones are in `trailer/edit.py`.
| Time | What we see | What we hear | Why it is there |
|---|---|---|---|
| **0:00-0:06 The hook** | First frame is already fire. The camera rides on the satellite as a wing bends and tears off. No logo, no fade in | Roar through the hull. Orbit: "One wing is gone. Battery is holding. I can still hear y" | A question the viewer needs answered. Motion and danger from frame one |
| **0:06-0:08** | Black. NO SIGNAL. Then: 833 DAYS EARLIER | Nothing at all | Silence after noise pulls people in |
| **0:08-0:18 Build** | The lamp clicks on. A hand's-width camera flies through the empty frame as the parts latch round it: battery, computer, wheel, camera. Two short looks at the real screen with a part being fitted. Power on: wings swing open | Every latch is a beat of the music. Lead: "The hall is yours." | Core play, readable with no sound. "It is mine" |
| **0:18-0:24 Promise** | Round the glass Earth in one move. The orbit ring is dragged, the date slides. The promise appears: 1,219 DAYS | Lead: "The forecast promises one thousand, two hundred and nineteen days." | Sets up the stakes |
| **0:24-0:36 Launch** | Four stations, four cuts: GO. GO. GO. GO. The door rolls up. One beat of held breath. Ignition. Then: from the ground looking up, from above looking straight down the nose, riding the hull, bursting through cloud, the trail from kilometres away | "Go" four times on the beat. Music stops for one beat. Light, then the roar | First peak. The camera angles nobody has seen in the game |
| **0:36-0:44 The Sun** | Engine off. Weightless, slow. The fairing opens and raw sunlight hits the lens. She is let go. Wings open over the Earth | Near silence. Science: "Fairing away. There is the Sun." The four-note theme, whole, for the first time | The beautiful low before the high. We fall in love with her |
| **0:44-0:54 Storm** | The pale ghost pulls away above her. The Sun flares up on screen. Night side: green and red aurora pours under her. The choice, on the real screen: KEEP WORKING or SAFE MODE. Height falls. Cuts go from 1 s to half a second. The first shot again: fire, wing | Drums. Orbit: "Big storm coming thr... losing y..." | Meaning of the first shot changes: now she is ours |
| **0:54-0:56** | PROMISED 1,219 DAYS. THE SUN GAVE 833 | Silence | The whole game in one card |
| **0:56-1:06 The loop** | The card is pinned on the wall. One hand moves the ring: 480 to 497 km. Then the game again at speed, each shot turning into the next by shape: lamp, wheel, Earth, engine bell, Sun, aurora. The camera never stops turning. Shots go from 1 s to a third of a second | Lead: "Again, then. Change one thing." The music climbs to its top | The hook of the game. Fast cutting now makes sense, because everyone knows what each picture means |
| **1:06-1:12 The payoff** | Everything stops. Aurora, wide and calm. She sails through it, both wings on. "Day 834. Further than last time." | One held note. Lead: "Still talking to us. Look at that." | Earned relief |
| **1:12-1:19 Title** | The Sun comes up behind the Earth and through the letters: STORMPROOF. Build it on the forecast. Fly it under the real Sun. PLAY FREE NOW, IN YOUR BROWSER, and the address | The theme, full, on the hit | One clear thing to do |
| **1:19-1:22 The button** | Black. A small waveform wakes up | Radio click. Orbit: "I can still hear you." The lamp clicks off | Closes the cut-off word from second five. The last thing they remember |

Every spoken line has a subtitle in the game's own style, because many people watch without sound.

## What the big trailers do, and where we use it
This part is craft knowledge, not a cited study. We found no published breakdown of these trailers.

- **God of War:** a quiet, personal voice over huge pictures; silence before the hit. Ours: 0:06, 0:30 and 1:06.
- **Returnal:** death and return is the story, not a failure screen. Ours: 0:54 to 1:06.
- **Mass Effect:** a crew, a mission that may not come back, and a rising theme. Ours: the four "Go" calls and the four-note theme.

What the sources say. The first and last were read only as search summaries:
- Hook at once and never open on a logo; attention drops after about five seconds. Let the hook land in the first 10 to 15 seconds. ([PC Gamer](https://www.pcgamer.com/uk/the-art-of-making-effective-game-trailers), [Game World Observer](https://gameworldobserver.com/2022/09/22/common-game-trailer-mistkaes-indie-developers-steam))
- Show actions in the order the player meets them; keep fast mixed-up cutting for the end, when people know what they are looking at. ([Premortem](https://premortem.games/2022/07/15/how-to-make-a-game-trailer-start-with-a-chronological-structure/))
- 60 to 90 seconds, made to its own music, name and call to action clear at the end. ([Keywords Studios](https://www.keywordsstudios.com/en/about-us/news-events/news/5-top-indie-trailer-tips-from-my-14-years-of-trailer-making/))
- In a study of 42 public service adverts, short and simple shots kept everyone looking at the same place, and busy pictures lost them. So: one subject a shot, in the middle of the frame when cuts are fast. ([University of Bath](https://researchportal.bath.ac.uk/en/publications/the-dynamic-effects-of-visual-complexity-and-scene-cuts-on-viewer/))

## Approaches
| Way | Good | Bad |
|---|---|---|
| Record the screen while playing | Fast | Dropped frames, normal cameras, looks like a capture |
| Make it all in Blender | Total control | Not the game any more |
| **Film the real game one frame at a time, with new cameras (recommended)** | Real game, perfect frames, any angle, any speed | Takes hours of computer time |

**Tested on 26 December** in a throwaway script: the game's time can be moved exactly 1/60 s at a time, own cameras hold in the launch scene, and orbit draws at a true 3840 x 2160. Not tested yet: own cameras in the hall, control room and orbit; the burning scene frame by frame.

## How it is made
1. **Film from a fixed copy** of the game (own worktree, one commit), so work going on in the game cannot change a shot half-way.
2. **Camera moves** written as paths, one small file a shot. Rough cut first at low size, with the voices and music, and judged as a film before anything is drawn in full.
3. **Full frames** at 3840 x 2160, highest quality, several in-between pictures blended into each frame for true film blur.
4. **Blender** for two shots only, with the game's own models: the flight through the satellite's inside, if the game's camera cannot get that close, and the title with the Sun behind the letters. Scripts, no window.
5. **Voices:** the same five, made on this computer with `assets/audio/voices.py`. New: "One wing is gone...", "The hall is yours.", "The forecast promises...", "Again, then. Change one thing.", "Still talking to us. Look at that.", "I can still hear you." The rest is already recorded.
6. **Sound:** the game's own effects, layered and made bigger, under Gemini's music.
7. **Judging:** fresh `look-reviewer` agents see it without knowing the plan. Three questions: what is this game, when did you want to stop watching, what looks weakest. Fix, repeat.

## Picture and sound quality
| File | For | Settings |
|---|---|---|
| Master | Keeping, later edits | 3840 x 2160, 60 frames, ProRes 422 HQ, 10-bit, Rec. 709, 48 kHz 24-bit sound |
| Upload | YouTube and other sites | 3840 x 2160, 60 frames, H.264 High at about 100 Mbit/s, fine grain so skies do not band, AAC 384 kbit/s |
| Share | WhatsApp, Discord, X | 1920 x 1080, 60 frames, H.264, small file |

Loudness -14 LUFS, peaks under -1 dBTP. Also a thumbnail taken from a real frame, and English subtitles as a file.

## Lines we keep
- Every picture is the game, or the game's own models. No AI video, and no AI picture shown as footage.
- No NASA logo and nothing that looks like NASA made it. A small credit on the last card: "Sun data and imagery: NASA". Exact wording from the README.
- No company name on a rocket or in frame: the planning table's rocket labels stay out of the picture.
- The Jeddah flood was a real disaster. It is not used for excitement, so the trailer follows the Angola flight only.
- Nothing from the Sun is shown hitting the satellite. The storm is aurora, static, thicker air and a falling number.
- No strobing: never more than three bright flashes in a second.

## Not in this plan
A 30-second upright cut for Reels, Shorts and TikTok, and a version with Arabic subtitles. Both are cheap once the main film exists.
