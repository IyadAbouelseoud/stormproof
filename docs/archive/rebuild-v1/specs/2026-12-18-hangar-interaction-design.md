# Hangar interaction model (Rebuild Phase 2B), design

Status: approved by the owner 2026-12-18. Spec source: `prompts/rebuild/P02B-hangar-assembly.md`, brief §4.5, §5.3, §6.2–6.3, §12.4, §12.11, A10/A11/A18.

## Intent
A first-time player can install a camera, rotate the craft and deploy a panel without reading instructions. A keyboard-only or tap-only player gets the same result. Science stays the engine's: the hangar only chooses catalogue IDs and the form factor.

## Goals, non-goals and anti-goals
- **Goals:**
  - Pick, ghost, snap or reject, remove, rotate, flip, explode, hide the shell, deploy test, and undo/redo/reset.
  - The rack shows live 3D thumbnails of the real GLB variants.
  - An accessible mirror of the build.
  - The draft survives a reload.
- **Non-goals:**
  - New physics.
  - Attitude or thermal effects from orientation.
  - Phase 3's game shell.
- **Anti-goals:**
  - A visual transform that changes an engine value.
  - A drag-only action.
  - A control that does nothing.
  - A geometric rule that makes a design the engine accepts unbuildable.

## Owner decisions (2026-12-18)
1. **Occupied socket → block.** Dropping onto an occupied socket shows `hangar.socket_blocked`. The message carries a one-click "Remove part" recovery button for the occupant. The occupant does not move.
2. **Start state = built.** The hangar opens with the current `MissionDesign` installed: all 7 slots, in a clear orientation. The player removes, swaps, rotates and tests. Removing a part leaves an empty socket ("not installed: launch blocked"). The design keeps the previous ID, because the engine needs one per slot.
3. **Deployment clash → reject and name the part.** An install or rotation whose wing or antenna sweep would hit another installed part is refused with `hangar.deploy_blocked` and names that part. This is a `game-balanced` rule. It is verified so that no catalogue design becomes unbuildable: some orientation always clears.

## Approaches considered
- **Rack thumbnails:**
  - (a) drei `<View>` scissor viewports;
  - (b) a camera-space rack drawn in a second render pass (depth cleared) under HTML glass cards;
  - (c) snapshots rendered to images.
  - Picked (b). It uses one canvas and stays live, and it composes with the EffectComposer bloom path. (c) fails "not images". (a) fights the composer and demand frameloop.
- **Undo:**
  - (a) action log with inverses;
  - (b) whole-document snapshots.
  - Picked (b). The documents are tiny, every undo is exact, and frame changes with returns-to-rack undo for free.
- **Design sync:**
  - (a) the assembly store owns the part IDs;
  - (b) `MissionDesign` owns the IDs and the assembly store owns presence and orientation.
  - Picked (b). This is risk register §11: one source of truth. After every completed action the assembly document is projected into the existing store actions (`setPart`, `setFormFactor`, or one batched `setBuild` for multi-slot undo/reset).

## Interaction model
- **Drag:**
  1. Pointer-down on a rack card or an installed part lifts a ghost; the orbit controls are disabled while it is held.
  2. Valid sockets show a ring plus a "+" glyph and a label. Occupied sockets show a lock glyph.
  3. The nearest socket within reach in screen space is the target.
  4. Release on a valid target: the part travels, seats and latches. Anywhere else: it returns to the rack (rack parts) or to its own socket (installed parts). A held part can never be lost.
- **Tap-tap:** tap a rack card (the ghost sits over the satellite), then tap a socket label.
- **Keyboard:**
  - Tab reaches the rack cards, then the socket buttons.
  - Enter picks a part or installs it into the focused socket.
  - Arrows rotate; `F` flips; `Delete` removes the selected installed part; Escape cancels.
  - Ctrl+Z undoes; Ctrl+Shift+Z or Ctrl+Y redoes.
- **Touch:** one finger on a part moves the part; one finger on the background orbits; pinch zooms; two fingers pan. The canvas has `touch-action: none` and the page scrolls normally outside it.
- **Feedback per action** (brief §5.3):
  - pointer-down lift or press state;
  - the 3D state change (travel, seat, lift, deploy);
  - the engine consequence (score and goal strip, fit strip);
  - recovery: the reason, plus a fix button where one exists.
  - An `aria-live` line mirrors each of these.
  - Sound cues stay off by default.
- **Frame change:** compatible installs stay. A part whose sweep clashes is auto-rotated to a clear step. A part with no clear step returns to the rack, with a toast naming it. The data shows no such case; it is asserted by test.
- **Inspector:** the selected part's catalogue values, the engine "if you equip it" preview, Install/Remove, Rotate/Flip ("visual placement; does not change the simulation" in Engineer). The fit strip shows `hangar.fit_title` with ready or issues, including the engine fit verdicts and the empty sockets. The goal strip is `ReqTracker`.
- **Launch:** blocked while any socket is empty. The Launch button states why.

## Left to the builder
Exact panel layout per breakpoint, easing curves, socket glyph art, sound cue timbres, and the key names for the extra copy (EN/AR symmetric).
