# Modularization slices (roadmap #7)

**Goal:** Shrink the `index.html` module script without a bundler or build step. GitHub Pages keeps static ESM imports.

Slices **1–6** are shipped. Slice **5** (`editor/help-popovers.js`) landed in **0.37.0**; help sentences stay in `index.html`. Slice **6** (`editor/export-progress.js`) landed in **0.52.1**. See [owner-program-queue.md](owner-program-queue.md).

## Proposed modules (order)

| Slice | Module | Owns | Leaves in boot |
| --- | --- | --- | --- |
| 1 | `editor/canvas-view.js` | `canvasZoom`, `centerGuides`, `fit`, `drawCenterGuides`, frame pan/zoom wheel, `updateCanvasViewChrome` | DOM refs, `redraw` callback, prefs read/write |
| 2 | `editor/drawing-tools.js` | `toolPreview`, line/rect/select/move, `toolDrag`, tap endpoints | `grid`, `commitTool`, pointer-stroke paint path |
| 3 | `editor/stage-hint.js` | `updateDrawingHint`, symmetry/tap chrome hooks | Tool names, animation preview flag |
| 4 | `editor/download-shell.js` | Download dialog open/close, tab wiring, preview refresh hooks | Exporters in existing `*-export.js` |
| 5 | `editor/help-popovers.js` | `helpFor`, `contextHelp`, section append rules | Section HTML in `index.html` |
| 6 | `editor/export-progress.js` | Animation download progress bars and status lines; `downloadReadyFile` | `exportAnimation`, task and cancel state |

## Contracts

- **State:** Explicit imports from a thin `editor/state.js` or passed `init({...})` bag — no new hidden globals.
- **Tests:** Each slice keeps current Playwright specs green; add `*.unit.mjs` only for pure helpers moved out.
- **Version:** One user-visible bump per merged slice if behavior or strings change.

## Slice 1 checklist (`canvas-view.js`)

### Slice 1 (`canvas-view.js`)

- [x] **1a:** `drawCenterGuides`, `centerFrameScroll`, `editorZoomed`.
- [x] **1b:** `initCanvasView` — `fit`, `setCanvasZoom`, wheel zoom, two-finger pan, `updateCanvasViewChrome`.
- [x] `index.html` wires `stageView`; `tests/canvas-view.unit.mjs` covers fit/zoom helpers.

### Slice 2 (`drawing-tools.js`)

- [x] **2a:** `applyToolPreview`, `normalizeSelectionRect`, `strokeToolOutline`.
- [x] **2b:** `initDrawingTools` — vector pointer listeners; index keeps paint/fill/picker/text.
- [x] `tests/drawing-tools.unit.mjs`.

### Slice 3 (`stage-hint.js`)

- [x] `buildDrawingHintText`, `syncSymmetryChrome`, `syncTapEndpointsChrome`.
- [x] `index.html` `drawingHintState()` bag; `tests/stage-hint.unit.mjs`.

### Slice 4 (`download-shell.js`)

- [x] `initDownloadShell({ $, closeOtherSurfaces, onOpen, onRefresh })` owns open/close, backdrop-click close, refresh on change, export tabs (click + Arrow/Home/End), and the still/animation format toggles.
- [x] Preview rendering, filename note and exporters stay in `index.html` / `*-export.js` and are called through hooks.
- [x] `downloadShell.onTabChange(fn)` replaces the old global `selectExportTab` wrapper used by the native size check.
- [x] `tests/download-shell.unit.mjs` covers tab-key navigation and backdrop hit testing.

CI: `workspace.spec.cjs` (stage hint), `animation.spec.cjs`, drawing/canvas specs.

### Slice 5 (`help-popovers.js`)

- [x] `initHelpPopovers({ $ })` creates `#contextHelp`, `helpFor`, close/focus behavior, and `attachSection` for disclosure wrappers versus heading rows.
- [x] Help sentences stay in `index.html`.
- [x] `tests/help-popovers.unit.mjs` covers the anchor choice. Playwright help specs stay on `cleanup.spec.cjs` and `animation-glossary.spec.cjs`.

### Slice 6 (`export-progress.js`)

- [x] `initExportProgress({ $ })` returns `begin(kind)`, `frame(kind, current, total)`, `phase(message, indeterminate)` and `end()`. `index.html` binds them to the old names (`beginExportProgress`, `setExportFrameProgress`, `setExportPhase`, `endExportProgress`), so call sites did not change.
- [x] `downloadReadyFile(file)` moved with it. The progress messages live together in the module.
- [x] `tests/export-progress.unit.mjs` covers the labels, the percentage, both bars and the status lines. Playwright coverage stays on `download-actions.spec.cjs` and the animation download specs.

## What is left in the boot script

At 0.52.1 the boot script is about 200 KB with about 200 functions. Reaching "imports, DOM queries and `init()` calls" takes many more slices. Take them one at a time, smallest and most self-contained first:

| Next slice | Candidate functions | Watch out for |
| --- | --- | --- |
| 7 | Native readiness wording: `reuSizeLabel`, `meterFact`, `timeShareFact`, `storedAsFact`, `lowerFrameRateText`, the `*PlayerInfo` builders | Mostly text; unit-test the wording |
| 8 | Popover positioning: `positionBackgroundPopover`, `positionZoomPopover`, `positionSymmetryPopover` | Layout specs on all three Chromium projects |
| 9 | Ink palette chrome: `makeSwatchButton`, `rebuildInkPalettes`, `syncTedLuma`, `setTedLuma`, `updateColorUI` | Plus/4 brightness row |
| Later | Animation preview, frames, history, projects, glyph browsing | `pgl-shared.mjs` mirrors frame and color functions (run `smoke/editor_parity.py`); `tests/c64-capacity-fixtures.cjs` and `tests/c64-reu.spec.cjs` inject test bridges that call `animationSource`, `animationExportFrames`, `animationCells` and `buildNativeExportFrames` by name |
