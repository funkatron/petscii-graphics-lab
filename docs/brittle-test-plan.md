# Brittle-test cleanup plan

Requested by Edward on 18 December 2026, after a Project panel test failed in CI for a reason unrelated to the panel. Brittle tests cost time and tokens on every run. This plan removes the patterns the AGENTS.md rules forbid, in small PRs that each leave the suite green.

Read the **Testing** and **Brittle tests** sections of AGENTS.md before starting any phase.

## Goal and scope

**Goal.** Every browser test waits for and checks outcomes a person could see or get (a file, a pressed key, a named state), never message wording, wall-clock time, or the timing of the autosave draft.

**Out of scope.**

- Rewriting tests that already follow the rules.
- Changing what any feature does, except where a feature itself depends on message wording (phase 2).
- VICE emulator tests (`npm run test:vice`).

**Assumptions.**

- Playwright 1.58.2 (pinned): it has `page.clock` and the `failOnFlakyTests` option.
- `project-loaded` / `project-load-failed` and the event-waiting `loadProject()` helper land first, in PR #287.

## What was found (18 December 2026)

Counts over `tests/*.spec.cjs`:

| Pattern | Uses | Files | Rule it breaks |
| --- | --- | --- | --- |
| Checks the wording of `#status` | 87 | 52 | Select by role, label or test id, not display text |
| — of which waits for a project file to be rejected (`'Load failed'`) | 32 | — | Also a hidden wait |
| Fixed waits on the wall clock (`waitForTimeout(7000)`, a 9 s timeout for the status fade) | 2 | 1 | Never wait on the wall clock |
| A transient element checked against a 600 ms timer (`.pick-ring`) | 1 | 1 | Never wait on the wall clock; failed in a full local run 18 December |
| Reads the autosave draft from `localStorage` | 5 | 4 | Assert outcomes; the draft is written on its own schedule |
| CSS class selectors, excluding `.app[data-ready=true]` | ~30 | ~20 | Select by role, label or test id |
| `.app[data-ready=true]` copied into each spec | 193 | ~95 | Not brittle in itself (a data attribute), but repeated |
| Position picks (`.nth()`, `.first()`, `.last()`) | 34 | 16 | Depends on DOM order; some are legitimate (the ink order *is* the behavior) |
| CI `retries: 1` | 1 | config | Retrying until green hides flaky tests |

**The app has the same problem.** `setStatus()` decides whether a message stays or fades by matching its words against `STATUS_PERSIST` (`index.html:824`). Rewording "Load failed" would make an error fade away. Messages are also spread across about 80 `setStatus()` calls, which the localization rules ask to keep together.

## Decisions (18 December 2026)

Edward chose:

| Question | Choice |
| --- | --- |
| How status messages are fixed (phase 2) | **Message table**: every message has a key and a kind; tests check the key; `STATUS_PERSIST` is removed |
| When CI fails a run for a test that passed only on retry (phase 7) | **On hold.** Edward is unsure about a check that fails runs for flaky tests; revisit after phases 2–6 |

## Phases

Each phase is one PR. After each, the suite passes on `chromium`, `chromium-ipad` and `chromium-ipad-portrait`, and the guard in phase 1 shows the counts falling.

### Phase 1 — Guard against new brittle tests

**Why first:** it stops the counts growing while the rest is done, and makes progress measurable.

- **New file** `scripts/check-test-patterns.cjs`. It reads every `tests/*.spec.cjs` and counts each forbidden pattern with a named regular expression:
  - `statusWording`: `#status'))` followed by `toContainText(` or `toHaveText(`;
  - `wallClock`: `waitForTimeout(`;
  - `draftRead`: `getItem('petscii-graphics-project-v3')`;
  - `classSelector`: `locator('.`, but not `.app[data-ready`.
