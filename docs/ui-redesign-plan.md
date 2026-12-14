# Interface redesign plan: canvas first

**Status:** in progress (phases 1–5 shipped) · **Written:** 11 December 2026 · **Against build:** 0.37.12 (`a597dcc`)

This plan turns the approved canvas-first mockups into small, separate pull requests. Each phase works alone and can ship alone. Do the phases in order.

The mockups are the design canvas “PETSCII Graphics Lab redesign” (six boards). This document describes the same design in words, so it can be followed without the canvas.

## The design in one page

```
┌──────────────────────────────────────────────────────────────┐
│ Commands │ name · machine · saved │ message │ Grid Mirror Fit Motion │  top strip, 48 px
├──────┬───────────────────────────────────────────────────────┤
│ Draw │                                                       │
│ Erase│                                                       │
│ Pick │                    the picture                        │  stage
│ Fill │                                                       │
│ Line │                                                       │
│ Rect │                                                       │
│Select│          ┌── tray rises here (glyphs or motion) ──┐   │
│ Type │          │                                        │   │
│ Undo │          └────────────────────────────────────────┘   │
│ Redo │                                                       │
├──────┴───────────────────────────────────────────────────────┤
│ [Glyph key][Ink key] │ recent glyphs · All glyphs │ 16 inks │ Background │  dock, 124 px
└──────────────────────────────────────────────────────────────┘
  rail, 76 px
```

| Part | Holds | Rule |
| --- | --- | --- |
| Top strip | Commands, project name, message slot, Grid, Mirror, zoom, Motion | Fixed slots. The message slot has a fixed width. |
| Rail | Eight tools, then Undo and Redo | Every button is a picture and a word. No tool has a menu. |
| Dock | Two brush keys, recent glyphs, All glyphs, 16 inks, Background | Always visible. Never scrolls in landscape. |
| Tray | All glyphs, or Motion | Rises over the bottom of the stage. Pinning refits the picture above it. |
| Commands sheet | Every occasional command, in words | One sheet. No nested menus. |

**Terms.** A *mode* is a state where the same action gives a different result. A *quasimode* is a mode held by a physical action, such as holding a finger down; letting go ends it. *Brush keys* are the two dock buttons, **Glyph** and **Ink**, that say which parts of a cell the brush changes.

## Decisions (owner, 11 December 2026)

Each row changes a rule in [AGENTS.md](../AGENTS.md) or an earlier owner decision.

| # | Question | Decision | Affects |
| --- | --- | --- | --- |
| D1 | Visible tool names | Paint → **Draw**, Eraser → **Erase**, Rectangle → **Rect**. Element IDs stay (`#paint`, `#erase`, `#tool-rectangle`). | Phase 2, README, tests that match visible text |
| D2 | **Pick background from canvas** | Removed. Background is set from the dock’s Background button. | Phase 1 |
| D3 | Pick with both keys on | Copies glyph and ink together. | Phase 1 |
| D4 | Erase and the brush keys | Erase ignores the keys and always empties the cell. | Phase 1 |
| D5 | Themes | Keep the three machine themes. Add dark neutral as a fourth `data-ui-theme`, chosen in Commands. | Phase 3, [styles/README.md](../styles/README.md) |
| D6 | Read-only animation preview | Replace it with the Motion monitor if the Phase 6 iPad test passes. Otherwise keep today’s preview inside the new tray. | Phase 6, AGENTS.md “Animation” decision |
| D7 | **Tap endpoints** | Stays opt-in. The switch moves to the Commands sheet. | Phase 5 |
| D8 | Left-handed layout | Yes, as a Commands setting (rail on the right). | Phase 3 |
| D9 | Filled rectangle | New. An **Outline / Filled** switch in a fixed dock slot, active only while Rect is selected and dimmed otherwise. | Phase 2 (switch in the current strip), Phase 3 (moves to the dock) |

## Phase overview

| Phase | Ships | Risk | Suggested version |
| --- | --- | --- | --- |
| 1 | Brush keys replace the three hidden option menus | Low | 0.38.0 |
| 2 | New icons with words; tool renames | Low | 0.38.1 |
| 3 | New shell: top strip, rail, dock. Sidebar and header removed | High | 0.39.0 |
| 4 | Glyph tray with family tabs | Medium | 0.39.1 |
| 5 | Commands sheet | Medium | 0.39.2 |
| 6 | Motion tray and monitor | High | 0.40.0 |
| 7 | Touch gestures | Medium | 0.40.1 |
| 8 | Cleanup and guidance | Low | 0.40.2 |

Phases 1 and 2 improve the current layout and do not depend on the rest. They answer the icon and hidden-mode complaints first.

Every phase also needs: an `app-version.js` bump, README control names updated, and an agent-log entry, as earlier pull requests did.

