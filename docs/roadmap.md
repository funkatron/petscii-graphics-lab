# Planned work

This page tracks requested work and completed milestones. For current controls, use the [user guide](../README.md).

## Project workflow — complete (issue #66)

Shipped on `main` (PR #163): **New Project** with confirm/Undo; 48×48 adjective–noun names (`project-naming.js`); shared export filenames with effect slugs and machine on PRG/D64 (`export-filename.js`). v3 adds optional `projectName` (PR #180 follow-up) so open/load restores the export stem.

**Validation:** `tests/project-naming.spec.cjs` and `tests/project-save.spec.cjs` green on Chromium and both iPad WebKit layouts in CI (2026-11-17).

## Agent drawing server (MCP) — complete

The `petscii-preview` MCP server ([user guide](../agents/petscii-preview/README.md), [plan and evidence](mcp-improvement-plan.md)) lets coding agents draw and export projects with the editor's glyphs, colours, timing, and native exporters for C64, C128 40/80-col, and Plus/4. It returns preview images, takes typed settings, and is configured for Claude Code (`.mcp.json`) and Cursor (`.cursor/mcp.json`).

**Validation:** 58 MCP tests in the **MCP server tests** CI job; local editor-parity check, 28 comparisons with 0 mismatches.

Found and fixed along the way: the editor's CRT still PNG was anti-aliased (blurred glyph edges, striped solid blocks); it now draws crisp pixels like the canvas and GIF/ZIP/video.

The example projects in `agents/petscii-preview/examples/` set their machine; the Plus/4 card uses TED glyphs and colours.

## Tier A cross-editor UX — complete

Shipped through **0.35.18**: reference overlay, scroller export copy, animation glossary, export filename `_` slugs, download filename preview, project `projectName` in v3 JSON. See [tier-a-ooda-plans.md](tier-a-ooda-plans.md) and [owner-program-queue.md](owner-program-queue.md).

## UI review (Raskin, November 2026) — shipped in 0.36.0

All findings in the [Raskin review](ui-review-raskin-2026-11.md) are fixed or decided: H1–H3, M1–M5 and L1/L3/L4 shipped (batch 1, then PRs #207 and #209). L2 decision: two-tap corners stay opt-in behind **Tap endpoints**.

- [ ] Evaluate M1–M5 on a physical iPad (the review's own next step): status fading, save chip, glyph dock at 1180 px, Canvas commands, one place per action.
- [ ] Try the new gestures on a device: two-finger tap to Undo; hold Space to pan and hold Alt to pick with a hardware keyboard.
- [ ] Evaluate the remaining mode costs in real drawing sessions before changing them ([UI review](ui-review.md#raskin-informed-follow-up--23-october-2026)): choosing a glyph selects Paint; broad edits end preview; Undo includes brush settings.

## Application-like UI — open product questions

Source: [`.cursorrules/app-like-ui-ia.md`](../.cursorrules/app-like-ui-ia.md) §4. Header grouping (System / Project / Editor) and the import cross-links have shipped. These decisions are still open and block that plan's structural phase:

- [ ] Machine: system-wide setting, or per project with a device default?
- [ ] Display palette: per project only, so opening another person's file never changes your default?
- [ ] Download: stay a header button, or become **Project → Export artwork…** with a one-tap shortcut?
- [ ] Animation: a soft Draw / Preview mode, or sidebar settings plus header ▶ as now?
- [ ] Background color: Colors section only, or a second chip beside **Ink** on the drawing strip?
- [ ] Import: one **Open / Import** place for project JSON, text grids and pasted text, or keep the current two homes?
- [ ] Device preferences (glyph codes, pin, Tap endpoints default): a dedicated preferences menu, or stay where they are?

Resolved: project name is saved in v3 projects (`projectName`); whole-drawing actions live in the Canvas menu (M4).

## Release and versioning

- [x] Show the UTC build timestamp and short Git SHA in the app, tracked separately from `APP_VERSION` and file-format versions. Done: `build-info.js` is stamped by `.github/workflows/pages.yml` and shown beside the version (`build-stamp.js`).
- [x] Keep `package.json` `version` equal to `APP_VERSION` (fixed in PR #214; it had stayed at 0.35.0 through 0.35.x).

## Current priorities

Reviewed **2026-11-16** after PETSCII editor landscape research, the real-hardware product gate, and the borrowings backlog.

| # | Track | One-line intent |
| ---: | --- | --- |
| 1 | **New animation types** | Next movement/color prototypes with **native PRG/D64** on real hardware |
| 2 | **REU support** — done 0.37.12 | C64 + REU and C128 extra RAM export, VICE-validated; C128 80-col extra RAM done 0.37.16 ([section](#c64-memory-expansion--reu-support--priority-2)) |
| 3 | **Animation & C64 follow-ups** | Capacity, VICE, physical checks, optional **player rewrite** |
| 4 | **Cross-editor UX & naming** | Petmate/Wizard/Marq workflows and familiar labels ([editor borrowings](editor-borrowings.md)) |
| 5 | **UI validation** | Physical iPad reach and larger text (automated pass largely done) |
| 6 | **Drawing & import** | Everyday tools beyond what #3 lifts from other editors |
| 7 | **Machine modes** | Extra VIC palettes; modes are shipped |
| 8 | **Editor modularization** | Split `index.html` for maintainability |
| 9 | **Canvas shaders** | Screen look on raster exports only |

1. **New animation types:** Backdrop and Parallax shipped; **deep research** for the next movement/color prototypes is in [animation types research](animation-types-research.md) (demoscene references + ranked candidates) and [other PETSCII editors](petscii-editors-landscape.md) (competitive context). **Ship only what can run as native PRG/D64** on real hardware ([product gate](animation-types-research.md#product-gate--real-hardware)); prioritize new creative effects over raw C64 capacity work. UX polish from other editors belongs in priority **#4**, not here.
2. **REU support:** moved up by the owner on 2026-12-10. Many new movements change every cell on every frame, so the standard player runs out of memory (for example, a 40 × 25 Kaleidoscope needs about 70 KB against 38,911 bytes). An optional REU-aware export keeps frames in expansion RAM and DMA-copies them into screen and color memory. Standard exports stay the default. See [C64 memory expansion / REU support](#c64-memory-expansion--reu-support--priority-2).
3. **Animation and C64 follow-ups:** capacity optimization, broader PAL/NTSC VICE validation, native export hardening, physical C64/storage checks, and—when a prototype needs hardware fidelity—a **native player rewrite** ([design note](native-player-rewrite.md)). Run **in parallel with #1** once prototypes are chosen (validation debt for shipped effects overlaps here).
4. **Cross-editor UX and naming:** adopt high-value ideas from [editor borrowings](editor-borrowings.md) and [PETSCII editors landscape](petscii-editors-landscape.md)—glyph-only/ink-only paint, reference overlay import, low-risk label changes (Movement, Backdrop effect, Native program (PRG)), animation glossary (procedural effects vs cel frames), scroller export copy. See [Cross-editor UX and naming](#cross-editor-ux-and-naming--priority-4).
5. **UI validation:** physical iPad finger reach and larger-text checks after the compact cleanup (Apple Pencil is out of scope). Overlaps the nomenclature pass in **#4** on device.
6. **Drawing and import usability:** typed entry and text-file import are implemented; line/rect/fill and replace-ink called out in **#4** land here when not tied to cross-editor parity. Evaluate further everyday drawing improvements (stamps, selection/move, motifs per [AGENTS.md](../AGENTS.md)).
7. **Machine modes / display palettes:** C64, C128 (40-col), C128 80-col, and Plus/4 are shipped. Extra VIC palettes (DeeKay, Frodo, CCS64, Pepto NTSC) stay later. See [machine modes](machine-modes.md).
8. **Editor modularization:** peel the large `index.html` script into native ES modules without a bundler or build step (static `import` for GitHub Pages). See [Editor modularization](#editor-modularization--planned).
9. **Canvas shaders (lowest):** the screen look is our own Monitor, Television, Green, and Amber treatment. Raster exports match the canvas. SVG, PRG, and D64 stay clean. See [Canvas shaders](#canvas-shaders--exploration).

### How the top four relate

- **#1** chooses *what moves* on the grid; every shipped effect needs a native story ([product gate](animation-types-research.md#product-gate--real-hardware)).
- **#2** gives large animations room on hardware with an optional REU, without changing standard exports.
- **#3** keeps *exports honest* on silicon (timing, bytes, VICE, physical)—and funds a [player rewrite](native-player-rewrite.md) when replay is not enough.
- **#4** makes the editor *feel familiar* to Petmate/Wizard refugees without diluting glyph authenticity or v3 project ids.

Research PRs may land documentation for #1–#4 together; implementation order should still respect the numbers above unless the owner reorders.

## Cross-editor UX and naming — priority #4

**Source of truth:** [editor-borrowings.md](editor-borrowings.md) (features, naming table, tier list). **Survey:** [petscii-editors-landscape.md](petscii-editors-landscape.md). **UI placement rules:** [ui-review.md](ui-review.md) follow-up #3.

**Tier A — implement or relabel first**

- [x] **Glyph-only / ink-only paint** (Wizard Shift, Petmate modes); Playwright stroke coverage (`drawing-paint-modes.spec.cjs`).
- [x] **Nomenclature pass (partial):** Movement label, Backdrop effect vs brush Background, Native program **(PRG)** tab; help glossary remains follow-up.
- [x] **Project naming (#66):** name pool, export effect + machine filename tags; see [tier-a-ooda-plans.md](tier-a-ooda-plans.md) for remaining Tier A order.
- [x] **Reference image overlay → PETSCII** (Marq/Petmate/Wizard); accuracy limits documented before ship — **OODA §1** (shipped by 0.35.18).
- [x] **Export copy:** scroller / native program labels when Scroll + PRG ([c64-output.md](c64-output.md) alignment) — **OODA §2** (shipped by 0.35.18).
- [x] **Animation glossary:** procedural effects vs cel frames — **OODA §3** (shipped by 0.35.18).

**Tier B — after Tier A or with #5**

- [x] **Magic replace** ink + glyph (**Colors → Whole drawing**, v0.35.4).
- [x] Line, rectangle polish; grid labeling (**Show grid** / **Grid** stage label) — v0.35.14.
- [x] **Show grid** label (retain center guides).
- [x] Optional animation **timeline** disclosure (derived frame count in Timeline & preview).
- [x] Krissz-style **$D020 / $D021** help (border vs background) in Colors **?**.

**Explicitly defer (document only):** layers, quarter-block grid, Ultimate 64 live port, SID ([editor borrowings](editor-borrowings.md) Tier B/C).

**Done when:** Tier A checkboxes green, README/help match new labels, iPad WebKit spot-check for changed Animation/Download strings.

**Cell editing:** Paused — see [cell-editing-ooda-plan.md](cell-editing-ooda-plan.md). The v0.35.3 spike ([PR #169](https://github.com/funkatron/petscii-graphics-lab/pull/169)) was reverted. Focus on zoom, selection, and procedural-friendly tools first.

## Editor modularization — planned

Most of the app still lives in one `index.html` module script; smaller areas already ship as separate `.js` files (`machine-modes.js`, exporters, `pointer-stroke.js`, and similar). A larger pass should shrink the monolith incrementally while keeping deploy as “open the repo on Pages.”

**Constraints**

- No npm build, Vite, or Webpack in the default workflow.
- Keep `index.html` as the shell: markup, styles, and a thin boot script that wires DOM to modules.
- Preserve static hosting: only standard browser ES modules and existing vendor ESM copies.

**Approach**

1. **Inventory** — list cohesive chunks still inline (canvas view/zoom/pan, drawing tools, download sheet, project persistence, animation preview chrome).
2. **Extract in slices** — one feature or subsystem per change, with focused Playwright or `*.unit.mjs` coverage where practical.
3. **Document contracts** — each module owns clear inputs/outputs; shared editor state stays explicit (imported store or passed context) instead of hidden globals.
4. **Maintain AGENTS guidance** — update “where the code lives” as modules move; avoid drive-by refactors unrelated to the slice.

**Algorithmic VIC research (optional prototypes)**

- [x] **Column-wave** in Movement menu ([column-wave-spike.md](column-wave-spike.md), [column-wave-native.md](column-wave-native.md)); procedural-v2 C64 for movement-only exports; py65 in CI, VICE optional (`vice-validation.md`).
- [x] **FLD blinds** in Movement menu ([fld-blinds-spike.md](fld-blinds-spike.md), [fld-blinds-native.md](fld-blinds-native.md)); procedural-v2 C64 for movement-only exports; py65 in CI, VICE optional.
- [ ] Keep **VSP/FLI/AGSP** as documentation-only unless requirements change.

**Checklist**

- [x] Agree the first module names in [modularization slices](modularization-slices.md): `editor/canvas-view.js`, `editor/drawing-tools.js`, `editor/stage-hint.js`.
- [x] Move canvas view (zoom, guides, pan) out of `index.html` (slices 1a–1b, **0.35.19–0.35.20**).
- [x] Move vector tool preview and stage-hint copy (slices 2–3, **0.35.22**).
- [x] Move download/export UI orchestration behind a module boundary shared with existing exporters (slice 4, `editor/download-shell.js`).
- [x] Move help popovers (`helpFor`, `contextHelp`) to `editor/help-popovers.js` (slice 5, **0.37.0**).
- [ ] Reduce the boot script to imports, DOM queries, and `init()` calls (slices 4–5 and whatever remains).
- [x] Move animation download progress to `editor/export-progress.js` (slice 6, **0.52.1**). The remaining slices are listed in [modularization slices](modularization-slices.md#what-is-left-in-the-boot-script).
- [x] Confirm CI (Chromium + iPad WebKit) after slices 1–3. Repeat after each later slice.

## Machine modes and display palettes — shipped

Design contract: [machine modes](machine-modes.md).

- [x] Publish the design document and link it from AGENTS, maintainer reference, and this roadmap.
- [x] Lock chrome seed colors from boot-screen and case photo references (see [machine modes](machine-modes.md)).
- [x] Implement header Machine / Display palette controls and machine-themed app chrome.
- [x] Ship VIC display palettes (Pepto, Colodore, VICE, RGB) and Plus/4 TED drawing (`0–120`) with undoable VIC↔TED conversion.
- [x] Gate C64 PRG/Color RAM and color text in Plus/4 mode; contextual animation lists (TED-native effect ids retained).
- [x] Add Playwright/unit coverage; update the design doc’s shipped section (Chromium machine-modes spec).
- [x] C128 80-column (VDC) editor + native PRG/D64 (`c128-vdc-export.js`).
- [x] Application-like UI IA: System / Project / Editor header grouping and Machine persistence (see `.cursorrules/app-like-ui-ia.md`).
- [x] Follow-up: TED color text-grid. Plus/4 Include colors in text writes `PETSCII-GLYPHS` v3 (`00`–`78`). v1 and v2 files are unchanged. A v3 grid opened on VIC or VDC is remapped with `tedInkToC64`.
- [x] Follow-up: non-square cell aspect / **Cell shape** toggle (Square vs CRT proportion) for the editor and PNG/SVG/GIF/video. Native PRG/D64 unchanged. Design: [`.cursorrules/cell-aspect-toggle.md`](../.cursorrules/cell-aspect-toggle.md).
- [x] Follow-up: lock C64↔TED glyph atlas diff (identity-by-slot; TED SHA + hardware-inverse). Findings: [`.cursorrules/c64-ted-glyph-diff.md`](../.cursorrules/c64-ted-glyph-diff.md). TED bank 1 is the authentic second 1 KB of the 2 KB chargen (not a 4 KB kernal extract).
- [x] Follow-up: production code uses `MACHINE` / `isTedMachine` / `isVdcMachine`. Saved JSON, HTML option values, and the pre-module boot map stay the id strings.

## Brittle-test audit — in progress

See the [audit findings and remaining work](test-reliability-audit.md).

- [ ] Remove the brittle patterns found on 18 December 2026 (status wording, wall-clock waits, draft reads, class and position selectors, hidden flakes). Plan: [brittle-test cleanup plan](brittle-test-plan.md), seven phases.

- [x] Validate animation state waits and controlled-clock pause/stop checks in Chromium and both iPad WebKit layouts; released in PR #37 after all nine CI jobs passed.
- [x] Validate shared atomic frame/pixel sampling and composite preview/autosave synchronization in all three browsers; PR #38.
- [x] Review animation/layout thresholds; retain geometry, overlap and rounding checks. PR #37 removes the undocumented height percentage; PR #41 retains the remaining tolerances.
- [x] Add independent omitted-field serialization and autosave/reload checks; PR #39.
- [x] Pin capacity and native-player benchmark wave settings; PR #39 and PR #40 passed all nine CI jobs.
- [x] Add repeated download/navigation coverage and failure-state attachments; PR #41 passed all nine CI jobs.
- [x] Validate controlled-clock C64 download-preview playback and two-second Stop stability in all three browsers; PR #53.
- [x] Fix iPad WebKit project-download helper flake (`#saveProject` hidden when Share is offered); see [test-reliability-audit.md](test-reliability-audit.md).
- [x] Repair full-suite drift found in November 2026 (PRs #211, #212): stale assertions, a C64 lazy-loading race, and a 60 s per-test limit for iPad WebKit.
- [x] Review serialization fixtures, shared helpers and order-dependent state. Done 2026-12-17: one fix, see the [audit](test-reliability-audit.md#eighth-pass-fixtures-helpers-and-order-2026-12-17).
- [x] Run the full suite on a schedule. Done in PR #247: `ci.yml` runs the full suite and the focused WebKit set every Monday (`17 9 * * 1`).
- [x] Document the local agent test setup: `py65` for 6502 checks, `pngjs` / `omggif` / `adm-zip` for export decoding, and Playwright WebKit for iPad projects. Done in [Set up the tests](test-setup.md), which also covers the drawing-agent and VICE checks.

## Phone UI — automated first pass released

- [x] Release the automated first phone pass in PR #45: safe-area spacing and overlay settings on short landscape screens; preserve canvas space and primary actions.
- [ ] Review panel placement, touch targets, safe areas and on-screen keyboard behavior; preserve artwork while resizing or rotating.
- [x] Run 320/390/430-pixel portrait and rotated landscape checks for overflow, control reach, erase/Undo, exact projects and exported pixels; PR #45.
- [ ] Verify the phone workflows on a physical device.
- [x] Fix short landscape (568 × 320, e.g. iPhone SE sideways): hide the title, show Machine as an icon, move Project into ☰, and keep Download, ▶, and the drawing strip on one row so the canvas keeps its height. `tests/phone-workspace.spec.cjs` is on again (**0.37.0**).
- [x] Phone cut order when the header wraps (app-like UI question 9): hide the title first, collapse Machine to an icon, move Project into ☰, keep Download, ▶ and the drawing strip.

## An iPhone version — assess (proposed)

Requested by Edward on 25 December 2026. The question is whether the Lab could be released for iPhone, not yet a decision to build it.

**What is known.** A first check on 17 December 2026 (version 0.52.6, Chrome's phone emulation, not a real iPhone) found that the editor fits every iPhone size tried and nothing breaks, but it was not ready to sell. One blocker has since been fixed: two fingers now pinch to zoom.

- [ ] Repeat the check on the current version at iPhone SE, standard, Pro and Pro Max sizes, upright and sideways.
- [ ] Confirm pinch zoom makes a 40 × 25 picture comfortable to draw. At **Fit** its cells were 8.6 to 12.1 px, and about 27 px at 300%; decide whether phones need a closer zoom.
- [ ] Sideways: see whether every ink is still reachable and controls are at least 44 px. Inks 8 to F ran off the screen, and 28 of 39 visible controls were smaller.
- [ ] Upright: see whether it is clear that more tools and inks exist. Four tools and seven inks were off screen with no cue.
- [ ] Try the parts the first check skipped: the glyph and animation trays, **Commands**, the Download dialog, the Text tool with the on-screen keyboard, and the share sheet.
- [ ] Draw, animate, save and export on a real iPhone in Safari, then in the app shell.
- [ ] Decide: no iPhone version, or one app for both iPad and iPhone (`apps/ipad/`), after the iPad app ships. Check App Store Connect's rules first: iPhone support is reported to be hard to withdraw once released.
- [ ] If it goes ahead, list the fixes above as their own items, with iPhone screenshots for the store page.

**Done when** the findings are written here with the device and version tested, and Edward has chosen yes or no.

## Canvas space — released

- [x] Reclaim the empty selection dock for idle drawing tools at every screen size; PR #54.
- [x] Reserve action space before Select/Line/Rectangle gestures so artwork stays stationary; browser checks cover tablet, desktop and short phone layouts.

## Canvas shaders — exploration

A shader is a visual effect applied over the rendered canvas. The shipped screen look is drawn here, not taken from a preset pack. Monitor is the sharper color tube. Television is a little softer, with more phosphor and color bleed. Green and amber are one-color phosphors: brightness follows the ink, and the hue is replaced. Defaults stay off, so an existing picture is unchanged until the look is chosen.

- [ ] Compare approaches for applying shader presets with a small number of controls, including preview performance on phones and iPads.
- [ ] Include the selected effect in image and animation exports, matching the canvas preview. Evaluate raster output and how SVG should handle effects.
- [ ] Keep C64 native exports free of shaders; retain authentic glyph, ink and playback data in PRG/D64 output.
- [ ] Define export snapshots, animation timing and project persistence for shader settings before implementation; add pixel and source-preservation checks.
- [ ] Add a **Black and white** television look beside Monitor, Television, Green and Amber, like a monochrome TV set: brightness follows the ink, with no hue, and the softness of Television. Requested by Edward on 20 December 2026. The flat greys shipped first as the **Black and white** display palette (Commands → Machine); this item is the softer TV screen on top.

## Typed alphanumeric entry — implemented

- [x] Enter letters and numbers with the Text tool instead of selecting each glyph.
- [x] Use native textarea input for uppercase/lowercase C64 glyphs and a visible starting cell.
- [x] Complete Chromium and both iPad WebKit CI layouts; released with PR #23.
- [ ] Verify the physical iPad on-screen keyboard.
- [x] Preview placement, explicit line breaks and right-edge wrapping; support native corrections and one-step Apply/Undo with cell colors.
- [x] Keep the graphics palette’s letters-and-numbers filter independent of typing.

## Additional animations — in progress

**Roadmap priority #1.**

### Diagonal wave and wipe patterns — closed (owner queue phase 2)

Scope and acceptance: [diagonal wave / wipe prep](diagonal-wave-wipe-prep.md).

- [x] **Diagonal wave** (movement): owner approved 2026-11-28. Movement menu **Diagonal wave**. Cells slide along the diagonal. Sampled-frame C64 player. Tests: `tests/diagonal-wave-longitudinal.unit.mjs`, `tests/diagonal-wave-longitudinal.spec.cjs`.
- [x] **Diagonal wipe patterns:** closed 2026-11-28. No new pattern. Use **Patterned wipe**, Pattern **Diagonal**, and one of the four corner directions. Checkerboard and Blinds follow that same corner.
- [x] Owner approval recorded for both decisions.

**Research (2026-11-16):** [New animation types research](animation-types-research.md) maps shipped effects to C64 demoscene references and ranks next prototypes. Open checklist items below still apply.

### Kaleidoscope — implemented, device review pending

- [x] Add Movement **Kaleidoscope**: the drawing scrolls in one segment and is mirrored with partner glyphs. Mirrors (Four-way, Left and right, Top and bottom) and eight directions.
- [x] Share preview, GIF, frame ZIP, video and sampled-frame C64 PRG/D64; save `kaleidoLayout` and reject unknown values.
- [x] Procedural native player (per-row source offsets plus mirror lookup) so full 40 × 25 kaleidoscopes fit. Done 2026-12-17 (0.51.0, `c64-kaleidoscope-player.js`): the same dense 40 × 25, 2-second Kaleidoscope that needed 42,230 bytes now takes 16,202 of 38,911 bytes at the editor's frame rate, with the slowest update at 60% of its time. The exporter uses it only when the standard player does not fit.
- [x] VICE PAL/NTSC: the Kaleidoscope player passes 4 of 4 (Four-way and Left and right, 40 × 25, two loops, every cell, frame deadlines, VIC-II pixels, return to BASIC).
- [ ] Physical C64 and iPad review.

### Page flip — implemented, device review pending

- [x] Add Movement **Page flip**: rows or columns turn over like cards in a wave to a back face, then turn back; edge-on strips show as line glyphs (64 ─ / 93 │).
- [x] **Flip** Rows / Columns; **Back** Inverse (reverse video) / Mirror (reflected across the axis); **Stagger** spreads the wave.
- [x] Shared preview, GIF, frame ZIP, video and sampled-frame C64 PRG/D64; `flipAxis` and `flipBack` saved and validated; MCP fields.
- [x] Unit checks (loop closure, inverse and mirror backs, one character set, edge frames for every strip, stagger) and Chromium checks (controls, GIF/ZIP/PRG/D64 parity under py65, persistence, rejection).
- [ ] iPad WebKit in CI; physical iPad review; VICE spot-check. Mirror could later use glyph-mirror tables to flip each glyph's shape too.

### Game of Life — implemented, device review pending

- [x] Add Movement **Game of Life**: the drawing erodes under Life rules, then the same generations play backwards (palindrome loop, always ends on the drawing). Blank glyphs count as dead, so typed art with space-filled gaps erodes instead of dying of overcrowding.
- [x] **Life rule** Conway / HighLife / Maze; **Generations** (10–100% → 4–32); births copy the most common neighbouring glyph and ink.
- [x] Shared preview, GIF, frame ZIP, video and sampled-frame C64 PRG/D64; `lifeRule` saved and validated; MCP `lifeRule`.
- [x] Unit checks (rules, blinker/block, births, edges, blank glyphs, loop closure, generation sampling) and Chromium checks (controls, GIF/ZIP/PRG/D64 parity under py65, persistence, rejection).
- [ ] iPad WebKit in CI; physical iPad review; VICE spot-check. Dense full-screen pictures may need **Expanded memory**.

### Reassemble — implemented, device review pending

- [x] Add Movement **Reassemble**: every glyph leaves its place, rests apart, then flies home and settles. Scatter style **Scatter** (random cells on the canvas), **Explode** (out past the edges), **Gather** (into a center cluster); **Stagger** spreads departures and landings.
- [x] Share preview, GIF, frame ZIP, video and sampled-frame C64 PRG/D64; save `reassembleStyle` and reject unknown values. MCP `reassembleStyle`.
- [x] Unit checks (loop closure, whole-cell moves without duplicates, per-style apart states, stagger) and Chromium checks (controls, GIF/ZIP/PRG/D64 parity under py65, persistence, rejection).
- [ ] iPad WebKit in CI; physical iPad review; VICE spot-check. Dense full-screen pictures may need **Expanded memory**.

### Screen melt — implemented, device review pending

- [x] Add Movement **Screen melt**: columns melt out with gravity, a brief empty screen, then fall back in. Drip pattern (Drips, Sweep, Center first, Edges first), Melt direction (Down, Up) and Stagger.
- [x] Share preview, GIF, frame ZIP, video and sampled-frame C64 PRG/D64; save `meltPattern` with the project and reject unknown values.
- [x] Unit checks for loop closure, whole-column motion, gravity, direction mirroring and sampling; Chromium browser checks for controls, export parity, persistence and rejection.
- [ ] iPad WebKit run in CI; physical iPad readability; VICE PAL/NTSC spot-check of a melt PRG.
- [x] Optional procedural native player (per-column offsets with clipping) so dense full-screen melts fit a 2-second loop. Done 2026-12-17 (0.52.0, `c64-melt-player.js`): a 40 × 25 melt of varied glyphs and inks that needed 201% of its time at 2 seconds now takes 20,294 bytes at 34%; used only when the standard player does not fit. VICE PAL/NTSC 4 of 4.

### Bonfire — implementation, validation pending

- [x] Add Bonfire movement: rising, tapering flames made from source glyph/ink texture without altering artwork.
- [x] Add independent Bonfire colors with warm tips and yellow-white cores; preserve background and empty cells.
- [x] Add deterministic unit checks and browser preview/GIF/ZIP, persistence and rate coverage.
- [x] Document Bonfire release gate in [bonfire-release-checklist.md](bonfire-release-checklist.md); run automated specs before merge.
- [ ] Review visual quality on iPad; evaluate native C64 capacity using representative artwork.


### Rotating 3-D objects — released, device review pending

- [x] Add Rotating cube, Spinning globe and Rolling drum using artwork as whole-cell surface textures.
- [x] Preserve original artwork, ink pairs, nearest-surface visibility and exact cycle closure; 20 new geometry checks pass locally.
- [x] Add shared preview/export integration, project persistence and sampling warnings.
- [x] Pass the focused Chromium and both iPad WebKit browser checks for PR #56, including preview and exports.
- [ ] Review readability and motion on a physical iPad; evaluate full browser performance.

### Racing and space depth effects — released, review continues

See the [depth-effects plan](depth-effects.md) for artwork mapping, projection, loop closure and validation.

- [x] Release deterministic Space warp (PR #47), surface effects (PR #48), top-edge and tunnel symmetry fixes (PR #49), and waveform/height/wavelength controls (PR #52).
- [x] Validate mixed glyphs and independent colors in GIF/ZIP/native bytes and repeated video cycles across all three browsers; PR #51.
- [x] Record a reproducible 160-case pure projection cost baseline; see [measurement scope and results](depth-performance.md).
- [x] Record live browser preview cadence for all four effects in Chromium and both iPad WebKit layouts; see [browser results](depth-performance.md#recorded-browser-result).
- [ ] Measure full browser rendering and physical-device cost before changing sampling limits.
- [x] Validate Perspective floor prototype: repeated artwork texture moves toward/away from a horizon. Still-frame review on 2026-11-30 keeps it; the horizon is stair-stepped (10 unique rows on 40×25). See [depth effects triage](depth-effects-triage.md).
- [x] Still horizon on Perspective floor: top edge, 1/8, 1/4, 3/8, or 1/2 of the picture height stays as drawn. The floor starts under that line.
- [x] Evaluate Curved road and Tunnel flight against the floor. Both stay: the road is a bending band, the tunnel is rings around a small hole. A 16×16 road bend is whole cells. iPad readability remains open.
- [ ] Preserve shared preview/export frames, independent color effects, source artwork and existing C64 limits; validate phone/iPad readability and sampling cost.


- [x] Diagonal directions for movement animations: Scroll, Starfield, Sine scroller, Wave rows/columns, and Patterned wipe each use the eight direction names where applicable (PRs #44, #62, #150, #151). See [diagonal movement investigation](diagonal-movement.md).

- [x] Release Sine scroller and Raster-style bars with shared preview/download behavior; PR #27.
- [x] Release Plasma field using intersecting color waves and the existing color controls; PR #28.
- [x] Release Bouncing logo and Stretching logo with contextual Travel/Squeeze controls; PR #29.
- [x] Release a deterministic three-layer Starfield using the drawing’s glyphs and inks; PR #29.
- [x] Release Diagonal, Checkerboard and Blinds wipes with reveal/hold/hide loops; PR #29.
- [x] Release independent movement/color wavelengths (PR #30): 10/25/50/75/100%, with 50% matching the prior spacing and 100% twice as long.
- [ ] Use C64 demoscene productions and cracker intros (cracktros) as visual references when choosing effects. Explore sine-wave text/graphic scrollers, bouncing or stretching logos, raster-style color bars, plasma-like color fields, starfields and patterned wipes/reveals.
- [ ] Adapt those references to the editor’s character grid, per-cell inks and shared background. Evaluate smooth loops, useful combinations with existing effects, and preview/export consistency. Treat these as candidates to prototype, not a committed feature list.
- [ ] Preserve source artwork and share effect behavior across preview and supported downloads.
- [x] Add movement-wave amplitude (the waveform’s “height”) choices of **10%, 25%, 50%, 75%, and 100%**. Scale displacement only; keep direction, waveform, timing and canvas dimensions independent. At 100%, use twice the earlier displacement range; 50% matches that earlier range.
- [x] Add independent Color wave height percentages to Rainbow wave for every waveform; preserve the full color sequence at 100%.
- [x] Save both amplitude settings with the project and share it across preview and supported animation downloads.
- [x] Backdrop steps the shared background along the color-cycle or warm-glow ramp. Ramp, direction, and border lead are selects. VIC and TED can lead the border; C128 80-col keeps the border equal to the background. Preview, GIF, video, and ZIP use the animated fill. Native PRG/D64 still write one background.
- [x] Parallax moves ink groups or glyph groups. Direction, spread, and same/opposite travel are selects. Spread 1 is the two-speed drift (moiré with two line glyphs, chessboard with two inks). Source art stays still for Undo and still exports.

Wave height shipped in PR #24; doubled movement range and independent color-wave height shipped in PR #25. Grouped animation controls shipped in PR #26. Sine scroller and Raster-style bars shipped in PR #27 after Chromium and both iPad WebKit layouts passed. Plasma field shipped in PR #28. Bouncing/stretching logos, Starfield and Patterned wipe shipped in PR #29 after all three browser jobs passed. Independent wavelength controls shipped in PR #30 after all three browser jobs passed. The sidebar grouping pass shipped in PR #31 and Ripple in PR #32. Existing animation optimization and C64 validation remain lower-priority follow-ups.

## Color-aware text exchange — implemented

- [x] Add optional labeled text with cell inks and shared background.
- [x] Preserve glyph-only imports, atomic validation and one-step Undo.
- [x] Complete Chromium and both iPad WebKit CI layouts; released with PR #21.
- [x] Open labeled text-grid files directly from Project with atomic validation and one-step Undo; released with PR #22.

## Replace one ink — easier choice (0.52.5)

Requested by Edward on 17 December 2026: with large palettes (121 inks on Plus/4) the person had to remember which ink they used.

- [x] **From ink** lists only the inks visible in the scope (the selection, or the whole picture). Cells holding a space do not count, because they show only the background.
- [x] **From ink** starts on the brush ink when it is visible, else the most-used visible ink. **To ink** starts on the most-used other visible ink.
- [x] An empty canvas says there is no ink to replace and disables **Replace ink**.
- [x] On Plus/4, **From ink** flows in eight columns instead of the hue-by-brightness grid.
- [x] Tests: `tests/magic-replace.spec.cjs`.

## UI review and cleanup — open

Requested by Edward on 13 December 2026, after the canvas-first redesign (phases 1–6a). Do this as part of [plan Phase 8](ui-redesign-plan.md#phase-8-cleanup-and-guidance) or just before it.

**Problems to fix**

1. **Crowded buttons.** Many buttons sit edge to edge, or nearly so, with no visible gap. That makes them hard to tell apart and easy to mis-tap on iPad.
2. **Too little white space.** Beyond the gaps between buttons, groups of controls run together: the strip, rail, dock, sheet and panels need consistent padding and clear breathing room between groups.
3. **Toggles without a visible state.** Several on/off buttons look the same whether they are on or off. Some have `aria-pressed`, but no style matches them where they sit; the pressed styles in `styles/editor.css` cover only the header, `.drawing-strip`, the Animation panel, the glyph tray and dialogs.
4. **Buttons with no icon.** Many buttons are a word alone, while their neighbors have a picture and a word (for example the rail tools and **Commands**). Mixed styles make the controls harder to scan.

**Steps**

1. **Inventory.** List every button and toggle in the top strip, rail, dock, glyph tray, Commands sheet, Animation panel, monitor and selection bar, at 1180 × 820, 820 × 1180 and 390 × 844, in **each of the four themes** (C64, C128, Plus/4, Dark neutral). For each, record: the gap to its neighbors, the padding around its group, whether it has an icon, and whether a toggle shows its state.
2. **White space.** Set one spacing rule (a minimum gap between separate targets and a padding scale for groups, from the existing spacing tokens) and apply it. Deliberately joined controls (Undo/Redo, the ink grid) stay joined, but each group needs a clear outer edge. Note any place where more space would cost canvas width, and keep the canvas rule below.
3. **Toggle states.** Give every toggle one pressed look, defined once in CSS (for example `button[aria-pressed=true]` across the shell), and make sure each toggle sets `aria-pressed` (or is a checkbox or switch). The state must not rely on color alone (WCAG 1.4.1); the pressed edge needs at least 3:1 contrast (WCAG 1.4.11) **in every theme**.
4. **Icons.** Decide which buttons get an icon (picture and word, as for tools) and which stay text-only by design (for example rows in the Commands sheet). Draw new icons in the existing inline-SVG style; every icon button keeps a visible word or an accessible name.
5. **Layout stability.** Keep every control in its fixed slot (AGENTS.md) and keep canvas size unchanged: a 40 × 25 canvas stays at least 1000 px wide at 1180 × 820.
6. **Tests, for each theme.** Add Playwright checks that loop over all four themes: no two separate targets in the shell closer than the chosen gap; every `[aria-pressed]` button looks different pressed and unpressed (compare computed styles); pressed-state contrast meets 3:1. Screenshots for review at the three sizes in each theme.

**To consider: choose the theme without changing the machine**

Today **Settings and help → Interface theme** offers only **Match the machine** or **Dark neutral** (`interfaceTheme`: `machine` or `dark`), so seeing the C128 or Plus/4 look means switching machines, which remaps inks and glyphs. Proposal:

- Widen `interfaceTheme` in `petscii-workspace-prefs` to `machine` (default), `c64c`, `c128`, `plus4` or `dark`. Unknown values fall back to `machine`.
- `uiThemeFor(machine, interfaceTheme)` returns the chosen theme unless it is `machine`; update the early theme script at the top of `index.html` the same way so the page never flashes the wrong theme.
- The choice rows read: Match the machine, Commodore 64, Commodore 128, Plus/4, Dark neutral.
- This also makes the per-theme tests above simple: set the theme directly, with no machine switch.
- Open question for Edward: keep this as a device preference (like today), not a project field. (Suggested: yes.)

**Done when**

- [x] Inventory recorded, with screenshots at the three sizes in each of the four themes. Done in 0.52.6: [design inventory](design-inventory.md); `scripts/design-inventory.cjs` remakes the 96 screenshots locally. Themes change colors only, never gaps or sizes. Trays, help keys and phone gaps are recorded follow-ups.
- [x] Spacing rule documented in `styles/README.md` and applied. Done in 0.52.6: separate strip, rail and dock keys sit at least 8 px apart; joined groups 2 px. Short windows use 48 px rail keys so the rail still fits. `tests/target-spacing.spec.cjs` checks it in every theme.
- [x] Every toggle shows its state visibly and to assistive technology, in every theme. Done in 0.52.2:
  - Toggles that turn one step lighter now also carry an accent bar along the bottom edge (Edward's choice, 17 December 2026).
  - The Background palette rings the current color again.
  - `tests/toggle-states.spec.cjs` checks every `aria-pressed` toggle in all four themes.
- Decided 17 December 2026: build the theme picker without changing the machine, and give strip, rail and dock keys a picture and a word (Commands rows, tray tabs and dialog buttons stay text-only).
- [x] Icon decisions made and applied. Done in 0.52.4: **Zoom** and the Rect style keys (**Outline**, **Filled**) now show a picture beside their word, the last strip, rail and dock keys that had a word alone. The phone project key also keeps its save checkmark on the name's line.
- [x] Theme-without-machine decided (built or declined). Built in 0.52.3: **Commands → Interface theme** offers Match the machine, Commodore 64, Commodore 128, Plus/4 and Dark neutral, saved as a device preference.
- [x] Regression checks pass for each theme in `chromium`, `chromium-ipad` and `chromium-ipad-portrait`. Done in 0.52.6: `design-tokens`, `toggle-states`, `target-spacing` and `ui-theme` run every theme in all three projects.

Already fixed: the Motion monitor's **Pause** key (0.40.0) now shows its pressed state.

## Project panel — done (0.52.7)

Requested by Edward on 17 December 2026.

**Problem.** Tapping the project key in the top strip opens the whole **Commands** sheet at **Rename**. That shows many commands the person did not ask for.

**Proposal.** Tapping the project key opens a small **Project** panel instead. It follows the design system and the existing anchored-panel pattern (like **Background** and the zoom list): it opens under the key, closes on an outside tap or Escape, and returns focus to the key.

- [x] Decide what the panel holds. Edward chose, 18 December 2026: the editable name, the machine and size, the save state, and the project actions as **second doors** (Commands keeps its rows, like the Download key). Layout B: **New**, **Open**, **Save a copy** as icon keys, then a **Bring in** group with **Text grid** and **Image to trace**. One **Open** for every file type was declined, because the file type would decide what gets replaced.
- [x] Build it in the existing popover pattern; keep the key's fixed slot and accessible name (`editor/project-panel.js`).
- [x] Tests: opens from the key, rename applies, outside tap and Escape close it, focus returns, in all four themes and at the three sizes (`tests/project-panel.spec.cjs`).

## Trace a reference image — keep its shape (done)

Requested by Edward on 18 December 2026. Done in the trace-image PR.

- [x] The picture keeps its aspect ratio over the canvas and when it is turned into glyphs (`imagePlacement()` in `reference-overlay.js`).
- [x] **Fit** shows the whole picture, with empty margins. **Fill** covers the canvas and crops its edges. Fit is the default; the choice is not saved.
- [x] **Cell shape**: the placement is a fraction of the canvas as drawn, so CRT proportion needs no special case.
- [x] Tests: `tests/reference-overlay.unit.mjs` (placement math) and `tests/reference-overlay.spec.cjs` (Fit leaves outside rows empty, Fill covers every row).

## Trace a reference image — smarter import (done)

Requested by Edward on 21 December 2026, tuned against a typographic wallpaper (beige paper, black type, orange accents).

- [x] Read the picture at the glyph's own pixel size, in Lab color, and take the project background from the picture.
- [x] Leave plain paper empty: a shape must beat an empty cell by a margin.
- [x] Photos (22 December 2026): ink and shape are scored together, contrast is stretched, hue is kept, several backgrounds are tried, and punctuation and card suits are left out. Highlights are protected, a warm cast is reduced, the checkerboard fills in-between tones, and neighboring cells settle near-ties together.
- [ ] Follow-ups: an option to keep the current background; more than one ink per cell is not possible in this format.


## Symmetry for other drawing tools (proposed)

Requested by Edward on 18 December 2026.

**Today.** Symmetry applies only to **Draw** and **Erase**. Its control hides for other tools, which keep the saved setting.

- [ ] Work out how Symmetry should apply to **Rect**, **Line** and **Fill**: mirror the whole shape across the canvas's center lines, with the same mirrored glyphs `glyph-mirror.js` gives Draw.
- [ ] Decide what the preview shows before the shape is placed (all mirrored copies, or the original only).
- [ ] Keep one shape and its mirrored copies as one undoable step.
- [ ] Decide whether **Text** and **Select** ever mirror (probably not).

## More shapes than rectangles (investigate)

Requested by Edward on 18 December 2026.

- [ ] List candidate shapes and how each looks on a character grid. Candidates: ellipse and circle, rounded rectangle, triangle, polygon.
- [ ] Decide how a shape's edge uses glyphs: one chosen glyph throughout, or edge glyphs picked to follow the curve (for example quarter blocks and diagonals).
- [ ] Decide where the shapes live without breaking the rail's rules: every tool shows a picture and a word, and no tool has an option menu.
- [ ] Check symmetry (above), outline and filled styles, and undo for each shape.

## Still of a chosen moment (proposed)

Requested by Edward on 19 December 2026.

**Today.** A still PNG or SVG shows only the drawn artwork. It leaves out movement, the color effect and the backdrop, even when the preview shows them. To get a still of an animation, you have to take a frame out of a GIF or ZIP.

- [ ] Let the person choose a moment in the loop for a still download, for example a slider from 0 to 100% with a preview. Default to the start of the loop, so stills look as they do today unless the person changes it.
- [ ] Draw that moment with every active setting: movement, color effect and backdrop. It must match the GIF, ZIP and video frame at the same moment, pixel for pixel, using the same frame function (`animationCells`).
- [ ] Work for every movement type, including the depth and solid-motion effects (Perspective floor, Rotating cube and similar).
- [ ] Decide how SVG shows a moment: the glyphs at their moved positions, and the backdrop as filled cells.
- [ ] Decide whether the moment is saved with the project or chosen each time.
- [ ] Keep the source artwork unchanged, and keep native PRG and D64 still output as it is.
- [ ] Tests: a still at 0% equals today's still; a still at a chosen moment equals the same frame from GIF and ZIP; the PNG file has the right size and pixels for a movement effect, a color effect and a backdrop.

## A website for the app (proposed)

Requested by Edward on 19 December 2026.

**Today.** The editor itself is the website: https://funkatron.github.io/petscii-graphics-lab/ opens straight into the canvas. There is no page that explains what the Lab is, shows examples, or offers the desktop and iPad apps.

- [ ] Decide where the site lives (its own address, or a page beside the editor on GitHub Pages) and keep the editor's address working.
- [ ] Plan the pages: what the Lab is, a gallery of artwork and animations, a **Start drawing** link to the editor, downloads for the desktop and iPad apps, and the itch.io page.
- [ ] Use art made in the Lab (for example the cover in `docs/media/itch-cover/`), not screenshots of other editors or the Commodore logo.
- [ ] Keep it fast and accessible (WCAG 2.2 AA), readable on phones, and free of a backend, like the editor.
- [ ] Decide how download links follow releases from `apps.yml`, so the site never points at an old version.
- [ ] Say which languages the editor speaks (suggested by Edward on 25 December 2026): name each language in its own language, show how to change it (**Commands → Settings and help → Language**), and link to the editor in that language, for example `?lang=de`. List a language only after a fluent speaker has reviewed it.
- [ ] Decide whether the site itself is translated, starting with German, and keep its language list in step with [Interface languages](#interface-languages--in-progress).

## Choose which areas animate

Requested by Edward on 19 December 2026; built as described in the [selective animation plan](selective-animation-plan.md).

- [x] Mark the cells where movement plays and, separately, where color plays, with a box, a brush or the current selection.
- [x] Movement wraps inside each marked place; areas are saved in the project, follow a resize, and use Undo.
- [x] Show the areas while editing without changing the artwork or any download.
- [x] Play areas in PRG and D64 programs. Checked in CPU emulators only, not in VICE or on hardware.
- [ ] Give different areas different effects.
- [ ] Glide **Scroll** one pixel at a time inside an area on the C64.

## Sidebar follow-up — in progress

- [x] Group all animation timing in Timeline & preview; pair wavelength/height under each effect.
- [x] Add semantic Canvas size and Paint colors groups; retain separate whole-drawing actions.
- [x] Check automated iPad layouts, larger text, source preservation and existing workflows; released in PR #31. Physical-device checks remain open.
- [x] Add Ripple: center-out radial movement using existing waveform, wavelength, height and cycle controls; released in PR #32. Tunnel and Twist remain proposals.

## Major UI cleanup — implemented

- [x] Review drawing, selection, animation and download workflows; simplify tool grouping and contextual actions.
- [x] Remove stamps; retain Select and Duplicate for repeating artwork.
- [x] Keep Undo/Redo together and preserve the active drawing tool during Undo.
- [x] Add tap endpoints and keyboard alternatives to dragging.
- [x] Put compact tappable help beside headings; keep selection actions below the canvas.
- [x] Show C64 export readiness and offer only exporter-tested longer-loop remedies.
- [x] Add automated pointer, keyboard and iPad layout regressions.
- [ ] Verify physical finger reach on an iPad at default text size.
- [x] iPad layout regressions at default browser text size (portrait and landscape). **Browser/OS 200% page text scaling is not a design target**; editor **canvas** zoom through 300% remains supported.

## C64 animation capacity — priority #3 follow-ups

Current animation behavior meets the owner’s needs for daily use. Capacity optimization and broader machine validation sit under **roadmap priority #2** (not #1). Fix reported regressions as needed.

The work below explores **40-column × 24-row** movement waves combined with color waves, guided by the [capacity measurements](c64-capacity.md). Retain the distinction between CPU checks, full-machine emulation and physical-hardware validation.

- [x] Add representative 40 × 24 combined-wave workloads, including sparse, repeated, detailed and mixed-bank glyphs, widespread ink changes and four-cycle loops.
- [x] Measure program/stream size and estimated update-budget usage across 20 cases; separate screen, color, character and framing bytes.
- [ ] Measure actual decode time, frame timing and loop drift for the combined-wave workloads on PAL/NTSC.
- [x] Pack two color inks per byte when savings exceed decoder overhead; the repeated-pattern baseline now fits at 4/8/12 seconds.
- [x] Reuse exact frame-update bodies; the four-cycle full-screen baseline falls to 22,269 bytes and fits exporter checks at 8/12 seconds.
- [x] Use indexed literal copies and inline packed colors; combined full-screen updates need 47.8% fewer measured CPU cycles in the deterministic CPU fixture.
- [x] Prototype native row routines and frame lookup tables: the private 96-frame full-screen reference meets its two-second timeline in CPU tests. See [native row prototype](c64-native-rows.md).
- [x] Manually test the reference D64 in Poke on iPad: owner confirmed correct playback and RUN/STOP return to BASIC.
- [x] Select native rows when the generic export fails its limits and native passes; share selection across readiness and PRG/D64 downloads.
- [ ] Complete PR #64. Prefer paired glyph-and-color playback for ROM-backed animations that fit its 256-pair dictionary and both budgets. Keep generic/native players available for other workloads. The four-second private cube uses 21,882 bytes at 93.1% estimated timing use; its prototype played successfully in Poke. Browser CI passed before the additional boundary tests; full VICE validation remains open.
- [x] Reuse lookup entries for identical complete pictures without changing frame durations or loop timing.
- [x] Add Play/Stop preview controls to Animation and C64 animation downloads.
- [x] Allow explicit download despite timing warnings while retaining memory and artwork limits.
- [x] Center smaller artwork in C64 playback and its download preview.
- [ ] Broaden native validation in full VICE across PAL/NTSC, including VIC-II contention and disk loading.
- [ ] Compare reusable color-only blocks, further decoder improvements, staged screen updates, and native procedural movement/color effects. Keep the browser animation as the reference for intended output.
- [ ] Measure achievable speeds and visual tradeoffs on PAL and NTSC in full VICE emulation; include the mixed-bank RAM character path where applicable.
- [ ] Update export limits and actionable messages from measured results, and document any approximation or remaining hardware limits.

Increasing capacity must retain glyph/color accuracy, bounded memory, RUN/STOP exit and machine-state restoration. The existing 256-pattern character-set limit is a separate constraint from animation size and playback speed.

## Unified alphabet — implemented

- [x] Offer uppercase and lowercase alongside the full graphics palette without switching the whole drawing's character bank.
- [x] Update glyph identifiers, v3 projects, rendering and every export consistently; older formats are unsupported.
- [x] Build per-artwork RAM character sets for C64 playback and check the 256-pattern limit across the complete animation, including the blank. The two source banks contain 304 distinct bitmaps, so one fixed 256-slot set cannot contain everything.
- [x] Verify mixed-case text and graphics in browser pixels and independent 6502 CPU execution.
- [ ] Verify mixed-bank RAM character output in full PAL/NTSC VICE and on hardware.

Show letters & numbers reveals both cases. There is no whole-drawing character-set switch or separate lowercase option; existing graphics stay unchanged.

## Canvas zoom and center guides — implemented

- [x] Device-pref editor zoom (fit, 125%, 150%, 200%, 300%) with scrollable bezel when enlarged; Ctrl/Cmd + wheel steps zoom.
- [x] Optional center guides for symmetry (editor only; exports unchanged).
- [x] Zoom and **Guides** in the stage bar above the canvas (0.35.0).

## Richer drawing tools — implemented

- [x] Fill connected cells with the selected glyph and ink.
- [x] Draw straight lines and outlined rectangles with a visible preview before applying.
- [x] Select, move, duplicate and delete regions.
- [x] Evaluate reusable stamps; remove them during UI cleanup in favor of Select and Duplicate.
- [x] Keep each completed drawing operation undoable; use pointer input for touch and mouse.
- [x] Contextual Symmetry: show the control only while Paint or Eraser is active; preserve the saved symmetry setting elsewhere.
- [x] Mirror glyph shapes: symmetric copies use reflected glyph partners from the active machine's glyph sheet (editor and MCP share `glyph-mirror.js`).
- [x] Two-finger pan on the zoomed editor canvas (touch).

## Combine movement and color cycling — implemented

- [x] Choose movement and color effects independently, including color-only animation.
- [x] Move glyphs and their cell colors, then calculate animated inks at destination positions.
- [x] Share one loop duration and frame calculation across preview, GIF, video, PNG frame ZIP, and C64 programs.
- [x] Preserve source artwork, replay, project settings, and history.
- [x] Test all nine movement/color combinations and exported pixels.
- [x] Move **Inverse pulse** from Movement / reveal into the Color animation section. It flips character appearance (normal ↔ inverse glyphs) without translating cells, so it fits color/appearance effects better than motion. Keep independent stacking with true movement effects; preserve project ids / migration for existing `inverse` saves.

## Shape animation effects — implemented

- [x] Scroll left, right, up, or down with explicit direction controls.
- [x] Set movement-wave and color-wave directions independently.
- [x] Choose sine, triangle, square, sawtooth, or reverse sawtooth for each wave.
- [x] Set independent movement/color rates of 1, 2, 4, 8, or 16 cycles inside an overall loop duration.
- [x] Keep cycle boundaries aligned across preview and every output; warn for undersampled combinations.
- [x] Keep controls contextual and share saved settings across preview and downloads.

## Run artwork on a C64 — first player implemented

- [x] Export a runnable still-picture PRG with both character sets and per-cell colors.
- [x] Play sampled replay, color cycling, movement, inverse effects, and combinations using compressed changed runs.
- [x] Support continuous playback, 1–100 repetitions, and RUN/STOP exit.
- [x] Check geometry, memory budget, estimated playback work, and actual 6502 CPU execution.
- [x] Package the same still/animation player in a standard D64 disk image, with directory and allocation checks and independent PRG extraction.
- [x] Verify representative stills and composite playback in full PAL/NTSC VICE emulation, including VIC-II pixels, timing, BASIC return, and D64 loading through a 1541-II drive.
- [x] Measure full-screen repeated, fragmented, sparse, and unequal-duration updates on PAL/NTSC; preserve cumulative timing across two loops.
- [x] Compact scattered changes into literal byte runs, reducing full-screen update work and program size.
- [ ] Verify on physical PAL/NTSC C64 hardware, including RUN/STOP key handling.
- [ ] Verify transfer to physical storage devices.
- [x] Fine scroll for **Scroll** on C64/C128 40-col when color and backdrop are off and each cell lasts at least eight jiffies. Backdrop raster bands for VIC backdrop animation when that player fits. Replay stays for everything else (**0.37.0**). See [native player rewrite](native-player-rewrite.md).
- [x] Fine-scroll character moves and scroll-register writes happen in the vertical blank. A color move that does not fit stays on the whole-cell player (**0.37.1**).
- [x] The fine-scroll color move starts in the bottom border, so a 16×16 scroll finishes before the picture (**0.37.2**).
- [x] Scroll hops four pixels when a cell has two to seven jiffies, and every step of a cell is held for the same number of television frames. One jiffy stays on the whole-cell player (**0.37.3**).
- [x] Four trips of a 12-second 16-row scroll still glide. Every step in the loop shares one frame count (**0.37.4**).
- [x] Up-left and down-right of a 16×16 picture copy color in one pass and stay on fine scroll (**0.37.5**).
- [ ] Evaluate the remaining raster and procedural ideas (VSP/FLI/AGSP stay documentation-only). See [native player rewrite](native-player-rewrite.md).

The fragmented full-screen benchmark now copies in at most 6 clock ticks (about 0.1 seconds), down from 18 ticks on PAL. Raster synchronization alone cannot fit that work into one screen refresh; further work needs faster decoding, staged updates, or native effects. See [VICE performance checks](vice-validation.md#full-screen-performance).

See the [C64 output guide](c64-output.md) for loading instructions, timing, memory limits, and verification scope.

## C64-only editor — implemented

- [x] Remove legacy approximate shapes, their renderers and stencil checker, v1 projects, Unicode/mixed text imports, and obsolete single-effect color settings. The later unified-alphabet change replaces numeric v2 projects with v3.

The [UI review](ui-review.md#follow-ups-to-evaluate) tracks layout experiments. [AGENTS.md](../AGENTS.md#future-features-to-explore) lists other possible editing features.

## C64 memory expansion / REU support — priority #2

Moved up from lowest priority on 2026-12-10. This is an optional export mode; it must never replace the standard player.

Design: [Expanded memory: REU and C128 bank 1](expanded-memory.md). The owner asked on 2026-12-10 to cover the C128's extra RAM (bank 1) alongside the REU.

- [x] Design note: targets, frame format, multi-file D64, player flow, capacity, phases.
- [x] Phase 1: REU player core for C64 (multi-file D64, raw-picture encoder, detect/load/DMA player, py65 REU emulation). Single-bank artwork; not in the UI yet.
- [x] Phase 2: editor and MCP option **Expanded memory** (None / REU; C128 bank 1 shown disabled). REU on Machine C64; forces D64.
- [x] Phase 3: C128 extra RAM player (banks 1 and 0 above `$4000`, 97,792 bytes; MMU banking, `SETBNK` loading, common-RAM copier). Raw pictures chosen after measuring against the delta stream.
- [x] Phase 4: VICE PAL/NTSC validation (`npm run test:vice:expanded`, 2026-12-10). The owner accepted VICE as done; physical hardware stays optional.
- [x] **C128 80-column expanded memory** (owner request 2026-12-10; done 0.37.16): frames in banks 1 and 0, changed screen/attribute rows copied to the VDC at 2 MHz; VICE `x128 -80col` PAL/NTSC checks pass ([phase 5](expanded-memory.md#phase-5-status-2026-12-11-c128-80-column)). Follow-ups: 64 KB VDC block-copy storage, VDC fill mode for uniform rows, physical C128 timing.

- [x] Smaller frames on the C64 REU (0.46.0): the editor stores only what changes between frames when that makes a smaller disk, at the same timing ([phase 6](expanded-memory.md#phase-6-in-progress-smaller-frames-at-full-frame-rate)). C128 extra RAM (40-column) followed in 0.47.0, and the 30/20 frames-a-second rule for the extra-memory downloads in 0.48.0. Open: the same rule for the standard programs, fuller player information in the Download dialog.
- [x] Plus/4 memory expansion (0.49.0): **Expanded memory → Plus/4 256 KB expansion (Hannes)** stores the frames in the expansion's banks and plays them with the standard Plus/4 drawing code; VICE `xplus4` PAL and NTSC checks pass ([phase 7](expanded-memory.md#phase-7-built-0490-plus4-memory-expansions)). No physical board has been tried.
- [x] Investigate an optional REU-aware export/player mode for larger animations, with expansion detection, loading and DMA transfers into main memory.
- [x] When designing expansion-aware players, also consider **C128 bank 1** (`FRE(1)` ≈ 64,256) via MMU banking. The C128 boot banner’s **122,365** is bank 0 + bank 1; today’s linear `$1C01` player only budgets bank-0 `FRE(0)` (58,109). Bank-1/REU capacity is optional and must not replace standard bank-0 exports.
- [x] Validate capacity, timing, glyph/color accuracy and RUN/STOP behavior in VICE with REU emulation before physical-hardware testing.
- [x] Keep standard C64 / C128 bank-0 / Plus/4 exports available. Extra RAM does not automatically extend the current player or remove every playback-speed limit.
- [ ] Optional case frame on PNG, SVG, GIF, and video: one export-cell thick, default off, square corners, using the editor highlight color. ZIP and PRG/D64 stay artwork pixels only. The editor bezel stays on-screen chrome.

## Interface languages — in progress

German first, then Dutch. See [interface languages](localization.md).

| Step | State |
| --- | --- |
| Translation runtime (`i18n/`) and German for the text in the page markup, shown with `?lang=de` | Done (draft, not reviewed) |
| Text scripts write, part 1: status messages, tool names, the canvas hint, strip keys, color names in messages | Done (draft, not reviewed) |
| Text scripts write, part 2: ink keys, glyph families, animation choices, area marking, text entry, welcome examples, Download preview lines | Done (draft, not reviewed) |
| Text scripts write, part 3: help popovers and Help topics, movement notes, machine notes, the readiness panel, project questions | Done (draft, not reviewed) |
| Text scripts write, part 4: reasons from the exporters, project checking and the animation timing check | Done (draft, not reviewed) |
| Fit of the longer German text at iPad and desktop sizes (1024 × 768, 1180 × 820 and both portraits measured; phones not checked) | Done |
| Fit on landscape phones: "Rückgängig" and "Wiederholen" are wider than their 50 px keys | Open; needs shorter words from the reviewer |
| **Language** row in **Commands → Settings and help** | Done |
| German chosen from the browser's settings | Planned |
| Review by a German speaker | The [review sheet](localization.md#have-a-translation-reviewed) is ready; needs a reviewer |
| Name the available languages on the [website](#a-website-for-the-app-proposed) | Planned, with the website |
| Dutch | After German |