- **New file** `tests/test-patterns-baseline.json`. It holds today's count for each pattern and file. The script fails if any count rises, and prints the file and line. When a count falls, the script asks for the baseline to be lowered in the same PR.
- **New test** `tests/test-patterns.unit.mjs`. It runs the check, and also feeds it small sample strings: one that should be caught and one that should not.
- **Changed** `package.json`: a `test:patterns` script. The CI `unit` job already runs every `tests/*.unit.mjs`, so `.github/workflows/ci.yml` needs no change.
- **Status:** done on branch `claude/test-patterns`. Baseline: 97 status-wording checks (53 files), 1 wall-clock wait, 5 draft reads (4 files), 34 class selectors (14 files). The 87 counted earlier missed `toHaveText` and `.not` forms.
- **Done when:** `node --test tests/test-patterns.unit.mjs` passes. Adding `await page.waitForTimeout(1)` to any spec makes `npm run test:patterns` fail and name that line.

### Phase 2 — Status messages get a key and a kind

**Why:** this fixes both the app's wording-driven behavior and 87 test checks at the source.

- **New file** `editor/status-messages.js`. It exports `STATUS_MESSAGES`, a frozen table keyed by a stable id. Each entry has a `kind` and a `text`:
  - `kind` is `'routine'` (fades) or `'problem'` (stays until replaced);
  - `text` is a string, or a function of named values for messages with numbers or names in them.

  Example: `projectLoadFailed: {kind: 'problem', text: ({reason}) => 'Load failed: ' + reason}`.
- **Changed** `index.html`:
  - `setStatus(key, values)` looks up the entry, writes the text, and sets `#status` `data-status-key` and `data-status-kind`.
  - Fading depends on `kind`. `STATUS_PERSIST` is deleted.
  - Migrate the messages that tests check first (about 45 distinct ones), then the rest. Until a call site is migrated, a plain string still works, as kind `'routine'`.
- **Changed** `tests/helpers.cjs`: `expectStatus(page, key)` waits for `#status` to have `data-status-key=key`.
- **Changed specs:**
  - Replace each wording check with `expectStatus`, or with the outcome itself where one exists:
    - "Picked glyph and Green ink" → the brush keys' state;
    - "Red brush ink selected" → the ink's `aria-pressed`;
    - "Interface theme: …" → `html[data-ui-theme]`;
    - "Animation paused" → the Play key's state.
  - Keep a message's words in a test only where the words are the feature: for example, a player's memory needs ("Needs a Hannes 256 KB expansion"), timing summaries ("3 loops · 1.5 s"), or an error that must say what to do. Those tests read the expected text from `STATUS_MESSAGES`, so a copy edit changes it in one place.
- **New unit test** `tests/status-messages.unit.mjs`:
  - every entry has a kind;
  - every function-text entry renders with sample values;
  - errors are `'problem'`.
- **Done when:**
  - the guard's `statusWording` count is 0, apart from listed "words are the feature" checks that use `STATUS_MESSAGES`;
  - changing one message's wording in `status-messages.js` breaks no browser test;
  - a problem message stays and a routine one fades, checked with `page.clock` (phase 3).

- **Progress:**
  - **Step 1, project and import (0.52.8), done.**
    - The table, `setStatus(key, values)` and `expectStatus` are in place.
    - Project load, download, share, rename and new; text grid import and copy; and the reference image use keys.
    - The 32 "Load failed" checks now wait for the `project-load-failed` event (`expect(await loadProject(...)).toBe(PROJECT_EVENTS.loadFailed)`) and still compare the downloaded project.
    - Five messages the old wording rule missed are now problems and stay on screen: "Project loaded: reload C64 glyphs…", "Finish or cancel the current export before starting a new project", "Select text to copy", "Reload C64 glyphs to apply a reference", and reference-image errors.
    - `statusWording` fell from 97 to 56.
  - **Step 2, drawing and workspace (0.52.9), done.**
    - Moved to keys: theme, screen look, palette, cell shape, tool side, autosave, glyph loading, inks and Replace, picking, undo/redo, brush mode, Rect, text, selection, and preview playback.
    - "Ready to draw" now carries the `readyToDraw` key in the HTML, and boot clears it by key, not by its words.
    - Tests check keys, plus the ink's `aria-pressed` where they used to read the ink's name.
    - These messages are now problems and stay on screen: changing machine during an export, Replace with the same or an unused ink or glyph, glyph-load errors, "Reload C64 glyphs to resume drawing", restored autosaves that need glyphs, and animation timing warnings.
    - `statusWording` fell from 56 to 44.
  - **Step 3, downloads (0.52.10), done. Phase 2 is complete.**
    - Every `setStatus` call uses a key; `STATUS_PERSIST` is deleted, and an unknown key throws.
    - Messages built from numbers (frames, frame rate, bytes, loops) put those values in `#status` `data-status-values` (JSON). `expectStatus(page, key, values)` checks them, so tests compare numbers, not sentences.
    - `statusError(key, values)` makes an Error that names its message; `setStatusFromError` shows it, or a fallback key with `{reason}`. Glyph-missing export errors use it.
    - A canceled native export now says "Export canceled" (routine) instead of "C64 export failed: Export canceled".
    - **Words are the feature (kept):** six checks compare part of `reason`, an error's own instruction from the exporter: "25 rows" (×2), "playback speed" (×2), "character sets", "reduce cycles", "PNG encoding failed", "Video encoding is unavailable". They read `data-status-values`, not `#status` text.
    - `status-feedback.spec.cjs` checks the fade with `page.clock` instead of `waitForTimeout(7000)` (phase 3, for that spec).
    - `d64.spec.cjs`: two tests started holding `c64-export.js` after the app could already have loaded it, and hung under load (seen on `chromium-ipad`). They now hold it first, as `c64.spec.cjs` does.
    - Guard: `statusWording` 0, `wallClock` 0.

