# Phase 2B hangar: WCAG 2.2 AA check (GUIdance `wcag`)

**Target:** the 3D hangar on the Build screen. Code: `web/src/game/scenes/HangarScene.tsx`, `web/src/game/assembly/HangarHud.tsx`, `HangarWorld.tsx` (socket buttons), `hangar.css`. Page: the prod build served locally at `/stormproof/`, checked at 1440×900 and 390×844 (EN and AR) and at 320 wide. **Level:** AA. WCAG 2.2, checked from code and the rendered page on 2026-12-18.

This is a review, not a conformance claim.

**Tools used:**
- axe-core: wcag2a, 2aa, 21a, 21aa and 22aa, scoped to the hangar. It ran in two states: the start view, and holding a part with help open.
- Playwright Tab walk: focus ring, whether focus is obscured, hidden focusables.
- Target sizes.
- The 1.4.12 text-spacing style.
- Reflow at 320 px.
- Contrast computed from computed colours.

Scripts are in the session scratchpad. The E2E covers the tap, drag and keyboard install paths.

## Findings: all fixed in this pass and re-checked

After the fixes, axe reports 0 violations at 1440 EN/AR and at 390 EN/AR, with one exception. One axe "target-size" note remains on a phone socket pin, which overlaps its neighbour by 0.5 px. It passes 2.5.8 under the "equivalent control" exemption: the slot rail selects the mount, and the inspector's Install button installs it.

1. [Hard] The sticky goal strip covered the hangar's top controls when they took keyboard focus.
   - **Where:** `.tracker-sticky` over `.hangar-frame` (1U/3U/6U), Controls help, the Camera slot and the inspector's Close button, at 1440 (seen on the page).
   - **Why:** focus was entirely hidden. Rule 12.1, WCAG-2.4.11 S.
   - **Fix (done):** `hangar.css`, `.screen--build:has(.hangar) .tracker-sticky { position: static }` at every width. The hangar's own Build check stays on screen.
2. [Hard] The 3D view was exposed as `role="img"` while it contained focusable socket buttons.
   - **Where:** `GameCanvas.tsx` Canvas role (read from code; axe `nested-interactive`).
   - **Why:** screen readers flatten an image and hide its buttons. Rule 12.5, WCAG-4.1.2 S.
   - **Fix (done):** `GameCanvas` takes a `role` prop, and `HangarScene` passes `role="group"`. The spike keeps `img`.
3. [Hard] Rack cells' accessible name did not contain their visible text.
   - **Where:** `HangarHud.tsx` RackCell `aria-label` "Name: Installed" vs the visible "Name" + "Installed" (axe `label-content-name-mismatch`).
   - **Why:** speech users say what they see. WCAG-2.5.3 S.
   - **Fix (done):** no `aria-label`. The visible name, a hidden ": " and the visible badge now make up the name. The hint goes in hidden text.
4. [Hard] The single-letter shortcut F (flip) fired with focus on the page body.
   - **Where:** `HangarScene.tsx` window keydown (read from code).
   - **Why:** a character-key shortcut must be active only while its component has focus, or be remappable. WCAG-2.1.4 S.
   - **Fix (done):** F acts only when focus is inside the hangar. Ctrl+Z/Y keep working from the body, because they use a modifier.
5. [Hard] Idle socket pins measured 22×22 CSS px at 1440.
   - **Where:** `.hangar-socket--idle .hangar-socket-pin` (read from code).
   - **Why:** this is below the 24 px minimum. Rule 2.1, WCAG-2.5.8 S. It is also covered by the equivalent-control exemption.
   - **Fix (done):** 24 px on desktop and phone.

## Criteria (55)

