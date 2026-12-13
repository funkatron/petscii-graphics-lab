# Agent log

## 2026-12-13 — Phase 6b: Motion tray, choice buttons, warnings under the monitor (0.41.0)

**What:** Animation settings moved from the floating `#motionPanel` into `#motionTray`, which uses the glyph tray's mechanics (overlay, Pin saved as `motionPinned`, one tray at a time). Loop, Movement, Direction, Color and Backdrop are button rows backed by their selects (`editor/motion-choices.js`). An open unpinned tray lifts the monitor above it. A setting that cannot play keeps the monitor open with the warning under it (`#motionWarning`).

**Tested:** see the pull request.

## 2026-12-13 — Phase 6a: live Motion monitor, no editor lock (0.40.0)

**What:** Header ▶ now plays in `#motionMonitor` (stage lower right, overlay) while the canvas stays fully editable; `previewTarget` is `'monitor'` or `'dialog'`, and only the dialog sets `animationPreview`. The monitor reads the live grid and redraws when the frame changes or `redraw()` marks it dirty. Holding the monitor 300 ms (or Space/Enter) shows frames on `#canvas` until release; **Pause** and **✕** sit under it. Removed `#previewBanner`, `#returnDrawing`, `#editAnimationFromPreview`, `noteLeftPreview`, `preview-locked`, the `?monitorSpike=1` spike, `afterAutosave` and the spike tests. Test helpers `previewSample`/`waitForPreviewAdvance` read `#motionMonitorCanvas`; new `tests/motion-monitor.spec.cjs` (WebKit-focused). Handoff: `agents/handoff-2026-12-13-phase-6-plan.md`.

**Tested:** see the pull request.

## 2026-12-13 — Monitor spike fixes from the first iPad run (0.39.6)

**What:** From Edward's first iPad results (iPad, Safari 27.0.1, 16 × 16): the monitor gets a ✕ (and a **Monitor** key to bring it back); stroke lag and a new “longest pause while drawing” cover the last 30 s, because the 2-second window had emptied by the time Copy results was tapped (every run read 0 ms); lag is measured with `performance.now()` at the next frame. Edward could not find Animation settings inside Commands, so the row moved out to an **Animation** key (`#openAnimationSettings`) beside Play; a second tap closes the panel, and taps on the monitor no longer close it. Separately, `html` `colorScheme` now follows the interface theme (light for C64/C128, dark for Plus/4 and Dark neutral); it was `dark` on the light themes, which made WebKit draw dark selects with dark text.

**Tested:** see the pull request.

## 2026-12-13 — Monitor spike: Copy results reports the device (0.39.5)

**What:** Copy results now includes the time, app version and build, device and browser (`describeDevice`: iPad Safari reports a Mac, so a Mac with touch points is named iPad), cores, memory where reported, screen, pixel ratio, window and orientation, the picture and animation, finger/Pencil/mouse move counts, the timings and the full browser string. Pure `describeDevice` and `formatReport` have unit tests. The spike spec's scrolling fixture is now one glyph in a corner, so any scroll direction changes the monitor.

**Tested:** see the pull request.

## 2026-12-12 — Phase 6 monitor spike behind ?monitorSpike=1 (0.39.4)

**What:** Throwaway test for decision D6. `editor/motion-monitor-spike.js` plays the animation in a small monitor while the canvas stays editable and reports monitor/page fps, the longest pause, picture cost and stroke lag, with **Pause**, **Every frame** and **Copy results**. `renderGridTo()` split out of `renderGrid()` (plan Phase 6 step 1). `afterAutosave` hook list in `index.html`. Off unless the address has `?monitorSpike=1`.

**Tested:** see the pull request.

## 2026-12-12 — Symmetry and Grid as top-strip keys (0.39.3)

**What:** Closes the last Phase 5 “Done when” line. `<details id="symmetryMenu">` became a slot holding `#symmetrySummary` (a button with `popovertarget`) and `#symmetryPopover` (`popover="auto"`, placed by `positionSymmetryPopover()`, `aria-expanded` kept in step). `syncSymmetryChrome` takes `refs.popover`. Grid's label is styled as a toggle key. Test helper `reveal()` opens the Symmetry popover for controls inside it.

**Tested:** see the pull request.

## 2026-12-12 — Commands sheet and dark neutral theme (0.39.2)

**What:** Redesign phase 5 (`docs/ui-redesign-plan.md`, “As built (0.39.2)”). `<dialog id="commandSheet">` holds every occasional command in five columns (Project, Picture, Machine, Download, Settings and help); `editor/command-sheet.js` owns filtering (`filterCommands`), ⌘K, inline forms and choice rows backed by the existing selects. Removed `#projectMenu`, `#machineMenu`, `#canvasTool`, `#canvasPopover`, `#toggle`, the sidebar and `#editorVersion`. Animation settings remain a floating panel (`#motionPanel`) until Phase 6. The top strip shows Commands, the project name and machine (opens Rename), the save mark, messages, view controls and Play. New saved keys in `petscii-workspace-prefs`: `tapEndpoints` and `interfaceTheme` (`machine` or `dark`). Dark neutral is `data-ui-theme="dark"` (decision D5). Test helpers: `openCommands`, `closeCommands`, `openMotionPanel`, `closeMotionPanel`; `reveal()` opens the sheet and forms; `ui()` clicks a choice row for `selectOption` on a sheet-backed select.
**Open:** Symmetry is still a `<details>` in the top strip.

**Tested:** see the pull request for the commands and counts.

## 2026-12-12 — Glyph tray with family tabs (0.39.1)

**What:** Redesign phase 4 (`docs/ui-redesign-plan.md`, “As built (0.39.1)”). `#glyphPicker` is now a tray along the bottom of the stage, full stage width, `--tray-height` tall. Unpinned it overlays the stage and never moves the canvas; an outside tap closes it, and a tap on the picture only closes it (`#glyphBackdrop` is gone). Pinned (`.layout.tray-pinned`) it takes its own grid row and the canvas refits above it. `pinned` persists in `petscii-glyph-browser` once the person uses Pin; until then portrait starts pinned. `<select id="glyphFamily">` is replaced by `#glyphFamilyTabs` (`role=tablist`, ids `glyphFamilyTab-<family>`, arrow-key navigation) and `activeGlyphFamily`; **Letters & numbers** is the last control in the tab row. Test helpers `setTrayPinned()` and `closeUnpinnedTray()`.

**Tested:** see the pull request for the commands and counts.

## 2026-12-12 — Canvas-first shell: top strip, tool rail, brush dock (0.39.0)

**What:** Redesign phase 3 (`docs/ui-redesign-plan.md`, “As built”). New `styles/workspace.css` owns the page grid. `header` is a 48 px top strip holding Machine, Project, the save chip, `.strip-view` (`#dimensions`, `#status`, zoom, Grid, Symmetry, Tap endpoints), Canvas, Download and Play. `nav#toolRail` holds the eight tools, then Undo and Redo. `footer#brushDock` holds the Glyph and Ink brush keys (now whole keys with a preview), `#recentStrip` (six fixed slots), All glyphs, every ink, `#tedLuma` (Plus/4 brightness row), `#backgroundKey` with `#backgroundPopover`, and `#rectStyle`. `#inkQuick`, `#inkPopover`, `.stagebar`, `.stage-footer` and `.brush-pair` are gone. Settings (`#sidebar`) and the glyph picker float over the stage and start closed; the picker never docks. Selection actions float beside the selection; text entry and the preview banner cover the view controls in the top strip. `leftHanded` in `petscii-workspace-prefs` moves the rail to the right. A 40 × 25 canvas is 1011 px wide at 1180 × 820 (was about 500 px).

**Tested:** see the pull request for the commands and counts.

## 2026-12-11 — Tool keys: a picture and a word; Rect Outline / Filled (0.38.1)

**What:** Redesign phase 2 (`docs/ui-redesign-plan.md`). New `editor/tool-icons.js`; every drawing tool, Undo and Redo is a tool key with a redrawn picture and a visible word. Renamed Paint → Draw, Eraser → Erase, Rectangle → Rect (ids unchanged). All tools share one group; below 1130 px it takes the second strip row. New `#rectStyle` Outline / Filled switch in a fixed slot, inert unless Rect is active; filled rectangles are one Undo step; the choice persists in `petscii-workspace-prefs`. Text keeps its name.

**Tested:** see the pull request for the commands and counts.

## 2026-12-11 — Brush keys replace tool option menus (0.38.0)

**What:** Redesign phase 1 (`docs/ui-redesign-plan.md`). The hidden three-way menus on Paint, Pick and Fill are gone. Two visible keys, joined to **Glyphs** and **Ink**, say what the brush changes; Paint, Fill and Pick all follow them (`editor/brush-keys.js`). Owner decisions: Pick with both keys on copies glyph and ink; **Pick background from canvas** is removed; Eraser ignores the keys and always empties the cell. Keys persist in `petscii-workspace-prefs`. The ink popover now clamps to its measured width. Removed the Pick/Fill menu screenshot spec, smoke script and workflow.

**Tested:** see the pull request for the commands and counts.

## 2026-12-11 — CI: Chromium at iPad sizes by default, WebKit on request

