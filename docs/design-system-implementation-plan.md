# Design system implementation plan

**Status:** proposed, 2026-12-14. Annotated artboard: board 8, "The implementation plan, annotated", in the design cleanup canvas. Nothing here is built yet, apart from the Play fix (793e929).

**Goal:** make the app look and measure like the design system and the target artboards:

- no borders or bevels on buttons;
- role decides fill;
- the four themes recoloured for contrast;
- IBM Plex Sans;
- fixed strip, rail and dock sizes;
- the tool-options slot.

**Sources of truth:**

| What | Where |
|---|---|
| Tokens and rules | Design system artifact "PETSCII Graphics Lab": `tokens.json` (v4) and `README.md` |
| Target layout | Canvas artifact "PETSCII Graphics Lab design cleanup": boards `Main`, `Target-*` |
| Owner decisions | Self-host Plex. Fold size and save state into the project button. Zoom becomes a **Fit** button. |

**Out of scope:**

- artwork colours, glyph rendering and exports (themes never touch them);
- any project-file format change;
- C128 80-column mode;
- a phone layout redesign (phones keep today's behaviour, restyled);
- showing the effective zoom percentage while on Fit (follow-up).

**Assumptions:**

- Workspace prefs keep their keys (`centerGuides`, `canvasZoom`, `rectFilled`, `brushGlyph`, `brushInk`, `interfaceTheme`). No new persisted keys.
- The interface-theme choice ids stay `c64c`, `c128`, `plus4`, `dark`.

## How to work through it

1. **One phase is one commit.** After each one, the suite passes on `chromium`, `chromium-ipad` and `chromium-ipad-portrait`:

   ```sh
   CHROMIUM_EXECUTABLE_PATH=/opt/pw-browsers/chromium npx playwright test --trace off
   ```

2. **Look as well as test.** After each phase, take screenshots at 1180 × 820 in all four themes and compare them with the matching board:

   ```sh
   npm run screenshots:tool-modes
   ```

3. **PR labels.** The PR gets `ci: webkit`, because the changes reach canvas sizing and pointer targets. Add `ci: full` before merge.

4. **Spec classification.** Every new spec file is classified in `scripts/ci-select-tests.cjs`, which `tests/ci-selection.unit.mjs` enforces.

## Phase 1: tokens

**Files:** `styles/editor.css` (changed).

1. In each theme block, add the design-system tokens with exactly these names and their per-theme values from `tokens.json`:

   | Group | Tokens |
   |---|---|
   | Fills | `--bg-stage`, `--bg-sheet`, `--bg-panel`, `--bg-dock`, `--bg-control`, `--bg-control-on` |
   | Lines | `--line`, `--line-strong`, `--line-dashed` |
   | Text | `--text`, `--text-soft`, `--text-muted`, `--text-faint`, `--text-on` |
   | Accent | `--accent`, `--accent-text`, `--on-accent` |
   | Other colours | `--focus`, `--crt` |
   | Rings | `--ring-swatch`, `--ring-edge` |

   The theme blocks are:

   - `:root,html[data-ui-theme="c64c"]` (line ~147)
   - `c128` (~189)
   - `plus4` (~246)
   - `dark` (~305)

2. Add the fixed tokens once, in `:root`:

   | Group | Tokens |
   |---|---|
   | Spacing | `--space-1` 4px, `--space-2` 8px, `--space-3` 12px, `--space-4` 16px, `--space-6` 24px |
   | Radii | `--radius-sm` 4px, `--radius-md` 6px, `--radius-lg` 8px, `--radius-xl` 12px |
   | Sizes | `--control-h` 44px, `--control-h-pair` 40px, `--swatch` 40px |

3. Point the old aliases at the new tokens, so that every existing rule picks up the new palette before any rule is rewritten. Do this in each theme block:

   | Old alias | New value |
   |---|---|
   | `--ui-case-bg` | `var(--bg-stage)` |
   | `--ui-panel-bg`, `--case-surface` | `var(--bg-panel)` |
   | `--ui-control-bg`, `--case-raised` | `var(--bg-control)` |
   | `--ui-text`, `--case-text` | `var(--text)` |
   | `--case-muted` | `var(--text-muted)` |
   | `--ui-accent`, `--key-active` | `var(--accent)` |
   | `--text-on-accent` | `var(--on-accent)` |
   | `--ui-focus-border` | `var(--focus)` |
   | `--ui-field-border`, `--select-border` | `var(--line-strong)` |
   | `--panel-well`, `--ui-field-bg` | `var(--bg-sheet)` |
   | `--monitor-crt` | `var(--crt)` |

   - The `--theme-color` meta value becomes each theme's `bg-stage`.
   - Dark's blue accent becomes amber `#f0b43c`, as `tokens.json` says.

**Tests:** new spec `tests/design-tokens.spec.cjs`, classified engine-neutral. For each theme, set the theme through Commands → Interface theme, then check computed values. Assert only these:

- `getComputedStyle(document.documentElement)` gives the `tokens.json` value for `--accent`, `--bg-panel`, `--bg-dock`, `--bg-control-on` and `--text-on`;
- the current tool key's background equals `--accent`.

**Done when:**

- the new spec passes;
- the existing suite passes;
- screenshots show the new palettes, with old borders still present.

## Phase 2: no borders, role decides fill

**Files:**

- `styles/editor.css` (changed): the "Hardware key palette" block (~line 470), the `.drawing-strip .color-grid` rules (~507), the Grid toggle rule (~740), and the base `button,select` rule (line 23).
- `styles/shell.css` (changed): `#symmetryMenu`, the `.rect-style` joins, and the `.help-trigger` borders.
- `styles/workspace.css` (changed): `#openAnimationSettings[aria-expanded=true]`, `#motionPin[aria-pressed=true]` and the tray borders.

1. **Base button rule.** Replace it with these values:

   | Property | Value |
   |---|---|
   | `border` | `0` |
   | `border-radius` | `var(--radius-lg)` |
   | `background` | `var(--bg-control)` |
   | `color` | `var(--text)` |
   | `box-shadow` | `none` |

   Remove `button:hover{border-color}`. Hover becomes a fill only: `color-mix(in srgb,var(--bg-control) 70%,var(--bg-control-on))`.

2. **Selector groups.** Replace the shared pressed-state rule with three groups:

   | Group | Selectors | Rest | Selected or on |
   |---|---|---|---|
   | Set members | `.tool-key`, `.family-tabs [role=tab]`, `.motion-choice`, `.command-choices button`, `.export-tabs [role=tab]` | `background:transparent` (exception, 20 December 2026: `.export-tabs` rest on `--bg-panel` with a 1px `--line` inset so they read as buttons on the dialog sheet) | `aria-pressed=true` or `aria-selected=true` gives `background:var(--accent);color:var(--on-accent)` |
   | Toggles | `#symmetrySummary.symmetry-on`, `.stage-view-guides:has(input:checked)`, `.letters-toggle:has(input:checked)`, `#glyphPin`, `#motionPin`, `#favoriteGlyph`, `.brush-key` | `bg-control` (rule 1) | `aria-pressed=true` or checked gives `background:var(--bg-control-on);color:var(--text-on)` |
   | Actions | everything else | `bg-control` (rule 1) | none |

   - Toggles never get a ring.
   - **Segmented groups** (Animation with Play, Undo with Redo, the Glyph and Ink brush keys, the Rect style pair) are 2 px apart with only their outer corners rounded, and every segment has a fill. Add one `.segmented` helper class for the gap and corner rules.
   - Play is the one exception: `#quickPlay` is always `background:var(--accent);color:var(--on-accent)`.

3. **Remove these everywhere:**

   - `transform:translateY(...)` on `:active` and pressed states;
   - `--key-pressed-shadow`, `--control-raised-shadow` and `--glyph-key-shadow` (delete the variables once no rule uses them);
   - the header gradient, `border-top:5px` and `border-bottom:3px` on `header` and `.drawing-strip`.

   Then:

   - Regions meet with one `1px solid var(--line)` hairline: strip bottom, rail inner edge, dock top.
   - `:active` becomes `filter:brightness(.94)`, with no movement.

4. **Text fields keep a border:** `1px solid var(--line-strong)` on `input[type=text]`, `input[type=number]`, `textarea` and `select`.

5. **Focus:** `outline:2px solid var(--focus);outline-offset:2px` on every focusable control. The design system asks for 2 px; the current rule uses 3 px.

6. **Trays and sheets:**

   - `background:var(--bg-sheet)`;
   - top corners `var(--radius-xl)`;
   - border removed;
   - keep the one soft shadow.

**Tests:**

- In `tests/design-tokens.spec.cjs`, check that these controls have `border-top-width` 0 and `box-shadow: none`: `#commandsButton`, `#undo`, a tool key, a family tab, `#brushGlyphKey` and `#openAnimationSettings`.
- Check that Grid and Symmetry, when on, have background `--bg-control-on` and colour `--text-on`.
- Check that the focus outline width is 2px after a keyboard focus.

**Risk:** some specs may assert the old `--key-active` look through computed colour.

```sh
grep -rn "key-active\|translateY\|box-shadow" tests/
```

Fix those assertions to the new tokens. Do not delete them.

**Done when:**

- no button in the strip, rail or dock shows a border in screenshots of all four themes;
- the suite passes.

## Phase 3: IBM Plex Sans, self-hosted

**Files:**

| File | Status | Contents |
|---|---|---|
| `vendor/fonts/IBMPlexSans-Regular.woff2`, `-Medium.woff2`, `-SemiBold.woff2` | new | Latin subset |
| `vendor/fonts/IBMPlexMono-Medium.woff2` | new | For glyph codes |
| `vendor/fonts/OFL.txt` | new | Licence text, verbatim |
| `vendor/README.md` | changed | Source URL, version and SHA-256 of each file |
| `styles/editor.css` | changed | `@font-face` rules |

1. Download the woff2 files from the IBM Plex GitHub release. Record the version and hashes.
   - Budget: under 120 KB in total.
   - Use the `font-display:swap` property.
2. Add `@font-face` rules at the top of `editor.css`. Set `:root{font-family:'IBM Plex Sans',system-ui,-apple-system,sans-serif}`.
3. Apply the type steps from the design system:
   - tool and brush-key words: 12px/500;
   - dock overlines: 11px/500, uppercase, `letter-spacing:.04em`, `--text-muted`;
   - strip buttons: 14px/500;
   - project name: 15px/600.
4. Letter spacing: `:root{letter-spacing:-0.01em}` plus `button,input,select,textarea{letter-spacing:inherit}`, because browsers reset it on form controls. Uppercase overlines and section headings use `0.04em`. Edward asked for slightly tighter text on 2026-12-14 to save room.
5. Glyph code labels (`.glyph small`) use Plex Mono with `letter-spacing:normal`. Nothing else uses mono.
6. Fit and the steppers get `font-variant-numeric:tabular-nums`.

**Tests:** in `tests/design-tokens.spec.cjs`, check that `document.fonts.check('500 12px "IBM Plex Sans"')` is true after `document.fonts.ready`.

**Done when:**

- the spec passes with the network blocked to all hosts except the local server;
- no request goes to any font CDN.

## Phase 4: top strip

**Files:**

- `index.html` (changed): `<header>`, lines 20–33.
- `styles/workspace.css` (changed): the header block.
- `editor/zoom-choices.js` (new).
- The project-name and save-state code in `index.html`. Find it with `grep -n "saveStatus\|project-name-label\|machine-summary\|#dimensions"`.

1. **Geometry.**
   - `--top-strip-height: 53px`;
   - `header{padding:var(--space-1);gap:var(--space-2);border-bottom:1px solid var(--line);background:var(--bg-panel)}`;
   - every strip button `height:var(--control-h)` with `padding:0 var(--space-3)`;
   - remove the `border-inline-start` dividers. Keep one 1×28 px `--line` divider before Animation, as on the board.

2. **Project button**, `.project-identity`, which still opens Rename. It gets two lines:

   | Line | Element | Style | Contents |
   |---|---|---|---|
   | 1 | `.project-name-label` | 15/600 | The project name |
   | 2 | new `<span class="project-subtitle">` | 12/400, `--text-muted` | Machine · palette · size · save mark, for example "C64 · Pepto · 40 × 25 · ✓" |

   - Move `id="dimensions"` onto a span inside the subtitle, so the existing writers keep working.
   - The save mark comes from the function that sets `#saveStatus[data-state]`. When saved, `.project-subtitle .save-mark` shows only "✓", with `role=img` and `aria-label="Saved"`. Edward chose the bare checkmark on 2026-12-14; it replaces the visible save word from Raskin review M2.
   - `setSaveStatus()` has only two states, `saved` and `failed`. The failed state keeps the words "Not saved" in the error colour, so it never relies on a symbol alone.
   - A failed save shows "Not saved" in `#ffb4b4` on dark themes or `#9e1c1c` on light themes. Check 4.5:1 against `--bg-control`.
   - `#saveStatus` stays in the DOM as a visually hidden `role=status` live region, outside the button, so announcements still happen. Its round pill is removed.
   - The save help "?" stays right after the project button.
   - At 1000 px and wider the subtitle reads machine · palette · size · ✓. Below 1000 px (iPad portrait), drop the palette. Below 600 px (phone), only the ✓ stays. See boards 9–12.

3. **Message slot**, as Edward asked on 2026-12-14: every message lives in the strip, so no text sits on top of the canvas.
   - One block, `<div class="strip-messages">`, takes the spare width between the project button and the view controls. Both lines are left-aligned and start 4 px after the project button, as Edward asked on 2026-12-14.
   - Line 1 is `#status`, the result of the last action ("Filled 212 cells"), in `--text-soft` at 13px.
   - Line 2 is `#stageHint`, the current tool and brush ("Rect · drag two corners · Outline"), in `--text-muted` at 12px. Move the element into the slot and keep its id, so `buildDrawingHintText()` and the canvas's `aria-describedby="stageHint"` keep working. Remove `.stagefoot` from under the canvas.
   - Each line is one line high and ends in an ellipsis when too long. With only one message, it shows alone on the first line.
   - While an animation export runs, `#stageExportStatus` takes line 1 and `#status` waits behind it. Its progress bar and Cancel stay where they are.
   - Both lines keep their live regions: `#status` is `role=status`, and `#stageHint` keeps `aria-live="polite"`.

4. **Fit button**, which replaces the visible `#editorZoom` select.
   - Markup: `<button id="zoomButton" aria-haspopup="true" aria-controls="zoomPopover" aria-expanded="false">`. Its text is the selected option's label ("Fit", "200%", …). Its accessible name is "Canvas zoom: " plus that label.
   - The select stays as the source of truth, `hidden` and with its id unchanged, like the motion choices.
   - `editor/zoom-choices.js` exports `initZoomChoices({select, button, popover})`:
     - it builds one choice button per `<option>`, with `aria-pressed` on the current one;
     - choosing a value sets `select.value` and dispatches `change`;
     - the popover then closes and focus returns to the button.
   - Use the same popover pattern as `#symmetryPopover`: `popover="auto"`, positioned by a `positionZoomPopover()` that mirrors `positionSymmetryPopover()`.
   - Wheel and pinch zoom already set the select. Listen for `change` and `input` on the select to refresh the label.

5. **Grid.** Keep `<input type=checkbox id="centerGuides">` inside its label, so prefs and tests keep working.
   - Visually hide the box with the `clip-path` pattern.
   - Add the grid icon from the board.
   - Style the label as a toggle (phase 2). Keyboard focus shows on the label through `:has(input:focus-visible)`.

6. **Symmetry.**
   - Add the board's mirror icon in place of "↔";
   - remove the `::after` chevron;
   - keep the popover.

7. **Animation and Play: one segmented group.** Edward asked for this on 2026-12-14.
   - Wrap `#openAnimationSettings` and `#quickPlay` in `<div class="strip-segment" role="group" aria-label="Animation">`, with `display:flex;gap:2px`. The 2 px of panel between them marks the join.
   - Radii: Animation `var(--radius-lg) 0 0 var(--radius-lg)`; Play `0 var(--radius-lg) var(--radius-lg) 0`. Use logical properties (`border-start-start-radius` and so on) so the group mirrors in right-to-left layouts.
   - Animation keeps its icon and word. Below 1000 px wide, Grid, Symmetry and Animation show their icons only, at 44 × 44, and keep their accessible names (boards 6, 11 and 12).
   - Play is icon only, 44 × 44: ▶ when stopped, ❚❚ while playing. Line ~1163 sets `textContent`. Replace that with a small `renderPlayKey(playing)` that writes the SVG and nothing else.
   - Keep `aria-label` ("Play animation" or "Pause animation") and `aria-pressed` as they are, so the state still reaches assistive technology.
   - Play stays `accent` and keeps the level fix from 793e929.

8. **Strings.** Keep the new strings ("Play animation", "Pause animation", "Saved", "Not saved", "Canvas zoom: ") together in one `STRIP_TEXT` object near the top of the strip code.

**Tests:**

- `tests/workspace.spec.cjs`, new test: at 1180 × 820, the header is 53px tall and every header button is 44px tall. The first and last buttons are 4px from the window edges.
- `tests/zoom-choices.spec.cjs`, new and WebKit-focused:
  - choosing 200% from the Fit popover zooms the canvas, and the button reads "Canvas zoom: 200%";
  - Escape closes the popover and returns focus;
  - Ctrl+wheel updates the label.
- Update the two specs that call `selectOption` on `#editorZoom` to use the Fit popover. Find them with `grep -ln editorZoom tests/`.
- `tests/status-feedback.spec.cjs`, new test: after a fill, the strip shows the result on line 1 and the tool hint on line 2, both inside `header`, and nothing with text sits over `#canvas`.
- `tests/status-feedback.spec.cjs`, new test: after an edit, the subtitle shows the ✓ with accessible name "Saved", and `#saveStatus` still announces. A forced storage failure shows "Not saved".
- `tests/motion-monitor.spec.cjs`: while playing, Play's accessible name is "Pause animation" and it has no visible text; Animation and Play share a top edge and sit 2 px apart. The existing level test stays.

**Done when:**

- the strip matches `Main` in all four themes;
- the 40 × 25 canvas is still at least 1000 px wide at 1180 × 820 (the existing workspace test).

## Phase 5: tool rail

**Files:** `styles/shell.css` (`.tool-key`) and `styles/workspace.css` (`#toolRail`), both changed.

1. Set these sizes:

   | Element | Value |
   |---|---|
   | `.tool-key` | 68 × 60, gap 3px |
   | Icon | 24px, stroke 1.9 |
   | Word | 12px/500 |
   | Undo and Redo | 68 × 44 each, one vertical segmented group (see below) |

2. Set `#toolRail{padding:8px 3px 8px 4px;gap:var(--space-1);background:var(--bg-panel);border-inline-end:1px solid var(--line)}`. In left-handed mode it mirrors to `padding-inline`.
3. Undo and Redo form one vertical segmented group, as Edward asked on 2026-12-14: `#toolRail .recovery-group{gap:2px}`; Undo gets `border-end-start-radius:0;border-end-end-radius:0`, Redo gets `border-start-start-radius:0;border-start-end-radius:0`. In the portrait rail row they join side by side instead, with the inline radii.
4. Keep the short-screen rule (`max-height:760px` gives 68 × 48 keys), so Undo and Redo still fit at 1280 × 720 (board 9). Keep the phone rule: the tools scroll sideways in one row, and Undo and Redo stay pinned at its end (board 12).

**Tests:** `tests/workspace.spec.cjs`: tool keys are 68 × 60 and sit 4px from the rail's outer edge, in both handed modes.

**Done when:** the rail matches `Main`, and every tool still fits without scrolling at 1180 × 820.

## Phase 6: brush dock and tool-options slot

**Files:**

- `index.html` (changed): `#brushDock`, lines 125–133, and the Rect style insertion at line 1433 with its refresh at line 1477.
- `editor/brush-keys.js` (changed): the label text.
- `styles/workspace.css` (changed): the dock block.

1. **Geometry.**
   - `--dock-key-height: 84px`;
   - the dock is 112px tall;
   - `padding:var(--space-1)`, `gap:var(--space-4)` between groups;
   - a separator between neighbouring groups, as Edward asked on 2026-12-14: `<div class="dock-separator" aria-hidden="true">`, 1 × 64 px in `--line`, aligned to the bottom with `margin-bottom:10px` so it centres on the 84 px key row. It matches the 1 × 28 px divider in the top strip. No separator before an empty tool-options slot. In portrait, where the dock has two rows, separators sit only between groups in the same row;
   - `background:var(--bg-dock)`, `align-items:flex-end`, and no top border. As Edward asked on 2026-12-14, the dock has its own cool-tinted surface so it reads apart from the tool rail; the fill also parts it from the stage, so the old `border-top` goes;
   - `--ring-swatch` uses `--bg-dock` for its 2px gap, so the selected ink and recent glyph rings sit cleanly on the dock.

2. **Group labels.** Wrap each group in `<div class="dock-group">`, with a visible overline `<span class="dock-label">` above it:

   | Overline | Group |
   |---|---|
   | "Brush puts down" | The two brush keys |
   | "Recent glyphs" | Recent glyphs plus All glyphs |
   | "Ink" | The ink swatches |
   | "Background" | The Background key |
   | "Rect" | The tool-options slot. The label shows only while Rect is current, like the buttons under it |

   The existing `role` and `aria-label` stay on the inner elements.

3. **Brush keys.**
   - Glyph and Ink are one horizontal segmented group (`role="group"`, `aria-label="Brush puts down"`), as Edward asked on 2026-12-14: 2 px apart, outer corners rounded. Each key keeps its own toggle state.
   - The word ("Glyph" or "Ink") sits above a 40px chip: `#glyphPreview` drawn at 40, `#inkChip` at 40.
   - Delete the `.brush-key-state` "On"/"Off" span. `aria-pressed` and the on-fill carry the state.
   - The accessible name becomes "Glyph: <glyph name>" or "Ink: <ink name>", followed by `keyLabel()`'s text as the description through `title`.
   - Update the two specs that read `.brush-key-state` to assert `aria-pressed` instead. Find them with `grep -ln brush-key-state tests/`.

4. **Recent glyphs.**
   - One row of 44px keys, `gap:var(--space-1)`, `background:transparent`, `radius-md`.
   - The current one gets `--ring-swatch`.
   - An empty slot gets `2px dashed var(--line-dashed)`.
   - The row shows as many as fit: 5 at 1180 px. The stored list stays 16.

5. **Inks.**
   - 40px swatches, `gap:var(--space-1)`, `radius-md`;
   - every swatch has `--ring-edge`;
   - the selected one has `--ring-swatch` instead of today's white and black inset;
   - the Plus/4 brightness row (`.ted-luma`) uses the same sizes.

6. **Background key.**
   - 76 × 84, filled with the background colour, its name at the bottom in 12px;
   - name colour picked for contrast: white on dark inks, `#000` on light inks. Use the luminance helper the palette code already has, or add one if there is none.

7. **Tool-options slot.**
   - Replace the inserted `#rectStyle` with a fixed `<div id="toolOptions" class="tool-options">`, 76 × 84, placed after Background in the markup.
   - `#rectStyle` lives inside it as a vertical segmented group, as Edward asked on 2026-12-14: two stacked 40px set buttons, "Outline" and "Filled", 2 px apart, with `aria-pressed`. The top one has only its top corners rounded and the bottom one only its bottom corners.
   - In a segmented group every segment is filled, so the group reads as one shape: the unselected segment is `bg-control` and the selected one is `accent`. This is the one place a set member rests on a fill.
   - When Rect is not current, set `#rectStyle` to `visibility:hidden` and `inert`. The slot keeps its footprint, so nothing moves. This is the "deliberate empty placeholder" that AGENTS.md allows.
   - Update the refresh at line 1477: drop the `dimmed` class and add `toggleAttribute('hidden-slot')`, or set `style.visibility`.
   - Update `tests/tool-options-visible.spec.cjs`. Its premise ("visible but dimmed") changes to "empty slot, same footprint". Assert that the slot's bounding box is the same with Draw and with Rect current, and that the Rect buttons are focusable only with Rect current.
   - Update the README, which describes Rect style.

**Tests:**

- `tests/glyph-dock.spec.cjs`:
  - the dock is 112px;
  - the brush keys are 68 × 84;
  - the dock doesn't overflow (`scrollWidth <= clientWidth`) at 1180 × 820 and in iPad portrait, in C64 and Plus/4 modes. Plus/4 has more swatches.
- The existing ink, background and Rect specs pass.

**Risk:**

- In iPad portrait (820 px wide) the dock may overflow with 16 inks at 40px plus 4px gaps (about 700px) next to the brush keys.
- Check this first. If it overflows, the portrait rule reduces the recent glyphs to 3 and hides the group overlines. It never shrinks the targets below 40px.
- Compare against `Target-Portrait` before you choose.

**Phone (below 600 px), board 12:**

- The strip has two rows. Row 1: Commands as a 44 px icon (accessible name "Commands"), the project button (name and ✓), Fit, then Grid, Symmetry and the Animation group as icons. Row 2: the two message lines.
- The dock's first row holds the brush keys, All glyphs (overline "Glyphs"), Background, and a 50 px tool-options slot, with separators between groups. Recent glyphs are not shown.
- The inks are one row of 44 px swatches that scrolls sideways.

**Done when:** the dock matches `Main` and `Target-Portrait`, and the canvas width test still passes. The canvas loses 14px of height to the dock.

## Phase 7: trays and Commands sheet

**Files:** `styles/workspace.css` (tray block), `styles/editor.css` (command sheet rules) and `index.html` line 115 (the glyph tray bar), all changed.

1. **Family tabs** are set members: transparent at rest, accent when selected, 44px tall (today 42).
2. **Letters & numbers** stays a checkbox in a label. It is styled as a toggle, with the box visually hidden, as Grid is, and it stays last in the tab row.
3. **Pin, Close and Favorite** are 44px actions. Pin when on uses the on-fill.
4. **Commands sheet.** Rows are set members, and the open row gets `bg-control`. Section headings use 13/600, uppercase, `--accent-text`.

**Tests:** existing glyph-tray, motion-tray and command-sheet specs. Add one assertion: the tab height is 44.

**Done when:** the trays match `Target-Glyphs` and `Target-Animation`, and the sheet matches `Target-Commands`.

## Phase 8: documents and sync

1. **`README.md`:** describe the new controls:
   - the Fit button;
   - the subtitle save mark (✓ when saved, words otherwise);
   - brush keys without "On";
   - the empty Rect slot.
2. **`docs/maintainer-reference.md`:** record the token names, the font provenance, and the rule "toggles use the on-fill, never a ring".
3. **`docs/ui-redesign-plan.md`:** mark the visual pass done.
4. **`AGENTS.md`:** done. Edward approved 44 px targets on 2026-12-14, with the stacked 40 px Rect pair as the one exception.
5. **Design system artifact:** remove the "Not synced" section from `README.md` and point `meta.ref` in `tokens.json` at the merge commit.
6. **Screenshots:** regenerate the review screenshots in `docs/review-screenshots/`.

## Verification at the end

- **Boards by test size.** Each Playwright project has a board on the canvas's Target page. Compare screenshots at that size against it:

  | Board | Size | Projects |
  |---|---|---|
  | 1 · Drawing | 1180 × 820 | Explicit-size layout tests |
  | 9 · Desktop | 1280 × 720 | `chromium` |
  | 10 · iPad (gen 7) landscape | 1080 × 810 | `chromium-ipad`, `ipad-touch` |
  | 11 · iPad (gen 7) portrait | 810 × 1080 | `chromium-ipad-portrait`, `ipad-portrait` |
  | 12 · Phone | 390 × 844 | `tests/phone-workspace.spec.cjs` |


- **Tests:** the full suite on the three Chromium projects, with the actual counts reported.
- **CI:** `ci: webkit` and `ci: full` on the PR.
- **Accessibility:**
  - a keyboard-only pass through the strip, rail, dock and both trays;
  - an axe run (`@axe-core/playwright` is not installed, so ask before adding it);
  - a contrast check of `text-on`, `accent-text` and the failed-save colour in each theme.
- **Manual script for Edward on iPad Safari:**
  1. Draw with each tool.
  2. Toggle Grid and Symmetry.
  3. Pick a zoom from Fit.
  4. Switch to Rect and back, and watch that the dock does not move.
  5. Play and pause.
  6. Rotate to portrait.
  7. Switch through all four themes in Commands → Interface theme.

## Risks, and what to check first

| Risk | First check |
|---|---|
| Canvas loses height (strip +5 px, dock +14 px) | The 40 × 25 ≥ 1000 px test at 1180 × 820, after phases 4 and 6 |
| Dock overflows in portrait or Plus/4 | `scrollWidth` assertion in phase 6 |
| Specs assert old colours or "On" text | `grep -rn "key-active\|brush-key-state\|'On'" tests/` before phases 2 and 6 |
| Hidden select breaks zoom shortcuts | Ctrl+wheel and pinch tests in `zoom-choices.spec.cjs` |
| Save announcements lost when the pill goes | `#saveStatus` stays a live region; test in phase 4 |
| Font flash or offline failure | Phase 3 test with the network blocked |

## As built (0.43.0)

Phases 1 to 7 are in the app. These points differ from the steps above; each has a reason.

| Step | Plan | As built | Why |
|---|---|---|---|
| Phase 3, font files | Whole-family files, under 120 KB | The packages' Latin1 subset files, about 84 KB | Stays inside the budget. Characters outside the subset use the system font |
| Phase 4, Grid | Hide the checkbox with `clip-path` | The checkbox covers the whole key at zero opacity | A tap or click anywhere on the key reaches the real checkbox; the look is the same |
| Phase 4, save mark | The character "✓" | A small check-mark picture with the name **Saved** | The Latin1 font subset has no "✓", so a picture keeps it sharp and consistent |
| Phase 4, one message | The hint moves to the first line | A lone line is centred in the slot | It moves less when a result message fades |
| Phase 4, export status | `#stageExportStatus` takes line 1 | `#status` already shows the export text on line 1; the progress bar, its label and Cancel stay under the canvas while an export runs | That text was already mirrored into `#status`; nothing sits on the picture |
| Phase 4, widths | Two rows below 1080 px | One row above 600 px; two rows at 600 px and narrower; one row again on short landscape phones | Icon-only keys below 1000 px leave room for one row on iPad portrait |
| Phase 6, inks | 40 px swatches, 4 px apart | 44 px targets with a clear 2 px border, so each swatch looks 40 px and sits 4 px from the next | AGENTS.md requires 44 px targets; only the Rect pair is excepted |
| Phase 6, ink ring | `--ring-swatch` | Hairline edge plus a 2 px accent ring outside the clear border | Same look as `--ring-swatch`; the clear border is the 2 px gap |
| Phase 6, recent glyphs | As many as fit | 6 at 1240 px and wider, 5 from 1160 px, 3 below that and in portrait; none on phones. Plus/4 shows 5, 3 or none, because it adds a **Brightness** group | Fixed counts keep the dock from overflowing; the stored list is unchanged |
| Phase 6, Rect slot | `visibility:hidden` on `#rectStyle` | `visibility:hidden` on the slot's whole group, label included (`.slot-empty`) | The "Rect" label hides with its buttons, as the plan's label table asks |
| Phase 6, brush key name | "Glyph: <glyph name>" | "Glyph: ID 160" | Glyphs have IDs, not names |
| Phase 7, Commands sheet | Restyle rows and headings | No further change | Phases 2 and 3 already gave rows the set-member fill and headings the 13/600 accent style |

Still open:

- Phase 8, step 5: point the design system artifact's `meta.ref` at the merge commit, after the merge.
- Phase 8, step 6 is done in a new folder: [`docs/review-screenshots/design-system/`](review-screenshots/design-system/INDEX.md).
- Verification: the axe run (the checker is not installed) and the physical iPad Safari script above.
