# Handoff: Phase 6a plan — live Motion monitor, no editor lock

Written 13 December 2026. Supersedes `handoff-2026-12-12-redesign-phase-5.md`. Start a new chat with: “Read agents/handoff-2026-12-13-phase-6-plan.md and implement Phase 6a.”

**Status:** Phase 6a is implemented in 0.40.0 (see `docs/ui-redesign-plan.md` → Phase 6 → As built (0.40.0)). Phase 6b is implemented in 0.41.0 (same section, As built (0.41.0)). Next is Phase 7.

## State

| Item | Value |
| --- | --- |
| `main` | `2c73609` (0.39.6 code; #257 added the spike result to the plan) |
| Live | 0.39.6, build `45cb446` or later on https://funkatron.github.io/petscii-graphics-lab/ |
| Spike | **Passed** on Edward's iPad (Safari 27.0.1, 4 cores): 40 × 25, every frame — monitor 61 fps, page 61 fps, picture 2.4 ms, stroke lag 3 ms (worst 20), longest pause while drawing 37 ms. Recorded in `docs/ui-redesign-plan.md` → Phase 6 → Spike. |
| Decision | Build the Motion monitor; remove the read-only editor preview (D6). Edward chose to start Phase 6 now. |
| Next | Phase 6a below (suggested **0.40.0**). Phase 6b (Motion tray with visible choices, plan steps 5, 6, 9) follows. |

Since Phase 5 handoff: 0.39.3 Symmetry/Grid keys (#253); 0.39.4–0.39.6 monitor spike (#254–#256); **Animation key** (`#openAnimationSettings`) now sits beside Play in the top strip — Edward could not find it inside Commands; `html` `colorScheme` follows the theme (was dark on light themes, drawing WebKit selects dark-on-dark).

## Edward's working preferences (apply every turn)

- Ask questions only with the selectable question tool (multiple choice), never lettered options in text.
- Make every URL, PR and branch a clickable link.
- Get his OK before each merge; verify the live build after.
- Keep replies short; say when the chat is getting long and write a handoff.

## Phase 6a scope

In: plan steps 2, 3, 4, 7, 8 and deleting the spike. Out (6b): moving `#animationDetails` into a `#motionTray` with button rows (steps 5, 6) and warnings under the monitor (step 9). The `#motionPanel` overlay and the Animation key stay as they are in 6a.

## Steps

### 1. Monitor element (`index.html`, `styles/workspace.css`)

- Inside `<main class="stage">`, add `<div id="motionMonitor" class="motion-monitor" hidden><button id="motionMonitorButton" type="button" aria-label="Animation monitor. Hold to see it full size"><canvas id="motionMonitorCanvas"></canvas></button><div class="motion-monitor-keys"><button id="motionPause" type="button" aria-pressed="false">Pause</button><button id="motionStop" type="button" aria-label="Stop the animation">✕</button></div></div>`.
- CSS: copy `.motion-monitor-spike` geometry (absolute, lower right, `bottom: calc(var(--stage-hint-height) + 10px)`, `width: min(260px, 32%)`, z-index below `#motionPanel` (9) and above the canvas). Overlay only; never takes layout width.
- Canvas size: `W * 8` × `H * 8` device pixels; set whenever `W`/`H` change (in `startMonitor()` and after resize/import).
- Done when: element exists, hidden at load, no layout change (`canvas-space.spec.cjs` slot test passes unchanged).

### 2. Playback target `'monitor'` with no lock (`index.html`)

- `previewTarget` values become `'monitor'` (header ▶) and `'dialog'` (Download › Play preview). Remove `'editor'`.
- `toggleAnimation(target='monitor')`: for `'monitor'` set `animationPlaying=true` but **leave `animationPreview` false**; do not call `cancelToolDrag()`, `cancelStroke()` or clear `selection`; show `#motionMonitor`. `'dialog'` keeps today's behavior exactly.
- `animationTick(now)`: when `previewTarget==='monitor'`, draw with `renderGridTo(monitorContext, monitorCanvas, animationCells(index, s), undefined, undefined, {gridLines:false})`; set `data-animation-frame` on **`#motionMonitorCanvas`** (not `#canvas`). Keep `updateDownloadPreview()`.
- `stopAnimation()`: also hide `#motionMonitor`; only `renderGrid(grid)` the main canvas when the stopped target drew to it (dialog never does; held full-size view does).
- `$('quickPlay').onclick = () => toggleAnimation('monitor')`. ▶/❚❚ label logic in `animationButtons()` keys off `previewTarget==='monitor'`.
- `remember()` currently calls `stopAnimation()` — change to stop only when `animationPreview` is true (dialog). Strokes must not stop the monitor.
- Audit all 46 reads of `animationPreview` (`grep -n animationPreview index.html`): with target `'monitor'` it stays false, so drawing, tools, text, selection, reference image, Alt-pick and keyboard work. Confirm `redraw()` shows the grid, not frames, while the monitor plays.
- Done when: with ▶ playing, `#paint`/`#erase` enabled, a drag paints, one Undo removes it, and `#motionMonitorCanvas[data-animation-frame]` keeps advancing.

### 3. Live source (step 4 of the plan)

- `animationTick` already calls `animationSource()` each frame, which reads the live `grid`/replay arrays. Keep that: new cells appear within one loop without a snapshot hook. If profiling on iPad shows cost, switch to a snapshot taken in `stop()` (stroke end) — measure first.
- Done when: test “after a stroke, the monitor shows the new cells within one loop” passes.

### 4. Hold for full size, Pause, Stop (step 7)

- `#motionMonitorButton` `pointerdown` starts a 300 ms timer; when it fires set `monitorHeld=true` and draw frames to the main canvas too (`renderGrid(animationCells(...))` in `animationTick`). `pointerup`/`pointercancel`/`lostpointercapture` clear the timer; if held, `monitorHeld=false; redraw()`. Drawing is impossible while the finger is on the monitor, so no lock is needed.
- `#motionPause` toggles `pauseAnimation()` / resume (`toggleAnimation('monitor')`), `aria-pressed`. `#motionStop` → `stopAnimation()`; focus `#quickPlay`.
- Done when: hold shows frames on `#canvas` (its `data-animation-frame` set while held, cleared after), release restores the grid and tools work.

### 5. Remove the read-only editor preview (step 8)

- Delete `#previewBanner`, `#previewLabel`, `#returnDrawing`, `#editAnimationFromPreview`, `noteLeftPreview`, `previewLeftByEdit`, `canvas.preview-locked` styling and the “Choose Return to drawing to edit” titles. `$('stageCanvasView').inert` must no longer depend on playback.
- AGENTS.md “Animation” bullet: replace “The canvas is read-only during playing and paused previews; Return to drawing enables painting” with the monitor behavior. Update README “Animation” section and `docs/maintainer-reference.md` overlay table.

### 6. Delete the spike

- Remove `editor/motion-monitor-spike.js`, its `?monitorSpike=1` block and `afterAutosave` hook in `index.html` (keep `renderGridTo`), `.motion-monitor-spike*` CSS, `tests/motion-monitor-spike.*`, and its entry in `scripts/ci-select-tests.cjs` `WEBKIT_SPECS`. Keep the checklist section as the record, marked historical.

## Tests

- **Helpers first** (`tests/helpers.cjs`): `waitForPreviewAdvance` and `previewSample` read `#canvas`. Point them at `#motionMonitorCanvas` (sampling is by fraction of width/height, so the smaller canvas works; set `image-rendering: pixelated` and draw at 8 px/cell so ROM-pixel offsets still land). This should migrate most of the 18 specs that use them without edits.
- Then fix the ~37 spec files that mention `quickPlay`, `previewBanner`, `returnDrawing`, `editAnimationFromPreview`, `preview-locked` or “Read-only preview” (list: `grep -lE "previewBanner|returnDrawing|editAnimationFromPreview|preview-locked|Read-only preview|quickPlay" tests/*.cjs`). Tests that asserted the lock now assert the opposite.
- New `tests/motion-monitor.spec.cjs` (add to `WEBKIT_SPECS`): draw while playing → cells change, one Undo, monitor pixels differ 500 ms apart; new cells appear within one loop; hold → `#canvas` shows frames, release → grid and tools back; Pause/Stop; no state where `#paint` is disabled because of playback.
- Must still pass unchanged: `download-preview.spec.cjs`, `animation.spec.cjs`, `frames.spec.cjs`, `preview-consistency.spec.cjs` (phase/sampling shared with downloads).
- Run Chromium (3 projects) locally per file; push with `ci: full` + `ci: webkit` for the whole suite (local full run is ~2.5 tests/min — too slow).

## Risks / check first

1. Specs that sample `#canvas` mid-preview for exact pixels — the helper switch is the lever; if offsets miss at 8 px/cell, compare helper math before editing specs.
2. `remember()`/`restore()` and `stopAnimation()` coupling — undo during playback must not stop or corrupt the monitor.
3. Phase/sampling parity with downloads (`preview-consistency.spec.cjs`).
4. WebKit `canvas-space.spec.cjs` 1440 × 900 slot test is slow (hit the 60 s limit once in CI and once locally); not caused by these changes.

## Traps (still true)

- Closing the Commands sheet returns focus to `#commandsButton`; Space on it presses it.
- `ui(page,'#container')` clicks the container centre; use `reveal()` to only open a surface.
- GitHub MCP `create_pull_request` sometimes 400s on a header mismatch; retry once. Merge needs the full 40-char head SHA.
- `gh` has no token; read CI via `curl https://api.github.com/repos/funkatron/petscii-graphics-lab/actions/runs?head_sha=…`.
- WebFetch of `build-info.js` can be stale; `curl` with a cache-busting query.
- Commit as `Ed Finkler <coj@funkatron.com>`, no agent footer.
