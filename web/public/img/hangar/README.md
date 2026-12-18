# Hangar stage textures (rebuild Phase 2B)

Two backdrop textures for the 3D hangar on the Build screen. Both are **AI-generated illustration** (Gemini, owner-supplied, see `assets/incoming/gemini/manifest.json`), processed here with ffmpeg. They are scenery only: not a real place, not data, never presented as imagery.

| File | Source | Processing |
|---|---|---|
| `hangar-wall-soft.jpg` | `assets/incoming/gemini/bg-hangar-wall.jpeg` | scaled to 1280 px wide, Gaussian blur (sigma 5), darkened so the satellite reads first; JPEG |
| `workbench-mat.jpg` | `assets/incoming/gemini/tex-workbench-mat.jpeg` | scaled to 512×512 tile; JPEG |

Rules (AGENTS.md §1): no visible AI tag (owner decision 2026-12-18); no people, no NASA logos (checked: neither image has any); offline, loaded same-origin by `HangarWorld.tsx`.