| # | Criterion | Lvl | Result | Notes / findings |
|---|---|---|---|---|
| 1.1.1 | Non-text content | A | No issue found | The canvas group is named ("Satellite hangar: a 6U frame satellite on the workbench…"). The mirror list is the text equivalent. Every icon button has a name. Thumbnails are `aria-hidden` beside text. |
| 1.2.1–1.2.5 | Time-based media (5) | A/AA | Not present | No audio or video. |
| 1.3.1 | Info and relationships | A | No issue found | Panels are `section`/`aside` with `aria-labelledby` headings. Groups use `role=group` with names. Lists are `ul`. |
| 1.3.2 | Meaningful sequence | A | No issue found | DOM order is top bar, rail, rack, inspector, toolbar. The grid does not reorder it on desktop. The phone order matches the DOM. |
| 1.3.3 | Sensory characteristics | A | No issue found | Help copy names actions ("drag a part onto a mount", "tap a part, then a mount"), not positions or colours. |
| 1.3.4 | Orientation | AA | No issue found | No orientation lock. |
| 1.3.5 | Identify input purpose | AA | Not present | No personal-data fields. |
| 1.4.1 | Use of colour | A | No issue found | Socket states have glyphs (+, lock, !, slot icon) and names. Toasts carry words. The Build check says "N issues". |
| 1.4.2 | Audio control | A | No issue found | Sound cues are short and follow the app's sound toggle. Nothing plays by itself. |
| 1.4.3 | Contrast (minimum) | AA | No issue found (sampled) | Ink #ece5d8 on panel #151a22: 16.7:1 at 96% panel alpha and at least 9.6:1 over white. The "installed" badge in orange: 7.1:1. The inspector note #a6a196: 8.1:1. |
| 1.4.4 | Resize text | AA | Check by hand | See below. |
| 1.4.5 | Images of text | AA | No issue found | All labels are text. Pins draw glyphs, not text images. |
| 1.4.10 | Reflow | AA | No issue found | At 320 the document is 320 wide. The rack strip and slot rail scroll inside their own containers, which is a toolbar-type 2D control. The 3D stage is a game view (exception). |
| 1.4.11 | Non-text contrast | AA | Check by hand | Panels and buttons pass. Pin rings over the moving 3D scene cannot be measured from code. |
| 1.4.12 | Text spacing | AA | No issue found | With the four values applied: 0 clipped elements at 1440/390 EN/AR. |
| 1.4.13 | Content on hover or focus | AA | No issue found | Socket labels show on hover or focus, Escape clears the selection, and the labels sit beside the pin, not over it. Help is a click toggle. |
| 2.1.1 | Keyboard | A | No issue found | Install, rotate, flip, remove, undo, frames, views and reset all work by keyboard (E2E). Orbiting has a preset-button alternative. |
| 2.1.2 | No keyboard trap | A | No issue found | The reset dialog keeps Tab inside and closes with Escape. The canvas wrapper is `tabindex=-1`, out of the Tab order. |
| 2.1.4 | Character key shortcuts | A | No issue found (after fix 4) | |
| 2.2.1 | Timing adjustable | A | No issue found | The 9 s toast is not the only place its information or action exists: the live region announces it, and the inspector has Remove. |
| 2.2.2 | Pause, stop, hide | A | No issue found | The valid-mount pulse runs only while you hold a part (your action) and stops under reduced motion. |
| 2.3.1 | Three flashes | A | No issue found | The 1.4 s pulse is under one flash per second. Thresholds were not measured. |
| 2.4.1 | Bypass blocks | A | No issue found | App-level landmarks, unchanged. The hangar is a `section` with a heading. |
| 2.4.2 | Page titled | A | No issue found | `<title>STORMPROOF</title>`, app-level and unchanged. |
| 2.4.3 | Focus order | A | No issue found | The Tab walk (46 stops at 1440) follows the visual order. No positive tabindex. |
| 2.4.4 | Link purpose | A | Not present | No links in the hangar. |
| 2.4.5 | Multiple ways | AA | No issue found | Stepper plus Back/Next navigation (shared app shell). |
| 2.4.6 | Headings and labels | AA | No issue found | |
| 2.4.7 | Focus visible | AA | No issue found | Every stop in the walk had a ring (0 without). |
| 2.4.11 | Focus not obscured | AA | No issue found (after fix 1) | On phones, neighbouring pins can overlap partly but never fully. |
| 2.5.1 | Pointer gestures | A | No issue found | Pinch zoom and orbit have single-pointer alternatives: view presets, and the close-up on selecting a part. |
| 2.5.2 | Pointer cancellation | A | No issue found | Install happens on release. Dropping back on the rack or pressing Escape cancels, and Undo reverses. |
| 2.5.3 | Label in name | A | No issue found (after fix 3) | |
| 2.5.4 | Motion actuation | A | Not present | |
| 2.5.7 | Dragging movements | AA | No issue found | Tap a part, then tap a mount. Keyboard Enter on a rack cell, then on a mount (E2E). |
| 2.5.8 | Target size | AA | No issue found (after fix 5) | 24 px pins (40 px on coarse pointers). Equivalent controls in the slot rail and the inspector. |
| 3.1.1 | Language of page | A | No issue found | `html lang` follows EN/AR. The hangar section carries `dir`. |
| 3.1.2 | Language of parts | AA | No issue found | |
| 3.2.1 | On focus | A | No issue found | Focusing a mount selects nothing until it is activated. |
| 3.2.2 | On input | A | No issue found | Frame buttons change content in place, which is not a change of context. |
| 3.2.3 | Consistent navigation | AA | No issue found | Shared app shell. |
| 3.2.4 | Consistent identification | AA | No issue found | |
| 3.2.6 | Consistent help | A | No issue found | |
| 3.3.1 | Error identification | A | No issue found | Refusals name the part and the reason in text ("This space is already occupied."). |
| 3.3.2 | Labels or instructions | A | Not present | No form fields. |
| 3.3.3 | Error suggestion | AA | No issue found | Refusals offer the fix (Remove part, the right mount). |
| 3.3.4 | Error prevention | AA | No issue found | Reset asks for confirmation, and every change can be undone. |
| 3.3.7 | Redundant entry | A | Not present | |
| 3.3.8 | Accessible authentication | AA | Not present | |
| 4.1.2 | Name, role, value | A | No issue found (after fix 2) | Toggles use `aria-pressed`, and openers use `aria-expanded`. |
| 4.1.3 | Status messages | AA | No issue found | A persistent `role=status` live region carries every hangar event. |

