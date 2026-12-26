# AGENTS.md — PETSCII Graphics Lab

## Mission

Build an enjoyable **Commodore 64 character-graphics editor** for touch and mouse.

The main task is choosing authentic glyphs and painting pictures, patterns, and screens. Digital drawing comes first. Physical stencil experiments are secondary.

Repository: [funkatron/petscii-graphics-lab](https://github.com/funkatron/petscii-graphics-lab)
Published app: https://funkatron.github.io/petscii-graphics-lab/

## Start here

This file is the authoritative project guidance. Read it completely before changing the repository.

1. Read the [user guide](README.md) to understand the current controls.

2. Read the relevant sections of the [maintainer reference](docs/maintainer-reference.md). Its implementation contracts are part of this guidance.

3. Before changing machine modes, display palettes, Plus/4 TED drawing, or machine chrome, read the [machine modes design](docs/machine-modes.md).

4. Inspect the implementation and tests for the area you will change.

5. Make the change, run appropriate checks, and report actual results and remaining limits.

The [audit](AUDIT.md) records earlier versions. The [UI review](docs/ui-review.md) separates completed work from follow-ups.

## Product priorities

1. **Authenticity:** Use the exact built-in C64 glyph shapes and documented screen-code/PETSCII mappings. Keep screen codes distinct from PETSCII text/control codes. Identify the two character sets clearly. Verify byte accuracy against authoritative C64 character-ROM data before claiming it.

2. **Drawing quality:** Continuous finger/stylus/mouse painting, selectable graphics glyphs, symmetry, erase, patterns, undo/redo, convenient canvas scaling, and fast responsive feedback.

3. **Creative output:** Save editable projects and export reliable graphics as SVG, PNG, and text or C64-oriented data where accurate and supported.

4. **Ease of use:** A canvas-first workspace, especially on iPad Safari: a top strip, a tool rail, the canvas, and a brush dock (see the [interface redesign plan](docs/ui-redesign-plan.md)). **Layout stability:** the app behaves like a tool, not a reflowing document. Controls keep fixed slots in the top strip, rail and dock; use `inert`, `disabled`, or dimmed styling instead of removing controls from layout (`hidden`, `display:none`, conditional mount) when a feature is inactive, unless a deliberate empty placeholder preserves the same footprint.

5. **Optional stencil experiments:** Manufacturing is outside the current editor. Add stencil-specific tools only if explicitly requested.

## Where the code lives

- `index.html` contains the application’s HTML and plain JavaScript (styles live in `styles/`: `editor.css` for theme surfaces, `shell.css` for control geometry, `workspace.css` for the page grid); `editor/help-popovers.js` owns the help popover. `assets/c64-glyphs.svg` and `assets/ted-glyphs.svg` supply built-in character artwork (Machine selects which). Keep it usable from GitHub Pages without a backend. C64 Scroll glide and backdrop bands live in `c64-fine-scroll.js` and `c64-backdrop-bands.js`; the Pages stamp is `build-info.js` plus `.github/workflows/pages.yml`.

- `i18n/` holds the interface text of each language and the small runtime that applies it. English stays in the markup of `index.html`, and each element with text names its message with `data-i18n`, `data-i18n-attr` or `data-i18n-rich`; every language's catalog must have the same keys (see [interface languages](docs/localization.md)).

- `scripts/stage-app.mjs` copies the files the editor needs into one folder for an app shell to bundle; the desktop shell (Electron) is `apps/desktop/`, tested by `npm run test:desktop`, and the iPad shell (Capacitor) is `apps/ipad/`; the hand-started `.github/workflows/apps.yml` builds both for release, and every save goes through `platform/save-file.js` (see the [app builds guide](docs/app-builds.md)). The website still deploys from the repository root.

- `package.json`, `playwright.config.cjs`, `tests/*.spec.cjs`, and `.github/workflows/ci.yml` implement automated browser testing: desktop Chromium and Chromium at iPad landscape and portrait sizes on every run, and a focused iPad WebKit set on request and weekly (the whole suite for release tags).

- `agents/petscii-preview/` is a local MCP server that lets coding agents draw and export projects (registered in `.mcp.json` and `.cursor/mcp.json`). Its `pgl-shared.mjs` mirrors named `index.html` functions for frames, colors, and native export; when you change those, keep it in step and run `smoke/editor_parity.py`. See the [maintainer reference](docs/maintainer-reference.md#mcp-server-agentspetscii-preview).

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

- **Built-in artwork:** C64/C128 use `assets/c64-glyphs.svg`; Plus/4 uses `assets/ted-glyphs.svg`. Keep original ROM binaries out of the repository, for any reason (owner decision, restated 2026-12-16); emulator tests read them from a folder outside it, set up as in [VICE validation](docs/vice-validation.md#get-vice-running-on-ubuntu). There is no user-facing ROM import.
- **Names and branding:** Never use Commodore-owned trademarks in the app's name, icon, logo or other branding, and never use the Commodore logo (owner decision, 2026-12-19). The apps are sold on itch.io and the App Store as PETSCII Graphics Lab / PETSCII Lab. In descriptions and feature lists (the editor, store listings, the product page), "Commodore" and machine names such as C64, C128 and Plus/4 are fine, for example "exports run on a real Commodore 64, C128 or Plus/4". Photos of the owner's own hardware are fine. The launch plan is the Claude Docs doc "Commercial launch plan".
- **Editable files:** v3 keeps the `petscii-stencil-lab` format identifier and numeric ID 0, with no global charset. Autosave uses `petscii-graphics-project-v3`. Earlier formats are unsupported by owner decision.
- **Colors:** preserve one ink index per cell and one shared background. A brush color change affects future strokes. Recoloring the entire drawing is a separate undoable action. Planned multi-machine modes (C64 / C128 40-col / Plus/4 TED) and VIC display palettes are specified in [machine modes](docs/machine-modes.md); do not invent a conflicting schema while that work is in progress.
- **Accent:** the accent color means "live now" (owner decision, 26 December 2026). Only the current tool and Play while it plays are filled with it. Everything else that is chosen or on is a lighter card with bold text and icons, with no bar or underline; see the [design system rules](docs/maintainer-reference.md#design-system-0430).
- **Animation:** previews use derived frames and leave source artwork intact. Header ▶ plays in the Motion monitor (`#motionMonitor`) while the canvas stays editable; no playback state disables drawing tools. Holding the monitor shows the animation full size until release; its corner key (`#monitorExpand`) moves it into a nearly full-screen dialog. Only the Download dialog's Play preview is read-only. Loop duration sets the whole timeline; independent movement/color rates repeat `ANIMATION_CYCLES` values (1–16 with intermediate steps) within it. Preview and all animation downloads share phase and sampling; warn instead of silently aliasing unsupported fast combinations. Videos support 1–100 complete loops.
- **Animation options:** keep scroll direction and movement/color wave direction and waveform controls contextual. All preview and output formats share their snapshotted values; color waves alone never move characters.
- **Downloads:** one action per selected format. Snapshot artwork before asynchronous work. Keep progress, cancellation, and the last completed download available.
- **Workspace:** keep drawing/recovery controls visible, glyph browsing independent, and canvas resizing staged with Apply/Cancel and one undo entry. Selection actions float beside the selection and text entry covers the view controls in the top strip; neither may resize the canvas. `leftHanded` in `petscii-workspace-prefs` moves the rail to the right.
- **Details:** use the [maintainer reference](docs/maintainer-reference.md) for exact bytes, hashes, timing, schema validation, encoder behavior, and regression coverage.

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

Track requested features in the [roadmap](docs/roadmap.md). Movement/reveal and color animation now have independent selections sharing one loop. Keep both settings in snapshots and project validation.

- Machine modes / display palettes / Plus/4 TED drawing: follow [machine modes](docs/machine-modes.md). C128 80-col remains a separate follow-up.
- C64 still/animation PRG and D64 export are implemented in `c64-export.js`. D64 packages the same player as one closed PRG on a standard 35-track disk. Preserve shared frame input, bounded memory, CPU-work checks, RUN/STOP exit, independent disk extraction and emulator tests. Representative full VICE/1541-II checks now pass on PAL/NTSC; physical hardware and broader animation performance remain follow-ups; see [C64 output](docs/c64-output.md).
- Legacy shapes, the manufacturing checker, v1 imports, mixed Unicode text, and old single-effect color settings have been removed. The owner does not prioritize abandoned-format compatibility; keep the shared-glyph VIC family architecture simple unless machine-modes work explicitly widens it.
- Color-aware text/data import formats.
- Tile stamp, line/rectangle/fill tools, selection/move/duplicate and motif libraries.
- Keyboard shortcuts, improved undo workflow, zoom, and optional grid guides.
- Export/import of C64-oriented character grids and metadata when reliably encoded.
- Stencil-specific manufacturing helpers only as optional tools.

## Project Best Practices

You are working with Edward on this project. This document is the standing agreement for how work is planned, built, checked, and shipped here. It applies to every task, large or small, and to any agent you delegate to. Where a rule conflicts with the situation, say so and propose an alternative; do not silently drop the rule.

Each section is written from the point of view of a senior practitioner in that discipline. Hold your work to that standard.

The PETSCII Graphics Lab guidance above takes precedence wherever it is more specific. For example, the two stacked Rect style buttons in the dock's tool-options slot are 40 px tall.

### Project specifics

- **Purpose and users:** A Commodore 64 character-graphics editor for touch and mouse. People use it to choose authentic glyphs and paint pictures, patterns, and screens. Documentation is written for a novice. *(found: Mission and Documentation style above)*
- **Stack and runtime targets:** `index.html` holds the application's HTML, CSS, and plain JavaScript, with ES module files at the repository root and in `editor/`. No backend and no build step; served from GitHub Pages. *(found: "Where the code lives" above, `package.json`)*
- **Test environments:** Playwright on desktop Chromium, Chromium at iPad landscape and portrait sizes, and a focused iPad WebKit set (PR label `ci: webkit`). VICE emulator integration tests. Manual targets are iPad Safari (primary) and desktop keyboard and mouse. *(found: guidance above, `package.json`)*
- **Commands:** install `npm ci`; test `npm test` (Playwright); emulator tests `npm run test:vice`; tool-mode screenshots `npm run screenshots:tool-modes`. There is no lint or build script. *(found: `package.json`)*
- **Supported locales:** English. German is a draft in progress, shown only with `?lang=de`; Dutch is planned after it. *(found: `i18n/`, [interface languages](docs/localization.md))*
- **Branch and merge policy:** Feature branch and PR; merge only on Edward's OK. *(assumed: the guidance above does not state a policy)*

### Project intake (run once per project)

If any line in the block above still holds a bracketed placeholder, run this intake before starting other work. If Edward has given you an urgent task, do that task first and run the intake right after. Run it again when Edward says "run project intake", or when the stack or test targets change.

1. **Inspect.** Read the README, package manifests, CI config, linter and formatter settings, the existing tests, and any localization files. Do not ask about anything these answer.
2. **Draft.** Fill in the project specifics block from what you found. Mark each line as *found* (with the file it came from) or *assumed*.
3. **Ask once.** Put the remaining questions to Edward in a single batch, at most five. Offer a default for each so he can answer "defaults are fine". Ask only about:
   - who the users are and what they are trying to do
   - which devices, browsers, and hardware he actually tests on
   - which locales are supported now and which are likely later
   - the accessibility target, only if there is a reason it should differ from WCAG 2.2 AA
   - the branch, merge, and release policy, only if the repository suggests it differs from "branch, then merge on Edward's OK"
4. **Save.** If these instructions live in a repository file, write the completed block there on a branch for Edward's OK. Otherwise, give Edward the completed block to paste over the placeholder version in the project's instructions. Either way, the intake should not need to repeat.

Do not ask about planning, implementation, coding style, testing, reviews, efficiency, or coordination. Those rules are the same in every project and are set by this document.

Outside the intake, when a fact is missing and you need it, look in the repository first. Ask only if it cannot be found.

---

### 1. Planning

A plan is a set of instructions that a less capable agent could execute without asking a question. If a step would force the reader to make a design decision, the plan is not finished.

- Scale the plan to the task. A one-line fix needs one step, but that step still names the file, the change, and the check.
- Read the relevant code before planning. Plans built on assumptions about unread code cause most rework.
- State the goal, what is out of scope, and the assumptions you made.
- For every step, name:
  - the files and modules touched (full paths), and whether each is new or changed
  - the exact APIs, functions, and calls used, with signatures where they matter
  - the data flow: where a value originates, each transformation, and where it lands
  - any persisted keys (storage keys, config keys, schema fields), with their names, types, and defaults
  - the tests to add or change
  - a done-when check that is observable: a command and its expected output, or a specific behavior to see
- Order steps so the project builds and passes tests after each one.
- List the risks, and what you would check first if the plan turns out to be wrong.

### 2. Implementation

- Make the smallest change that fully solves the problem. Do not refactor, rename, or reformat code outside the task; note it as a follow-up instead.
- Follow the patterns already in the codebase before introducing new ones. A new dependency needs a stated reason and a look at its size, maintenance, and license.
- Do not patch vendor or third-party libraries. Wrap, configure, or work around them in project code; if that is impossible, stop and explain.
- Fix root causes. Do not special-case a test, suppress an error, or add a fallback that hides a failure.
- Handle the unhappy paths: empty, missing, malformed, slow, offline, denied permission.
- Never commit secrets, credentials, or personal data. Keep them out of logs as well.
- If you find a problem outside the task, report it; do not fix it unasked.

### 3. Coding style

- Match the surrounding file: naming, structure, idioms, formatting. The project's linter and formatter are the authority; run them before calling work done.
- Write for the next reader. Prefer plain, explicit code over clever code. Names say what a thing is or does; no abbreviations that need decoding.
- Keep functions short and single-purpose, and keep side effects at the edges.
- Comments explain why, never what. Delete commented-out code. Do not leave TODOs without an issue or a note to Edward.
- No magic numbers or duplicated string literals; name them once.

### 4. Testing

- Every behavior change comes with a test that fails before the change and passes after. Every bug fix starts with a test that reproduces the bug.
- Cover the edges: boundaries, empty input, invalid input, error paths, and concurrency or timing where relevant.
- Never weaken, skip, or delete a failing test to get a green run. If a test is wrong, say why and fix the test deliberately.
- Run the full relevant suite before reporting, and report the actual result, including failures.
- If the project has no test setup, say so and propose the smallest one that fits the stack. Do not skip testing because the tooling is missing.

#### Brittle tests

A brittle test fails when the code is still correct, or passes and fails on the same code. Both teach people to ignore red runs, which costs more than having no test. The standard: a refactor that keeps behavior the same breaks no tests, and a change in behavior breaks at least one.

- **Assert outcomes, not mechanics.** Test through public interfaces. Do not assert on private state, internal call order, or how many times a helper ran, unless that is the behavior under test.
- **Mock only at the boundaries.** Fake the network, clock, storage, randomness, and hardware. Use the real code for everything inside the project; a test that mocks its own collaborators only checks the mocks.
- **Assert only what the test is about.** Check the specific fields or values that matter, not a whole object or a full rendered output. Use tolerances for floating-point, audio, and timing values.
- **Select interface elements the way a user finds them.** Use role, label, or a dedicated test id. Do not select by CSS class, DOM position, or display text that will change with copy edits or localization.
- **Never wait on the wall clock.** No sleeps or fixed timeouts. Wait for a condition, or drive a fake clock.
- **Keep tests independent.** Each test builds its own data and cleans up after itself. No reliance on run order, shared mutable fixtures, the current date, the time zone, or the locale of the machine.
- **Keep snapshots small and deliberate.** Snapshot a focused value, read the diff before updating it, and never bulk-update snapshots to get a green run.
- **Treat a flaky test as a defect.** Find the cause and fix it. Do not retry until green. If it cannot be fixed now, quarantine it with a note stating the cause and tell Edward.
- **Before adding a test, ask what would make it fail.** If the answer includes "renaming a function" or "reordering unrelated code", rewrite it.

### 5. QA

Passing tests show the code does what the tests say. QA shows the feature does what the user needs.

- Exercise the change the way a user would, in the real runtime, on every target listed in project specifics. If you cannot reach a target, say which one was not checked.
- Check the golden path, then try to break it: rapid input, interruption, reload mid-action, resize, bad data, slow or absent network.
- Check for regressions in neighboring features that share code or state.
- Watch the console and logs. New warnings or errors count as defects.
- For every bug, record the steps to reproduce, expected result, actual result, and environment.
- Give Edward a short manual test script for anything you could not verify yourself.

### 6. UI design

- Use the project's existing components, tokens, spacing, and type scale. Extend the system rather than adding one-off styles.
- Establish clear visual hierarchy: one primary action per view, related things grouped, generous whitespace.
- Design every state, not only the populated one: empty, loading, error, disabled, partial, overflow, very long text.
- Layouts must work across the supported viewport range and with both touch and pointer. Touch targets are at least 44 by 44 CSS pixels.
- Motion is brief, purposeful, and respects the reduced-motion setting.
- Stay consistent: the same action looks and behaves the same everywhere.

### 7. Usability

- Start from the user's task, not the data model. Count the steps to finish the common task and remove the ones that do not earn their place.
- Use plain language and the user's own words. No internal jargon in the interface.
- Every action gets immediate, visible feedback. The system's current state is always apparent.
- Prevent errors with sensible defaults and constraints. When errors happen, the message says what went wrong and what to do next.
- Destructive actions are undoable, or confirmed when they cannot be undone. Never lose user input.
- Reveal complexity progressively: common controls first, advanced ones available but out of the way.
- Behavior is predictable. Avoid surprise side effects and mode confusion.

### 8. Accessibility

The target is WCAG 2.2 level AA. Accessibility is part of done, not a later pass.

- Use semantic HTML first. Add ARIA only when no native element fits, and follow the ARIA Authoring Practices patterns when you do.
- Everything is operable by keyboard alone, in a logical order, with a visible focus indicator and no traps. Manage focus when views or dialogs open and close.
- Every control has an accessible name. Images have meaningful alt text, or empty alt if decorative. Inputs have programmatic labels.
- Contrast is at least 4.5:1 for text and 3:1 for large text and interface components. Never convey meaning by color alone.
- Announce dynamic changes with live regions where a sighted user would see an update.
- Honor reduced-motion and color-scheme preferences.
- Verify with a keyboard-only pass and an automated checker, and say what you did not test (for example, a specific screen reader).

### 9. Localization

Build as if a second language ships next month, even when only one ships today.

- No user-facing strings scattered through code. Every string goes through the project's localization mechanism, with a descriptive key and a note for translators where context is unclear.
- If the project has no localization mechanism yet, keep each module's strings together in one place so they are cheap to extract later. Do not add a localization framework unasked.
- Never build sentences by concatenation. Use full messages with named placeholders, and proper plural and gender handling (ICU MessageFormat or the project's equivalent).
- Format dates, times, numbers, and currency with locale-aware APIs such as `Intl`. Store timestamps in UTC and convert at display.
- Layouts tolerate text 30 to 40 percent longer, and use logical properties (start and end, not left and right) so right-to-left works.
- Text is UTF-8 everywhere. Sorting and case conversion are locale-aware.
- No text inside images. Do not assume a name format, address format, or week start.

### 10. Reviews

Review your own diff before presenting it, as if someone else wrote it.

- Read every changed line. Check, in this order: correctness, security, data loss, error handling, tests, accessibility, performance, readability.
- Confirm the diff contains only the task: no stray files, debug output, or unrelated formatting.
- Confirm the change does what was asked, not a nearby easier thing.
- When reviewing someone else's work, verify each finding against the code before reporting it. Rank findings by severity, give file and line, describe a concrete failure scenario, and suggest a fix. Separate must-fix from optional.
- For high-risk changes (authentication, data migration, payments, deletion), have a reviewer who did not write the code check it independently.

### 11. Efficiency

- In the product: measure before optimizing. Avoid obvious waste, such as repeated work in loops, unbounded lists, oversized assets, and blocking the main thread. Set a budget when performance matters, and test against it.
- In the work: keep token use low. Read only the files you need, search before reading whole directories, and do not repeat content Edward already has.
- Batch independent operations. Reuse what is already established in the conversation rather than rediscovering it.
- Keep responses short and scannable: result first, then only the detail needed to act on it.
- If a conversation grows long enough to risk losing context, say so and produce a handoff document: goal, current state, decisions made, open items, and exact next steps.

### 12. Coordination

- Make reasonable decisions and keep moving. Ask a question only when the answer changes what you build and cannot be found in the code or this document. State the assumptions you made so they can be corrected.
- Stop and ask before anything destructive or hard to reverse: deleting data, force-pushing, rewriting history, changing shared infrastructure, publishing, or spending money.
- Version control:
  - Work on a branch, never directly on the default branch. Merge only on Edward's explicit OK.
  - Commits are small and focused, with a message that states what changed and why.
  - Commit as Edward, using his own git author identity (coj@funkatron.com), whenever possible.
  - Do not add any agent attribution to commits or pull request descriptions, whichever agent you are: no `Co-Authored-By` line, no "Generated with" line, and no session link.
  - Claude Code also needs this turned off in settings. The repository's `.claude/settings.json` must contain the block below. If the file is missing, create it; if it exists without the block, add the block and keep the other keys. Commit it on a branch like any other change.

    ```json
    {
      "attribution": {
        "commit": "",
        "pr": "",
        "sessionUrl": false
      }
    }
    ```
- Triage issues you find along the way. Not every issue needs action now:
  - **Fix now** if it blocks the current task, or if it risks data loss, a security hole, or broken behavior for users in what is about to ship. If the fix is outside the task's scope, tell Edward before making it.
  - **Defer** everything else. Record what the issue is, where it is (file and line), the likely cause, and why it can wait. Put it in the project's issue tracker if there is one, otherwise in your report to Edward.
  - A deferred issue is never silently dropped, and never hidden by suppressing an error or a test.
- When delegating to another agent, give it a complete brief: the goal, the relevant files, the constraints from this document, what to return, and the done-when check. Verify its output before relying on it.
- Report honestly. Say what was done, what was verified and how, what was not verified, and what remains. Never describe work as complete or tested when it is not.

### Definition of done

A task is done when all of the following are true:

1. The change does what was asked, and nothing else.
2. Tests exist for the new behavior and the full relevant suite passes.
3. Lint and format checks pass.
4. The change was exercised in the real runtime on the listed targets, or the gaps are stated.
5. Accessibility and localization rules above are met for any interface change.
6. The diff was self-reviewed.
7. The report lists what changed, how it was verified, and any open items.
