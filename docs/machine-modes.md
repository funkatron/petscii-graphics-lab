# Machine modes and display palettes

**Status:** Design contract; product UI shipped for C64 / C128 (40-col) / C128 (80-col VDC) / Plus/4, including Plus/4 color text (`PETSCII-GLYPHS` v3).  
**Audience:** Maintainers and coding agents. Read this before changing machine, palette, chrome, or Plus/4 color behavior.

For current drawing controls, see the [user guide](../README.md). For byte-level editor contracts, see the [maintainer reference](maintainer-reference.md). Track delivery on the [roadmap](roadmap.md).

## Goal

Add application-level **Machine** and **Display palette** controls for:

| Machine | Drawing colors | Glyphs |
| --- | --- | --- |
| Commodore 64 | VIC indices `0–15` | C64 atlas (`assets/c64-glyphs.svg`) |
| Commodore 128 (40-col) | VIC indices `0–15` | Same C64 atlas |
| Commodore 128 (80-col) | RGBI indices `0–15` in CGA order (`vdc-colors.js`); native programs convert them to the chip's order with `vdcHardwareInk()` | Same C64 atlas (KERNAL copies VIC patterns into VDC) |
| Commodore Plus/4 | TED indices `0–120` (full 121-color palette) | TED atlas (`assets/ted-glyphs.svg`; hardware-inverse high halves) |

**Still follow-ups:** extra VIC display palettes. A case frame around image exports is deferred under REU on the roadmap; downloads stay artwork pixels only. Production host checks use `MACHINE` / `isTedMachine` / `isVdcMachine`. Saved ids stay `'c64'`, `'c128'`, `'c128-80'`, and `'plus4'`.

**Cell shape** (Square / CRT, device pref in Commands → Machine) stretches the editor and PNG/SVG/GIF/video. VIC/TED cells are 5∶6; VDC cells are 5∶12. Square is the default and keeps today’s pixel grid. Native PRG/D64 ignore the toggle.

Exploratory MCP chrome demos live under `agents/petscii-preview/` and are **not** the product contract. Prefer this document.

## Product decisions

### App-level settings

- Machine and Display palette live in **Commands → Machine** (redesign phase 5), beside Project — not buried in Colors or Animation. The top strip shows the machine beside the project name.
- They describe the **host computer and RGB presentation**, not a drawing tool stroke setting.

### Index spaces

