# Handoff: Phase 7 done — next is Phase 8 (cleanup and guidance)

Written 14 December 2026. Supersedes `handoff-2026-12-13-phase-7.md`. Start a new chat with: “Read agents/handoff-2026-12-14-phase-8.md and plan Phase 8.”

## State

| Item | Value |
| --- | --- |
| `main` | `5aa5b74`: 0.42.0, Phase 7 ([#260](https://github.com/funkatron/petscii-graphics-lab/pull/260)). The commit before it, `758caf5`, is 0.41.0, Phase 6b. |
| Live | 0.42.0, build `5aa5b74`, published 03:38 UTC on 14 December 2026, on https://funkatron.github.io/petscii-graphics-lab/ |
| CI on #260 | Full suite green on the final head `64acebc`: desktop Chromium, both iPad Chromium sizes, iPad WebKit in landscape and portrait, unit tests, MCP tests and the Validation gate |
| Branch | [robot/hopeful-ride-0aniku](https://github.com/funkatron/petscii-graphics-lab/tree/robot/hopeful-ride-0aniku), reset to `main` after the merge. GitHub deletes the branch when a PR merges, so push it again with `git push -u origin <branch>`; `--force-with-lease` fails with “stale info”. |

## What Phase 7 shipped (0.42.0)

- **`editor/touch-gestures.js`:**
  - `classifyGesture(events, now)` is pure. It returns `'hold-pick'`, `'two-finger-tap'`, `'three-finger-tap'` or `null`.
  - `initTouchGestures({frame, canvas, onPick, onUndo, onRedo, cancelStroke, isEnabled, canHoldPick})` sets up the listeners and returns `{multiTouch}`.
  - It replaced the inline two-finger tap in `index.html`.
- **Gestures:**
  - Hold one finger still (under 6 px) for 450 ms to pick. This works with Draw and Erase only. The tool stays selected, and a hold on an empty cell picks its ink only.
  - Tap with two fingers to undo, or three to redo. Fingers must land within 250 ms of each other, lift within 250 ms of the last landing, and move under 10 px.
  - The picked cell shows a `.pick-ring` (`styles/shell.css`).
- **Finger strokes:**
  - A finger stroke paints nothing until it moves 6 px or lifts (`touchPending`); `remember()` runs only then.
  - A lifted finger paints its tap only when no second finger joined (`multiTouch()`).
  - Mouse and pen still paint on pointer down.
- **Second fingers:** a second finger never cancels a stroke while the gesture is undecided. Only a confirmed tap reverts what the first finger began (`touchStrokeEntry`).
- **Commands → Touch and keyboard shortcuts** (`#shortcutsCommand`, `#shortcutsForm`) lists every gesture and key.
- **Details:**
  - `docs/ui-redesign-plan.md` → Phase 7 → “As built (0.42.0)”.
  - `docs/maintainer-reference.md` → “Shortcuts and quasimodes”.
- **Tests:** `tests/touch-gestures.unit.mjs` (16 tests) and `tests/touch-gestures.spec.cjs`, which is in `WEBKIT_SPECS`.
- **Lesson from CI:** a test that sends touch down and touch up in separate browser calls can count as a hold on a slow WebKit runner. Fire both in one `evaluate` call.

## Open items

1. **Physical iPad checks: not done.** Ask Edward to run them, and record the iPad model and iPadOS version.
   - Phase 6: the script is in `handoff-2026-12-13-phase-7.md` → Open items 1. Record the results in `docs/physical-device-checklist.md`.
   - Phase 7: steps and pass table are in `docs/physical-device-checklist.md` → “Phase 7 touch gestures (iPad)”.
   - Phase 7 still has one unchecked “Done when” line: no accidental picks in 60 seconds of free drawing.
2. **Bug that predates Phase 7: two-finger tap with Line or Rect.**
   - What happens: the first finger's pointer up commits a one-cell line before the tap is confirmed, so Undo removes that line instead of the previous edit.
   - Likely fix: when a tap is confirmed, also clear the tool drag (`toolSession.clearDrag()`). This works only if the first finger lifts after the gesture is known, so test both lift orders.
   - Not fixed yet; this is a candidate for Phase 8 or a small PR of its own.
3. **Phase 8: cleanup and guidance.** Next; see below.
4. **Slow test.** The 1440 × 900 slot test in `canvas-space.spec.cjs` is slow on WebKit CI and has timed out once. It should be split.
5. **Flaky test seen locally.** Each passed when rerun and on CI, but they are flaky and need a root cause before Phase 8 adds theme tests.
   - `ui-theme.spec.cjs:24` read the C128 pressed background as `rgb(159, 192, 122)` instead of `rgb(158, 194, 122)`, which looks like a color transition caught midway.
   - `interaction.spec.cjs:73` timed out once waiting for the Motion tray to appear (chromium-ipad).

## Phase 8 scope (from the plan)

`docs/ui-redesign-plan.md` → Phase 8, plus [roadmap → UI review and cleanup](../docs/roadmap.md#ui-review-and-cleanup--open):

1. **AGENTS.md:**
   - Replace the left-sidebar wording with the top strip, rail, dock and tray rules.
   - Replace the 38 px icon rule with the 68 × 60 px tool-key rule.
   - Replace the decision that the canvas is read-only during previews. Phase 6 shipped in full: only the Download dialog's Play is read-only.
   - Add “every tool shows a word”.
   - Some of this already changed; check the current text first.
2. **Docs:**
   - `README.md` control names.
   - `docs/maintainer-reference.md`: new modules and saved keys.
   - `styles/README.md`: `workspace.css`.
   - `docs/architecture.md` module table. It has no `editor/` modules yet.
   - Mark H3, M3, M4, M5 and L1 closed in `docs/ui-review-raskin-2026-11.md`.
3. **Delete** unused CSS for `.sidebar`, `.tool-mode-menu`, `.glyph-backdrop`, `.preview-banner` and the removed popovers. Grep for each before deleting; `.preview-banner` is still in a transition rule in `styles/shell.css`.
4. **Review** the machine themes at both iPad sizes and attach screenshots.
5. **Roadmap cleanup items:**
   - inventory of crowded buttons;
   - one spacing rule;
   - one pressed look for every toggle, with at least 3:1 contrast in every theme;
   - icon decisions;
   - Playwright checks that run in all four themes.
6. **To consider:** choosing the theme separately from the machine, by widening `interfaceTheme`. The proposal is in the roadmap. Ask Edward before building it.

Suggested split, one PR each:
- 8a: docs, AGENTS.md and dead CSS.
- 8b: spacing, toggle states and icons, with per-theme tests.
- 8c: the theme chooser, if Edward wants it.

## How the work is run

- **Local tests:**
  - Prefix test runs with `CHROMIUM_EXECUTABLE_PATH=/opt/pw-browsers/chromium` and use `--workers=4 --trace off`.
  - The 31 WebKit-focused specs on the three Chromium projects take about 8 minutes.
  - List the specs with `node -e "console.log(require('./scripts/ci-select-tests.cjs').WEBKIT_SPECS.join(' '))"`.
  - WebKit is not available locally.
  - Unit tests need `pip install py65` first: `node --test tests/*.unit.mjs` runs 376 tests.
  - Strip colour codes from logs with `sed 's/\x1b\[[0-9;]*[A-Za-z]//g'`.
- **Test helpers:**
  - Loading a project is itself one undo step, so `#undo` stays enabled after `loadProject`. Check what Undo restores instead.
  - `ui(page,'#select','selectOption',value)` clicks a choice button when one exists.
- **GitHub:**
  - `gh api` works, including job logs: `repos/{o}/{r}/actions/jobs/{id}/logs`.
  - The GitHub MCP tools `create_pull_request` and `issue_write` (for labels) work.
  - Merge with `gh api -X PUT …/pulls/N/merge -f merge_method=squash -f sha=<full 40-char head SHA>`.
  - Adding labels cancels the first CI run. Its red “Validation gate” is not a real failure; comment once on the PR to say so.
- **After a merge:** wait for the “Publish site” run, then check `app-version.js` and `build-info.js` with `curl` and a cache-busting query.
- **Commits:** commit as `Ed Finkler <coj@funkatron.com>`, with no agent footer.

## Edward's working preferences (apply every turn)

- Ask questions only with the selectable question tool (multiple choice), never lettered options in text.
- Make every URL, PR and branch a clickable link.
- Get his OK before each merge; verify the live build after.
- Keep replies short; say when the chat is getting long and write a handoff.
- Open a PR with labels `ci: full` and `ci: webkit` once he agrees (he has chosen this each time).
