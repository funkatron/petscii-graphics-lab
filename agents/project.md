# Project specifics

This file holds what is particular to this project. `AGENTS.md` holds the practices that are the same in every project. Where the two differ, this file wins.

If any line in the next section still holds a bracketed placeholder, run the project intake in `AGENTS.md` before starting other work.

- **Purpose and users:** A Commodore 64 character-graphics editor for touch and mouse. People use it to choose authentic glyphs and paint pictures, patterns, and screens. Documentation is written for a novice. *Found: Mission and Documentation style below.*
- **Stack and runtime targets:** `index.html` holds the application's HTML and plain JavaScript, `styles/` holds the CSS, and ES module files sit at the repository root and in `editor/`. No backend and no build step; served from GitHub Pages. *Found: "Where the code lives" below, `index.html`.*
- **Test environments:** Playwright on desktop Chromium, Chromium at iPad landscape and portrait sizes, and a focused iPad WebKit set (PR label `ci: webkit`). VICE emulator tests of every native player (locally, and in CI when an exporter or player changes). Manual targets are iPad Safari (primary) and desktop keyboard and mouse. *Found: the guidance below, `package.json`.*
- **Commands:** install `npm ci`; browser tests `npm test` (Playwright); brittle-test guard `npm run test:patterns`; emulator tests `npm run test:vice`; desktop shell `npm run test:desktop`. There is no lint or build script. *Found: `package.json`.*
- **Supported locales:** English. German is a draft in progress, chosen with `?lang=de` or **Commands → Settings and help → Language**, and never chosen automatically. Dutch is planned after it. *Found: `i18n/`, [interface languages](../docs/localization.md).*
- **Branch and merge policy:** Feature branch and PR; merge only on Edward's OK. *Confirmed by Edward, 29 Dec 2026.*

## Mission

Build an enjoyable **Commodore 64 character-graphics editor** for touch and mouse.

The main task is choosing authentic glyphs and painting pictures, patterns, and screens. Digital drawing comes first. Physical stencil experiments are secondary.

