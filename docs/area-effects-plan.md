# Different effects in different areas: plan

Status: **approved by Edward on 25 December 2026. Built: Movement 1 to 4 and Color 1 to 4.** It follows the [selective animation plan](selective-animation-plan.md), which is built.

The controls described here moved in 0.54.0: see [one list](animation-tray-plan.md#one-list-0540).

## Goal

Let a picture hold more than one movement, and more than one color effect, each in its own area.

**Example.** On a title screen, the credits line scrolls left, a flag waves, the logo cycles through colors, and a flame flickers in a different palette. Everything else stays still.

**Today.** One movement and one color effect, each in any number of places.

## Out of scope

- A different loop length for each effect. All effects share **Loop duration**, as movement and color do today.
- Smooth one-pixel C64 **Scroll** inside an area (a separate roadmap item).
- More than one **Backdrop**: the machine has one background color.
- Areas made from an ink or a glyph.

## Decisions to confirm

Each has a recommendation. Say so if you want another choice.

| Question | Recommendation | Why |
| --- | --- | --- |
| How many effects? | Up to **4** movements and **4** color effects | Four keys fit the tray at 44 px each. More would need a list that scrolls. |
| What are they called? | **Movement 1** to **Movement 4**, and **Color 1** to **Color 4** | The words are already on the tabs. No new term such as "layer". |
| Two areas share a cell? | The higher number wins: Movement 2 plays over Movement 1 | One short rule. Movement 1 can stay **Whole picture** with a smaller effect on top of it. |
| What is built first? | Movement, then color, as two pull requests | Movement is the larger change. The file format for both is settled in the first. |

## What the person does

> **Changed after this plan:** the number keys became named cards in a row of their own, with **+ Add movement** for the next one. See the user guide.

1. Tap **Animation**, then the **Movement** tab. Beside **Where** there are four keys: **1**, **2**, **3**, **4**. Key **1** is on, and holds today's movement.
2. Tap **2**. The tab now shows the settings of Movement 2, which starts as **None**.
3. Choose an effect. The tray closes and the picture shows, ready for marking, because a second movement always needs an area.
4. Drag a box or paint cells, then tap **Done**. The tray comes back on Movement 2.
5. Tap **1** to go back to the first movement. Each key remembers its own effect, settings and area.

To remove a movement, choose **None** as its effect. Higher numbers move down one place, and a message says so.

The **Color** tab works the same way.

## Words and controls

| Control | Where | What it does |
| --- | --- | --- |
| **1** **2** **3** **4** | In the **Where** group, before **Whole picture** / **Part of it** | Chooses which movement (or color effect) the tab shows and edits. |
| A dot on a key | On keys that hold an effect | Shows the key is in use. The key's accessible name says the same, for example "Movement 2: Wave". |
| **Whole picture** | As today | Available on key 1 only. On keys 2 to 4 it is dimmed and disabled. |
| Outline numbers | On the canvas, while the tray is open | Each area's outline carries its word and number, for example "Movement 2". |

- The four keys always sit in the same slots. A key after the first empty one is dimmed and disabled, so effects have no gaps.
- On **Timing** and **Backdrop** the keys stay in place, dimmed and disabled, like the rest of the **Where** group.
- The tab's value line names the count, for example **Scroll + 2 more**.
- The marking bar's **Copy from** key stays as it is: it copies the area with the same number from the other tab. (Since 0.57.0 it lists every other area.)

## Rules

| Question | Rule |
| --- | --- |
| Which effects can keys 2 to 4 use? | Every movement except **Replay**, whose strokes belong to the whole picture. Every color effect. |
| What does each effect see? | The drawing, not another effect's result. Movement 2 does not move cells that Movement 1 moved. |
| Order? | Movements play in number order, each pasted over the last inside its own area. Then color effects play in number order over the finished cells. |
| Speed? | Each effect keeps its own **Cycles** setting inside the shared loop, as movement and color do today. |
| Too many fast effects for the loop? | The existing "too many cycles" warning, worked out over all effects. |
| The picture is resized? | Every area is cropped or extended with it, in the same Undo step. |
| Undo? | As today: each mark is a step, and undoing a drawing step puts back the animation settings of that moment. |
| New picture? | Clears every extra effect and area. |

## Data

Two optional lists in the project's `animation` object. A project without them plays as it does today. The format stays v3.

| Field | Type | Default | Meaning |
| --- | --- | --- | --- |
| `motionExtras` | list of up to 3 objects | absent | Movements 2 to 4, in order |
| `colorExtras` | list of up to 3 objects | absent | Color effects 2 to 4, in order |

- Movement 1 and Color 1 stay in today's fields, so an older copy of the app opens the file and plays the first of each. Saving there drops the lists.
- A `motionExtras` entry holds `area` (`{on: true, rows}` as today) and the movement fields: `effect`, `motionCycles`, `waveLength`, `waveAmplitude`, `waveShape`, `waveDirection`, `scrollDirection` and the per-effect fields (`wipePattern`, `meltPattern`, `kaleidoLayout`, `reassembleStyle`, `lifeRule`, `flipAxis`, `flipBack`, the parallax, depth and camera fields).
- A `colorExtras` entry holds `area` and `colorEffect`, `colorCycles`, `colorWaveLength`, `colorWaveAmplitude`, `colorWaveShape`, `colorWaveDirection`.
- Step 1 names these two field lists once, as `MOVEMENT_FIELDS` and `COLOR_FIELDS` in `project-validation.js`, taken from what `animationSettings()` in `index.html` saves today. The editor, checking and the engine all use those lists.
- Checking rejects: more than 3 entries, an entry that is not an object, a missing or empty `area`, `effect` of `none` or `replay`, `colorEffect` of `none`, a field outside the list, and any value today's checks would reject. The open project is kept.

## How it works

`animationCells(frame, source)` in `animation-frames.js` makes every preview, GIF, video, ZIP and native frame.

1. `movementParts(source)` in `animation-frames.js` returns the list of sources to play: the first from today's fields, then one per extra, made as `{...withoutMovement(source), ...entry, motionArea: entry.area}`. `colorParts(source)` does the same with `withoutColor` and `colorArea`.
2. `movementPicture` runs today's window code once per movement part and pastes each result over the cells so far. Each part gets its phase from `cyclePhase(frame, frameCount, part.motionCycles)`.
3. The color pass (`applyInversePass`, `applyColorPass`) runs once per color part, with that part's mask and phase.
4. `animationPlan` takes the largest sample count, the largest minimum and the largest cycle count over all parts. With no extras, every number is the same as today.
5. With no extras, output is identical to today, byte for byte.

## Downloads

| Output | With extra effects |
| --- | --- |
| GIF, video, frame ZIP | Same as the preview. |
| PRG and D64 | The sampled-frame player, as with one area today. More changing cells can mean a larger program; the readiness panel reports it as it does now. |
| Smooth C64 **Scroll**, Kaleidoscope, Screen melt and other generated players | Not used when any extra exists. `c64PlaybackExtras` (`c64-playback.js`) and `proceduralVicEligible` (`c64-procedural-vic.js`) return "no". |

### Estimated program sizes

Measured on 25 December 2026, before anything was built. Frames from several effects were combined by a script and given to today's C64 exporter. The picture was a dense 40 × 25 screen with 16 inks, and the limit is 38,911 bytes. Loop lengths of 4 and 8 seconds gave the same sizes.

| Animation | Frames | Program bytes | Share of the limit |
| --- | --- | --- | --- |
| Today: Wave over the whole picture | 24 | 20,483 | 53% |
| Today: Wave in one 20 × 5 area | 24 | 3,790 | 10% |
| Today: Wave in two areas | 24 | 5,946 | 15% |
| Wave + Scroll, each in its own area | 40 | 7,039 | 18% |
| Wave + Scroll + Ripple + Bonfire, four areas | 48 | 10,450 | 27% |
| Wave over the whole picture with a Scroll line on top | 40 | 22,114 | 57% |
| Four different effects that fill the screen between them | 80 | 15,989 | 41% |

- Every case passed the exporter's memory and timing checks.
- These are exporter results. They were not run in VICE or on a real machine, and the real frame plan may choose slightly different frame counts.

## Build order

Each step is its own commit and leaves the app working. Steps 1 to 6 are the first pull request (movement); step 7 is the second (color).

| Step | Files | Done when |
| --- | --- | --- |
| 1. Field lists and checking | `project-validation.js`, `animation-areas.js`, `i18n/*/reason.js`, `tests/animation-areas.unit.mjs` | Good lists load. Each bad case above is rejected with the open project kept. |
| 2. Frames | `animation-frames.js`, `tests/animation-areas.unit.mjs` | With two movements, cells outside both areas equal the drawing in every frame; each area equals the same effect played alone; on a shared cell the higher number shows. Without extras, frames are identical to before. The first frame equals the frame after the last. |
| 3. Native players | `c64-playback.js`, `c64-procedural-vic.js`, native export specs | A PRG with two movements plays the same cells as the preview in the emulated player on C64, C128 and Plus/4. |
| 4. Editor state | `index.html` (`animationSettings`, load, `resize`, new picture), `editor/animation-area.js` | Extras survive save, load, Undo and resize. |
| 5. Tray and canvas | `index.html`, `editor/animation-area.js`, `styles/shell.css`, `i18n/*/page.js`, `i18n/*/ui.js`, `i18n/*/status.js` | The four keys work by touch, mouse and keyboard. No control moves between keys or tabs. One tab still fits without scrolling at 1180 × 820, and a 40 × 25 canvas stays at least 1000 px wide. German fits. |
| 6. MCP server and docs | `agents/petscii-preview/pgl-shared.mjs`, `update_project`, README, maintainer reference, roadmap, in-app help | `smoke/editor_parity.py` passes with extras. Control names match the screen. |
| 7. Color | The same files, for `colorExtras` | The same checks, for color: two color effects in two areas, and one over the other. |

**Browser tests** go in `tests/animation-areas.spec.cjs`, on desktop Chromium and both iPad sizes, with the `ci: webkit` label because marking uses touch. They read exported frames, not only the screen.

## Risks

| Risk | First check |
| --- | --- |
| Four more keys do not fit the tab row at 1180 px | Measure before step 5. If tight, drop the small map first; at 900 px or less the group already has its own row. |
| Two effects with different cycle counts do not loop cleanly | Step 2 compares the first frame with the frame after the last, for cycle pairs such as 3 and 4. |
| Programs grow too large for the machine | Step 3 exports a full-screen picture with four movements and reads the readiness result. If it does not fit, the panel must say why and name a remedy that works. |
| A Plus/4 color effect beside a C64 one changes the palette of the whole frame | Step 7 checks that each machine offers only its own color effects on every key, as on key 1 today. |
| People lose track of which key they are editing | The value line, the key's pressed state and the canvas outline all name the number. Check with a short hands-on session before the second pull request. |

## Later, not now

- A name for each effect, chosen by the person.
- Dragging to reorder effects.
- Smooth C64 scrolling for full-width areas.
