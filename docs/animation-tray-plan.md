# Animation tray in tabs: implementation plan

**Status:** the tabs below were built in 0.44.0 and replaced in 0.54.0 by [one list](#one-list-0540).

This plan turns design-canvas boards 13–18 into code. It follows the planning rules in `AGENTS.md`.

## Goal

1. The animation tray (`#motionTray`) shows four tabs: **Timing**, **Movement**, **Color**, **Backdrop**. One tab fits the tray with no scrolling at 1080 × 810.
2. No animation setting opens a menu. Words are buttons, ordered values are `− | value | +` steppers, and a direction is an arrow pad.
3. The dock shows ten recent glyphs in two rows of five at the ink size (40 px).

## Out of scope

- Animation behaviour, frame generation, exports, and the project file format. Every `<select>` keeps its id, its options and its `change` event.
- `agents/petscii-preview/pgl-shared.mjs`. No mirrored function changes.
- A localization framework. New strings stay together in each module.

## Assumptions

- Each setting's `<select>` stays in the page, hidden, as the source of truth. `animationSettings()`, snapshots and `project-validation.js` read it unchanged.
- Contextual options stay contextual (`hidden`), as `AGENTS.md` requires for animation options. A direction pad always draws eight arrows; arrows a movement cannot use are `disabled`.
- Short button names are display only. The `<option>` text is unchanged, and the full name is the button's `title`.

## Controls

| Control | Module and call | Used for |
|---|---|---|
| Choice buttons | `initMotionChoices(select, container, {values, pictures, labels, icons})` in `editor/motion-choices.js` (changed) | Loop duration, Movement, Color animation, Camera distance and motion, Depth travel, Group, Travel, Pattern, Mirrors, Flip, Back, Life rule, Scatter style, Drip pattern, Play direction, every Waveform |
| Stepper | `initStepper(select, container, {wrap})` in `editor/motion-controls.js` (new) | The three cycle counts, Wavelength, Height, Brightness, Border lead, Camera orbit (wraps) and elevation, Spread, Still horizon |
| Direction pad | `initDirectionPad(select, container)` in `editor/motion-controls.js` | Scroll, Wave, Color wave and Backdrop wave direction |
| Backdrop keys | `initBackdropChoices({effectSelect, rampSelect, container, onValue, stillLabel})` in `editor/motion-controls.js` | **Still** plus one key per ramp; sets `#backdropEffect` and `#fieldRamp` |
| Recent list | `createRecentList({defaults, size, saved})` in `editor/motion-controls.js` | The eight **Recent movements** |
| Tabs | `initMotionTabs({tablist, panels})` in `editor/motion-tabs.js` (new) | The four tabs |

Every button carries `data-choice-for` (the select's id) and `data-value`, as today. Stepper buttons carry `data-stepper-for` and `data-step` (`-1` or `1`).

## Persisted keys

| Key | Where | Type | Default |
|---|---|---|---|
| `recentMovements` | `petscii-motion-tray` in `localStorage` (device) | `{slots: string[8], used: string[]}`: slot order, and the same values oldest first | `none, replay, scroll, parallax, wave, starfield, sine-scroll, rotating-cube` |
| `tab` | `petscii-motion-tray` (device) | `'timing' \| 'movement' \| 'color' \| 'backdrop'` | `'movement'` |

Values that are not in `#animationEffect` are dropped on read. Nothing is added to the project file.

**Recent rule:** picking a movement already shown changes no slot. A movement that is not shown (from **All movements**, a loaded project or Undo) takes the slot that was used longest ago.

## Steps

Each step leaves `npm test` passing for the specs it names.

1. **Controls module.** New `editor/motion-controls.js` and `editor/motion-tabs.js`; `labels` and `icons` options and function-valued `values` in `editor/motion-choices.js`. New `tests/motion-controls.unit.mjs` for `createRecentList` (keeps slots, replaces the oldest, drops unknown values). Done when: `node --test tests/motion-controls.unit.mjs` passes.
2. **Tray markup.** In `index.html`, replace the `<details id="animationDetails">` body with a tab row (`#motionTabs`, then the help anchor, `#motionPin`, `#motionTrayClose`) and four `role="tabpanel"` elements that keep the ids `animationTimeline`, `animationMovement`, `animationColors`, `animationBackdrop`. Each panel has a choice column and an options column. `#backgroundCyclesOptions` moves to Timing. `#depthOptions` splits into three fields; Still horizon hides by its field `#floorHorizonField`. Every select gets a `…Choices` container and `hidden`.
3. **Wiring.** In `index.html`, start each control from the table above and add it to `motionChoiceRows`, so `syncMotionChoices()` keeps all of them current. `updateMotionSummary()` also writes each tab's value line. `openAnimationSettings()` focuses the selected tab.
4. **All movements.** `#allMovements` opens `#movementBrowser` inside the Movement panel: **Back**, four kind tabs (Basics, Waves, Effects, 3D; six until 0.44.1) and that kind's movements as choice buttons. A choice sets `#animationEffect` and the list stays open, so movements can be tried one after another (until December 2026 a choice closed it). **Back** or Escape returns to **Recent movements** with focus on the chosen key.
5. **Styles.** `styles/workspace.css`: tab row (60 px), panels, option grid, stepper, pad (167 px), browser. The open animation tray is `min(312px, 44vh)` tall (`.layout.motion-open` sets `--tray-height`). At 900 px wide or less the two columns stack and the panel scrolls.
6. **Recent glyphs.** Recent glyphs in two rows of 44 px targets in `#brushDock`, the same height as the inks: five columns by default (ten glyphs), six from 1240 px, three where the dock is tight. Portrait keeps one row of three and phones keep none.
7. **Tests.** `tests/helpers.cjs` `ui()` opens the right tab, steps steppers, and opens **All movements** when a movement has no key. Rewrite `tests/motion-tray.spec.cjs`; add `tests/motion-tabs.spec.cjs` (tabs, steppers, pads, backdrop keys, recents, All movements, no scrolling at 1080 × 810, 44 px targets). Classify the new spec in `scripts/ci-select-tests.cjs`. Update specs that name the old structure.
8. **Docs.** `README.md`, `docs/maintainer-reference.md`, `docs/roadmap.md`, `AGENTS.md` (the "Common animation values are buttons" sentence), version and changelog.

## Risks, and what to check first

- **Tests that set a select directly.** Playwright cannot `selectOption` a hidden select. Check `tests/helpers.cjs` first; every animation spec goes through `ui()`.
- **Height.** The tallest sets are the depth movements and the camera. If a panel scrolls at 1080 × 810, check the option grid before raising the tray height.
- **Machine changes** rebuild the Color and Backdrop options. `sync()` rebuilds a row when its options change; check Plus/4 and C128 80-col.
- **Help.** The **?** for "Animation timing" was attached to the removed disclosure. It moves to an anchor in the tab row.

## As built (0.44.0)

- Steps 1–8 are done as written, with these differences.
- Device settings live in their own `petscii-motion-tray` key, so `machine-modes.js` did not change.
- Recent glyph targets are 44 px (the boards drew 40 px), which keeps the 44 px rule and matches the ink grid's height.
- The two columns of a panel are equal in width (the boards drew 4.5 : 5), so the Backdrop tab's Play direction, Border lead and Brightness fit one row.
- The eight recent movements sit in a fixed 4 × 2 grid; a long name wraps inside its key.
- A movement's description scrolls on its own under **All movements** when it is long, so the panel does not scroll.

## One list (0.54.0)

The tabs hid most of an animation, and the cards, tabs and buttons all looked alike. The owner chose layout B, "One list, no tabs", on 26 December 2026.

- **Border lead** left the tray: only the C64 band player uses it, and no preview shows a border. Projects keep their value.
- **Left:** every movement and color effect by name with a small map of its area, then **Backdrop** and **Loop**. All of it is always in view.
- **Right:** the settings of the chosen effect. **Change** swaps them for the pictures to choose from.
- **Grouping:** space first, then a background step between the two sides, then one line between zones. No capital labels, and no second line that repeats the name.
- **On the picture:** one outline, for the chosen effect.
- **Added to the board:** **Remove** beside **Change**; the kinds **Recent**, **Basics**, **Waves**, **Effects** and **3D**, which keep the recent movements.
- **Moved:** the count of generated frames is in the Download dialog. The settings no longer show beside the full list of movements; **Back** returns to them.