### Phase 3 — Fake clocks for timed behavior

- **Changed** `tests/status-feedback.spec.cjs`. Install `page.clock` before `goto`. Replace `waitForTimeout(7000)` and the 9 s timeout with `page.clock.runFor(STATUS_FADE_MS ± 1)`, then check `data-status-key` (present, or cleared).
- **Changed** `tests/touch-gestures.spec.cjs` ("holding one finger still picks the cell"). Install `page.clock`, check the ring exists right after the hold, then `runFor(PICK_RING_MS)` and check it is gone. `.pick-ring` gets `data-testid="pick-ring"` in `flashPickRing()`.
- **Exported for tests:** `STATUS_FADE_MS` and `PICK_RING_MS` are exposed on `window.PGL_TIMINGS` (frozen), so tests don't repeat the numbers.
- **Done when:**
  - the guard's `wallClock` count is 0;
  - the touch-gestures spec passes `--repeat-each=20` while another full-suite run loads the machine.

- **Status: done (0.52.11).**
  - `window.PGL_TIMINGS` holds `STATUS_FADE_MS`, `PICK_RING_MS` and `HOLD_MS`.
  - The pick ring has `data-testid="pick-ring"`.
  - "Holding one finger still picks the cell" pauses a fake clock, runs it for `HOLD_MS` to trigger the hold, sees the ring, then runs `PICK_RING_MS` and sees it gone.
  - The fade test uses `STATUS_FADE_MS + 1`.
  - Both passed `--repeat-each=10` on the three Chromium projects with 6 workers: 60 passed.

### Phase 4 — Events for the other things tests wait on

These follow the `project-loaded` pattern from PR #287: document events, names in one frozen object, and helpers that wait for them.

| Action | Events | Fired from |
| --- | --- | --- |
| Open text grid / Import pasted grid | `text-grid-imported`, `text-grid-import-failed` | `#textGridFile` change handler; `#import` click |
| Trace a reference image | `reference-image-ready`, `reference-image-failed` | `#referenceImageFile` change handler |
| Any download in the Download dialog | `export-finished` with `detail.outcome` of `done`, `failed` or `canceled`, and `detail.format` | the export runner in `index.html` (where `animationExportTask` ends) |

- **Changed** `tests/helpers.cjs`: `importTextGrid(page, text)`, `traceImage(page, file)` and `waitForExport(page)`, each returning the outcome.
- **Changed specs:** the "Import failed", "Imported text", "… export failed" and "Export canceled" checks become outcome checks.
- **Docs:** add the events to the maintainer reference, beside the project load events.
- **Done when:** no spec checks those messages' words, and each event has one test for success and one for failure.

- **Status: done (0.52.12).**
  - The events above are in place; see "Outcome events" in the maintainer reference.
  - Tests use them for text-grid imports in `text-file`, `color-text`, `glyphs`, `c64-only` and `machine-modes`, and for the reference image in `reference-overlay`. That spec gains a failure test with a file that is not an image.
  - `download-actions` uses `export-finished` for a finished, a canceled and a failed GIF.

