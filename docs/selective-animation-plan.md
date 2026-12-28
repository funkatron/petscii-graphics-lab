# Selective animation plan

Status: approved and built on 22 December 2026. Since 0.57.0 areas can be moved and copied from any other area. The controls below moved in 0.54.0: see [one list](animation-tray-plan.md#one-list-0540). The controls are explained in the [user guide](../README.md#animate-part-of-the-picture), and the code in the [maintainer reference](maintainer-reference.md#animation-areas).

## Goal

Let a person animate part of a picture and leave the rest still. Movement and color each get their own area.

**Example.** On a title screen, the credits line scrolls, the logo cycles through colors, and everything else stays put.

## What the person does

1. Tap **Animation**, then the **Movement** or **Color** tab.
2. Choose an effect, as today.
3. Beside **Where**, tap **Part of it**. The tray closes and the whole picture shows.
4. Drag a box, or switch to **Brush** and paint cells. The marked part plays in place.
5. Tap **Done**. The tray comes back on the same tab.

If cells are already selected with **Select**, step 3 uses that selection as the area and stays in the tray.

## Words and controls

| Control | Where | What it does |
| --- | --- | --- |
| **Whole picture** / **Part of it** | Right end of the tray's tab row | Turns the area off and on for the open tab. Off keeps the area for later. |
| Small map | Beside it | Shows the marked cells. Decorative; the status line says the same in words. |
| **Change area** | Beside the map | Goes back to marking. Disabled on **Whole picture**. |
| **Box** / **Brush** | Marking bar | How a drag marks cells. |
| **Add** / **Remove** | Marking bar | Whether a drag marks or unmarks. |
| **Copy from Color** / **Copy from Movement** | Marking bar | Makes this area the same as the other one. |
| **Clear**, **Done** | Marking bar | Empties the area; leaves marking. |

- The tab row has free space, so no setting moves. On **Timing** and **Backdrop** the **Where** group stays in its slot, dimmed and disabled.
- The marking bar covers the whole top strip, because its keys need more room than `.strip-view` has on a portrait iPad. It has its own play key. The canvas does not change size.
- At 900 px wide or less, the **Where** group takes a second row under the tabs, on every tab.
- While marking, the drawing tools and dock are inert. **Undo** and **Redo** stay on.
- The tab's value line gains "part", for example **Scroll · part**.

## Rules

| Question | Rule |
| --- | --- |
| What happens at an area's edge? | The area is a window: a small picture of its own. Movement wraps inside it and never touches cells outside. |
| Two marked places that do not touch? | Each is its own window. Places that share a cell edge are one window; a corner is not enough. |
| Color across several places? | One wave over the whole picture, seen only through the marked cells. |
| Movement and color overlap? | Movement runs first. Color then applies to whatever sits in its marked cells. |
| Different effects in different areas? | Not in this version: one movement and one color effect, in any number of places. |
| Backdrop? | Always the whole screen: the machine has one background color. |
| Nothing marked, then **Done**? | Back to **Whole picture**, with a message. |
| The picture is resized? | Areas are cropped or extended with the picture, in the same Undo step. |
| Cells are moved or duplicated? | The area stays where it is. |
| New picture, or a text or trace import? | New picture clears the areas. Imports keep them, as they keep the animation settings. |

**On the canvas.** Outlines show while the Animation tray is open or while marking. Movement is a solid line, color is dashed, and both carry a word, so color is never the only cue. Outside cells dim while marking. Outlines never appear in the monitor, still downloads or animation downloads.

**Playing in place.** While marking, the area animates on the main canvas and holds still while a finger is down. The artwork itself is not changed. With reduced motion on, it stays still until ▶ is pressed.

**Keyboard.** Arrow keys move a cell cursor, Enter starts and ends a box or toggles a cell with the brush, and Escape cancels the drag and then leaves marking.

**Undo.** Each drag, **Clear**, **Copy from** and **Whole** / **Part** change is one step.

- Today, changing an animation setting is not an Undo step, but undoing a drawing step also puts back the animation settings from that moment (`snapshot()` and `restore()`). Areas follow the same path.
- So undoing a mark can also put back an effect chosen after it. That matches how undoing a pen stroke works now.
- `remember()` clears the selection, so the **Select** shortcut copies the selection before it calls `remember()`.

## Data

Two optional fields in the project's `animation` object. A project without them animates as it does today.

| Field | Type | Default | Meaning |
| --- | --- | --- | --- |
| `motionArea` | `{on: boolean, rows: string[]}` | absent | Cells that move |
| `colorArea` | `{on: boolean, rows: string[]}` | absent | Cells whose color animates |

- `rows` has one string per picture row and one character per column: `#` marked, `.` not.
- Validation rejects a wrong number of rows, a wrong length, any other character, or a missing `on`.
- The format stays v3. An older copy of the app ignores the fields and animates the whole picture; saving there drops them.

## How it works

`animation-frames.js` already makes every preview, GIF, video, ZIP and native frame through `animationCells(frame, source)`.

1. New file `animation-areas.js`:
   - `splitAreas(mask, W, H)` returns touching groups as `{x, y, w, h, members}`.
   - `encodeArea(mask, W, H)`, `decodeArea(area, W, H)` and `resizeArea(area, oldW, oldH, newW, newH)`.
2. `animationCells` gets the areas in `source`. With no active area, today's path runs unchanged, byte for byte.
3. With a movement area, each window is cut out, animated with its own `W` and `H`, and pasted back through its members.
4. Color runs over the finished cells and is kept only inside its mask.
5. `animationPlan` uses the largest sample count over the windows, so a small area needs fewer frames. Each window gets the loop phase from the shared frame count, not its own.

## Downloads

| Output | With an area |
| --- | --- |
| GIF, video, frame ZIP | Same as the preview. |
| PRG and D64 | Uses the sampled-frame player. Fewer changing cells usually means a smaller program. |
| Smooth C64 **Scroll** | Not available: it moves whole screen rows. The area steps one character at a time, and the Download dialog says so. |
| Kaleidoscope, Screen melt and other generated players | Not used with an area; the sampled-frame player takes over. |

`c64PlaybackExtras` and `proceduralVicEligible` must both return "no" when a movement or color area is on.

## Build order

Each step is its own commit and leaves the app working.

| Step | Files | Done when |
| --- | --- | --- |
| 1. Area maths | `animation-areas.js` (new), `tests/animation-areas.unit.mjs` (new) | Split, encode, decode and resize pass on empty, full, L-shaped, one-cell and corner-touching areas. |
| 2. Frames | `animation-frames.js`, `tests/animation-areas.unit.mjs` | Cells outside a movement area equal the drawing in every frame, for every effect. Without areas, output is identical to before. |
| 3. Project file | `project-validation.js`, `index.html` (`animationSettings`, load, `resize`) | Areas survive save, load, Undo and resize. Bad areas are rejected and the open project is kept. |
| 4. Native players | `c64-playback.js`, `c64-procedural-vic.js`, native export specs | A PRG with an area plays the same cells as the preview in the emulated player on C64, C128 and Plus/4. |
| 5. Tray | `index.html`, `editor/animation-area.js` (new), `styles/shell.css` | **Where** works on both tabs and no control moves between tabs. |
| 6. Marking | `editor/animation-area.js`, `editor/canvas-view.js`, `styles/workspace.css` | Box, Brush, Add, Remove, Copy, Clear, Undo, keyboard and Select shortcut work by touch and mouse. |
| 7. MCP server | `agents/petscii-preview/pgl-shared.mjs`, `update_project` | `smoke/editor_parity.py` passes with areas. |
| 8. Docs | README, maintainer reference, roadmap, in-app help | Control names match the screen. |

**Browser tests** go in `tests/animation-areas.spec.cjs`, on desktop Chromium and both iPad sizes, with the `ci: webkit` label for touch. They read exported frames, not only the screen.

Ship steps 1–4 together with 5–8 in one PR, or as two PRs (engine, then interface) if the first grows past a comfortable review.

## Risks

| Risk | First check |
| --- | --- |
| An effect breaks in a tiny window (one row or one cell) | Step 2 runs every effect at 1 × 1, 1 × 5 and 5 × 1. |
| Two windows of different widths do not loop cleanly | Compare the first frame with the frame after the last. |
| The tab row is too tight at 820 px wide | Drop the word **Where** and the map before anything else. |
| People miss that **Backdrop** ignores areas | On that tab the **Where** group is dimmed on **Whole picture**, and the help says so. |

## Later, not now

- A different effect for each area.
- Smooth C64 scrolling for full-width areas, by splitting the screen into bands.
- Areas made from an ink or a glyph ("everything yellow").