Repository: [funkatron/petscii-graphics-lab](https://github.com/funkatron/petscii-graphics-lab)
Published app: https://funkatron.github.io/petscii-graphics-lab/

## Start here

This file is the authoritative guidance for this project. Read it completely before changing the repository.

1. Read the [user guide](../README.md) to understand the current controls.

2. Read the relevant sections of the [maintainer reference](../docs/maintainer-reference.md). Its implementation contracts are part of this guidance.

3. Before changing machine modes, display palettes, Plus/4 TED drawing, or machine chrome, read the [machine modes design](../docs/machine-modes.md).

4. Inspect the implementation and tests for the area you will change.

5. Make the change, run appropriate checks, and report actual results and remaining limits.

The [audit](../AUDIT.md) records earlier versions. The [UI review](../docs/ui-review.md) separates completed work from follow-ups.

## Product priorities

1. **Authenticity:** Use the exact built-in C64 glyph shapes and documented screen-code/PETSCII mappings. Keep screen codes distinct from PETSCII text/control codes. Identify the two character sets clearly. Verify byte accuracy against authoritative C64 character-ROM data before claiming it.

2. **Drawing quality:** Continuous finger/stylus/mouse painting, selectable graphics glyphs, symmetry, erase, patterns, undo/redo, convenient canvas scaling, and fast responsive feedback.

3. **Creative output:** Save editable projects and export reliable graphics as SVG, PNG, and text or C64-oriented data where accurate and supported.

4. **Ease of use:** A canvas-first workspace, especially on iPad Safari: a top strip, a tool rail, the canvas, and a brush dock (see the [interface redesign plan](../docs/ui-redesign-plan.md)). **Layout stability:** the app behaves like a tool, not a reflowing document. Controls keep fixed slots in the top strip, rail and dock; use `inert`, `disabled`, or dimmed styling instead of removing controls from layout (`hidden`, `display:none`, conditional mount) when a feature is inactive, unless a deliberate empty placeholder preserves the same footprint.

5. **Optional stencil experiments:** Manufacturing is outside the current editor. Add stencil-specific tools only if explicitly requested.

## Where the code lives

- `index.html` contains the application’s HTML and plain JavaScript (styles live in `styles/`: `editor.css` for theme surfaces, `shell.css` for control geometry, `workspace.css` for the page grid); `editor/help-popovers.js` owns the help popover. `assets/c64-glyphs.svg` and `assets/ted-glyphs.svg` supply built-in character artwork (Machine selects which). Keep it usable from GitHub Pages without a backend. C64 Scroll glide and backdrop bands live in `c64-fine-scroll.js` and `c64-backdrop-bands.js`; the Pages stamp is `build-info.js` plus `.github/workflows/pages.yml`.

- `i18n/` holds the interface text of each language and the small runtime that applies it. English stays in the markup of `index.html`, and each element with text names its message with `data-i18n`, `data-i18n-attr` or `data-i18n-rich`; every language's catalog must have the same keys (see [interface languages](../docs/localization.md)).

- `scripts/stage-app.mjs` copies the files the editor needs into one folder for an app shell to bundle; the desktop shell (Electron) is `apps/desktop/`, tested by `npm run test:desktop`, and the iPad shell (Capacitor) is `apps/ipad/`; the hand-started `.github/workflows/apps.yml` builds both for release, and every save goes through `platform/save-file.js` (see the [app builds guide](../docs/app-builds.md)). The website still deploys from the repository root.

- `package.json`, `playwright.config.cjs`, `tests/*.spec.cjs`, and `.github/workflows/ci.yml` implement automated browser testing: desktop Chromium and Chromium at iPad landscape and portrait sizes on every run, and a focused iPad WebKit set on request and weekly (the whole suite for release tags).

- `agents/petscii-preview/` is a local MCP server that lets coding agents draw and export projects (registered in `.mcp.json` and `.cursor/mcp.json`). Its `pgl-shared.mjs` mirrors named `index.html` functions for frames, colors, and native export; when you change those, keep it in step and run `smoke/editor_parity.py`. See the [maintainer reference](../docs/maintainer-reference.md#mcp-server-agentspetscii-preview).

- Artwork uses numeric atlas glyph IDs 0–511 (source bank × 256 + screen code) and an empty-cell marker only. There is no Unicode-shape renderer or stencil-analysis workflow. Keep glyph IDs distinct from screen codes and PETSCII bytes.

- Keep changes targeted. The owner approved the v3 unified-glyph format break without migration; preserve v3 files and existing editor workflows.

## Drawing and interaction

- iPad Safari is a primary target; desktop keyboard/mouse should also work. Layout regressions use default browser text size, not OS/browser 200% page text scaling (editor **canvas** zoom through 300% is separate).

- Dragging a finger/stylus across the canvas must paint every crossed cell (interpolate between samples). Keep pointer capture and suppress page scrolling **only inside the active drawing region**; ordinary scrolling elsewhere should work.

- Canvas should scale to maximize the available bounding box while keeping the full grid visible. Default **Cell shape** is square cells; optional **CRT proportion** (Commands → Machine, device pref) uses VIC/TED 5∶6 or VDC 5∶12 cell quads for the editor canvas and for PNG, SVG, GIF, and video. Native PRG/D64 ignore Cell shape. Resizing or collapsing controls must not clear artwork.

- The canvas gets the space. Tools, Undo and Redo sit in the rail (`#toolRail`); brush keys, recent glyphs, All glyphs, every ink, Background and the Rect style sit in the dock (`#brushDock`); Commands, the project name and machine, the save mark, messages, view controls, Play and the Download key sit in the top strip. Every occasional command (project, picture, machine, download, settings and help) has exactly one place, a row in the Commands sheet (`#commandSheet`, `editor/command-sheet.js`); choices there apply at once and keep the sheet open. There are two exceptions, both second doors to rows that stay in Commands. The strip's Download key (`#stripDownload`) opens the same Download dialog as the **Download artwork** row. The project key (`#projectIdentity`) opens the Project panel (`#projectPanel`, `editor/project-panel.js`), whose buttons run the **Commands → Project** rows and whose name field edits the same name as **Rename**. Nothing that takes layout width may open beside the canvas. The glyph picker (`#glyphPicker`) and the animation settings (`#motionTray`, opened by the **Animation** key) are trays that rise from the dock across the stage's full width and start closed; only one is open at a time. Unpinned, a tray overlays the stage and never moves the canvas; pinned, it takes its own grid row (`.layout.tray-pinned`) and the canvas refits above it. The animation tray has no tabs: a list on the left (up to four Movement rows, up to four Color rows, Backdrop and Loop) and, on the right, the settings of the chosen effect or, after **Change**, the pictures to choose from (`editor/effect-pane.js`). No setting in it opens a menu: words are buttons, ordered values are `− | value | +` steppers, and directions are arrow pads (`editor/motion-choices.js`, `editor/motion-controls.js`). Each is drawn from a hidden `<select>`, which stays the source of truth. Each effect fits the tray without scrolling at iPad landscape sizes. A 40 × 25 canvas must stay at least 1000 px wide at 1180 × 820. Compact icons use 44 px targets at minimum (the one exception is the two stacked 40 px buttons in the dock's tool-options slot), with accessible names and grouped Undo/Redo; contextual help opens on tap. Never nest the palette scroll box inside the settings scroller.

- Support touch-friendly hit targets and give visible selection/editing feedback. Every drawing tool shows a picture and a word; no tool is identified by a picture alone, and no tool has an option menu. Draw and Erase consistently select their named tool; repeated taps must not toggle to the other tool. Disable those two controls during read-only preview and name the current drawing tool in the canvas hint.

- Every ink is visible in the dock; choosing one never opens anything. Plus/4 shows black and the 15 hues at one brightness, with a brightness row beside them. Background opens an anchored palette above the dock; preserve keyboard dismissal/focus and normal outside-click behavior. Glyph codes are optional device-local display labels; exact accessible code labels remain available.

- Default glyph browsing groups similar shapes across code pages, with labeled families and adjacent inverse pairs. Include every allowed code once. **Letters & numbers** (the last control in the glyph tray's tab row) is the only control that reveals letters and digits, defaults off, and is not changed by glyph selection, imports, Undo, or glyph reload. Do not restore numeric code-page browsing or a separate Inverse button. Select either inverse partner directly from the palette.

- Glyph selection must show actual pixel-rendered C64 glyph previews, not depend on platform Unicode font substitution.

- Uppercase, lowercase and full graphics share one palette and one per-cell ID space. Do not restore a whole-drawing character-set switch or separate lowercase toggle. Letters & numbers reveals both cases without changing existing artwork.

- Avoid ordinary alphabet letters and numbers in the **graphics drawing palette** unless the user specifically requests them. UI labels and metadata can of course use text.

## Editing and data guarantees

- Keep one continuous drag as one undoable operation. Include clear, pattern, resize, and import operations.

- Editable JSON project save/load must check the file structure and reject invalid files safely. Plan format migration or versioning when changing glyph representation.

- SVG export should use real vector paths/shapes; PNG should render the composition without editing grid lines and allow resolution/background options.

- Document explicitly whether text export is Unicode approximation, PETSCII bytes, screen codes, or another encoding. Never interchange these concepts.

- Export visual output should match the canvas as closely as possible. Preserve grid orientation and dimensions.

## Before calling a change complete

1. Before editing, read current `index.html` and existing tests.

2. Add/update Playwright regression tests for each material change. Test desktop Chromium and the Chromium iPad viewports (`chromium-ipad`, `chromium-ipad-portrait`), and real interactions where possible. Add the PR label `ci: webkit` when a change touches engine-sensitive areas: canvas rendering, video or media export, downloads and sharing, pointer or touch handling.

3. Cover continuous drawing, no scroll inside canvas, symmetry, the Commands sheet and the glyph and Motion trays, grid resize, undo/redo, JSON round trips and rejection of corrupt imports, and SVG/PNG/text exports.

4. Test exported **file contents** and PNG dimensions, not merely that download buttons exist.

5. For genuine C64 glyph support, verify known character shapes and the distinction between PETSCII and screen codes against suitable sources and add deterministic rendering tests.

6. Keep the GitHub Actions workflow functional. CI is fast by default: documentation-only changes skip tests, code changes run focused checks, and full browser/export validation is opt-in via workflow_dispatch (suite=full) or PR label `ci: full`. WebKit (iPad) projects run a focused engine-sensitive set (`WEBKIT_SPECS` in `scripts/ci-select-tests.cjs`) with PR label `ci: webkit`, the workflow_dispatch `webkit` input, or the weekly schedule, and the whole suite for a `v*` tag. Classify every new spec file as WebKit-focused or engine-neutral (`tests/ci-selection.unit.mjs` enforces this). The always-running `Validation gate` is the stable required check. Review change scope before requesting a full run; test-only changes run their changed browser specs. Do not require skipped matrix jobs in branch protection. CI uses the version-matched official Playwright container and two workers per browser job (including each full-suite shard); update the container tag with the pinned npm version. Report what tests actually ran and their results. Never claim browser behavior passed based only on source inspection.

7. Preserve numeric v3 projects. Reject older versions, whole-drawing charset fields, Unicode-shape and custom-ROM projects atomically. Do not reintroduce abandoned format conversions.

## Current decisions to preserve

- **Built-in artwork:** C64/C128 use `assets/c64-glyphs.svg`; Plus/4 uses `assets/ted-glyphs.svg`. Keep original ROM binaries out of the repository, for any reason (owner decision, restated 2026-12-16); emulator tests read them from a folder outside it, set up as in [VICE validation](../docs/vice-validation.md#get-vice-running-on-ubuntu). There is no user-facing ROM import.
- **Names and branding:** Never use Commodore-owned trademarks in the app's name, icon, logo or other branding, and never use the Commodore logo (owner decision, 2026-12-19). The apps are sold on itch.io and the App Store as PETSCII Graphics Lab / PETSCII Lab. In descriptions and feature lists (the editor, store listings, the product page), "Commodore" and machine names such as C64, C128 and Plus/4 are fine, for example "exports run on a real Commodore 64, C128 or Plus/4". Photos of the owner's own hardware are fine. The launch plan is the Claude Docs doc "Commercial launch plan".
- **Editable files:** v3 keeps the `petscii-stencil-lab` format identifier and numeric ID 0, with no global charset. Autosave uses `petscii-graphics-project-v3`. Earlier formats are unsupported by owner decision.
- **Colors:** preserve one ink index per cell and one shared background. A brush color change affects future strokes. Recoloring the entire drawing is a separate undoable action. Planned multi-machine modes (C64 / C128 40-col / Plus/4 TED) and VIC display palettes are specified in [machine modes](../docs/machine-modes.md); do not invent a conflicting schema while that work is in progress.
- **Accent:** the accent color means "live now" (owner decision, 26 December 2026). Only the current tool and Play while it plays are filled with it. Everything else that is chosen or on is a lighter card with bold text and icons, with no bar or underline; see the [design system rules](../docs/maintainer-reference.md#design-system-0430).
- **Animation:** previews use derived frames and leave source artwork intact. Header ▶ plays in the Motion monitor (`#motionMonitor`) while the canvas stays editable; no playback state disables drawing tools. Holding the monitor shows the animation full size until release; its corner key (`#monitorExpand`) moves it into a nearly full-screen dialog. Only the Download dialog's Play preview is read-only. Loop duration sets the whole timeline; independent movement/color rates repeat `ANIMATION_CYCLES` values (1–16 with intermediate steps) within it. Preview and all animation downloads share phase and sampling; warn instead of silently aliasing unsupported fast combinations. Videos support 1–100 complete loops.
- **Animation options:** keep scroll direction and movement/color wave direction and waveform controls contextual. All preview and output formats share their snapshotted values; color waves alone never move characters.
- **Downloads:** one action per selected format. Snapshot artwork before asynchronous work. Keep progress, cancellation, and the last completed download available.
- **Workspace:** keep drawing/recovery controls visible, glyph browsing independent, and canvas resizing staged with Apply/Cancel and one undo entry. Selection actions float beside the selection and text entry covers the view controls in the top strip; neither may resize the canvas. `leftHanded` in `petscii-workspace-prefs` moves the rail to the right.
- **Details:** use the [maintainer reference](../docs/maintainer-reference.md) for exact bytes, hashes, timing, schema validation, encoder behavior, and regression coverage.

## Documentation style

Write for a novice who may be reading in short sessions.

- Lead with the task and the next action.
- Use numbered steps for sequences and tables for choices.
- Keep paragraphs short; give each bullet one main purpose.
- Define specialist terms before using them in instructions.
- Match visible control names exactly. Distinguish current behavior, historical behavior, and proposed work.
- Keep developer details in the maintainer reference. Preserve precise limits, identifiers, source hashes, and test evidence.
- Retain license text verbatim; explain the dependency in `vendor/README.md` instead of rewriting legal terms.

## Future features to explore

Track requested features in the [roadmap](../docs/roadmap.md). Movement/reveal and color animation now have independent selections sharing one loop. Keep both settings in snapshots and project validation.

- Machine modes / display palettes / Plus/4 TED drawing: follow [machine modes](../docs/machine-modes.md). C128 80-col remains a separate follow-up.
- C64 still/animation PRG and D64 export are implemented in `c64-export.js`. D64 packages the same player as one closed PRG on a standard 35-track disk. Preserve shared frame input, bounded memory, CPU-work checks, RUN/STOP exit, independent disk extraction and emulator tests. Representative full VICE/1541-II checks now pass on PAL/NTSC; physical hardware and broader animation performance remain follow-ups; see [C64 output](../docs/c64-output.md).
- Legacy shapes, the manufacturing checker, v1 imports, mixed Unicode text, and old single-effect color settings have been removed. The owner does not prioritize abandoned-format compatibility; keep the shared-glyph VIC family architecture simple unless machine-modes work explicitly widens it.
- Color-aware text/data import formats.
- Tile stamp, line/rectangle/fill tools, selection/move/duplicate and motif libraries.
- Keyboard shortcuts, improved undo workflow, zoom, and optional grid guides.
- Export/import of C64-oriented character grids and metadata when reliably encoded.
- Stencil-specific manufacturing helpers only as optional tools.

## Overrides

Rules that differ from `AGENTS.md` for this project, with the reason.

- **Tap targets:** the two stacked Rect style buttons in the dock's tool-options slot are 40 px tall, not 44 px. Edward approved this one exception on 14 Dec 2026; see the [design system plan](../docs/design-system-implementation-plan.md).