### Phase 5 — The autosave draft

- `project-naming` ("autosave draft upgrades to include projectName") and `text-file` check autosave itself. Reading storage is the boundary there, so they stay. Mark them with a comment and a baseline entry.
- `alphanumeric-entry:21` and `editor.spec:58` check artwork through the draft. Change them to read a downloaded project (the `saved(page)` pattern used in nine specs).
- **Done when:** the guard's `draftRead` count holds only the autosave tests.

- **Status: done (0.52.13).**
  - `readProjectAutosave(page)` and `waitForProjectAutosave(page, expected)` in `tests/helpers.cjs` are the only places that read the draft. A comment there says to use them only to test autosave itself.
  - The autosave checks in `alphanumeric-entry`, `text-file` and `project-naming` use those helpers.
  - The mirror-glyph test in `editor.spec.cjs` checked artwork through the draft; it now reads a downloaded project.
  - The guard's `draftRead` count is 0.

### Phase 6 — Selectors

- Review each class selector and position pick. Replace it with a role and name, a label, an id, or a `data-testid` added to the markup.
- **Keep, with a comment:** position picks where the order is what is being tested. For example, `canvas-space` checks the 16 inks in palette order.
- Add a `gotoApp(page, {viewport})` helper that loads the page and waits for `data-ready`, and move specs to it as they are touched. This is not a bulk rewrite.
- **Done when:** the guard's `classSelector` count is 0, or on a reviewed allowlist.
- **Status: done (0.52.14).**
  - Every class selector is replaced. `classSelector` fell from 33 to 0, so no allowlist is needed.
  - New helper `regions` in `tests/helpers.cjs` finds the stage (`main`), the canvas view and selection actions (groups), and text entry (a region), each by role and name.
  - Other replacements: help buttons by name, the Grid and Letters & numbers labels by their checkbox, the pressed tool by `pressed:true`, glyph keys by their "C64 glyph ID" names, tool and brush keys by their own text, and readiness issues by a new `data-testid="readiness-issue"`.
  - `gotoApp(page, {viewport})` is in `tests/helpers.cjs`; the specs touched here use it.

### Phase 7 — Make flaky tests visible (on hold)

**On hold (18 December 2026).** Edward is unsure about a check aimed at flaky tests, much like a test for bad code. Do not start this phase unless he asks. Flaky tests found meanwhile are still fixed at their cause.


- **Changed** `playwright.config.cjs`: in CI, `failOnFlakyTests: true`. Keep `retries: 1`, so a flaky test still reports what happened on the retry, but the job fails.
- **Done when:** a test that fails once and then passes turns its job red, with both attempts attached.
- **Do this last.** Before phases 2–4, it would turn today's hidden flakes red across unrelated PRs.

## Order and size

| Phase | Size | Depends on |
| --- | --- | --- |
| 1 Guard | Small | — |
| 2 Status keys | Large: about 45 messages, 52 specs; split into 2–3 PRs by area (project, drawing, export) | 1 |
| 3 Fake clocks | Small | 2 (for `data-status-key`) |
| 4 Events | Medium | 1 |
| 5 Draft | Small | — |
| 6 Selectors | Medium, ongoing | 1 |
| 7 Flaky = red | Small, on hold | 2, 3, 4 |

## Risks, and what to check first if this plan is wrong

- **Phase 2 changes many call sites.** A missed message would lose its stay-or-fade behavior. Check first: a unit test that lists every `setStatus(` call in `index.html`, and fails on a plain string whose words match the old `STATUS_PERSIST` pattern.
- **Some wording checks are the feature.** Over-converting would lose real checks of what the person reads. Check first: phase 2's list of "words are the feature" tests, reviewed with Edward before converting.
- **`page.clock` and animation.** Fake clocks also freeze `requestAnimationFrame` timing. Check first: install the clock only in the two specs in phase 3, not globally.
- **Turning flakes red** could block unrelated PRs. Hence phase 7 is last, and the weekly full run shows the flake count before it is switched on.
