# STORMPROOF rebuild: Gemini image prompt library

**Tool:** Gemini app, image generation (Nano Banana Pro; Nano Banana 2 also works). **When:** generate everything here before starting Phase 1; phases pick the files up as they need them. **Where to drop:** `assets/incoming/gemini/<file name>.png`, exactly the name in each heading. Commit them on any branch the next phase starts from, or hand them to the phase chat.

What Gemini is *not* used for, and why:
- **Earth textures** come from NASA (GIBS / Blue Marble; Phase 4). An AI Earth must never pass as real imagery.
- **The satellite, rocket and pad** are 3D models built by Blender scripts (Phases 2A and 5). An image cannot be a mesh players manipulate.
- **Text inside images.** All labels are HTML and translated; AI lettering is unreliable and does not translate.

Rules every prompt already contains: no people or figures, no text or lettering, no logos, flags, agency insignia or real company branding, and no watermark. There is **no SI-generated tag** (owner decision D0, 18 Dec 2026). The phase agent records each file's provenance as `ai-generated` in the asset manifest.

How to run each prompt:
1. Paste the prompt block.
2. Set the aspect ratio named in the heading, and choose the highest resolution offered (2K or 4K).
3. Generate 2–4 options, keep the best, and download it as PNG.
4. If Gemini adds any text, a figure or a logo, regenerate. Don't edit it out by hand.