**CI rules (since #247).** Every run uses three Chromium projects: `chromium`, `chromium-ipad` and `chromium-ipad-portrait`. WebKit runs only a focused set, on request.

1. Add the `ci: webkit` label to every phase; each one changes layout, touch or canvas behavior.
2. Classify each new spec file: add it to `WEBKIT_SPECS` in `scripts/ci-select-tests.cjs` if it depends on layout, canvas, touch, files or media export; otherwise add it to `ENGINE_NEUTRAL_SPECS` in `tests/ci-selection.unit.mjs`. `node --test tests/ci-selection.unit.mjs` fails until this is done.
3. Remove a deleted spec from whichever list holds it.
4. For portrait-only test branches use `project.name.endsWith('ipad-portrait')`, which matches both engines.

---

## Phase 1: brush keys

**Goal.** Replace `paintMode`, `fillMode` and `pickerMode` with one visible pair of keys.

### Current code

| Item | Where | Today |
| --- | --- | --- |
| `paintMode`, `fillMode`, `pickerMode` | `index.html`, declared together (`fillMode='both',pickerMode='ink',paintMode='both'`) | Three independent values |
| `PAINT_MODES`, `FILL_MODES`, `PICKER_MODES` | `index.html` | Menu entries |
| `createToolModeMenu(...)` | `index.html` near line 1176 | Builds each `<details class="tool-mode-menu">` |
| `floodFillAt(index, mode)` | `index.html` near line 1208 | `mode` is `'both'`, `'glyph'` or `'ink'` |
| `pickFromCanvas(index)` | `index.html` near line 1216 | Branches on `pickerMode` |
| `paintHintText`, `fillHintText`, `pickerHintText` | `editor/stage-hint.js` | Hint wording per mode |
| `prefsPayload()` | `index.html` | Writes `petscii-workspace-prefs` |

### Steps

1. **Add `editor/brush-keys.js`** with pure helpers and one initializer:
   - `brushMode({ glyphOn, inkOn })` returns `'both'`, `'glyph'` or `'ink'`.
   - `toggleKey(state, key)` returns the next `{ glyphOn, inkOn }`. If the result would have both off, turn the *other* key on.
   - `initBrushKeys({ $, getState, setState, getGlyph, getInk, inkLabel, drawGlyphInto })` wires two buttons, `#brushGlyphKey` and `#brushInkKey`, and returns `{ refresh }`.
2. **State.** In `index.html` replace the three mode variables with `let brushGlyphOn = true, brushInkOn = true`. Define `const currentBrushMode = () => brushKeys.brushMode({ glyphOn: brushGlyphOn, inkOn: brushInkOn })`.
3. **Draw path.** Every read of `paintMode` becomes `currentBrushMode()`. Do not change the per-cell logic.
4. **Fill path.** The call site passes `currentBrushMode()` to `floodFillAt(index, mode)`. The function body does not change.
5. **Pick path.** Rewrite `pickFromCanvas(index)`:
   - If `brushInkOn`: `setColors({ ...colors, ink: cellColors[index] })`.
   - If `brushGlyphOn`: run the existing glyph branch (empty cell selects Erase; otherwise set `glyph`, update `recentGlyphs`, call `saveGlyphBrowser()`).
   - Status text: “Picked glyph and ink”, “Picked glyph” or “Picked ink”.
   - Delete the `'background'` branch (decision D2).
   - Erase always empties the cell and ignores the keys (decision D4): in the `onCell` callback of `createPainter`, the erasing branch no longer reads the mode.
6. **Auto-on rule.** In `chooseGlyph(code)` set `brushGlyphOn = true`. In the ink swatch click handler (built by `rebuildInkPalettes()`) set `brushInkOn = true`. Call `brushKeysUi.refresh()` after each.
7. **Markup.** Put the two keys in the drawing strip immediately after `#inkQuick`. Each key is a `<button aria-pressed>` at least 44 px tall containing a preview (a 24 px canvas for the glyph, a swatch for the ink), the word **Glyph** or **Ink**, and a state word: “On”, or “Off · kept”.
8. **Off state.** Give an off key a dashed empty preview. Do not rely on color alone.
9. **Remove** the three `createToolModeMenu` calls, `closeToolModeMenus`, `closeSiblingModeMenus`, `refreshModeMenuSummaries`, `modeIconSvg`, `modeSummaryHtml`, and the `*_MODES` arrays. Pick and Fill become plain buttons `#tool-picker` and `#tool-fill`.
10. **Hint.** In `editor/stage-hint.js` replace the three `*HintText` helpers with `brushHintText({ glyphOn, inkOn }, inkLabelText)`. Keep the hint format `tool · option · ink · action`.
11. **Saved key.** Add `brushGlyph` and `brushInk` (booleans) to `prefsPayload()` and to the code that reads `petscii-workspace-prefs`. Missing values mean `true`. Do not add them to the v3 project file.
12. **MCP mirror.** Check `agents/petscii-preview/pgl-shared.mjs` for `paintMode` or `fillMode`. If present, keep its API and map from the new state. Run `smoke/editor_parity.py`.

### Tests

- New `tests/brush-keys.unit.mjs`: `brushMode` for the three legal states; `toggleKey` never returns both off.
- Rewrite `tests/drawing-paint-modes.spec.cjs`:
  1. Both on: draw over a red “A” cell with a blue block; the cell is a blue block.
  2. Ink off: the cell becomes a block and stays red.
  3. Glyph off: the cell stays “A” and turns blue.
  4. Repeat 1–3 with Fill on a four-cell region.
  5. Pick with both on loads glyph and ink; with one on, loads only that part.
  6. Turning the only lit key off lights the other.
  7. Reload the page: key states persist.
- Update `tests/stage-hint.unit.mjs` and any spec that opens a tool-mode menu (search for `tool-mode`).

### Done when

- [ ] No `<details class="tool-mode-menu">` remains in the page.
- [ ] Draw, Fill and Pick obey the two keys in `chromium`, `chromium-ipad` and `chromium-ipad-portrait`.
- [ ] The canvas hint names the tool and the brush state.
- [ ] One stroke is still one Undo step.

---

## Phase 2: icons with words

**Goal.** Every tool shows a picture and a word. Replace the pictures that mislead.

| Tool | New picture | Replaces |
| --- | --- | --- |
| Draw | Pencil | Paint pencil with a menu arrow |
| Erase | Eraser block on a line | Unchanged idea |
| Pick | Eyedropper | A second pencil shape |
| Fill | Tilted bucket with a drop | A shape that reads as a trash can |
| Line | Diagonal with two end dots | Bare diagonal |
| Rect | Rectangle outline | Unchanged idea |
| Select | Dashed rectangle | Four corner brackets (reads as “full screen”) |
| Text | Letter A beside a cursor | Lone text cursor |

### Steps

1. **Add `editor/tool-icons.js`** exporting `TOOL_ICONS`, an object of SVG path strings keyed by tool id (`paint`, `erase`, `picker`, `fill`, `line`, `rectangle`, `select`, `text`, `undo`, `redo`), and `toolIconSvg(id)` returning a 24 × 24 stroke SVG with `aria-hidden="true"`. Copy the path data from the mockup board “Icons and the two brush keys”.
2. **Markup.** Each tool button becomes `<button id="…" class="tool-key" aria-pressed>` + `toolIconSvg(id)` + `<span class="tool-word">Draw</span>`. Remove the glyph characters from `toolNames` (`'╱ Line'` becomes `'Line'`).
3. **Geometry** in `styles/shell.css`: `.tool-key` is 68 × 60 px, column layout, 12 px label. This replaces the 38 px compact icon rule in AGENTS.md; update that sentence in Phase 8.
4. **Renames** (decision D1): change visible text only. Keep IDs and accessible names consistent with the visible word.
5. **Filled rectangle** (decision D9): add `let rectFilled = false` and a two-button switch `#rectStyle` (**Outline**, **Filled**) in a fixed slot at the end of the tool group. Use `inert` and dimming when the tool is not Rect; never remove it from layout. In `applyToolPreview` (`editor/drawing-tools.js`) the rectangle branch fills every cell inside the dragged rectangle when `filled` is true. The fill obeys the brush keys. One drag is one Undo step. Save `rectFilled` in `petscii-workspace-prefs`.
6. **Phone width** (below 700 px): the strip scrolls sideways; labels stay.

### Tests

- `tests/drawing-tools.spec.cjs`: each tool button has non-empty visible text equal to its accessible name.
- A layout test at 1180 × 820 and 820 × 1180: all ten buttons are at least 44 × 44 px and none overlap.
- Update specs that locate tools by old visible text (`Paint`, `Eraser`, `Rectangle`).
- Filled Rect: drag from (1,1) to (3,3) with Filled on changes nine cells; with Outline, eight. One Undo restores all.

### Done when

- [ ] No tool is identified by a picture alone.
- [ ] README and Help use the new names.

---

## Phase 3: the new shell

**Goal.** Remove the sidebar and header. Add the top strip, rail and dock. This is the phase that makes the picture large.

**Target.** With a 40 × 25 canvas at 1180 × 820, the canvas is at least 1000 px wide (25 px cells). Today it is about 500 px with the sidebar and glyph panel open.

### Steps

1. **New stylesheet `styles/workspace.css`**, linked after `shell.css`. It owns only the page grid:
   ```css
   body { display: grid; height: 100%;
     grid-template: "top top" 48px "rail stage" 1fr "dock dock" auto / 76px 1fr; }
   ```
   Portrait (`max-aspect-ratio: 1/1`): rows are top, stage, tray, rail, dock; the rail becomes a row. Use theme tokens from `editor.css` for all colors.
2. **Top strip.** Reuse `<header>`. It keeps, in this order: `#commandsButton` (new), project name and save status (`setSaveStatus`), `#status` in a fixed-width slot, `#centerGuides` restyled as a **Grid** toggle button, the symmetry control as a **Mirror** button, the zoom control, and **Motion** (the existing `#quickPlay`, relabeled in Phase 6). Remove the app title and version from the strip; they move to Commands → About.
3. **Rail.** Move the tool buttons and `#undo` / `#redo` out of `.drawing-strip` into `<nav id="toolRail" aria-label="Tools">`.
4. **Dock.** New `<footer id="brushDock">` containing, left to right:
   - the two brush keys from Phase 1;
   - `#recentStrip`: the first six entries of `recentGlyphs`, drawn with the same routine `drawPalette()` uses for a key, plus the **All glyphs** button (the existing `#glyphToggle`);
   - `#quickInkPalette`, moved here from `#inkPopover`, laid out 8 × 2 in landscape and 16 × 1 in portrait;
   - `#backgroundKey`, which opens a small popover reusing the background palette that `rebuildInkPalettes()` already builds for the Colors section.
5. **Remove** `#inkQuick` and `#inkPopover` (the inks are now always visible). Remove `positionInkPopover`.
6. **Sidebar.** Delete `<aside id="sidebar">` only after its three sections have a temporary home: move `#canvasDetails`, `#colorDetails`, `#animationDetails` and `#helpDetails` unchanged into a temporary `<dialog id="settingsDialog">` opened by `#commandsButton`. Phases 5 and 6 replace this dialog. Keep every element ID so handlers and tests keep working.
7. **Canvas fit.** `fit()` in `editor/canvas-view.js` already measures the frame through `computeFitLayout({ availableW, availableH, … })`. Confirm it reads the stage box, not the window. Remove the monitor bezel padding if it costs more than 8 px per side.
8. **Stage hint.** Keep `#stageHint` as an overlay at the bottom of the stage, so it takes no layout height.
9. **Selection bar.** `selectionBar` (Move, Duplicate, Delete, Deselect) becomes an overlay anchored above the selection rectangle. It must not change the canvas size.
10. **Left-handed layout** (D8): a `leftHanded` boolean in `petscii-workspace-prefs`; when true, swap the grid columns.
11. **Phone** (`tests/phone-workspace.spec.cjs`, 390 px wide): same order as portrait; the rail scrolls sideways; the dock shows the brush keys, All glyphs and a single scrolling ink row.

### Tests

- Rewrite `tests/layout.spec.cjs` and `tests/canvas-space.spec.cjs`:
  1. 1180 × 820, 40 × 25: canvas width ≥ 1000 px; nothing overlaps the canvas.
  2. 820 × 1180, 40 × 25: canvas width ≥ 780 px.
  3. **Stability:** record the bounding boxes of every rail and dock button; then select each tool, make a selection, change the status message and open and close All glyphs. No recorded box moves.
  4. All 16 inks are visible without opening anything; tapping one changes the brush ink.
- Replace sidebar-collapse tests in `tests/workspace.spec.cjs` with “no sidebar exists”.
- Run the full suite (`ci: full` label). Expect many selector updates; fix tests in the same pull request.
- Take before and after screenshots at both iPad sizes for the pull request.

### Done when

- [ ] No element with class `sidebar` exists.
- [ ] The stability test passes in `chromium`, `chromium-ipad` and `chromium-ipad-portrait`, and in the focused WebKit run.
- [ ] Artwork survives rotation and window resize (existing resize tests pass).

### As built (0.39.0)

Phase 3 shipped with these differences from the steps above. Each one keeps the goal: the picture gets the space and no control moves.

| Step | Plan | Built | Why |
| --- | --- | --- | --- |
| 6 | Move the settings sections into a temporary `<dialog>` and delete the sidebar | `#sidebar` stays as a floating panel in the stage's grid cell, closed at start. It closes when drawing starts. | Keeps every id, handler and test helper working until the Commands sheet replaces it in Phase 5. It takes no layout width, and the rail stays reachable beside it. |
| 8 | Stage hint as an overlay | An 18 px fixed line under the canvas | An overlay covered the bottom row of a height-limited picture. The canvas target is still met with the line in place. |
| 9 | Selection bar above the selection | As planned; it moves below the selection when there is no room above | |
| — | Text entry not covered | Text entry covers the view controls in the top strip while Text is selected | Below the canvas it cost canvas height and sat under the iPad on-screen keyboard. |
| 4 | 16 inks in the dock | Plus/4 (121 inks) shows black and 15 hues at one brightness, with a row of eight brightness keys | 121 swatches do not fit a dock at touch size. Every ink is at most two taps away. |
| 2 | Grid and Mirror as buttons | Grid and Symmetry keep their Phase 2 controls, moved into the top strip | Restyling them is cosmetic and can ride with Phase 5, when Machine and Project leave the strip and free the width. |
| D5 | Dark neutral theme in Phase 3 | Not built yet | It is chosen in the Commands sheet, which arrives in Phase 5. Proposed: build it there. |

Measured in Chromium: a 40 × 25 canvas is 1011 px wide at 1180 × 820 and 800 px wide at 820 × 1180.

The first “Done when” line is met in spirit rather than to the letter: the `sidebar` element still exists but takes no layout width. Phase 5 deletes it.

Known limits: the message slot in the top strip is narrow at 1080 px until Phase 5 moves Machine and Project into Commands (the full message is in the slot's tooltip). Phone layouts work and are tested, but were tuned only enough to keep every control on screen.

---

## Phase 4: glyph tray

**Goal.** Move the glyph picker from a right-hand panel to a tray that rises from the dock.

### Steps

1. **Position.** Restyle `<aside id="glyphPicker">` as a tray: `position: absolute; left: 0; right: 0; bottom: 0` inside the stage, 292 px tall in landscape. Remove `#glyphBackdrop`; an outside tap closes an unpinned tray.
2. **Family tabs.** Replace the `<select id="glyphFamily">` with a `role="tablist"` built from the same family ids used by `familyGlyphCodes()` in `glyph-families.js`, in this order: All shapes, Recently used, Favorites, then each shape family. Selecting a tab calls `drawPalette()` exactly as the select’s `onchange` did. Store the active family in a variable, and read that variable wherever the code read `$('glyphFamily').value`.
3. **Letters & numbers** becomes the last tab-row toggle; it keeps the existing `#showAlphanumerics` rules from AGENTS.md.
4. **Close on choose.** `chooseGlyph(code)` already closes the picker when `!pickerDocked()`. Keep that.
5. **Pinned.** `syncPickerDock()` currently docks at widths of 700 px and up. Change it so *pinned* means: the tray takes a grid row and `fit()` reruns, so the picture refits above the tray. Unpinned means overlay. Store `pinned` in `petscii-glyph-browser` beside `recent`, `favorites` and `showCodes`.
6. **Portrait default.** In portrait there is spare height under the picture, so the tray starts pinned unless the saved value says otherwise.
7. **Never** nest the palette scroll box in another scroller (existing rule).

### Tests

- Open All glyphs, choose a glyph: the tray closes, the Glyph key shows the new glyph, the canvas box did not move.
- Pin the tray: the canvas shrinks and stays fully visible; unpin: it returns to its earlier box.
- Each tab shows only its family; every allowed code still appears exactly once under All shapes.
- Existing glyph tests (`alphanumeric-entry.spec.cjs`, favorites, recents) pass with updated selectors.

### Done when

- [ ] No right-hand glyph panel exists at any width.
- [ ] Choosing a glyph takes two taps from the drawing screen (All glyphs, glyph), or one tap from the recent strip.

---

### As built (0.39.1)

Phase 4 shipped with these differences from the steps above.

| Step | Plan | As built | Why |
| --- | --- | --- | --- |
| 1 | 292 px tall | `--tray-height: min(292px, 42vh)` | Keeps the picture usable on short landscape phones. |
| 2 | “Recently used” tab | **Recent** | Keeps all eight tabs on one row at 1180 px. |
| 3 | Letters & numbers toggle | Visible label shortened from **Show letters & numbers** to **Letters & numbers** | Same width reason. The id and rules are unchanged. |
| 5 | Pinned takes a grid row | Portrait pinned order is picture, tray, tool row, dock | The tray stays next to the picture it serves. |
| — | (not in plan) | A tap on the picture that closes an unpinned tray does not paint | The removed backdrop used to swallow that tap. |

Below 900 px wide the tabs take their own row under the tray's title and buttons.

## Phase 5: Commands sheet

**Goal.** One sheet holds every occasional command. Replaces the Project menu, the Machine menu, the Canvas popover and the temporary settings dialog.

### Steps

1. **Add `editor/command-sheet.js`:**
   - `filterCommands(commands, query)`: pure; case-insensitive match on label and keywords; returns matches in original order.
   - `initCommandSheet({ $, commands, onRun })`: opens `<dialog id="commandSheet">`, renders five columns, runs a command on tap, closes on **Back to drawing** or Escape.
2. **Command list.** Define one array in `index.html`. Each entry is `{ id, column, label, value?, keywords?, run }`. `run` calls the existing handler; do not duplicate logic.

   | Column | Commands (existing element or function to call) |
   | --- | --- |
   | Project | New project (`#newProject`), Open project, Open text grid, Rename (`#projectFilename`), Save a copy (download editable project), Trace a reference image |
   | Picture | Canvas size (the staged Apply/Cancel resize in `#canvasDetails`), Clear picture, Recolor whole picture (`#recolorDrawing`), Replace one ink, Replace glyph, Swap ink and background, Screen look (`#screenLook` values) |
   | Machine | `#workspaceMachine` values, `#workspacePalette` values, `#workspaceCellAspect` values |
   | Download | PNG, SVG, GIF, Video, PNG frames, Program, Disk image. Each opens `#downloadDialog` on the matching tab and format through `downloadShell` |
   | Settings and help | Tap endpoints (`#tapPoints`), Show glyph codes (`#showGlyphCodes`), Left-handed layout, Interface theme, Help topics, About (version from `app-version.js`) |
3. **Choices** (machine, palette, cell shape, screen look) show as a list with the current one marked “On”. Tapping one applies it at once and keeps the sheet open.
4. **Sub-forms.** Canvas size, Replace one ink and Replace glyph open their existing forms inside the sheet’s column. Move the existing markup; keep IDs.
5. **Filter.** A text field at the top of the sheet. With a hardware keyboard, typing anywhere on the drawing screen while holding no modifier does *not* open it (the Type tool needs keys); `⌘K` opens the sheet with the field focused.
6. **Remove** `#projectMenu`, `#machineMenu`, `#canvasTool`, `#canvasPopover`, `positionCanvasPopover` and the temporary `#settingsDialog`.
7. **Download** stays its own dialog (decision in AGENTS.md: one action per selected format, progress and cancel stay available).

### Tests

- New `tests/command-sheet.unit.mjs` for `filterCommands`.
- New `tests/command-sheet.spec.cjs`: every command in the array is visible on the sheet at 1180 × 820 without scrolling; choosing Commodore 128 · 80 column changes `html[data-machine]`; Canvas size Apply is one Undo step; typing “disk” leaves only Disk image.
- Update specs that use the Project, Machine or Canvas menus.

### Done when

- [x] Each command has exactly one place in the interface.
- [x] No `<details>` menu remains in the top strip (0.39.3).

### As built (0.39.2)

Phase 5 shipped with these differences from the steps above.

| Step | Plan | As built | Why |
| --- | --- | --- | --- |
| 1–2 | One command array in `index.html`, rendered by the module | The rows are written in `index.html`; `commandsFromSheet()` reads them back as one list for the filter | Each row keeps the id its handler and tests already use (`#newProject`, `#recolorDrawing`, `#downloadOpen`…), so no handler moved and no logic is duplicated. |
| 2 | Picture: “Recolor whole picture” | **Recolor picture with brush ink** (**Recolor selection with brush ink** while a selection exists) | Says which ink is used. |
| 2 | (not in plan) | **Border**, **Checkerboard** and **Animation settings** rows in Picture | They lived in the removed Canvas popover and settings panel and need one place. |
| 2 | Download: seven formats | A **Download artwork** row first, then the seven format rows | Opens the dialog on its last tab; the format rows open it on their own tab and format. |
| 5 | Typing on the drawing screen does not open the sheet | As planned; the filter is focused only by ⌘K / Ctrl+K, never by a tap | A tap would raise the iPad keyboard over the sheet. |
| 6 | Remove the temporary settings panel | The panel keeps only Animation, as `#motionPanel` (the Animation key beside Play — moved out of Commands in 0.39.6 because it could not be found there — the preview banner, and the Download dialog's animation link open it) | Phase 6 turns it into the Motion tray. The sidebar, ☰, Workspace, Canvas size, Colors and Help sections are gone. |
| D7 | Tap endpoints in Commands | A saved setting (`tapEndpoints` in `petscii-workspace-prefs`) that applies to Line, Rect and Select | In the top strip it switched itself off when another tool was chosen; a setting in a sheet must not. |
| D5 | Dark neutral theme | `data-ui-theme="dark"`, chosen in Settings and help → Interface theme, saved as `interfaceTheme` | Overrides the machine look on every machine; **Match the machine** restores it. |
| — | (not in plan) | Replace glyph closes the sheet while the glyph tray is open, then reopens it at the form | A modal sheet would cover the tray. |
| — | (not in plan) | The top strip shows the project name and machine as one button that opens Rename | Plan diagram: “name · machine · saved”. The machine name hides below 1300 px. |

**Follow-up (0.39.3).** Symmetry is now a key (`#symmetrySummary`) that opens a popover (`#symmetryPopover`) under it, and Grid is styled as a matching toggle key, so no `<details>` remains in the top strip. The ids `#symmetryMenu`, `#sym` and `#symMirror` are unchanged.

Measured in Chromium at 1180 × 820: 45 rows, five columns, no scrolling while the inline forms are closed (`command-sheet.spec.cjs`).

---

## Phase 6: Motion tray and monitor

**Goal.** Animation settings move to a tray. The animation plays in a small monitor while the picture stays editable. This removes the read-only preview mode (decision D6).

**Do the spike first. Do not start the steps until it passes.**

### Spike (throwaway branch)

**As built (0.39.4):** the spike ships on `main` behind an address switch instead of a branch, so it can run on a physical iPad from GitHub Pages: `?monitorSpike=1`. Without the switch nothing loads. `editor/motion-monitor-spike.js` draws `animationCells()` into its own canvas through the new `renderGridTo(context, canvas, cells, inks, palette, {gridLines})` (step 1 below, done early), takes a new snapshot when the editor's autosave runs (250 ms after edits settle) or a setting changes, and shows monitor fps, page fps, the longest frame pause, picture cost and stroke lag. The test script is in [physical device checklist → Phase 6 monitor test](physical-device-checklist.md#phase-6-monitor-test-ipad). Delete the file and the switch once the result is recorded.

**Result (13 December 2026): pass.** Edward's iPad (4 cores, Safari 27.0.1, portrait 820 × 1090 window, finger):

| Run | Monitor | Page | Picture | While drawing |
| --- | --- | --- | --- | --- |
| 16 × 16, Scroll | 8 of 8 fps | 59 fps, longest pause 51 ms | 1.7 ms | not drawn |
| 16 × 16, Plasma field | 12 of 12 fps | 61 fps, longest pause 19 ms | 2.8 ms | not drawn |
| 16 × 16, Rotating cube, every frame | 61 fps | 61 fps, longest pause 18 ms | 0.5 ms | 569 moves (lag not yet measured correctly) |
| 40 × 25, Parallax, every frame | 61 fps | 61 fps, longest pause 17 ms | 2.4 ms | 627 moves; stroke lag 3 ms (worst 20); longest pause 37 ms |

Every pass mark in the [checklist](physical-device-checklist.md#phase-6-monitor-test-ipad) is met at full size, so Phase 6 builds the Motion monitor and removes the read-only preview (decision D6). The Pencil and the other effects were not measured separately.

1. Add a second canvas, 320 × 200 device pixels. On each animation frame, compute `animationCells(frame, animationSource())` and draw it to that canvas while the user keeps drawing on the main canvas.
2. Measure on a physical iPad with a 40 × 25 picture and three effects: Scroll, Plasma field color, Rotating cube.
3. **Pass:** drawing strokes still paint every crossed cell with no visible lag, and the monitor holds at least 25 frames per second.
4. **Fail:** keep the current read-only preview, shown full-stage, and ship only steps 4–7 below (tray layout without the live monitor).

### Steps

1. **Render target.** `renderGrid(cells)` draws to the main canvas. Split it into `renderGridTo(context, cells, unit)` and a thin `renderGrid(cells)` wrapper. `paintScreen(context, …)` already takes a context.
2. **Monitor.** Add `<canvas id="motionMonitor">` inside a `<button id="motionMonitorButton">`. `animationTick(now)` draws to the monitor when `previewTarget === 'monitor'`.
3. **No editor lock.** `toggleAnimation('monitor')` must not set `animationPreview = true`. Audit every read of `animationPreview` (`redraw`, `brushToolActive`, `updateToolPalette`, `drawCenterGuides`, stage-hint state). The dialog preview (`previewTarget === 'dialog'`) keeps its current behavior.
4. **Source snapshot.** The monitor replays the *current* grid. Take a new `animationSource()` snapshot when a stroke ends (the same moment `remember()` runs), not on every cell.
5. **Tray.** Move the contents of `#animationDetails` into `<aside id="motionTray">`, using the same tray mechanics as Phase 4 (overlay, Pin open, Close). Only one tray is open at a time.
6. **Controls as visible choices.** Loop, Movement, Direction, Color and Backdrop show as rows of buttons for the common values, each backed by the existing `<select>` (`#animationSeconds`, `#animationEffect`, `#scrollDirection`, `#animationColor`, `#backdropEffect`). Set the select’s value and dispatch `change`, so `animationSettings()`, snapshots and project validation are untouched. “All 24…” opens the full list. Contextual fields (wave shape, camera, parallax) keep the existing show/hide logic from `updateAnimationOptions()`.
7. **Full-screen look.** Pointer down on the monitor for 300 ms shows the animation over the whole stage; pointer up returns. A **Pause** button stops the monitor.
8. **Remove** `#previewBanner`, `#returnDrawing`, `#editAnimationFromPreview` and `noteLeftPreview` once nothing sets the editor preview state.
9. **Warnings.** `animationPlan(...).warning` appears under the monitor instead of in the status slot.

**As built (0.40.0, Phase 6a: steps 2, 3, 4, 7, 8).** Header ▶ plays in `#motionMonitor` (stage lower right) with no editor lock; holding the monitor 300 ms shows frames on the canvas; **Pause** and **✕** sit under it. Step 4 reads the live grid each frame instead of a stroke-end snapshot (the monitor redraws when the frame changes or `redraw()` marks it dirty); measure on iPad before adding a snapshot. The preview banner, Return to drawing and `noteLeftPreview` are gone, and so is the spike. Phase 6b (steps 5, 6, 9: the Motion tray, visible choices and warnings under the monitor) follows; `#motionPanel` and the Animation key are unchanged until then.

**As built (0.41.0, Phase 6b: steps 5, 6, 9).** `#motionPanel` became `<aside id="motionTray">`, a tray with the glyph tray's mechanics: overlay when unpinned, its own row when pinned (`#motionPin`, saved as `motionPinned`), and one tray open at a time. The **Animation** key (`#openAnimationSettings`) opens it; it was not renamed **Motion**, because Edward could not find it before 0.39.6 and every guide uses **Animation**. Loop, Movement, Direction, Color and Backdrop show as buttons (`editor/motion-choices.js`) backed by their selects, which stay the source of truth. Loop, Direction, Color and Backdrop show every value, so their selects are `hidden`; Movement shows six common values and keeps its select visible as the full list (plan: “All 24…”; there are 27). Wide trays lay the four sections out in columns. An open unpinned tray lifts the monitor above it. A warning that stops playback shows under the monitor (`#motionWarning`) instead of the status slot, and the next valid change resumes.

### Tests

- With Motion open and playing, draw a stroke: cells change, one Undo step is recorded, and the monitor canvas pixels differ between two samples 500 ms apart.
- After the stroke, the monitor shows the new cells within one loop.
- Preview and downloads still share phase and sampling: existing `download-preview.spec.cjs`, `animation.spec.cjs`, `frames.spec.cjs` pass.
- Hold the monitor: the stage shows animation frames; release: the editable grid returns and tools work.
- Rewrite tests that depend on the preview banner or Return to drawing.

### Done when

- [x] No state exists in which drawing tools are disabled because an animation is playing (0.40.0).
- [ ] The physical-iPad result is recorded in `docs/physical-device-checklist.md`, naming the device and iPadOS version.

---

## Phase 7: touch gestures

**Goal.** Add quasimodes so common actions need no trip to the rail.

| Gesture | Action | Guard |
| --- | --- | --- |
| Hold one finger still for 450 ms (movement under 6 px) | Pick at that cell, obeying the brush keys; the current tool stays selected | Cancels if a second finger lands. No cell is painted by the held touch. |
| Two-finger tap | Undo | Both touches down and up within 250 ms, each moving under 10 px |
| Three-finger tap | Redo | Same timing |
| Pinch, two-finger drag | Zoom and pan (already in `initCanvasView`) | Unchanged |
| Hold Option (keyboard) | Pick (already present as alt-pick, see `endAltPick`) | Unchanged |

### Steps

1. Add `editor/touch-gestures.js` with a pure classifier, `classifyGesture(events)`, returning `'hold-pick'`, `'two-finger-tap'`, `'three-finger-tap'` or `null`, and `initTouchGestures({ canvas, onPick, onUndo, onRedo, cancelStroke })`.
2. **Painting must not wait.** A Draw stroke starts painting on the first move beyond 6 px, as today. Only a *stationary* touch is held back, and a short tap still paints its one cell on pointer up.
3. Show a brief ring at the picked cell, and “Picked glyph and ink” in the status slot.
4. List the gestures in Commands → Touch and keyboard shortcuts.

### Tests

- `tests/touch-gestures.unit.mjs` for the classifier, including the cancel cases.
- `chromium-ipad` and the focused WebKit run: hold-pick loads the cell and paints nothing; a quick tap paints one cell; a two-finger tap undoes one stroke.
- Record Apple Pencil and palm behavior on a physical iPad; note the result in the pull request.

### Done when

- [x] Continuous drawing still paints every crossed cell (existing interpolation tests pass).
- [ ] No accidental picks in a 60-second free-drawing session on a physical iPad.

**As built (0.42.0).** `editor/touch-gestures.js` holds `classifyGesture` and `initTouchGestures`; it replaced the inline two-finger tap in `index.html`. Differences from the plan:

- Hold-pick works with **Draw** and **Erase**. Other tools act on pointer down (Fill, Pick, Text) or own their drag (Line, Rect, Select), so a hold would race them.
- A second finger never cancels a stroke while the gesture is undecided. Only a confirmed tap reverts what the first finger began, so a resting finger or palm cannot stop drawing.
- A hold on an empty cell picks its ink only; the brush never turns into an eraser while **Draw** stays selected.
- The status keeps the existing wording, which names the ink: **Picked glyph and Green ink**.
- The gestures are listed in a new row, **Commands → Touch and keyboard shortcuts**, and in the drawing help.

Physical iPad steps are in the [device checklist](physical-device-checklist.md#phase-7-touch-gestures-ipad).

---

## Phase 8: cleanup and guidance

1. **AGENTS.md:** replace “Keep settings in a compact, collapsible left sidebar…” with the top strip, rail, dock and tray rules; replace the 38 px icon rule with the 68 × 60 px tool-key rule; replace the “canvas is read-only during playing and paused previews” decision if Phase 6 shipped in full; add “every tool shows a word”.
2. **Docs:** update `README.md` control names, `docs/maintainer-reference.md` (new modules, saved keys below), `styles/README.md` (new `workspace.css`), `docs/architecture.md` module table, and mark the open items in `docs/ui-review-raskin-2026-11.md` that this work closes (H3, M3, M4, M5, L1).
3. **Delete** unused CSS for `.sidebar`, `.tool-mode-menu`, `.glyph-backdrop`, `.preview-banner` and the popovers removed above.
4. **Review** the three machine themes at both iPad sizes and attach screenshots.
5. **Spacing, white space, toggle states, icons and per-theme checks:** see [roadmap → UI review and cleanup](roadmap.md#ui-review-and-cleanup--open).

**Visual pass done (0.43.0).** The design system (tokens, borderless controls, IBM Plex, the 53 px strip, the labelled dock and the tool-options slot) is built as described in the [design-system implementation plan](design-system-implementation-plan.md). Differences from that plan are listed at its end.

## Saved keys added by this plan

| Storage key | New fields | Phase | Default when missing |
| --- | --- | --- | --- |
| `petscii-workspace-prefs` | `brushGlyph`, `brushInk` | 1 | `true`, `true` |
| `petscii-workspace-prefs` | `rectFilled` | 2 | `false` |
| `petscii-workspace-prefs` | `leftHanded` | 3 | `false` |
| `petscii-glyph-browser` | `pinned` | 4 | `false` in landscape, `true` in portrait |
| `petscii-workspace-prefs` | `motionPinned` | 6 | `false` |

No phase changes the v3 project format (`petscii-graphics-project-v3`) or any export.

## What this plan does not verify

- Line numbers are from build 0.37.12 and will drift. Find functions by name.
- The 25 px cell target is arithmetic from the mockup, not a measurement of working code.
- The Motion monitor’s performance is unknown until the Phase 6 spike runs on a physical iPad.
- The new icons have not been tested with people. Treat them as a first pass.

## References

- Jef Raskin, *The Humane Interface* (Addison-Wesley, 2000).
- [UI review: Raskin principles, November 2026](ui-review-raskin-2026-11.md)
- [AGENTS.md](../AGENTS.md) · [Maintainer reference](maintainer-reference.md) · [Machine modes](machine-modes.md)