**What:** Owner decision: stop running WebKit on every PR. New Playwright projects `chromium-ipad` and `chromium-ipad-portrait` (iPad viewports, touch, mobile emulation) run with `chromium` on every run. `ipad-touch`/`ipad-portrait` (WebKit) run a focused engine-sensitive set (`WEBKIT_SPECS`, 26 specs, 2 shards) with PR label `ci: webkit`, the manual `webkit` input and weekly (Mon 09:17 UTC); `v*` tags run the whole suite on WebKit (5 shards). `browserMatrix()` in `scripts/ci-select-tests.cjs` builds the job matrix; `tests/ci-selection.unit.mjs` requires every spec to be classified WebKit-focused or engine-neutral. `reveal()` in `tests/helpers.cjs` closes an open Project menu before clicking Download artwork (the header wraps in Chromium at iPad portrait and the menu covered the button). No app change, no version bump. Measurements and the paused shard/emulator/app-start plan: project doc `agents/plan-ci-speed-2026-12-11.md`.
**Tested:** see PR #247 for CI results.

## 2026-12-11 — C128 80-column extra RAM player (0.37.16)

**What:** **Expanded memory → C128 extra RAM** now works on Machine **C128 80-col** (`createC128VdcExtraProgram`/`createC128VdcExtraDisk` in `c64-reu-export.js`). Pictures (screen codes + VDC attributes from `prepareVdcFrames`, one character set) go raw into banks 1 and 0 above `$4000` (24 full 80 × 25 pictures); each frame record carries 8 row-mask bytes (screen rows, then attribute rows) so only changed rows are written to the VDC through registers 18/19/31, IRQs masked, CPU in FAST mode. The player switches to 80 columns if needed and restores mode, VDC cursor/colors, `$D030`, `$D506`, `$FF00` on exit. Copy time is calibrated in VICE (full 80 × 25: 137.5 ms PAL, 149.6 ms NTSC; the CPU mostly waits on the VDC ready bit); `vdcCopyMs()` fits NTSC + 5% and drives `copyMs`/`copyTooSlow`. Editor: option enabled on C128 80-col, help text, readiness, download `-c128-80-ram-…d64`. MCP mirrors it (`pgl-shared.mjs`), parity case `c128-80-bank1`. `tests/c128-emulate.py` gains a VDC model (`display: 'vdc'`, `mode80`, `SWAPPER`, FAST timing, IRQ-masked select check) and stops masking VDC attributes to 4 bits. New test-only `copy` debug label (no bytes). REU and 40-col players are byte-identical.
**Tested:** `node --test tests/*.unit.mjs` 332 pass (8 new in `c128-vdc-extra-export.unit.mjs`). Chromium `c64-reu.spec.cjs` + `machine-modes.spec.cjs` 24 passed (new 80-col download → py65 VDC playback test). MCP 78 passed; editor parity 31/0. VICE 3.7.1 `npm run test:vice:expanded` 8/8 (new: `x128 -80col` PAL and NTSC, 50 full-screen copies each within one jiffy, no drift; color-only change copies inside one jiffy). iPad WebKit not run locally (browser not installed); left to CI `ci: full`. Physical C128 not tested.
## 2026-12-11 — Page flip movement (0.37.15)

**What:** New Movement **Page flip** (`page-flip.js`), the last of Edward's new-effect picks. Rows or columns turn over like cards in a wave to a back face and back again; edge-on strips are line glyphs (64 ─ / 93 │) in the drawing's character set and the strip's main ink. `flipAxis` rows/columns; `flipBack` inverse (screen code XOR 128, gaps → the bank's solid block so one character set is kept for REU) or mirror (strip order reversed; glyph shapes unchanged). Stagger via `waveAmplitude`. Wired through validation, frames, editor, MCP, CI selection, README, maintainer reference, roadmap.
**Tested:** `node --test tests/*.unit.mjs` 330 pass (6 new). Chromium 122 passed (CI-selected set incl. new `page-flip.spec.cjs`; its center-pixel check is glyph-aware: block → ink, space/gap → background, edge line skipped; GIF/ZIP/PRG/D64 still compared exactly). MCP unittest OK; editor parity 30/0; MCP export of all four combinations OK, unknown back rejected. Capacity: 40 × 25 full screen fits the standard C64 player (rows 63 frames, columns 100).

## 2026-12-11 — Game of Life movement (0.37.14)

**What:** New Movement **Game of Life** (`life.js`), Edward's pick from the new-effect ideas. Life is not reversible, so the loop plays generations 0…G and back (palindrome; always ends on the drawing). Blank glyphs (atlas 32, 96, 288, 352) count as dead, so typed art with space-filled gaps erodes instead of dying of overcrowding (caught on the PGL wordmark preview). Births copy the most common neighbouring (glyph, ink). `lifeRule` conway / highlife / maze; Generations via `waveAmplitude` (4–32). Wired through validation, frames, editor controls/help/persistence, MCP, CI selection, README, maintainer reference, roadmap.
**Tested:** `node --test tests/*.unit.mjs` 324 pass (7 new in `life.unit.mjs`). Chromium 119 passed (CI-selected set + `life.spec.cjs` + `reassemble.spec.cjs`). MCP unittest OK; editor parity 30/0; MCP native export of all three rules OK, unknown rule rejected. Capacity: a 40 × 25 screen (35% filled, Conway, 32 generations, 80 frames) fits the standard C64 player; REU/C128 extra RAM also OK.

## 2026-12-10 — Reassemble movement; roadmap: C128 80-col expanded memory (0.37.13)

**What:** New Movement **Reassemble** (`reassemble.js`): glyphs leave their places (Scatter / Explode / Gather), rest apart, then fly home and settle; Stagger spreads departures. Wired through validation (`reassembleStyle`), frames and sampling, editor controls/help/persistence, MCP (`reassembleStyle`), CI selection, README, maintainer reference, roadmap. Roadmap: REU support marked done (VICE accepted by owner); new item **C128 80-column expanded memory** (owner request).
**Tested:** `node --test tests/*.unit.mjs` 317 pass (6 new in `reassemble.unit.mjs`). Chromium 86 passed (CI-selected set plus `reassemble.spec.cjs`: controls, GIF/ZIP/PRG/D64 parity with py65 playback, persistence, rejection). MCP unittest OK; editor parity 30/0; MCP export of all three styles OK. Capacity: 20 × 12 full fits the standard C64 player; 40 × 25 needs Expanded memory (REU or C128 extra RAM: 60 frames, 88,000 bytes) because the standard player cannot copy that many changes per frame.

## 2026-12-10 — Machine-correct color ramps: Bonfire on C128 80-col and Plus/4 (0.37.12)

**What:** Edward reported Bonfire looking wrong on C128 and Plus/4. C64 color ramps are VIC numbers; on the C128 80-col VDC they were used raw (fire came out blue/green/gray), and the Plus/4 fire ramp came from a generic C64→TED expansion that turned light red into yellow-green and white into a gray ladder. Fix: `colorRampInk()` runs VIC ramps in VIC numbers and maps the result with `vicInkToVdc()` on VDC (all color effects, not only Bonfire); `fieldBaseRamp()` maps backdrop ramps the same way; new hand-built `PLUS4_BONFIRE_RAMP` (TED red L0–L3, orange L3–L6, yellow L7, orange L7, white) used for `plus4-bonfire` and for a C64 `bonfire` id on Plus/4. C64 and C128 40-col output unchanged (same VIC chip).
**Tested:** new `tests/machine-color-ramps.unit.mjs` (4 tests; 3 fail on the old code). `node --test tests/*.unit.mjs` 311 pass. Chromium 48 passed (backdrop-bands, backdrop-parallax, bonfire, cell-colors, color-animation, color-text, colors, machine-modes, stacked-backdrop). Editor parity 30 comparisons, 0 mismatches. `backdrop-parallax.unit` VDC test updated: VIC orange and brown share VDC brown, so the first step can hold a frame.

## 2026-12-10 — Expanded memory phase 4: VICE validation (0.37.11)

**What:** New optional suite `npm run test:vice:expanded` (`tests/vice-expanded.integration.mjs`): C64 + 512 KB REU (PAL, NTSC), C64 without an REU, C128 extra RAM (`x128 -40col`, PAL, NTSC). Disks attach at start-up and load through the emulated 1541-II; LOAD/RUN are typed via the monitor keyboard feed. The REU and C128 players now return host-only `debugSymbols` (program bytes unchanged, verified by hash). Docs: VICE validation section, expanded-memory phase 4 status, c64-output and README status lines.
**Tested:** VICE 3.7.1 (Ubuntu `vice` package, ROMs from the VICE source tree, outside the repo): 5/5 pass in ~28 s; every copied picture matches with no timing drift; files verified in bank 1 and bank-0 RAM under ROM; registers, `$FF00`, `$D506`, stack restored; `READY.`. Mutation (expect next frame) fails at frame 0 on both machines. `node --test tests/*.unit.mjs` 307 pass; Chromium `c64-reu.spec.cjs` + `d64.spec.cjs` 9 passed. Not covered: physical hardware, RESTORE during a C128 row copy.

## 2026-12-10 — Expanded memory phase 3: C128 extra RAM (0.37.10)