Counts:

| Result | Criteria | Notes |
|---|---|---|
| Fails | 5 | All fixed in this pass and re-checked. |
| No issue found | 40 | |
| Not present | 10 | |
| Check by hand | 2 | 1.4.4, 1.4.11 |

The five time-based media criteria share one row in the table, which is why the table has 51 rows for the 55 criteria (40 + 10 + 2 + 3 = 55).

## Check by hand

- **1.4.4:** in Chrome at 1440×900, open Build and zoom to 200% (Ctrl +). Check that the top bar, the rack, the inspector and the toolbar keep every label and button reachable, and that nothing is clipped.
- **1.4.11:** with a part held, rotate the view (orbit preset) so a mount pin sits over a bright panel or the gold foil. Check that the pin ring and glyph stay visible against the part behind them.
- **Screen reader:** with NVDA on Windows, walk the hangar. Check that a rack cell reads "Standard Camera: Installed", that the status line announces install and refusal, and that the accessible mirror lists the installed parts.

## Contrast samples (1440, Night)

| Pair | Ratio |
|---|---|
| Ink on the 96% panel #151a22 | 16.7:1 |
| Ink on the 88% frame panel | 16.6:1 |
| Ink on the warn slot background #3a1a10 | 12.6:1 |
| Orange badge #ff8a57 (90% opacity) on its tint | 7.1:1 |
| Inspector note #a6a196 on the panel | 8.1:1 |

Floor over white, at 88% panel alpha: at least 9.6:1.