House style (already inside every prompt): *mission-simulation game art with tactile industrial hardware. Deep night-space navy (#0D1016, #151A22), warm Sun orange (#FF5A1F) used only for the Sun, heat and alerts, restrained brass (#C9A15A), lapis blue accents (#93A6FF), warm off-white highlights (#ECE5D8). Clean, calm, cinematic, believable materials. No neon, no cyberpunk, no lens-flare clichés, no glowing borders.*

---

## Priority 1: needed by Phase 2A (hangar materials)

The phase agent makes these tile seamlessly (offset-and-blend), downsizes them to 1024 px, and bakes them into the Blender materials.

### `tex-solar-cells.png` · 1:1
```
Flat, orthographic, evenly lit texture of spacecraft solar cells, viewed straight on, filling the entire frame edge to edge. A regular grid of dark blue-black triple-junction solar cells with thin silver busbars and fine grid lines, narrow white gaps between cells, very subtle iridescent blue-violet sheen, no perspective, no shadows, no vignette, no reflections of light sources. The pattern must look uniform across the whole image so it can be tiled. Photographic material reference quality. No text, no logos, no people, no watermark. Square image.
```

### `tex-mli-gold.png` · 1:1
```
Flat, orthographic, evenly lit close-up texture of spacecraft multilayer insulation blanket: gold-coloured aluminised Kapton foil with soft crinkles and gentle wrinkles, occasional small stitch lines, warm gold with brass undertones (#C9A15A), filling the entire frame edge to edge. No perspective, no hard shadows, no vignette, no visible light source, uniform detail density across the frame so it can be tiled. Photographic material reference. No text, no logos, no people, no watermark. Square image.
```

### `tex-pcb-board.png` · 1:1
```
Flat, orthographic, evenly lit texture of a spacecraft flight-computer circuit board, viewed straight down, filling the entire frame: dark charcoal-green solder mask, fine copper traces, small surface-mount components, a few square chips with blank tops (no markings), gold contact pads, uniform density across the whole frame so it can be tiled. No perspective, no shadows, no vignette. No text, no part numbers, no logos, no people, no watermark. Square image.
```

### `tex-anodized-aluminium.png` · 1:1
```
Flat, orthographic, evenly lit texture of brushed, clear-anodised aluminium plate used for CubeSat structures: fine straight brushing lines running horizontally, soft cool grey with a faint warm tint, a few tiny machining marks, uniform across the entire frame so it can be tiled. No perspective, no shadows, no vignette, no reflections of objects. No text, no logos, no people, no watermark. Square image.
```

### `tex-workbench-mat.png` · 1:1
```
Flat, orthographic, evenly lit texture of an anti-static (ESD) workbench mat in a spacecraft clean room: matte charcoal blue-grey (#151A22) surface with a very faint fine square grid and subtle speckle, uniform across the entire frame so it can be tiled. No perspective, no shadows, no objects on it, no vignette. No text, no logos, no people, no watermark. Square image.
```

### `bg-hangar-wall.png` · 16:9
```
Mission-simulation game art with tactile industrial hardware. A dark, calm spacecraft integration clean room seen from a low workbench height, deliberately out of focus as a background plate: matte charcoal walls (#0D1016, #151A22), a few soft overhead work lights casting warm off-white pools (#ECE5D8), faint brass-coloured equipment rails, a lapis-blue status light far in the distance (#93A6FF), empty floor, no satellite and no objects in the centre so a 3D model can be placed there. Shallow depth of field, believable materials, quiet and clean. No neon, no cyberpunk, no lens flares. No people or figures, no text, no logos, no signage, no flags, no watermark. 16:9.
```

---

## Priority 2: needed by Phase 3 (title, mission select)

### `ui-title-backdrop.png` · 16:9
```
Mission-simulation game art. A wide, cinematic view of Earth's night side from low Earth orbit: the curved horizon across the lower third, a thin luminous blue atmosphere line, scattered warm city lights on dark continents, a faint dawn glow of warm orange (#FF5A1F, subtle) at the far edge of the horizon, a deep navy star field (#0D1016) with natural-looking sparse stars. One very small generic CubeSat silhouette with two unfolded solar wings crossing the upper right third, catching a thin rim of light. The upper-left area stays dark and simple so a game title can sit there. Calm, believable, painterly-realistic illustration. No neon, no lens flares, no glow borders. No people, no text, no logos, no flags, no agency insignia, no watermark. 16:9.
```

### `ui-title-backdrop-portrait.png` · 9:16
```
Mission-simulation game art. A tall view of Earth's night side from low Earth orbit: the curved horizon across the lower quarter, a thin luminous blue atmosphere line, scattered warm city lights on dark land, a faint warm dawn glow on one side, a deep navy star field (#0D1016) above with sparse natural stars. One very small generic CubeSat with two unfolded solar wings in the middle-right, catching a thin rim of light. The top third stays dark and simple for a game title. Calm, believable, painterly-realistic illustration. No people, no text, no logos, no flags, no agency insignia, no watermark. 9:16.
```

### `card-mission-angola.png` · 4:3
```
Mission-simulation game art, illustration (not a photograph). A high-altitude oblique view over a dry semi-arid landscape in south-western Africa during drought: a pale, mostly dry braided riverbed winding through ochre and dusty brown terrain, sparse dark-green shrubs along the channel, cracked earth patches, long late-afternoon shadows, a thin haze toward the horizon. A small generic CubeSat with unfolded solar wings is visible high in the upper corner against a deep navy sky band, to suggest observation from orbit. Warm, calm palette with restrained brass tones (#C9A15A) and deep navy (#0D1016). No people, no animals, no vehicles, no buildings with signage, no text, no logos, no flags, no watermark. 4:3.
```

### `card-mission-jeddah.png` · 4:3
```
Mission-simulation game art, illustration (not a photograph). An oblique high-altitude view of a generic modern coastal desert city on the Red Sea just after an extreme rain storm: wide streets and low-lying roads holding brown floodwater, wet reflective surfaces, the sea to one side, heavy grey storm clouds breaking apart with gaps of pale light. No recognisable landmarks. A small generic CubeSat with unfolded solar wings is visible high in a gap between clouds. Calm, serious tone; deep navy (#0D1016) and storm greys with restrained brass highlights (#C9A15A). No people, no cars with visible branding, no text, no signage, no logos, no flags, no watermark. 4:3.
```

### `card-challenge-2027-budget.png` · 4:3
```
Mission-simulation game art. A small, lean generic 3U CubeSat with two modest solar wings floating above Earth's daylit limb, a long thin glowing orbit trail curving behind it into the distance to suggest endurance over years. Simple, clean composition, mostly deep navy space (#0D1016) with a thin bright blue atmosphere line and restrained brass reflections (#C9A15A) on the satellite frame. Quiet, determined mood. No people, no text, no numbers, no coins or money symbols, no logos, no flags, no watermark. 4:3.
```

### `card-challenge-solar-max.png` · 4:3
```
Mission-simulation game art. The Sun near solar maximum shown as a stylised but believable disc filling the right half of the frame: many dark sunspot groups, bright active regions, a few looping prominences on the limb, warm orange and gold (#FF5A1F) on deep navy space (#0D1016). In the left foreground, much smaller, Earth's thin blue limb and a tiny generic CubeSat silhouette. Dramatic but calm, illustration quality, no lens flare, no beams. No people, no text, no logos, no watermark. 4:3.
```

### `card-challenge-feb-storm.png` · 4:3
```
Mission-simulation game art. Earth's night side from low orbit during a strong geomagnetic storm: wide green aurora curtains with faint red upper fringes along the high-latitude horizon, thin blue atmosphere line, deep navy space (#0D1016). Several tiny generic small satellites in a very low orbit cross the foreground as small silhouettes, one slightly lower than the others to hint that the thickened upper air is dragging them down. Serious, calm, illustrative. No fireballs, no beams hitting satellites, no explosions. No people, no text, no logos, no corporate branding, no watermark. 4:3.
```

---

## Priority 3: needed by Phase 5 (launch)

### `bg-launch-coast-dawn.png` · 21:9 (or 16:9 if 21:9 is not offered)
```
Mission-simulation game art, background plate for a 3D scene. A wide coastal launch-site horizon at dawn seen from ground level: calm sea on the left, low scrubby coastline, a flat open concrete area in the middle distance left completely empty (no rocket, no tower, so a 3D launch vehicle can be placed there), a gradient sky from deep navy (#0D1016) overhead through lapis (#93A6FF) to a warm thin orange band at the horizon (#FF5A1F, restrained), a few high thin clouds. Believable, calm, cinematic, slightly painterly. No people, no vehicles, no buildings with signage, no text, no logos, no flags, no watermark. Ultra-wide.
```

---

## Priority 4: needed by Phase 8 (debrief, patches)

Patches are generated on a plain background. The phase agent cuts out the circle and adds the transparency.

### `patch-angola.png` · 1:1
```
A circular embroidered space-mission patch, flat front view, centred on a plain solid dark background (#0D1016). Thick brass-gold embroidered border (#C9A15A). Inside: a stylised winding dry riverbed across ochre land, a small CubeSat with two solar wings above it, a thin orbit arc, a small orange Sun disc (#FF5A1F). Visible thread texture, clean shapes, limited palette (navy, brass, ochre, orange, off-white). Absolutely no text, letters or numbers anywhere, no flags, no agency insignia, no logos, no watermark. Square.
```

### `patch-jeddah.png` · 1:1
```
A circular embroidered space-mission patch, flat front view, centred on a plain solid dark background (#0D1016). Thick brass-gold embroidered border (#C9A15A). Inside: stylised rain clouds over a simple coastline and calm sea with wave lines, a small CubeSat with two solar wings above the clouds, a thin orbit arc. Visible thread texture, clean shapes, limited palette (navy, storm grey, lapis blue #93A6FF, brass, off-white). Absolutely no text, letters or numbers anywhere, no landmarks, no flags, no agency insignia, no logos, no watermark. Square.
```

### `patch-2027.png` · 1:1
```
A circular embroidered space-mission patch, flat front view, centred on a plain solid dark background (#0D1016). Thick brass-gold embroidered border (#C9A15A). Inside: a small CubeSat on a long spiral orbit trail that loops several times around a small Earth, suggesting endurance. Visible thread texture, limited palette (navy, lapis blue #93A6FF, brass, off-white). Absolutely no text, letters or numbers anywhere, no money symbols, no flags, no agency insignia, no logos, no watermark. Square.
```

### `patch-solar-max.png` · 1:1
```
A circular embroidered space-mission patch, flat front view, centred on a plain solid dark background (#0D1016). Thick brass-gold embroidered border (#C9A15A). Inside: a large stylised Sun with dark sunspots and two looping prominences (#FF5A1F, gold), a small CubeSat silhouette in front of it, a thin orbit arc. Visible thread texture, limited palette. Absolutely no text, letters or numbers anywhere, no flags, no agency insignia, no logos, no watermark. Square.
```

### `patch-storm.png` · 1:1
```
A circular embroidered space-mission patch, flat front view, centred on a plain solid dark background (#0D1016). Thick brass-gold embroidered border (#C9A15A). Inside: Earth's dark limb with green and faint red aurora curtains, curved magnetic field lines, a small CubeSat riding a low orbit arc. Visible thread texture, limited palette (navy, aurora green, lapis blue #93A6FF, brass, off-white). No fire, no explosions. Absolutely no text, letters or numbers anywhere, no flags, no agency insignia, no logos, no watermark. Square.
```

### `debrief-reentered.png` · 16:9
```
Mission-simulation game art. A small satellite burning up on re-entry seen from orbit above Earth's night side: a thin bright orange-white streak (#FF5A1F fading to off-white) with a short glowing trail and a few small fragments, high over dark clouds and the thin blue atmosphere line, deep navy space (#0D1016). Solemn and calm, not explosive. Illustration quality, no lens flare. No people, no text, no logos, no watermark. 16:9.
```

### `debrief-still-flying.png` · 16:9
```
Mission-simulation game art. A small generic CubeSat with fully unfolded solar wings in sunlight above Earth's daylit limb at orbital sunrise: the thin bright blue atmosphere line, a warm rim light on the satellite's brass-coloured frame (#C9A15A), deep navy space (#0D1016), sparse stars. Quiet, hopeful, calm. Illustration quality, no lens flare. No people, no text, no logos, no flags, no watermark. 16:9.
```

---

## Optional (nice to have)

### `role-systems.png`, `role-science.png`, `role-power.png`, `role-orbit.png` · 1:1
Use one prompt per role. Swap in the `[ROLE SYMBOL]`:
- systems: *a compass rose over a small mission-control console*
- science: *a camera lens aperture with a small target reticle*
- power: *a solar panel wing with a battery cell*
- orbit: *an orbit ellipse around a small Earth with a radio dish emitting arcs*
```
A circular embroidered crew-role badge, flat front view, centred on a plain solid dark background (#0D1016), thick brass-gold border (#C9A15A). Inside: [ROLE SYMBOL], drawn as clean simple embroidered shapes in navy, lapis blue (#93A6FF), brass and off-white. Visible thread texture. Absolutely no text, letters or numbers, no people or faces, no flags, no agency insignia, no logos, no watermark. Square.
```

### `app-icon.png` · 1:1
```
A bold, simple app icon: a stylised 3U CubeSat with two solar wings in front of a large warm orange Sun disc (#FF5A1F), on a deep navy square background (#0D1016), with a thin brass orbit arc (#C9A15A). Flat shapes with subtle depth, readable at 48 pixels. No text, no letters, no logos, no watermark. Square.
```

---

## Round 2: A18 quality pass (requested 18 Dec 2026, optional, nothing blocks on it)

Written after the Phase 2A art pass against the owner's quality benchmark (`docs/rebuild/QUALITY_BAR.md`). Each file replaces or adds one material. Until a file arrives, the scripts use the round-1 texture plus an in-script grade (for example, `family.py` grades the round-1 solar cells toward space-grade blue). Same rules and drop folder as above. All are 1:1, seamless, evenly lit and straight-on. The agent tiles them and downsizes them to 512–1024 px.

### `tex-solar-cells-space.png` · 1:1
```
Flat, orthographic, evenly lit material texture of spacecraft-grade triple-junction solar cells, viewed perfectly straight on, filling the frame edge to edge. Cells are deep blue with a faint violet anti-reflective sheen, packed tightly in a regular grid of exactly 4 columns by 4 rows, each cell a rectangle with two small clipped corners. The narrow gaps between cells show a dark charcoal substrate, not white. Thin silver interconnect tabs bridge the gaps between neighbouring cells, and each cell has very fine silver grid fingers and two thin busbars. Uniform across the whole image so it tiles seamlessly. No perspective, no shadows, no vignette, no reflections of light sources, no frame. Photographic material reference quality. No text, no logos, no people, no watermark. Square image.
```

### `tex-mli-blanket.png` · 1:1
```
Flat, orthographic, evenly lit material texture of spacecraft multi-layer insulation blanket, viewed straight on, filling the frame edge to edge. Bright gold-coloured aluminised polyimide film with soft, shallow crinkles (not deep crumples), a few faint straight stitch lines and one strip of matching gold tape running edge to edge, warm metallic sheen with even brightness across the image, no dark creases or brown shadows. Uniform so it tiles seamlessly. No perspective, no vignette, no light-source reflections. Photographic material reference quality. No text, no logos, no people, no watermark. Square image.
```

### `tex-anodized-black.png` · 1:1
```
Flat, orthographic, evenly lit material texture of black hard-anodised machined aluminium, viewed straight on, filling the frame edge to edge. Deep charcoal-black satin surface with very fine, regular circular milling marks and a subtle micro-grain, slightly lighter at the tool-path overlaps, no scratches, dents or stains. Uniform so it tiles seamlessly. No perspective, no vignette, no light-source reflections. Photographic material reference quality. No text, no logos, no people, no watermark. Square image.
```

### `tex-machined-aluminium.png` · 1:1
```
Flat, orthographic, evenly lit material texture of bead-blasted then lightly brushed aerospace aluminium, viewed straight on, filling the frame edge to edge. Cool silver-grey with a fine uniform satin grain running horizontally, very subtle variation in brightness, no scratches, no fingerprints, no stains. Uniform so it tiles seamlessly. No perspective, no vignette, no light-source reflections. Photographic material reference quality. No text, no logos, no people, no watermark. Square image.
```

### `tex-rocket-skin.png` · 1:1 (Phase 5)
```
Flat, orthographic, evenly lit material texture of a launch vehicle's painted composite skin, viewed straight on, filling the frame edge to edge. Off-white satin paint over carbon composite, with faint horizontal panel seams every quarter of the image, a few rows of small flush rivet heads along the seams, very light grey soot weathering toward the bottom edge. Uniform left to right so it tiles horizontally. No perspective, no vignette, no logos, no flags, no lettering, no numbers, no people, no watermark. Photographic material reference quality. Square image.
```

### `tex-launchpad-concrete.png` · 1:1 (Phase 5)
```
Flat, orthographic, evenly lit material texture of a rocket launch pad's concrete deck, viewed straight down, filling the frame edge to edge. Pale grey poured concrete with expansion joints in a regular grid, faint heat discolouration and soot streaks, small drainage grates, no painted markings, no lettering. Uniform so it tiles seamlessly. No perspective, no vignette, no people, no vehicles, no logos, no watermark. Photographic material reference quality. Square image.
```

## Hand-off checklist (for the phase agents)
- [ ] Only the files that exist are used; a missing file never blocks a phase (fall back to procedural materials or 3D scenes).
- [ ] Each used file is processed (cropped, resized, WebP/JPEG for UI, 1024 px tiles for textures) into `web/public/img/game/` or baked into the GLB. The raw PNGs stay in `assets/incoming/gemini/`. Check the repo size first; if a raw is over 2 MB, keep it outside the repo and record its checksum.
- [ ] A provenance entry is added: `provenance: "ai-generated"`, `tool: "Gemini (owner-generated)"`, `date`, `file`.
- [ ] Each image is inspected for hidden text, figures, logos or watermarks before use. Reject the image if any are present.