**What:** **Expanded memory → C128 extra RAM** (value `c128-bank1`, Machine C128 40-col) downloads `<project>-c128-ram-…d64`: a BASIC 7 player at `$1C01` plus 16 KB frame files that `SETBNK`/`LOAD` into bank 1 and into bank-0 RAM above `$4000` (97,792 bytes, 48 full-screen pictures). The copier runs from 16 KB bottom common RAM, maps the picture's bank as all RAM (`$7F`/`$3F`) with IRQs masked one row at a time, and stages color rows through a buffer. Measured first: bank 1 alone is smaller than the standard player's bank-0 budget, so both banks are used; sparse animations should stay on None. A 40 × 25 Kaleidoscope fails the standard C128 player and fits here (80,000 bytes). C64 REU output is byte-identical to 0.37.9. New `tests/c128-emulate.py` (py65 with MMU banking). MCP `expanded_memory="c128-bank1"`.
**Tested:** `node --test tests/*.unit.mjs` 307 pass (7 new in `c128-bank1-export.unit.mjs`). Chromium 60 passed (CI-selected set plus d64, c64-native, c64-paired, c64-timing-override, machine-modes, export-copy, download-actions, export-format-sync; `c64-reu.spec` now runs an extra RAM disk under `c128-emulate.py`). MCP unittest 77 pass; editor parity 30 comparisons, 0 mismatches. No local WebKit; no VICE `x128` or hardware run.

## 2026-12-10 — Expanded memory phase 2: REU in the editor and MCP (0.37.9)

