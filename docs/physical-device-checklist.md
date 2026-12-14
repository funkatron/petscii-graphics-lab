# Physical device checklist

Use this list after automated Playwright passes when you have a real phone or iPad. It mirrors high-value cases from `tests/phone-workspace.spec.cjs`, `tests/interaction.spec.cjs`, and `tests/workspace.spec.cjs` without replacing them.

Record the device, OS version, browser, and date at the top of your notes.

## Before you start

1. Open https://funkatron.github.io/petscii-graphics-lab/ (or your local build URL).
2. Confirm **Saved on this device** appears after a short edit (autosave).
3. Hide settings with **☰** so the canvas is as large as possible.

## Phone (portrait, ≤430 px wide)

| Step | Action | Pass criteria |
| --- | --- | --- |
| 1 | Tap **Glyphs**, pick a shape, close picker | Canvas stays visible; no page scroll while drawing |
| 2 | **Ink** → choose a swatch | Palette dismisses; brush color updates |
| 3 | Drag across canvas | Continuous stroke; **Undo** restores prior grid |
| 4 | Open **☰** (overlay settings) | Sidebar fits screen; **Apply size** reachable |
| 5 | **Download artwork** → PNG | File saves; colors match canvas |
| 6 | Rotate to landscape (short height) | Drawing strip and **Play** remain reachable; safe areas respected |

## iPad (Safari, Pencil or finger)

| Step | Action | Pass criteria |
| --- | --- | --- |
| 1 | Pin glyph picker (wide layout) if offered | Picker scrolls independently of settings |
| 2 | Draw with Pencil across many cells | No page scroll in canvas; one undo per stroke |
| 3 | **Text** tool → tap cell → type on on-screen keyboard | Preview matches C64 glyphs; **Apply text** works |
| 4 | **☰ → Animation** → Play header control | Preview read-only; **Return to drawing** restores art |
| 5 | **Project → Share / Save project** (if shown) or download JSON | Editable project opens again with same grid |
| 6 | Portrait: start with settings closed | More canvas space; glyph picker overlay closes on selection |

## Regression spot checks (any device)

- **Show letters & numbers** stays off after import and Undo.
- **Paint** / **Eraser** stay selected when tapped again (no toggle).
- Animation export: GIF completes and plays once without editing the source drawing.
- **Backdrop** on C64/C128/Plus/4: spatial ramp visible in Play and in Download animation preview; native program on real hardware (optional) shows block-paper in empty cells on VIC/TED only.

## When something fails

Note screen size, orientation, which control failed, and whether autosave still works. Compare with the matching Playwright spec name if one exists.

## Phase 6 monitor test (iPad)

**Historical.** The test passed on 13 December 2026 (results in the [plan](ui-redesign-plan.md#phase-6-motion-tray-and-monitor)). The `?monitorSpike=1` switch and its readouts were removed in 0.40.0, when the Motion monitor shipped; the steps below no longer work and are kept as the record.

This test decided whether the redesign keeps the read-only animation preview or replaces it with a small monitor that plays while you draw ([plan](ui-redesign-plan.md#phase-6-motion-tray-and-monitor), decision D6).

1. Open https://funkatron.github.io/petscii-graphics-lab/?monitorSpike=1 in Safari. A monitor with three lines of numbers appears in the lower right of the picture.
2. Choose **Commands → Canvas size → Full screen · 40 × 25**, then **Apply size**.
3. Draw something across most of the picture (a few minutes of scribbles is fine).
4. For each effect below, tap **Animation** (beside **Play** in the top strip), choose it, close the panel with **✕**, then draw for about 30 seconds while the monitor plays:
   - Movement **Scroll**
   - Color animation **Plasma field** (Movement **Still drawing**)
   - Movement **Rotating cube**
5. After each, tap **Copy results** and paste the text into the chat. Also say whether drawing felt any different from usual.
6. Tap **Every frame** and draw again; copy those results too. This shows the most the iPad can manage.

Tap **✕** on the monitor to put it away (it keeps measuring); **Monitor** brings it back. The stroke lag and the longest pause while drawing cover the last 30 seconds, so finish a stroke and then tap **Copy results**.

| Reading | Pass |
| --- | --- |
| Monitor _n_ fps of _m_ needed | _n_ equals _m_ while you draw |
| Every frame | Monitor at least 25 fps |
| Page fps · longest pause | About 60 fps; longest pause under about 50 ms |
| While drawing: stroke lag | Under about 30 ms; strokes still paint every cell you cross |
| While drawing: longest pause | Under about 50 ms |

**Copy results** includes the app build, the device and browser as Safari reports them, screen and window size, the picture and animation, whether you drew with a finger or the Pencil, and the timings. Safari cannot report the iPad model, so add the model (for example, iPad Air M2) when you paste.

## Phase 7 touch gestures (iPad)

**Current (0.42.0).** Open https://funkatron.github.io/petscii-graphics-lab/ in Safari and choose **Draw**.

1. Tap one empty cell. It should paint when your finger lifts.
2. Drag a finger across a row. Every cell you cross should paint, starting with the first one.
3. Hold one finger still on a painted cell for about half a second. A ring should flash on that cell, the status should say **Picked glyph and … ink**, nothing should paint, and **Draw** should stay selected.
4. Choose **Erase** and repeat step 3. **Erase** should stay selected.
5. Draw a stroke, then tap the canvas with two fingers together. The stroke should disappear and no extra cell should appear.
6. Tap with three fingers together. The stroke should come back.
7. Zoom to 200 %, then pinch and drag with two fingers. The view should zoom and move, and nothing should paint or undo.
8. Draw freely with a finger for 60 seconds, resting your other hand naturally. Note any accidental pick, undo or redo.
9. Repeat steps 1–3 with Apple Pencil. The Pencil paints at once and never picks by holding.

| Check | Pass |
| --- | --- |
| Tap | One cell, painted on lift |
| Hold | Ring, status message, no paint, tool unchanged |
| Two-finger tap | Undo, no stray cell |
| Three-finger tap | Redo |
| Pinch and pan | No paint, no undo |
| 60 seconds of free drawing | No accidental picks |
| Pencil and palm | Note what happened |

Record the iPad model, iPadOS version and results in the pull request.
