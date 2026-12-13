# Handoff: Phase 6 done — next is Phase 7 (touch gestures)

Written 13 December 2026. Supersedes `handoff-2026-12-13-phase-6-plan.md`. Start a new chat with: “Read agents/handoff-2026-12-13-phase-7.md and implement Phase 7.”

## State

| Item | Value |
| --- | --- |
| `main` | `758caf5` — 0.41.0 (Phase 6b, [#259](https://github.com/funkatron/petscii-graphics-lab/pull/259)); before it `685bb40` — 0.40.0 (Phase 6a, [#258](https://github.com/funkatron/petscii-graphics-lab/pull/258)) |
| Live | 0.41.0, build `758caf5`, on https://funkatron.github.io/petscii-graphics-lab/ (checked 21:33 UTC) |
| CI on #259 | Full suite green: desktop Chromium, both iPad Chromium sizes and iPad WebKit (`ipad-touch`, `ipad-portrait`), plus unit tests, MCP tests and the Validation gate |
| Branch | [robot/beautiful-pascal-n5aqhv](https://github.com/funkatron/petscii-graphics-lab/tree/robot/beautiful-pascal-n5aqhv), reset to `main` after each merge |

## What Phase 6 shipped

- **6a (0.40.0):**
  - Header ▶ plays in `#motionMonitor` (stage lower right) and the canvas stays editable.
  - Hold the monitor for 300 ms to see the animation full size.
  - **Pause** and **✕** sit under the monitor.
  - The read-only preview banner and the `?monitorSpike=1` spike are gone.
- **6b (0.41.0):**
  - `#motionPanel` became `#motionTray`, which uses the glyph tray's mechanics:
    - it overlays the stage when unpinned;
    - **Pin** (`#motionPin`, saved as `motionPinned` in `petscii-workspace-prefs`) gives it its own row;
    - only one tray is open at a time.
  - Choice buttons (`editor/motion-choices.js`):
    - Loop, Movement, Direction, Color and Backdrop are buttons backed by their selects.
    - Movement has six common buttons and keeps its select visible as the full list.
  - An open, unpinned tray lifts the monitor above it.
  - A setting that cannot play keeps the monitor open, dimmed, with the reason in `#motionWarning`; the next valid change resumes.
  - The key keeps the word **Animation**, not **Motion**: Edward could not find it under another name before 0.39.6.
- **Details:** `docs/ui-redesign-plan.md` → Phase 6 → “As built (0.40.0)” and “As built (0.41.0)”.

## Open items

1. **Physical iPad check of Phase 6.** Not done. Script for Edward:
   1. Draw a few cells, tap **Animation**, choose **Scroll**, then press ▶. The monitor should sit above the tray.
   2. Draw while the monitor plays. Strokes should paint, show in the monitor within one loop, and undo in one step.
   3. Hold the monitor with a finger. It should show the animation full size, with no Safari callout menu. Let go to return.
   4. Tap the pin. The picture should move up and the tray should stay open while drawing.
   5. Choose **Wave rows / columns** and set **Movement cycles** to 16×. Tap **½ s**; the reason should appear under the monitor. Tap **4 s**; it should play again.
   6. Record the device and iPadOS version in `docs/physical-device-checklist.md`. This is the last Phase 6 “Done when” line.
2. **Phase 7: touch gestures.** Next. See below.
3. **Phase 8: cleanup.** Includes [roadmap → UI review and cleanup](../docs/roadmap.md#ui-review-and-cleanup--open), which covers:
   - crowded buttons and white space;
   - toggles with no visible state;
   - buttons with no icon;
   - per-theme Playwright checks;
   - choosing the theme separately from the machine.
4. **Slow test.** `canvas-space.spec.cjs` has a 1440 × 900 slot test that is slow on WebKit CI. It timed out once on #258 and passed on re-run. Splitting it is a follow-up.

## Phase 7 scope (from the plan)

| Gesture | Action | Guard |
| --- | --- | --- |
| Hold one finger still 450 ms (moves under 6 px) | Pick at that cell, obeying the brush keys; the tool stays selected | Cancels if a second finger lands; the held touch paints nothing |
| Two-finger tap | Undo | Both down and up within 250 ms, each moving under 10 px |
| Three-finger tap | Redo | Same timing |
| Pinch / two-finger drag | Zoom and pan (`initCanvasView`) | Unchanged |
| Hold Option | Pick (`endAltPick`) | Unchanged |

Steps:

1. Add the module `editor/touch-gestures.js`:
   - `classifyGesture(events)`, a pure function that returns `'hold-pick'`, `'two-finger-tap'`, `'three-finger-tap'` or `null`;
   - `initTouchGestures({canvas, onPick, onUndo, onRedo, cancelStroke})`.
2. **Painting must not wait.** A Draw stroke starts on the first move beyond 6 px. Only a stationary touch is held back, and a short tap still paints its cell on pointer up.
3. Feedback: show a brief ring at the picked cell, and “Picked glyph and ink” in the status slot.
4. List the gestures in Commands → Touch and keyboard shortcuts.

Tests:

- `tests/touch-gestures.unit.mjs` for the classifier, including the cancel cases. Add it to `ENGINE_NEUTRAL_SPECS` or `WEBKIT_SPECS`, as `tests/ci-selection.unit.mjs` requires.
- Browser specs on `chromium-ipad` and WebKit:
  - hold-pick loads the cell and paints nothing;
  - a quick tap paints one cell;
  - a two-finger tap undoes one stroke.
- The existing continuous-drawing and interpolation tests must still pass.
- Suggested version: **0.42.0**.

Risks / check first:

- **Delayed tap painting.** A tap that paints on pointer up instead of pointer down can break existing tap tests and Line/Rect/Select tap-endpoint behavior (`tapEndpoints`).
- **Multi-finger gestures.** These interact with the pinch and pan in `initCanvasView` and with pointer capture. Chromium touch emulation is limited for multi-touch; CDP `Input.dispatchTouchEvent` may be needed.
- **Pencil and palm.** Behavior needs a physical iPad; note the result in the PR.

## How the work is run

- **Local tests:**
  - Prefix test runs with `CHROMIUM_EXECUTABLE_PATH=/opt/pw-browsers/chromium`, and use `--workers=4`.
  - The full suite takes about 14 min on `chromium` and about 27 min on both iPad projects.
  - WebKit is not available locally.
  - Unit tests need `pip install py65` first.
  - Strip colour codes from logs with `sed 's/\x1b\[[0-9;]*[A-Za-z]//g'`.
- **Test helpers:**
  - `ui(page,'#select','selectOption',value or label)` clicks a choice button (Commands sheet or Motion tray) when one exists.
  - `openMotionPanel` / `closeMotionPanel` now open and close `#motionTray`.
  - In portrait, the glyph tray may start pinned open. Opening the Motion tray closes it, which refits the canvas.
- **GitHub:**
  - `gh api` works, including job logs and re-runs.
  - The GitHub MCP tools `create_pull_request` and `issue_write` (for labels) work.
  - Merge with `gh api -X PUT …/pulls/N/merge -f merge_method=squash -f sha=<full 40-char head SHA>`.
  - Adding labels starts a new CI run and cancels the first. Its “Validation gate failure” is not a real failure.
- **After a merge:**
  - Reset the branch to `origin/main`.
  - Verify the live build with `curl` and a cache-busting query on `app-version.js` and `build-info.js`.
- **Commits:** commit as `Ed Finkler <coj@funkatron.com>`, with no agent footer.

## Edward's working preferences (apply every turn)

- Ask questions only with the selectable question tool (multiple choice), never lettered options in text.
- Make every URL, PR and branch a clickable link.
- Get his OK before each merge; verify the live build after.
- Keep replies short; say when the chat is getting long and write a handoff.
- Open a PR with labels `ci: full` and `ci: webkit` once he agrees (he has chosen this each time).