**What:** Native program tab gains **Expanded memory**: None (default), REU, and C128 bank 1 (disabled until phase 3). REU is enabled on Machine C64 only (the phase-1 player runs in C64 mode); it forces and locks Disk image (.d64) and downloads `<project>-c64-reu-…d64` from `createC64ReuDisk` with the same frames and repetitions as the standard player. The readiness panel shows REU bytes, required REU size, disk blocks, player bytes and data files. The setting is export-panel state, not a project field (like file format), so project validation is unchanged. MCP `export_native(expanded_memory="reu")` mirrors it; editor parity compares the REU disk byte for byte.
**Tested:** `node --test tests/*.unit.mjs` 300 pass. Chromium 59 passed: new `c64-reu.spec.cjs` (UI download, independent D64 reader, py65 player with a 128 KB REU matched against the editor's planned frames; C128/Plus/4 gating) plus layout, screenshots, d64, c64-native, c64-paired, c64-timing-override, machine-modes, export-copy, download-actions, export-format-sync. MCP unittest 76 pass; editor parity 29 comparisons, 0 mismatches. No local WebKit; no VICE or hardware run.

## 2026-12-10 — Kaleidoscope movement (0.37.8)

**What:** New Movement **Kaleidoscope** (`kaleidoscope`, module `kaleidoscope.js`). The drawing scrolls, wrapping, in one segment; the other segments mirror it with partner glyphs from `glyph-mirror.js` (`source.mirrorTables`, added to `animationSource()` in index.html and `pgl-shared.mjs`). **Mirrors** (`kaleidoLayout`: four, sides, stack) is validated and saved only while Kaleidoscope is selected. Eight directions. Native PRG/D64 use the sampled-frame player; every cell changes each frame, so it fits up to about 32 × 20 (40 × 25 needs about 70 KB against 38,911 bytes).
**Tested:** `node --test tests/*.unit.mjs` 293 pass. Chromium (local Chrome for Testing) on the CI-selected set of 14 specs, including `kaleidoscope.spec.cjs`: 113 passed. MCP `pytest tests` 74 pass. No local WebKit; no VICE or hardware run.

## 2026-12-08 — Screen melt movement (0.37.7)

**What:** New Movement **Screen melt** (`screen-melt`, module `screen-melt.js`). Columns slide out of the picture one after another with gravity, the screen is empty briefly, then the columns fall back in from the other edge and settle. **Drip pattern** (`meltPattern`: Drips, Sweep, Center first, Edges first) sets the start order; **Melt direction** is Down or Up (`scrollDirection`); **Stagger** reuses `waveAmplitude`. `meltPattern` is validated and saved only while Screen melt is selected, so other projects save exactly as before. Native PRG/D64 use the sampled-frame player. MCP list-effects, defaults and the settings model know the new field.
**Tested:** `node --test tests/*.unit.mjs` (288 pass, with py65 installed). Chromium (local Chrome for Testing 1243) ran the CI-selected focused set: layout, theme and tool-mode screenshots, c64-only, animation-controls, machine-modes, animation, intro-motion, depth-exports, column-wave, fld-blinds, diagonal-wave-longitudinal, screen-melt; 109 passed, then `animation.spec` failed because `meltPattern` was always saved. After saving it only for Screen melt, animation, animation-controls and screen-melt passed (28). MCP `python -m pytest tests` 74 pass. iPad WebKit not run locally (no WebKit build); CI is the WebKit evidence. Capacity (`analyze: true`): dense 40×25 is 212.7% of timing at 2 s and 79.8% at 4 s; sparse 40×25 fits at 2 s (73.9%). No VICE or hardware run.

## 2026-11-30 — Still horizon on Perspective floor (0.37.6)

**What:** Perspective floor can keep a top band as drawn. Still horizon offers the top edge, 1/8, 1/4, 3/8, or 1/2 of the picture height. The row count is that fraction times the height, rounded down. The floor starts on the next row and repeats only the rows below the band. Top edge matches the previous full-height floor. A one-row picture stays a full floor. Road, tunnel, and space warp do not show the control.
**Tested:** `node --test tests/depth-surfaces.unit.mjs tests/project-validation.unit.mjs tests/depth-phase.unit.mjs` (40 pass). `npx playwright test tests/floor-horizon.spec.cjs --project=chromium` passed: the white sky band stays white on every GIF frame, the floor below moves and is not sky-colored, ZIP timing stores `floorHorizon`, save/reload matches, 0.2 is rejected, and Curved road hides the control. CI then failed the same spec on iPad portrait because the sidebar starts closed there. The check now opens the sidebar before looking for Still horizon.

## 2026-11-30 — Diagonal color move is one pass (0.37.5)

**What:** Up-left and down-right were copying color twice in one blank, so a 16×16 picture fell back to a whole-character jump. The color window is now one cycle walk, the same size as a single axis. All four diagonal directions of a 16×16 picture use fine scroll. A 20×20 one-axis picture still does not fit the blank.
**Tested:** `node --test tests/fine-scroll.unit.mjs` (15 pass). New tests: 16×16 up-left and down-right plan as `fine-scroll` with `scrollStep` 1; a 4×4 commit moves glyphs and inks together; the 16×16 up-left color move starts at raster 251 or later and the scroll register stays in that blank.

## 2026-11-30 — Depth surface visual review

**What:** Still frames of Perspective floor, Curved road, and Tunnel flight at six phases, on 40×25 and 16×16, with banded art and a checker. Decision: keep all three. The floor horizon repeats rows (10 unique of 25). The road is a widening bend and changes more in the near third. The tunnel is rings around a small hole; a busy texture looks noisy. iPad and native smoothness stay open.
**Tested:** Sampler stills only, via `depthSurfaceFrame`. No browser, GIF, or C64 export was re-run for this note. The 2026-11-17 export table is unchanged.

## 2026-11-29 — Cycle counts in animation filenames

**What:** Export names append a cycle count above one trip on each active effect: `scroll-y-4x_color-cycle-8x`. One trip stays unmarked. Backdrop uses the same rule. GIF, video, frame ZIP, and native PRG/D64 share the slug. Video file repetitions stay after the pixel size.
**Tested:** `node --test tests/export-filename.unit.mjs`. The D64 filename expectation in `tests/d64.spec.cjs` now expects `scroll-x-2x_color-wave-4x` for that fixture. App version is unchanged.

## 2026-11-29 — Four-trip glide and one frame count for the whole loop (0.37.4)

**What:** A 12-second scroll with four trips of a 16-row picture is 11 or 12 jiffies a cell, long enough to glide, but the budget still used the old in-place copy estimate and sent it to the whole-cell player. The budget is now the unrolled copy, 8 cycles a cell plus 40. The same loop’s eight-trip hop mixed 5-jiffy and 6-jiffy cells, and PAL rounded those to 2 frames and 3 frames. Every step in the loop now shares one frame count. One trip of 16 rows still holds 5 PAL frames or 6 NTSC frames. Re-export after 0.37.4.
**Tested:** `node --test tests/fine-scroll.unit.mjs tests/backdrop-bands.unit.mjs tests/c128-export.unit.mjs` (20 pass). New tests: four trips of a 12-second 16×16 down scroll stay `fine-scroll` with `scrollStep` 1 and ratio ≤ 1; eight trips include both 5-jiffy and 6-jiffy cells and every step uses the same PAL and NTSC hold.

## 2026-11-29 — Four-pixel scroll when a cell is too short to glide (0.37.3)

**What:** A Scroll cell with eight jiffies still glides one pixel. A cell with two to seven jiffies hops four pixels for the whole loop, instead of jumping a whole character. One jiffy stays on the whole-cell player. The one-pixel stutter was uneven time, not another character jump: a 45-jiffy cell had been split into waits of 6, 6, 6, 6, 6, 5, 5, and 5 jiffies, and on a PAL machine the 60 Hz jiffy clock does not land on 50 Hz frames. The player now counts television frames. `$02A6` selects the table. Every step of a cell is the same length: a 45-jiffy cell holds 5 PAL frames or 6 NTSC frames, so a 12-second loop of 16 rows runs about 12.8 seconds. The character copy still starts in the bottom border. GIF and preview stay on jiffies and stay whole-cell. Re-export after 0.37.3.
**Tested:** `node --test tests/fine-scroll.unit.mjs tests/backdrop-bands.unit.mjs tests/c128-export.unit.mjs` (18 pass). The hop test checks a 50 ms cell: left shows scroll 4 with the new screen, right holds the old screen until scroll returns to 0. The even-hold test runs an 8×8 up cell of 45 jiffies in py65 and checks six middle steps: NTSC gaps stay within 4000 cycles of 6 frames, PAL (`$02A6`=1) within 4000 cycles of 5 frames. VICE 3.7.1 PAL, same 8×8 up at 750 ms: 17 gaps between scroll-register writes were each exactly 6 jiffies, YSCROLL ran 0 then 7 through 1, and every write was on raster 252–264. An earlier 8×8 up at 100 ms (the four-pixel hop) moved by 0 pixels (82 IRQ samples) or 4 pixels (37). Physical C64 remains an owner follow-up.

## 2026-11-29 — Fine-scroll color move starts in the bottom border (0.37.2)

**What:** 0.37.1 still let the color move begin in the top border. On a 16×16 scroll that copy is 2048 cycles, so it sometimes ran into the picture and the bank flip showed for part of a frame. The color move now waits until raster 251 or later. Register writes still use the blank, and they leave raster 48–50 alone so they do not slip onto the first picture line. Re-export after 0.37.2.
**Tested:** `node --test tests/fine-scroll.unit.mjs tests/backdrop-bands.unit.mjs tests/c128-export.unit.mjs` (16 pass). The new test runs a 16×16 upward scroll at 750 ms per cell and checks every color move starts at raster 251 or later. VICE 3.7.1 PAL on the coral-cedar 16×16 up project: 240 IRQ samples moved by 0 pixels (199) or 1 pixel (40). Window recording: `vice-coral-zoom.mp4`. Physical C64 remains an owner follow-up.

## 2026-11-28 — Fine scroll stays in the vertical blank (0.37.1)

**What:** The 0.37.0 Scroll glide wrote the scroll register at a random raster line, and the character copy could land on a drawn frame. One frame leapt about a character and the next snapped back. The player now builds the next picture on a spare screen at `$8400`. Color RAM, the VIC bank flip, and every `$D011`/`$D016` write happen in the vertical blank. A color move over 2800 cycles stays on the whole-cell player. An 8×8 or 16×16 one-direction scroll still glides. GIF and preview stay whole-cell. Re-export after 0.37.1; an older disk keeps the leap.
**Tested:** `node --test tests/fine-scroll.unit.mjs tests/backdrop-bands.unit.mjs tests/c128-export.unit.mjs` (15 pass). VICE 3.7.1 PAL, 8×8 up, 160 IRQ samples: frame-to-frame shift was only 0 or 1 pixel (117 holds, 42 single steps). Window recording at 50 fps: `vice-fixed-zoom.mp4` and `vice-fixed-zoom-slow.mp4`. Physical C64 remains an owner follow-up.

## 2026-11-28 — Short landscape, help slice, build stamp, fine scroll, backdrop bands (0.37.0)

**What:** Short landscape (568×320 class) hides the title, turns Machine into an icon, and moves Project into the sidebar so Download, Play, and the drawing strip stay on one row. Help popovers moved to `editor/help-popovers.js`. The Project menu shows “Not a published build” until GitHub Pages injects the UTC time and short SHA. C64/C128 Scroll with original colors and no backdrop glides in `$D016`/`$D011` when each cell is at least eight jiffies; faster Scroll stays on the replay player. VIC backdrop animation uses eight raster bands when that player fits. Replay remains for every other effect. Combined-wave PAL/NTSC times were not measured: VICE is not installed here, so export limits are unchanged.
**Tested:** Unit tests for the stamp, help anchor, fine-scroll selection, and backdrop bands including a direct IRQ call and RUN/STOP during playback. Playwright phone workspace, layout version/stamp, cleanup help, fine-scroll download, and backdrop download on Chromium. Physical iPad and physical C64 remain owner follow-ups. Pages will keep serving the unpublished stamp until the repository’s Pages source is GitHub Actions.

## 2026-11-28 — Close diagonal wipe patterns

**What:** Owner closed Candidate B. Patterned wipe with Pattern **Diagonal** and a corner direction is the diagonal wipe. No new `wipePattern`, menu entry, or project field. Docs only.
**Tested:** Documentation change. Existing coverage stays in `tests/diagonal-scroll.spec.cjs`.

## 2026-11-28 — Diagonal wave in the Movement menu (0.36.2)

**What:** Owner approved the longitudinal diagonal-wave preview. Movement menu **Diagonal wave** (`diagonal-wave`). Cells slide along Up left, Up right, Down left, or Down right. Saved projects accept only those four directions. C64 export uses the existing sampled-frame player (no procedural profile). App **0.36.2**.
**Tested:** `node --test tests/diagonal-wave-longitudinal.unit.mjs tests/project-validation.unit.mjs` (33 pass). Chromium `tests/diagonal-wave-longitudinal.spec.cjs` (3 pass: menu, GIF/ZIP/PRG/D64 bytes, py65 frame 0, persistence) and `tests/diagonal-wave.spec.cjs` (3 pass: existing sideways wave unchanged). iPad WebKit is for CI. Full VICE PAL/NTSC for this effect is still open.
**CI fix:** focused browser jobs install py65 only for specs listed in `PY65_SPECS`. The new spec is on that list, and `animation-frames.js` changes reselect it.

## 2026-11-27 — Release 0.36.1: Machine menu fix (#216)

**What:** Patch bump (0.36.0 → 0.36.1). #216: with the **Machine** menu open, the **?** Help button's enlarged tap area (from #207, Raskin L3) covered the menu, so taps on **Machine**, **Display palette** and **Cell shape** opened Help instead. The button is positioned again, so its tap area stays 6 px around it. Also since 0.36.0: `package.json` version aligned (#214); roadmap gained untracked tasks (#215, docs only).  
**Tested:** #216 CI passed on Chromium, iPad touch and iPad portrait, including the new `menu-hit-targets.spec.cjs`. Not yet checked by tap on a physical iPad.

## 2026-11-25 — Release 0.36.0: Raskin review batch 2 and full-suite repair (#207, #209, #211, #212)

**What:** Minor bump (0.35.30 → 0.36.0) for user-visible changes since 0.35.30.
- **#207 Raskin batch 2:** H1 text entry in the fixed stage footer; M1/M2 routine status fades after 6 s, problems persist, save chip shows Saved / Not saved; M5 glyph panel docks at 1180 px; M4 Canvas commands grouped with Undo/Redo, named colors, Replace "To" defaults to brush ink, Recolor/Replace act on a selection; L1/L3/L4 two-finger tap Undo, hold Alt to pick, hold Space to pan, larger help targets.
- **#209 M3 one place per action:** Play/Pause only in the header ▶, Return to drawing only in the stage banner, brush ink only in the strip Ink popover; sidebar Colors section is now Background. L2 decision: two-tap corners stay opt-in behind Tap endpoints.
- **#211 fix:** GIF and frame ZIP honor Download → Animation background → White again (broken since 0.32.2 backdrop mattes).
- **#212 fixes:** pending two-tap shapes show Cancel and selection size again (since #185); Download no longer flashes shut with an invalid project name (since #182); canvas fit measures the frame border + padding (cells were slightly squashed); square-cell SVG writes `scale(2)` again. Test fixes: 60 s timeout for iPad WebKit projects, C64 lazy-loading race fixed, stale assertions updated.  
**Known:** `phone-workspace.spec.cjs` short-landscape test is `test.fixme` (568×320 layout leaves no canvas height; needs a compact layout).  
**Tested:** Full CI suite on #212 head 8bcce2f: unit, MCP, Chromium ×3, iPad touch ×3, iPad portrait ×3 all pass, no flaky retries. Not tested on physical iPad hardware.

## 2026-11-25 — Fix full-suite drift (branch fix/full-suite-drift)

**What:** Fixes found by the first full CI run in a while. (1) Pending two-tap shapes never showed Cancel or the selection size: since #185 the module's tool previews bypassed the `toolPreview` wrapper that refreshed the toolbar; `onPreviewFrame` now calls `updateToolPalette()`. (2) Opening Download with an invalid project name flashed the dialog shut: the #182 filename note called `projectStem()`, whose invalid-name side effects close the dialog; the note now reads the name without side effects. (3) Canvas fit used a fixed 22 px inset, smaller than the bevel border + padding, so CSS max-width/max-height squashed one axis (distorted cells; CRT couldn't grow); `fit()` now measures the frame's insets. (4) Square-cell SVG writes `scale(2)` again (`scale(sx sy)` only for CRT). Tests: builtin checks the Paint menu's inert/aria-disabled lock (`#paint` is a `<summary>` since H3); CRT test compares aspect ratio instead of a pixel threshold.  
**Known, not fixed:** `phone-workspace.spec.cjs:33` (568×320 short landscape): header and strip wrap to 225 px, leaving the canvas ~0 px once the selection dock appears; failing for 40+ commits; needs a compact short-landscape layout design.  
**Tested:** Local Chromium (Playwright 1.63 via shim; specs needing pngjs/omggif/adm-zip only partially). Full CI run on the PR.

## 2026-11-24 — Fix: GIF/frame ZIP ignored Animation background White (branch fix/gif-white-background)

**What:** Since #128 (0.32.2 backdrop mattes), `indexedFrame` wrote the canvas color index into every non-glyph pixel, so **Animation background → White** exported the canvas color in GIF and frame ZIP. Non-matte paper pixels use palette slot 0 again (White, the frame's canvas color, or transparent); spatial backdrop mattes still paint per cell.  
**Tested:** `color-animation.spec.cjs` failed on unmodified main (probe #210, Chromium); see PR CI for the result after the fix.

## 2026-11-23 — Text entry in the stage footer (0.35.30, branch ui/text-entry-footer)

**What:** Closes the remaining Raskin H1 gap. On tablet/desktop the Text tool's entry moves into the fixed stage footer as a one-line box with status and Apply/Cancel (hint hidden while Text is active), so choosing Text no longer resizes the canvas. Phones keep the multi-line panel in its original position.  
**Tested:** Chromium: `canvas-space` (Text now in the tool loop, typing keeps geometry), `alphanumeric-entry` pass; `phone-workspace` two failures reproduce on main here. WebKit/iPad: CI.

## 2026-11-23 — Docs after remote branch cleanup

**What:** Only `main` remains on the remote. Living docs no longer tell readers to check out deleted branches. Cell-editing spike points at PR #169. Modularization queue records slices 1–3 shipped; next extract is the download shell. Machine-modes roadmap heading marked shipped. Historical log lines that name old branches are unchanged.

## 2026-11-23 — Portrait lessons + paint_tone_map (branch claude/mcp-improvements-plan-qfvqv2)

**What:** Three original portrait studies (noir split light on C64, cel-shaded Plus/4, textured old fisherman on C64) after reading the reference faces. The petscii-draw skill gains a Portraits section (type the face as a tone map, flat skin bands, large eyes with one catchlight, expression from brows and mouth, texture by engraving with inverse glyphs 227/205/206/221). New MCP tool `paint_tone_map` (`src/tone_map.py`); protocol tool cap 43 → 44.  
**Tested:** MCP tests incl. `tests/test_tone_map.py` (legend and offsets, transparent cells, one undo step, smooth-edge corners, atomic rejection of ragged rows, unknown characters, oversize maps and bad legends). Editor unchanged.

## 2026-11-23 — Visible tool options and one hint grammar (0.35.29, branch ui/visible-tool-options)

**What:** Raskin review H3. Paint/Pick/Fill triggers keep their own icon; a non-default option shows a corner badge (square/drop/bar) and extends the accessible name. Previously Paint and Fill ink-only showed the identical droplet. Canvas hint now always reads `Tool · option · ink · action` (Paint name restored, Line/Rectangle/Text include ink). Merged to main via #196 → #199; this entry and the 0.35.29 version were lost in that merge and restored separately.  
**Tested:** CI on #196 (Chromium, iPad touch, iPad portrait, unit, MCP) passed; locally `node --test tests/*.unit.mjs` 230/230 with py65 1.2.0; Chromium `tool-options-visible.spec.cjs` passes.

## 2026-11-23 — Consistent preview mode (0.35.28, branch ui/consistent-preview)

**What:** Raskin review H2. Paint/Pick/Fill menu triggers (`aria-disabled`) now dim like the other drawing tools during read-only preview. Rule made explicit: tools are off; history edits (ink, glyph, Undo/Redo, Canvas actions) return to drawing and the status says "Returned to drawing". Stage hint during preview names the rule. Review correction: Fill was already inert in preview; the earlier exit came from Undo.  
**Tested:** Chromium: new `preview-consistency.spec.cjs` passes; `stage-hint.unit.mjs` 5 pass; animation-glossary, canvas-space, workspace, drawing-tools, editor, 6581-theme, download-preview: 58 passed (`cleanup` two-tap failure reproduces on main in this environment). WebKit/iPad not run locally; `animation.spec` needs `omggif` (unavailable offline).

## 2026-11-23 — Stable stage layout (0.35.27, branch ui/stable-stage-layout)

**What:** Raskin review H1. Tablet/desktop stage chrome no longer moves with state: fixed status/dimension slots keep zoom/grid/symmetry in place; the preview banner overlays the stage bar (`#stageCanvasView` inert during preview); hint and selection actions share one fixed footer row; the Download dialog has a fixed height with tabs above the columns. Phones and short landscape keep the previous reclaim behavior. Text entry panel still inserts a row (follow-up).  
**Tested:** Chromium (system Chrome 1.63 runner, local pngjs shim): `canvas-space` 7 passed incl. new stability tests at 810×1080, 1080×810, 1180×820, 820×1180, 1440×900; 44 non-GIF/ZIP specs: no new failures vs main (34 failures reproduce on main in this environment: C64/D64 emulator specs, two phone specs). WebKit/iPad not run locally.

## 2026-11-23 — Measured TED palette (0.35.26, branch claude/mcp-improvements-plan-qfvqv2)

**What:** `plus4-colors.js` builds the 121 Plus/4 colours from measured TED parameters (Colodore values as used by VICE `ted-color.c`, converted like VICE `video-color.c`) instead of unit-length Pb/Pr on linear luma. The old table clipped: 98 of 120 per-hue entries distinct, 239 channels at 0/255. Now 120 distinct, luma rises per hue. Affects Plus/4 drawing, picker, exports, animation and MCP. Release **0.35.26**.  
**Tested:** `node --test tests/*.unit.mjs` 228 pass (new palette test fails on 0.35.25); Chromium `machine-modes` + `ui-theme` 21 passed; MCP tests OK; `smoke/editor_parity.py` 28 comparisons, 0 mismatches. WebKit not run locally.

## 2026-11-23 — MCP shading tools (branch claude/mcp-improvements-plan-qfvqv2)

**What:** `gradient_fill`, `shade_shape` and the `petscii://colors/ramps/{machine}` catalog in `agents/petscii-preview/src/shading.py`, from the shading studies; `pgl_cli.mjs color-luminance`. Skill file gains the shading and mirror-symmetry lessons and points to the tools. Tool cap in the protocol test raised from 41 to 43.  
**Tested:** MCP unit and protocol tests (including `tests/test_shading.py`: monotonic ramps on all machines, ordered gradient rows, one undo step, validation, lit side brighter, one specular cell, no quadrant spikes, opaque shapes, seam-free cylinders, TED inks); demo render `out/workspace/shading-tools-demo.png`. Editor unchanged.

## 2026-11-23 — Mirror glyph partners pair both ways (0.35.25, branch claude/mcp-improvements-plan-qfvqv2)

**What:** The one-pixel-shift match only worked one way, so top↔bottom copies of 105 and 95 kept their glyph (v[233]=95 but v[95]=-1). `glyph-mirror.js` now pairs partners back, so reflecting twice restores the shape. Found while drawing symmetric art with the MCP.  
**Tested:** `tests/glyph-mirror.unit.mjs` 8/8 incl. new *reflecting twice restores the shape* (fails on 0.35.24); MCP tests; Chromium editor spec.

## 2026-11-23 — Mirror glyph shapes for Symmetry (0.35.24, branch claude/mcp-improvements-plan-qfvqv2)

**What:** Symmetry popover gains **Mirror glyph shapes** (`#symMirror`, project `mirrorGlyphs`): reflected copies use the glyph whose pixels mirror the brush glyph, from the active machine's sheet (`glyph-mirror.js`; exact flip, else one-pixel-shifted flip). MCP `set_tool_state(mirror_glyphs)` uses the same tables through `pgl_cli.mjs mirror-tables`. Release **0.35.24**.  
**Tested:** `tests/glyph-mirror.unit.mjs` 7/7; Chromium editor/layout/drawing-tools/tool-mode/6581 specs 26 passed, 1 failed (*project JSON save and reload round-trip*, fails identically on unmodified code locally); MCP 63 tests OK; `smoke/editor_parity.py` 28/0. WebKit not run locally.
**Also fixed:** opening a project or importing text at the current canvas size left the canvas and text panel stale (`fit()` skips redraw when the size is unchanged since #184); `applyProject` and text import now call `redraw()`. Regression: `editor.spec.cjs` *project JSON save and reload round-trip* (was failing on main) and new *same-size text import redraws the canvas* (fails without the fix).

## 2026-11-22 — Crisp CRT still PNG + petscii-preview MCP rebuild (0.35.23, branch claude/mcp-improvements-plan-qfvqv2, PR #186)

**What:** Still PNG draws glyph pixels directly (`stillPngPixels`) with the GIF/ZIP/video sampling rule instead of rasterizing the SVG; CRT stills no longer anti-alias (blurred edges, striped solid blocks). Same PR rebuilds the `agents/petscii-preview` MCP server (safety, machine-correct exports, typed tools, previews, docs). Release **0.35.23**.  
**Tested:** `tests/machine-modes.spec.cjs` *CRT still PNG is crisp* (Chromium; fails on the old code with 6 extra blended colours, passes now); PNG-related specs on Chromium: 101 passed, 9 failed identically on the unmodified editor (local Chromium build newer than pinned Playwright); MCP: 58 tests on Python 3.12/3.13; `smoke/editor_parity.py` 28 comparisons, 0 mismatches including CRT stills. WebKit not run locally.

## 2026-11-19 — Canvas replace UX (0.35.15, branch cursor/canvas-replace-ux-6ab6)

**What:** Merged PR #178 (v0.35.14). Replace ink in Canvas tools uses palette swatches (like brush ink), not selects. Glyph pick for replace keeps or restores the Canvas popover after each choice.  
**Tested:** `tests/magic-replace.spec.cjs` Chromium.

## 2026-11-19 — Polish + Tier B #3 (0.35.14, branch cursor/track3-polish-tierb-6ab6)

**What:** Stage **Grid** label; animation derived-frame summary; Colors **?** $D020/$D021 note; Canvas size sidebar title; line/rect/select stage hints. Added [owner-program-queue.md](../docs/owner-program-queue.md) and [modularization-slices.md](../docs/modularization-slices.md) for polish → #3 → #1 → #2 → #7 plan.  
**Tested:** `tests/canvas-view.spec.cjs` Chromium 7/7.

## 2026-11-16 — Pick/Fill toolbar polish and screenshot smoke (0.34.1)

**What:** Uniform 44px Pick/Fill triggers and mode options; redrawn mode icons; `smoke/tool-mode-screenshots.mjs` + workflow artifact upload; `tests/tool-mode-screenshots.spec.cjs` in focused CI. Release **0.34.1**.  
**Tested:** Chromium `tool-mode-screenshots`, `drawing-tools`; `node smoke/tool-mode-screenshots.mjs` (desktop).

## 2026-11-16 — Canvas pick and split fill menus (0.34.0)

**What:** **Pick** and **Fill** use horizontal sub-menus (glyph+ink / glyph-only / ink-only fill; ink / glyph / background pick). Preview locks mode menus via `inert`. Release **0.34.0**.  
**Tested:** `tests/drawing-tools.spec.cjs` (Chromium 8/8); `tests/canvas-space.spec.cjs` (Chromium).

## 2026-11-16 — Project naming regressions (#66) (0.33.4)

**What:** Native export filenames in tests match `{stem}-{machine}-still|animation-{W}x{H}`; Project menu panel uses fixed viewport anchoring so it stays on-screen at 200% root font (iPad layout spec). Release **0.33.4**.  
**Tested:** `tests/project-naming.spec.cjs`, `tests/project-save.spec.cjs` (Chromium 14/14).

## 2026-11-16 — Roadmap #66 validation snapshot

**What:** `docs/roadmap.md` records Chromium results for `project-naming` + `project-save` (11/14 pass; export filename sweep and 200% text layout still failing).  
**Tested:** `npx playwright test tests/project-naming.spec.cjs tests/project-save.spec.cjs --project=chromium`.

## 2026-11-16 — Physical checklist: backdrop preview rows

**What:** `docs/physical-device-checklist.md` adds iPad steps for Animation **Backdrop** Play and Download preview parity; spot check notes VIC/TED native block-paper (optional hardware).  
**Tested:** Documentation only.

## 2026-11-16 — VDC backdrop expectations in UI (0.33.3)

**What:** C128 80-col **Machine** help and an Animation **Backdrop** note explain that backdrop waves appear in preview/raster exports only; native VDC PRG/D64 keeps empty cells blank (no block-paper). Release **0.33.3**.  
**Tested:** `node --test tests/app-version.unit.mjs`; `tests/project-defaults.spec.cjs` (version label).

## 2026-11-16 — VICE Plus/4 backdrop host smoke

**What:** `tests/vice-hosts.integration.mjs` adds an optional xplus4 case: empty cells with `plus4-field` become block 160 + TED attribute mattes after `prepareNativeBackdropFrames`, matching native export. Requires `VICE_EXECUTABLE` and `VICE_DATA_DIR` (`npm run test:vice:hosts`).  
**Tested:** Not run in CI (opt-in host test).

## 2026-11-16 — GitHub Pages version check (0.33.2 live)

**What:** Verified production `app-version.js` serves **0.33.2** (`curl https://funkatron.github.io/petscii-graphics-lab/app-version.js`). Matches `main` after backdrop preview matte (PR #132). No app bump — documentation only.  
**Follow-ups:** Split into separate PRs for MCP Plus/4 backdrop smoke, VDC backdrop UI note, optional VICE Plus/4 backdrop host test, project-naming roadmap (#66), and physical-device backdrop checklist rows.

## 2026-11-16 — Backdrop matte in download preview (0.33.2)

**What:** `artworkPreview` paints `backgroundMatte` so backdrop spatial waves show in the Download animation preview (and centered native tab). Release **0.33.2**.  
**Tested:** `tests/backdrop-parallax.spec.cjs` (new preview case).

## 2026-11-16 — Plus/4 backdrop block paper (0.33.1)

**What:** Shared `native-backdrop-export.js` (`prepareNativeBackdropFrames`); Plus/4 native download uses the same empty→block 160 path as VIC; docs and export help. Release **0.33.1**.  
**Tested:** `node --test tests/c64-backdrop-blocks.unit.mjs tests/plus4-backdrop-blocks.unit.mjs`.

## 2026-11-15 — Backdrop brightness + C64 block paper (0.33.0)

**What:** `fieldBrightness` (10–100%) remaps backdrop mattes by palette luminance; VIC native export paints empty cells as block 160 with `backgroundMatte` color RAM (`prepareC64BackdropFrames`, `buildNativeExportFrames`). Release **0.33.0**.  
**Tested:** `node --test tests/backdrop-brightness.unit.mjs tests/c64-backdrop-blocks.unit.mjs`.

## 2026-11-15 — Independent backdrop wave controls (0.32.2)

**What:** Backdrop spatial ramps use `fieldWaveDirection`, `fieldWaveShape`, `fieldWaveLength`, and `fieldWaveAmplitude`, separate from cell `colorWave*`. Backdrop fieldset shows wave direction/waveform/wavelength/height when Backdrop is on; `fieldDirection` is labeled play direction (forward/reverse along the ramp). Legacy projects copy `colorWave*` into `fieldWave*` on load. Release **0.32.2**.  
**Tested:** `node --test tests/backdrop-parallax.unit.mjs tests/project-validation.unit.mjs tests/project-defaults.spec.cjs` (unit); `tests/animation.spec.cjs` (Chromium, defaults).  
**Touched:** `project-validation.js`, `animation-frames.js`, `index.html`, `docs/maintainer-reference.md`, `agents/petscii-preview/*`, tests.

**Docs follow-up:** `index.html` animation help and `README.md` preview section explain independent Color vs Backdrop wave rows.

## 2026-11-15 — Spatial backdrop ramps (0.32.0)

**What:** Every backdrop ramp paints a per-cell `backgroundMatte` in preview and raster exports. Wave, raster, plasma, and bonfire match cell-color spatial rules; **Color cycle** and **Warm glow** backdrops add wave bands on the paper via the color-wave knobs (cell cycle/glow unchanged). Border lead still uses the scalar `background`/`border` step. Release **0.32.0**.  
**Tested:** `node --test tests/backdrop-parallax.unit.mjs tests/stacked-backdrop.unit.mjs tests/app-version.unit.mjs`.  
**Touched:** `animation-frames.js`, `index.html`, `docs/maintainer-reference.md`, `tests/backdrop-parallax.unit.mjs`, `app-version.js`, `package.json`.

## 2026-11-15 — Agent log catch-up and MCP backdrop docs

**What:** Logged missing **0.31.0** release notes. Corrected the **0.30.0** entry to describe historical behavior (superseded by stacking in 0.31.0). MCP bridges now pass `backgroundEffect` / backdrop ramp fields through `animation-source.mjs`; `list_effects` exposes `backgroundEffects` and `fieldRamps`; README documents stacked layers and `backgroundEffect` instead of `colorEffect: field` for new JSON.  
**Tested:** `node agents/petscii-preview/export_animation.mjs --list-effects` and `--plan-only` with stacked backdrop; `node --test tests/project-validation.unit.mjs tests/stacked-backdrop.unit.mjs`.  
**Touched:** `.cursorrules/agent-log.md`, `agents/petscii-preview/README.md`, `animation-source.mjs`, `export_animation.mjs`, `pgl_cli.mjs`, `src/project_io.py`, `src/server.py`, `tests/test_pgl_mcp_smoke.py`.

## 2026-11-15 — Stack movement, color, and backdrop (0.31.0)

**What:** Movement, cell Color, and Backdrop animate together with independent `motionCycles`, `colorCycles`, and `backgroundCycles`. Projects save `backgroundEffect: 'none' | 'field' | 'plus4-field'`; legacy `colorEffect: 'field'` / `plus4-field` migrates in `normalizeAnimation()`. Release **0.31.0**.  
**Tested:** `node --test tests/stacked-backdrop.unit.mjs tests/project-validation.unit.mjs`; `tests/stacked-backdrop.spec.cjs` (Chromium).  
**Touched:** `project-validation.js`, `animation-frames.js`, `index.html`, `README.md`, `docs/maintainer-reference.md`, `tests/stacked-backdrop.*`, `tests/project-validation.unit.mjs`, `app-version.js`, `package.json`.

## 2026-11-15 — Backdrop animation section (0.30.0)

**What:** Animation panel gained a fourth **Backdrop** fieldset (`#backdropEffect` + ramp controls). Backdrop left the Color animation list. At 0.30.0 saves still used `colorEffect: field` on disk and the UI kept Color and Backdrop mutually exclusive — **0.31.0** moved backdrop to `backgroundEffect` and enabled stacking. Release **0.30.0**.  
**Tested:** `tests/backdrop-parallax.spec.cjs`, `tests/animation-layout.spec.cjs` (Chromium).  
**Touched:** `index.html`, `README.md`, `docs/maintainer-reference.md`, `tests/backdrop-parallax.spec.cjs`, `tests/animation-layout.spec.cjs`, `app-version.js`, `package.json`.

## 2026-11-15 — Backdrop ramp palette expansion (0.29.0)

**What:** Backdrop **Ramp** can step the shared background through every color-animation palette except Backdrop and Inverse: color cycle, warm glow, rainbow wave, raster bars, plasma, bonfire (`FIELD_RAMPS`). Plus/4 maps to the matching TED ramps. Release **0.29.0**.  
**Tested:** `node --test tests/backdrop-parallax.unit.mjs`; `tests/backdrop-parallax.spec.cjs` (Chromium).  
**Touched:** `project-validation.js`, `animation-frames.js`, `index.html`, `README.md`, `docs/maintainer-reference.md`, `tests/backdrop-parallax.*`, `app-version.js`, `package.json`.

## 2026-11-15 — Expanded animation cycle speed selectors

**What:** Movement and Color cycle selects now offer 1, 2, 3, 4, 5, 6, 8, 10, 12, 14, and 16× per loop from shared `ANIMATION_CYCLES`. UI options are built at startup; validation and MCP export metadata follow the same list. Editor release **0.28.0** (`app-version.js` + `package.json`) shows as **Version 0.28.0** in the header and Project menu.  
**Tested:** `node --test tests/project-validation.unit.mjs tests/app-version.unit.mjs`; `tests/cycles.spec.cjs` (Chromium).  
**Touched:** `project-validation.js`, `app-version.js`, `package.json`, `index.html`, `README.md`, `docs/maintainer-reference.md`, `AGENTS.md`, `tests/cycles.spec.cjs`, `tests/project-validation.unit.mjs`, `tests/layout.spec.cjs`, `tests/app-version.unit.mjs`.

## 2026-11-15 — Animation export progress bar and frame counter

**What:** GIF, video, and frame-ZIP exports again show `Rendering …: n / total` in the download dialog plus a themed progress bar. The stage mirrors the same text and bar when the download panel is closed. `setStatus` no longer clears `#downloadStatus` during an active export (regression from the download-dialog split).  
**Tested:** `tests/download-actions.spec.cjs` (5 cases, Chromium).  
**Touched:** `index.html`, `styles/editor.css`, `tests/download-actions.spec.cjs`, `README.md`.

## 2026-11-15 — Declare the package as an ES module

**What:** `package.json` now has `"type": "module"`. The `.js` sources already use `import`/`export`, and CommonJS stays in `.cjs`. Node 24 validates without the line, then warns and reparses. The declaration matches the files.  
**Touched:** `package.json`.

## 2026-11-15 — PETSCII shading glyphs in the drawing skill

**What:** The drawing skill now says a finished picture shades with glyphs, not a field of solid 160. Checker 102 is the mid tone, diagonals 77 and 78 brush a slope, halves and quarters are the steps toward black, and a region repeats one of those. The RoboCop profile was repainted that way through the preview MCP.  
**Touched:** `.cursor/skills/petscii-draw/SKILL.md`. The picture stays in `agents/petscii-preview/out/`.

## 2026-11-15 — Preview tools use the home-built Node 24

**What:** Node bridges and project validation call `~/build/node24/node-v*/out/Release/node` (v24.22.2) when that binary is present. `PGL_NODE` overrides it. `run-mcp.sh` puts that directory first on `PATH`. The older Cursor-agent pin is no longer the fallback.  
**Tested:** `find_node()` prints the Release binary and `v24.22.2`. Drawing and MCP smoke tests passed (6).

## 2026-11-15 — PETSCII preview MCP in the repo

**What:** `agents/petscii-preview` is tracked so someone else can paint, render, and export. The virtualenv and `out/` stay ignored. `.cursor/mcp.json` starts `run-mcp.sh`. The drawing skill is `.cursor/skills/petscii-draw`.  
**Tested:** drawing unit test and the MCP smoke tests after `pip install -r agents/petscii-preview/requirements.txt`.  
**Touched:** `agents/petscii-preview`, `.gitignore`, `.cursor/mcp.json`, `.cursor/skills/petscii-draw/SKILL.md`. `setup-venv.sh` creates the virtualenv and installs `requirements.txt`. The drawing skill studies `examples/IMG_0343` through `IMG_0360` before a picture is painted.

## 2026-11-14 — Screen look

**What:** Colors → Screen is None, Monitor, Television, Green, or Amber. Monitor and television keep the painted colors, with a thin scanline, a small glow, and a slight red/blue shift. Green and amber are one phosphor: luminance becomes that color, with the same scanline and glow and no color shift. The canvas and PNG, GIF, video, and frame ZIP use it. SVG, PRG, and D64 stay clean.  
**Tested:** `node --test tests/screen-look.unit.mjs`. None is unchanged, the scanline stays readable, television fringes farther than monitor, green and amber hit their phosphor peaks, a brighter ink stays brighter, a one-color tube does not split red and blue, and PRG/D64 bytes ignore the setting. Chromium `tests/screen-look.spec.cjs`: Monitor darkens a glyph row on the canvas, the project saves `monitor`, and the PRG matches Screen set to None.  
**Touched:** `screen-look.js`, `index.html`, `project-validation.js`, README, roadmap, maintainer reference, `tests/screen-look.unit.mjs`.

## 2026-11-14 — Backdrop and Parallax

**What:** Backdrop (`field` / `plus4-field`) steps the shared background on the color-cycle or warm-glow ramp, forward or reverse, with a border lead of 0, 1, 2, or 4. C128 80-col keeps the border equal to the background. Parallax groups cells by ink or glyph, with spread and same/opposite travel. Preview, GIF, video, and ZIP use the animated fill. Native PRG/D64 still write one background. Roadmap puts new animations and shaders first and parks the case frame under REU.  
**Tested:** `node --test tests/backdrop-parallax.unit.mjs` and Chromium `tests/backdrop-parallax.spec.cjs` plus `tests/project-defaults.spec.cjs`. Knobs persist, invalid values fail the load, the GIF fill follows the ramp, and preview leaves the source grid unchanged. `tests/plus4-colors.unit.mjs` treats `plus4-field` as a backdrop, not a cell-color cycle. Full `node --test tests/*.unit.mjs` passed (152). Canvas shader looks are not defined and are not in this change.  
**Touched:** `animation-frames.js`, `project-validation.js`, `plus4-colors.js`, `index.html`, `styles/editor.css`, README, roadmap, machine-modes, maintainer reference, new unit and browser tests.

## 2026-11-14 — VICE smoke for Plus/4 and C128 80-col

**What:** Optional `npm run test:vice:hosts` autostarts one Plus/4 still and one C128 80-col still. It checks TED screen, attributes, and `$FF19`, or VDC screen and attributes, then pokes STKEY `$91` and expects `READY.`. The C64 `test:vice` suite is unchanged. Not part of browser CI.  
**Touched:** `tests/vice-hosts.integration.mjs`, `package.json`, `docs/vice-validation.md`, `docs/c64-output.md`, `docs/machine-modes.md`, maintainer reference.

## 2026-11-14 — TED color text grid

**What:** Plus/4 Include colors in text writes `PETSCII-GLYPHS` v3 with two-digit TED inks `00`–`78`. v1 and v2 files are unchanged. A v2 grid opened on Plus/4 still remaps onto TED. A v3 grid opened on VIC or VDC remaps with `tedInkToC64`. Color RAM stays VIC-only.  
**Touched:** `text-grid.js`, `index.html`, `tests/text-grid.unit.mjs`, `tests/machine-modes.spec.cjs`, machine-modes, maintainer reference, roadmap, README.

## 2026-11-14 — MACHINE id cleanup

**What:** Production host checks use `MACHINE` and `isTedMachine` / `isVdcMachine`. Emitted ids are unchanged. HTML options, the pre-module boot map, and test fixtures stay the string ids.  
**Touched:** `c64-export.js`, `plus4-export.js`, `c128-vdc-export.js`, `project-validation.js`, `animation-frames.js`, `ui-themes.js`, `index.html` comment, roadmap, machine-modes.

## 2026-11-14 — Cell shape Phase B (CRT rasters)

**What:** PNG, SVG, GIF, video, ZIP frames, and the download preview use the same Square/CRT cell shape as the editor. VIC/TED CRT is 5×6; VDC is 5×12. Full-screen presets land on 400×300 and 800×600 at PNG scale 1. Native PRG/D64 stay square-cell.  
**Touched:** `index.html`, machine-modes spec, AGENTS, machine-modes, roadmap, cell-aspect brief.

## 2026-11-14 — Memory DRY + TED bank‑1 authenticity + readiness smoke

**What:** TED atlas rebuilt from authentic **2 KB** kernal chargen (1 KB upper + 1 KB lower; HW inverse per bank). Prior 4 KB extract had pulled KERNAL into bank 1. `plus4-export` / `c128-vdc-export` import `nativeMemoryLimit()`. Readiness smoke asserts Plus/4 `60,671` and C128 80-col `58,109` in the download panel. Glyph helper stays in `tests/`.  
**Touched:** `scripts/build_glyphs.py`, `assets/ted-glyphs.svg`, `tests/ted-glyphs.unit.mjs`, `tests/glyph-svg-bits.mjs`, `.cursorrules/c64-ted-glyph-diff.md`, `plus4-export.js`, `c128-vdc-export.js`, `tests/machine-modes.spec.cjs`, `scripts/ci-select-tests.cjs`, maintainer-reference / roadmap.

## 2026-11-14 — Cell shape Square / CRT (editor Phase A)

**What:** `#workspaceCellAspect` in Machine menu; device pref; `fit()` uses VIC/TED 5∶6 or VDC 5∶12 for CRT. Native PRG/D64 and rasters unchanged.  
**Touched:** `machine-modes.js`, `index.html`, machine-modes unit/spec, AGENTS/roadmap/machine-modes docs.

## 2026-11-14 — CI: py65 for c64/unified focused specs

**What:** Focused runs that touch `tests/c64.spec.cjs` / `unified.spec.cjs` need py65; expand `PY65_SPECS` beyond the old export-only list.

## 2026-11-14 — Inverse pulse → Color animation

**What:** Moved Inverse pulse from Movement into Color (`colorEffect:'inverse'`). Legacy `effect:'inverse'` migrates on load. Stacks with true movement; no longer stacks with other color ramps.  
**Touched:** `project-validation.js`, `animation-frames.js`, `index.html`, animation/c64/unified/frames/cell-colors tests, roadmap/README/maintainer-reference.

## 2026-11-14 — CI: install FFmpeg when video specs are focused

**What:** Focused Playwright could select `animation-controls` (via `project-validation.js`) without installing `ffprobe`/`ffmpeg`. Selector now emits `ffmpeg`/`py65` tool flags; workflow installs them separately.  
**Touched:** `scripts/ci-select-tests.cjs`, `.github/workflows/ci.yml`, `tests/ci-selection.unit.mjs`.

## 2026-11-14 — Cell aspect: PRG stays hardware-true

**What:** Owner: do **not** change aspect ratio in native PRG/D64. Cell shape is editor (+ optional raster) only.  
**Updated:** [cell-aspect-toggle.md](./cell-aspect-toggle.md), `docs/roadmap.md`.

## 2026-11-14 — Cell aspect / CRT proportion toggle research

**What:** Exploration only — square vs CRT cell shape for editor (and optional exports). VIC/TED **5∶6**, VDC **5∶12**; control in `#machineMenu`; device pref; default square.  
**Saved:** [cell-aspect-toggle.md](./cell-aspect-toggle.md). Linked from `docs/roadmap.md`.

## 2026-11-14 — Application-like UI IA implementation

**What:** System/Project/Editor header groups; sidebar “Editor settings”; Machine persistence (missing → keep current; New Project writes current); import cross-links; compact save status; Animation settings from preview banner.  
**Docs:** `docs/ui-review.md`, README Find a control, `docs/machine-modes.md` Persistence, roadmap, maintainer-reference. Brief: [app-like-ui-ia.md](./app-like-ui-ia.md).

## 2026-11-14 — Application-like UI IA exploration

**What:** Exploration only — map chrome to System / Project / Editor / Modal layers; placement recs; open product questions; phased IA PRs.  
**Saved:** [app-like-ui-ia.md](./app-like-ui-ia.md).

## 2026-11-13 — C128 80-col (VDC) editor + native player

**What:** Machine `c128-80` with RGBI drawing (`vdc-colors.js`), 80×25 canvas, VIC↔VDC ink remap, C64 glyph atlas. Native PRG/D64 via `c128-vdc-export.js` (`$1C01`, VDC `$D600` handshake, restore pre-RUN 40/80 on STOP). `MACHINE` / `INDEX_SPACE` constants in `machine-modes.js` and new/touched 80-col paths; repo-wide literal cleanup and non-square cell aspect left as follow-ups.

**Touched:** `vdc-colors.js`, `c128-vdc-export.js`, `machine-modes.js`, `glyph-map.js`, `ui-themes.js`, `project-validation.js`, `text-grid.js`, `animation-frames.js`, `index.html`, docs, `tests/vdc-colors.unit.mjs`, `tests/c128-vdc-export.unit.mjs`, `tests/machine-modes.unit.mjs`, `tests/machine-modes.spec.cjs`, `tests/ui-themes.unit.mjs`.

**Tested:** `node --test` vdc-colors / c128-vdc-export / machine-modes / ui-themes (and related). Playwright Chromium via CI for machine-modes 80-col case. Manual VICE `x128 -80col` still open.

## 2026-11-13 — Plus/4 TED glyphs + native player

**What:** Plus/4 mode draws with `assets/ted-glyphs.svg` (TED ROM + hardware-inverse high halves). VIC↔TED switch remaps inks and glyphs (`glyph-map.js`) in one undo. Native PRG/D64 via `plus4-export.js` (`$1001`, TED ROM path; RAM charset `@$F000` when mixed banks). `tedToAttr`/`attrToTed`. Color RAM `.bin` still VIC-only.

**Touched:** `assets/ted-glyphs.svg`, `scripts/build_glyphs.py`, `glyph-map.js`, `plus4-export.js`, `plus4-colors.js`, `c64-export.js` (`basicSysStub` export), `index.html`, docs, `tests/glyph-map.unit.mjs`, `tests/plus4-export.unit.mjs`, `tests/machine-modes.spec.cjs`.

**Tested:** `node --test` glyph-map / plus4-export / plus4-colors / machine-modes / c128-export (pass). Playwright via CI.

## 2026-11-13 — Undo canvas redraw

**Cause:** `restore()` called only `fit()`; `fit()` early-returns without `redraw()` when size/`W×H` unchanged (ResizeObserver guard from #96).  
**Fix PR:** [#104](https://github.com/funkatron/petscii-graphics-lab/pull/104) — `fit();redraw();`. Plus/4 WIP also calls `selectActiveRom()` on restore.

## 2026-11-13 — C128 80-col (VDC) research

**Saved:** [c128-80col-research.md](./c128-80col-research.md). Recommend editor-first 80×25 + RGBI; reuse C64 atlas; native player later via `$D600` handshake. Open owner questions listed in that note.

## 2026-11-13 — Native C128 player

**What:** C128 machine downloads a native 40-col player (BASIC `$1C01` / SYS 7181), not GO64. Same VIC frame stream as C64; disables C128 IRQ editor VIC rewrites (`$D8`); mirrors `$D018`→`$0A2C`. UI tab renamed Native program; labels follow Machine. Bg still drives border.

**Touched:** `c64-export.js`, `index.html`, `tests/c128-export.unit.mjs`, `docs/c64-output.md`, `docs/machine-modes.md`, `docs/maintainer-reference.md`.

**Tested:** `node --test tests/c128-export.unit.mjs tests/machine-modes.unit.mjs` (pass; py65 still/emulate). Local Playwright skipped to limit RAM — rely on GitHub Actions.

## 2026-11-13 — TED palette row wrap

**What:** Black was cell 1 of an 8-column TED grid, so each chroma×luma band shifted and wrapped. Black now spans row 1 alone (one tile wide); chroma rows stay L0–L7. Sidebar + Brush ink popover share `.ted-grid`.

**Touched:** `styles/editor.css`, `tests/machine-modes.spec.cjs`, `docs/machine-modes.md`.

## 2026-11-13 — CSS legacy cleanup

**What:** Collapse dead early/override layers in `editor.css`; make `shell.css` geometry-first (drop color `!important` wars); unify pressed keys on `--key-active` / `--text-on-accent`. Keep shell.css separate for future theming.

## 2026-11-13 — Extract injected CSS to shell.css

**What:** Moved the runtime `createElement('style')` block from `index.html` into `styles/shell.css`, linked after `editor.css`. No visual change intended.

## 2026-11-13 — Wider sidebar for TED 8-across

**What:** Desktop sidebar 276→300px; mid-width 260→280px; overlay/popover caps 310→320px so Plus/4 TED rows keep eight flush tiles. VIC 4×4 only gets slightly larger swatches.

**Touched:** `styles/editor.css`, `index.html`, `tests/machine-modes.spec.cjs`.

## 2026-11-13 — CSS chrome cleanup

**What:** Token-first shell chrome under `html[data-ui-theme]`. Plus/4 charcoal locked; JS `applyMachineChrome()` no longer writes unused `--chrome-*` paints; dialog status / glyph keys / selects / symmetry use semantic tokens; ivory hex locks removed from injected `index.html` style.

**Touched:** `styles/editor.css`, `styles/README.md`, `machine-modes.js`, `docs/machine-modes.md`, `index.html`, unit + Playwright theme/machine specs.

**Tested:** `node --test tests/machine-modes.unit.mjs tests/ui-themes.unit.mjs` (pass). Local Playwright Chromium missing browsers — rely on GitHub Actions.