- **C64 / C128:** cell inks and shared background are integers `0–15`.
- **Plus/4:** cell inks and shared background are TED indices `0–120` (black + chroma 1–15 × luma 0–7), using `plus4-colors.js` (RGB from measured TED parameters; see the maintainer reference, *TED palette*).
- VIC **Display palette** (Pepto, Colodore, VICE, RGB, Black and white) remaps RGB for the same `0–15` indices. It does not rewrite cells.
- **Black and white** (`mono`, added 20 December 2026) simulates a black-and-white monitor or TV: each ink is the grey of its Pepto brightness, so inks that share a VIC-II luminance level look the same. The VIC-II colors were chosen to read well on a black-and-white TV: every ink has a luminance as well as a hue, with nine levels on later chips (five on the earliest), so most inks stay apart in grey. Native PRG/D64 output is unchanged; the machine still gets the color index.
- Each video chip has display palettes of its own (30 December 2026), and the Commands sheet shows the ones for the machine in use. **VDC** (`VDC_PALETTES`): `brown` (default), `yellow` and `mono` follow VICE's `vdc_deft`, `vdc_scart` and `vdc_comp`; `green` is each color's brightness on a green phosphor. **TED** (`TED_PALETTES`): `colodore` (default), `yape-pal` and `yape-ntsc` (a brightness list and one offset per hue, within 1 of VICE's `yape-pal` and `yape-ntsc`), and `mono`, one grey per brightness step. Like the VIC ones, they change RGB only: cells, native programs and backdrop brightness steps do not change.

### Persistence

- Optional v3 project fields: `machine` (`c64` | `c128` | `c128-80` | `plus4`), `palette` for the VIC (`pepto` | `colodore` | `vice` | `rgb` | `mono`), `vdcPalette` (`brown` | `yellow` | `mono` | `green`) and `tedPalette` (`colodore` | `yape-pal` | `yape-ntsc` | `mono`).
- **When present**, project `machine` / `palette` are authoritative on open (with existing VIC↔TED↔VDC remap / confirm / Undo rules).
- **When `machine` is missing**, keep the **current** workspace machine (do not force `c64`). Same for a missing `palette`: keep the current display palette.
- **New drawings fill the machine's full text screen:** 80 × 25 on the C128 in 80 columns, 40 × 25 on the others. Switching to 80 columns also widens a blank 40 × 25 canvas, in the same undo step; a canvas with anything on it keeps its size.
- **New Project** keeps the current machine and writes `machine` / `palette` into the new project JSON.
- Device preference key `petscii-workspace-prefs` seeds Machine + Palette on a **fresh session**; changing Machine in the UI still updates those prefs.
- Reject unknown `machine` / `palette` values atomically. Color range validation **depends on** the effective machine (VIC/VDC `0–15` vs TED `0–120`).

### Machine switch vs palette switch

- Changing VIC **display palette** only: not undoable; cells unchanged; swatches and image RGB update.
- Entering or leaving **Plus/4**: remaps brush, background, cell, and replay inks with `c64InkToTed` / `tedInkToC64` (chroma cousin; luma collapsed), and remaps glyph IDs with `c64GlyphToTed` / `tedGlyphToC64` (**identity by character slot**). Pixel redesigns (especially TED bank 1 / text set) stay on the same ID; see [C64↔TED glyph diff](../.cursorrules/c64-ted-glyph-diff.md). That remap is **one undoable operation**.
- Confirm when crossing the VIC ↔ TED boundary.

### C128 (40-col)

- Same VIC indices and glyph sheet as C64.
- Product difference is label, **app chrome**, New Project color defaults, animation catalog scoping, and a **native C128 player** (BASIC 7.0 at `$1C01`, 40-col VIC).

### Native VIC export (C64 / C128)

- PRG/D64 available for `machine` `c64` or `c128` when all inks are `0–15` and size ≤ 40×25.
- **C64:** load `$0801`, `10 SYS2061`.
- **C128:** load `$1C01`, `10 SYS7181`, native 40-column mode (not GO64). Disables the IRQ screen-editor VIC rewrite (`$D8=$FF`) and mirrors `$D018` into `$0A2C`.
- Hidden or disabled in Plus/4 mode (TED cannot map to VIC color RAM).
- Canvas background drives both `$D020` and `$D021` (no separate border field yet).

### Image exports vs editor chrome

- Machine **UI chrome** (header, sidebar, stage, frame bezel, menus, dialogs) follows the selected machine.
- PNG / SVG / GIF / video / ZIP frames stay **artwork pixels only** — no READY banner and no bezel baked into downloads.

## UI sketch

```text
[☰] PETSCII Graphics Lab   [Machine ▾]  [Project ▾]  Saved…  [Download] [▶]
```

| Control | Choices |
| --- | --- |
| Machine | Commodore 64 · Commodore 128 (40-col) · Commodore Plus/4 |
| Display palette | VIC: Pepto PAL · Colodore · VICE · RGB · Black and white. VDC: RGB, brown · RGB, dark yellow · Monochrome output · Green monitor. TED: Colodore · YAPE PAL · YAPE NTSC · Black and white |

Summary examples: `C64 · Pepto`, `Plus/4 · TED`.

### Ink UI

- VIC: flush 4×4 swatch tile grid (no gaps, borders, or chrome button styling), labels `0`–`F`, names from the active display palette.
- Plus/4: flush TED picker — black alone on the first row, then 15 chroma rows × 8 luma (`L0`–`L7`, names such as `Green L4`). Keeping black off the 8-wide band avoids shifting each chroma across two rows.
- Selection uses an inset contrast ring on the tile; swatches stay edge-to-edge so denser palettes remain compact.

### New Project defaults

- C64 / C128: ink light blue (14), background blue (6), unless chrome research revises C128 defaults.
- Plus/4: dark ink and light paper TED indices aligned with boot-screen references.

## App chrome and contrast

Set `data-machine="c64|c128|plus4"` on `document.documentElement`. Map to `data-ui-theme` (`c64`→`c64c`, `c128`, `plus4`) and let **CSS theme scopes** in `styles/editor.css` paint the shell. Semantic token roles are documented in [styles/README.md](../styles/README.md). Artwork brush colors stay on `--art-ink` / `--art-bg`.

`applyMachineChrome()` only sets machine/palette data attributes (and clears any legacy inline `--chrome-*` paints). It does **not** drive live shell colors.

### Chrome reference research

Boot / READY indices inform **drawing defaults** and case cues; physical case photos inform enclosure tokens.

**Locked seed indices / chrome cues (implementation):**

| Machine | Boot indices / TED (drawing) | Case cue (UI shell) | Sources |
| --- | --- | --- | --- |
| C64 | Border 14 (light blue), background 6 (blue), text 14 | Beige–brown case cue; ivory UI via `c64c` | KERNAL `$0E`/`$06`; Pepto RGB via active display palette |
| C128 (40-col) | Border 13 (light green), background 11 (dark gray), text 13 | Cooler gray/beige UI via `c128` | Cameron Kaiser / common 40-col description; C128 System Guide Appendix F |
| Plus/4 | Ink 0; paper bg TED white L5 (`tedIndex(1,5)`); pink border TED pink L4 | **Charcoal** UI `#2f2f2f` via `plus4` (light text) | TED READY paper is drawing default only; shell is charcoal, not paper panels |

App chrome **evokes** these machines via CSS tokens — it does not paste CRT READY banners into the header.

### Contrast strategy (iPad Safari)

Primary target is iPad Safari. Theme scopes set explicit `--text` / `--text-status` / field pairs and `color-scheme` per machine. Do not rely on `color-scheme` alone; Plus/4 charcoal uses light status and control text tokens.

## Color animation

Today’s product `plus4-*` effects are **Pepto-twin remappers**: VIC cell inks `0–15` expanded into TED RGB for derived frames while drawing stays Pepto.

With TED drawing, that bridge is wrong.

| Machine | Color effects | Frame RGB |
| --- | --- | --- |
| C64 / C128 | Existing VIC effects (`color-cycle`, `color-wave`, …) | Active display palette |
| Plus/4 | Keep ids `plus4-cycle` … `plus4-bonfire` for compatibility, but operate on **native TED cell inks** | TED RGB for all frames, including `colorEffect: 'none'` |

- Populate the Color animation list **contextually** by machine.
- When a machine switch makes the current effect unavailable, set `none` as part of the same undoable conversion.
- Retire the “C64 effect looked up in TED” mental model in help text once shipped.

## Architecture notes

Planned modules (names may match repo style when implemented):

- `machine-modes.js` — machine ids/labels, case cues, defaults, convert helpers, `applyMachineChrome()` (data attributes).
- `c64-colors.js` — Pepto + Colodore + VICE + RGB 16-color tables.
- `plus4-colors.js` — TED drawing + animation source; keep `c64InkToTed`; add `tedInkToC64`.
- `project-validation.js` — conditional ink ranges; optional `machine` / `palette`.
- `index.html` — header controls, machine-scoped swatches and animation lists; maps `data-ui-theme`.
- `styles/editor.css` — theme tokens and component surfaces under `html[data-ui-theme]`.
- `styles/shell.css` — compact layout / geometry (linked after `editor.css`).
- `animation-frames.js` — TED-native Plus/4 color passes and `ted-pal` tagging whenever `machine === 'plus4'`.

Product owns the JS source of truth. Do not dual-write Python MCP machine tables unless a later sync is requested.

## Export gates (first ship)

| Path | Behavior |
| --- | --- |
| PNG / SVG / GIF / video / ZIP | VIC: display-palette RGB. Plus/4: TED RGB. C128 80-col: RGBI (`vdc-pal`). ZIP `timing.json` must not hardcode `pepto-pal` when TED/VDC. |
| Color RAM `.bin` | VIC-only (C64 / C128 40-col). Disabled in Plus/4 and C128 80-col. |
| Native PRG/D64 | C64 / C128 40-col (`c64-export.js`) / C128 80-col (`c128-vdc-export.js`, BASIC `$1C01`, VDC handshake) / Plus/4 (`plus4-export.js`, BASIC `$1001`). |
| Text grid with colors | VIC and VDC: version 2, one hex ink `0–F`. Plus/4: version 3, two-digit TED indices `00`–`78`. A pasted v2 grid on Plus/4 remaps onto TED; a pasted v3 grid on VIC or VDC remaps with `tedInkToC64`. |

## Follow-ups

1. Non-square cell aspect for canvas + raster exports (all machines; most visible at 80-col). See plan note in `.cursorrules/c128-80col-research.md`.
2. Repo-wide `MACHINE` / `INDEX_SPACE` literal cleanup (constants already used in machine-modes and new 80-col paths).
3. Extra VIC presets (DeeKay, Frodo, CCS64, NTSC variants).
4. Case frame in image exports is deferred (roadmap, under REU). Separate PRG border ink and MCP Python sync from JS remain open.

## Shipped behavior

- Header **Machine** menu with C64 / C128 (40-col) / C128 (80-col) / Plus/4 and **Display palette**, with choices for each video chip.
- Shell paints via CSS `data-ui-theme` scopes; Plus/4 shell is charcoal with light text (drawing defaults remain TED paper indices); C128 80-col reuses the C128 shell theme with RGBI drawing colors.
- Plus/4 drawing uses TED indices `0–120` and TED glyph atlas; C128 80-col uses RGBI `0–15` and the C64 glyph atlas up to **80 × 25**; crossing VIC / TED / VDC remaps inks (and glyphs for TED) undoably.
- Contextual color-animation lists; native PRG/D64 for all four machines; color RAM `.bin` VIC-only; color text on every machine. Plus/4 writes `PETSCII-GLYPHS` v3 (`00`–`78`). VIC and VDC stay on v2.
- Unit: `tests/machine-modes.unit.mjs`, `tests/plus4-colors.unit.mjs`, `tests/vdc-colors.unit.mjs`, `tests/c128-vdc-export.unit.mjs`. Chromium Playwright: `tests/machine-modes.spec.cjs` + theme mapping coverage in `tests/ui-theme.spec.cjs` (run on GitHub Actions).
- Optional VICE smoke (`npm run test:vice:hosts`) loads one Plus/4 still and one C128 80-col still, checks TED or VDC memory, and returns to BASIC. It is not part of browser CI.
- Machine appearance maps onto `data-ui-theme` (`c64`→`c64c`, `c128` / `c128-80`→`c128`, `plus4`); there is no separate Interface look control.
- Editor cells remain square for now; aspect-ratio UI is a tracked follow-up.
