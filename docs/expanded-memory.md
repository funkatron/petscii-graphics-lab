# Expanded memory: REU and C128 bank 1 — design

**Status:** design, 2026-12-10. Roadmap priority #2 ([roadmap](roadmap.md#c64-memory-expansion--reu-support--priority-2)).
**Goal:** let large animations play on real hardware by keeping frame data outside the standard player's memory. Standard exports stay the default and unchanged.

## Why

The standard players keep the program and all frame data below BASIC ROM: 38,911 bytes on the C64 and 58,109 bytes in C128 bank 0 ([C64 output](c64-output.md)). Movements that change every cell on every frame outgrow that quickly:

| Example (4 s loop) | Standard player size | Limit |
|---|---:|---:|
| Kaleidoscope, 40 × 25 | about 70,000 bytes | 38,911 |
| Kaleidoscope, 32 × 20 | 24,319 bytes | 38,911 |
| Screen melt, dense 40 × 25 | 27,835 bytes, timing 80% | 38,911 |

## Two new targets

| Target | Hardware | Extra memory | How frames reach the screen |
|---|---|---|---|
| **C64 + REU** | C64 or C128 in C64 mode, with a 1700/1764/1750 RAM Expansion Unit (or compatible: Ultimate, Turbo Chameleon, VICE) | 128 KB to 16 MB | REU DMA copies each frame straight into screen and color RAM |
| **C128 (40-col) + REU** | C128 in native mode with an REU | Same | Same DMA, with I/O banked in |
| **C128 (40-col) extra RAM** (menu value `c128-bank1`) | Any C128, no expansion | 97,792 bytes: `$4000`–`$FEFF` of bank 1, then of bank 0 under the ROMs | CPU copies through MMU banking, running from common RAM (phase 3, implemented) |

C128 80-column (VDC) and Plus/4 are out of scope for the first phases; see [Later](#later).

### Background terms

- **REU (RAM Expansion Unit):** Commodore cartridge with its own RAM and a DMA controller at `$DF00`–`$DF0A`. One command copies a block between REU RAM and C64 memory at about one byte per cycle, with the CPU stopped. 1,000 bytes take about 1 ms.
- **DMA (direct memory access):** the REU copies memory itself; the 6502 does no per-byte work.
- **MMU (C128 memory management unit):** `$FF00` selects which RAM bank and ROMs the CPU sees; `$D506` sets **common RAM**, a region that is the same in both banks.

## Frame format

Both targets store frames as **raw pictures**: for each frame, the canvas screen codes row by row, then the color nibbles row by row (`2 × columns × rows` bytes). Raw pictures make each frame one fixed-size copy, so timing never depends on how much changed.

- 40 × 25: 2,000 bytes per frame. 40 frames = 80,000 bytes.
- Durations use the same cumulative 60 Hz jiffy table as the replay player (`cumulativeJiffies()` in `c64-player-asm.js`).
- Glyphs: single-bank artwork uses the ROM character set, as today. Mixed-bank artwork reuses the existing custom-charset remapping (RAM charset at `$C800`, screen at `$C400`); phase 1 may ship single-bank only and say so in the export panel.
- Identical frames are stored once (a frame index table points to picture slots), so holds and loops cost no extra RAM.

## Disk layout

The extra memory is empty at power-on, so frame data must come from disk. Both targets export a **D64 only** (no single PRG):

| File | Contents |
|---|---|
| `ANIMATION` | Small player and loader (BASIC `SYS` stub at `$0801` on C64, `$1C01` on C128) |
| `F00`, `F01`, … | Frame data chunks, each a PRG that loads into a bank-0 buffer (C64/REU) or straight into bank 1 (C128 bank 1) |

`createD64Disk()` grows into a multi-file writer (directory entries, BAM, interleave unchanged). A 35-track D64 holds 664 blocks (about 168 KB), which caps one disk; larger animations can use a D71/D81 later.

## Player flow

1. **Detect.** REU: write and read back the REU address registers; if they do not hold values, print `REU NOT FOUND` and return to BASIC. C128 bank 1 needs no detection.
2. **Load.** For each chunk: KERNAL `SETLFS` (current drive from `$BA`), `SETNAM`, `LOAD`.
   - REU: load into a bank-0 buffer, then one DMA **stash** into REU RAM at the chunk's offset.
   - C128 bank 1: `SETBNK` (`$FF68`) selects bank 1 as the load bank, so `LOAD` writes straight to bank 1.
   - Show a simple progress line; RUN/STOP during loading exits cleanly.
3. **Play.** For each frame, wait its jiffies (`$A2`), then copy:
   - REU: one DMA **fetch** per row for screen RAM and one for color RAM (one DMA each when the canvas is 40 columns wide).
   - C128 extra RAM: a copy loop in common RAM maps the picture's bank as all RAM (`$FF00` = `$7F` bank 1 or `$3F` bank 0), with IRQs masked for one row at a time. Screen rows go straight to `$0400` (common RAM); color rows go through a 40-byte buffer and are written to `$D800` after the caller's setup (with I/O) is back. See [Phase 3 status](#phase-3-status-2026-12-10).
4. **Repeat and exit.** Same repetitions (0 = loop) and RUN/STOP behavior as the standard players: restore display registers and MMU state, clear the screen, return to BASIC.

## Capacity and timing estimates

| Target | Frames at 40 × 25 (2,000 bytes each) | Copy time per frame |
|---|---|---|
| REU 128 KB (1700) | 65 | about 2 ms (DMA) |
| REU 512 KB (1750) | 262 | about 2 ms |
| C128 extra RAM (97,792 bytes) | 48 | about 50 ms at 1 MHz (measured estimate: 44 cycles per cell plus 200 per row); frames shorter than 3 jiffies play late on a full screen |
| Disk (D64) | about 84 | Loading time dominates; a 1541 loads about 400 bytes/s with the KERNAL |

Phase 3 measured raw pictures against the standard delta stream; see [Phase 3 status](#phase-3-status-2026-12-10).

## Phase 1 status (2026-12-10)

Implemented in `c64-reu-export.js` (`encodeReuPictures`, `createC64ReuProgram`, `createC64ReuDisk`) and `createD64Files()` in `c64-export.js` (`createD64Disk()` now calls it; single-file disks are byte-identical). Single-bank artwork only. The player is about 1.25 KB plus 5 bytes per frame; the load buffer starts on the page after it and runs to `$9FFF`. `tests/c64-emulate.py` gains REU DMA emulation and KERNAL `SETLFS`/`SETNAM`/`LOAD` stubs (`reu`, `files`, `expectClears` inputs). Tests: `tests/c64-reu-export.unit.mjs`. Not yet in the editor UI; no VICE or hardware run.

## Phase 2 status (2026-12-10)

- Editor: **Download artwork → Native program (PRG) → Expanded memory**: None (default) / REU / C128 bank 1 (always disabled until phase 3; enabled on Machine C128 as **C128 extra RAM** in phase 3). The control is disabled outside C64 and C128 40-col. REU is enabled only on Machine C64, because the phase-1 player runs in C64 mode; on C128 40-col it is disabled with a note. REU forces and locks **Disk image (.d64)**.
- Where the setting lives: export-panel state, like file format and repetitions. It is not saved in projects or device preferences, so project files and validation are unchanged. The export cache key includes it.
- The readiness panel shows frames, unique pictures, REU bytes, the smallest REU that holds them, disk blocks, player bytes and data files; mixed character sets and over-full disks show as **Needs adjustment**.
- Download name: `<project>-c64-reu-<effects>-<W>x<H>.d64`.
- MCP: `export_native(expanded_memory="reu")` (`pgl_cli.mjs export-native --expanded-memory=reu`, `nativeProgram({expandedMemory})` in `pgl-shared.mjs`) writes the same disk; `smoke/editor_parity.py` compares it byte for byte with the editor's download.
- Tests: `tests/c64-reu.spec.cjs` downloads an REU disk from the editor, reads every directory entry and sector chain, runs the player under py65 with a 128 KB REU, and compares each change on screen with the editor's planned frames.

## Phase 3 status (2026-12-10)

**Raw vs delta, measured.** Bank 1 alone (48,896 bytes) is *smaller* than the standard C128 player's bank-0 budget (58,109 bytes), and the standard delta stream is never larger than raw pictures, so a bank-1-only raw player would rarely help:

| 40 × 25 animation | Standard C128 player (delta) | Raw pictures |
|---|---|---|
| Scroll, every cell changes, 24 frames | 37,534 B — fits | 48,000 B |
| Same, 40 frames | 62,206 B — **does not fit** 58,109 | 80,000 B |
| Sparse (one column moves), 40 frames | 6,802 B — fits | 80,000 B |
| Kaleidoscope, 4 s (MCP measurement) | **does not fit** | 80,000 B (40 pictures) |

Decision: keep raw pictures (fixed copy time, simple player) and store them in **bank 1 and bank 0 above `$4000`** (the bank-0 RAM under the BASIC and KERNAL ROMs). That doubles capacity to 97,792 bytes (48 full-screen pictures), so dense movements that no standard player holds now play on a stock C128. Sparse animations should keep **None**; the standard player is smaller for them. Storing delta streams in banks 0/1 would hold more, but needs the standard decoder to run banked with IRQs masked for a whole frame; left for later.

**Player** (`createC128Bank1Program` / `createC128Bank1Disk` in `c64-reu-export.js`; shares the REU player's frame loop, wait, repetitions and exit; the C64 REU output is byte-identical to phase 2):

1. BASIC 7 stub at `$1C01`. Saves `$FB`–`$FE`, the display registers, `$D8`, `$0A2C`, `$D506` and the caller's `$FF00`.
2. Loads `F00`… with `SETBNK` (`$FF68`; A = 1 or 0, X = 0 for the filename), `SETLFS`, `SETNAM`, `LOAD` to `$4000`/`$8000`/`$C000` of the file's bank (16 KB files, at most three per bank). Then `SETBNK` 0,0. A missing file prints `LOAD ERROR` and returns.
3. Sets 16 KB bottom common RAM (`$D506 |= $07`) so the player, its tables and screen RAM are the same in every bank.
4. Per frame record (ticks, address, `$FF00` value): per row, `SEI`, map the picture's bank as all RAM (`$7F` bank 1, `$3F` bank 0; I/O off, because I/O would hide data at `$D000`–`$DFFF`), copy with self-modified `LDA abs,Y` / `STA abs,Y`, restore `$FF00`, `CLI`. Color rows go through a 40-byte buffer and are written to color RAM with the caller's setup. IRQs are masked at most about 610 cycles at a time.
5. The jiffy clock starts before the first picture is copied, so the copy time (about 50 ms full screen) does not lengthen frame 0.
6. C128 setup as the standard player: `$D8 = $FF`, `$0A2C` mirrors `$D018`.

**Limits and caveats.**

- One character set; up to 40 × 25; player and frame records must end below `$4000` (about 1,600 frames).
- The data overwrites BASIC 7 variable space in bank 1 and free BASIC text space in bank 0. Run it from a fresh start; BASIC variables from an earlier program are not preserved.
- Pressing RESTORE (NMI) during a row copy reads the NMI vector from the mapped bank; this is unverified and may crash. RUN/STOP is the supported exit.
- Copy time is fixed by canvas size. The readiness panel warns when a frame is shorter than the copy.

**Tests.** `tests/c128-emulate.py` runs the PRG in py65 with MMU banking (`$FF00`, `$D506` common RAM, I/O and ROM areas, `SETBNK` loads). It checks that any non-caller MMU setup runs only with IRQs masked and only from common RAM, that RAM outside `$4000`–`$FEFF` is untouched, and that registers, `$FF00`, `$D506` and the stack are restored. `tests/c128-bank1-export.unit.mjs` (7 tests): full-screen playback across both banks with steady timing, deduplication and held last frame, RUN/STOP, missing file, capacity errors, short-frame warning, disk layout. The editor spec `tests/c64-reu.spec.cjs` downloads an extra RAM disk, runs it and compares every frame with the editor's planned frames. Editor/MCP parity compares the disk byte for byte. No VICE `x128` or hardware run yet (phase 4).

## Phase 4 status (2026-12-10)

`npm run test:vice:expanded` (`tests/vice-expanded.integration.mjs`) passes 5 of 5 in VICE 3.7.1: C64 + 512 KB REU (PAL, NTSC), C64 without an REU, and C128 extra RAM (PAL, NTSC). Disks load through the emulated 1541-II with the real KERNAL and drive ROMs. Each copied picture matches the plan with no timing drift; files land in bank 1 and in bank-0 RAM under the ROMs; RUN/STOP restores the machine and returns to `READY.`. Details: [VICE validation](vice-validation.md#expanded-memory-c64--reu-and-c128-extra-ram). The players now also return host-only `debugSymbols`; program bytes are unchanged.

Still open: physical C64 + REU and C128, real RUN/STOP and RESTORE keys.

## Phase 5 status (2026-12-11): C128 80-column

**Expanded memory → C128 extra RAM** now also works on **Machine → C128 80-col**. Pictures are stored raw in banks 1 and 0 above `$4000` (the same 97,792 bytes as the 40-column player) and copied to the VDC (the C128's 80-column video chip) with the CPU at 2 MHz.

### Why this design

| Option | Result |
| --- | --- |
| Frames in VDC RAM, VDC block copy | Rejected for now: a stock C128 has 16 KB of VDC RAM, and the screen, attributes and both character sets already use it. Only 64 KB VDC machines (C128DCR, upgraded C128) would gain space. |
| Frames in banks 1 and 0, CPU writes to the VDC | Chosen: works on every C128; reuses the 40-column loader, frame records and jiffy clock. |

### How it works

| Step | Code | Detail |
| --- | --- | --- |
| Map cells | `prepareVdcFrames()` (`c128-vdc-export.js`, the ROM path of `prepareFrames`) | One screen code per cell (`glyph & 127`); attribute = lowercase set (bit 7) + reverse (bit 6) + ink. Blank cells are screen code 32. One character set per animation. |
| Store pictures | `createC128VdcExtraProgram()` (`c64-reu-export.js`) | Identical pictures are stored once; `layoutC128Pictures()` places them in 16 KB files `F00`…`F05` (bank 1, then bank 0). 24 different 80 × 25 pictures fit (4,000 bytes each). |
| Mark changed rows | `rowMasks` in the same function | Per frame, 8 mask bytes after the 5-byte record: bytes 0–3 are screen rows, bytes 4–7 attribute rows, one bit per row, most significant bit first. Compared with the previous frame (the last frame for frame 0). |
| Start | `emitVdcSetup()` | Calls `SWAPPER` (`$FF5F`) if `MODE` (`$D7`) bit 7 says 40 columns; clears; with IRQs masked saves and hides the cursor (VDC register 10) and sets the background (register 26); sets FAST (`$D030` bit 0); first picture drawn in full (`fullDraw`). |
| Copy a frame | `emitVdcCopy()` | Per row with a mask bit: IRQs masked, `$FF00` set to the picture's bank (record byte 5), screen and attribute rows staged into common-RAM buffers; then register 18/19 (address) and 31 (data, auto-increment) writes, waiting on `$D600` bit 7. IRQs stay masked during VDC writes because the screen editor's IRQ also selects VDC registers. |
| Exit | player exit | Restores register 10 and 26 (IRQs masked), `$D030`, `$D506`, `$FF00`, clears, and calls `SWAPPER` again if it switched modes. |

### Timing (VICE-calibrated)

VICE 3.7.1 `x128` (FAST, 40 copies per size): the CPU spends most of each byte waiting on the VDC ready bit.

| Copy | PAL | NTSC |
| --- | --- | --- |
| 80 × 25 (4,000 bytes) | 137.5 ms | 149.6 ms |
| 40 × 25 | 72.1 ms | 81.3 ms |
| 80 × 10 | 55.8 ms | 62.1 ms |

`vdcCopyMs(columns, touchedRows, screenRows, attributeRows, rows)` fits the slower NTSC figures (0.012 ms a staged cell, 0.0282 ms a written byte, 0.517 ms a row) plus 5%. Diagnostics `copyMs` (worst frame, using its changed rows) and `fullCopyMs` come from it, and `copyTooSlow` compares each frame's copy with its own duration. So a full-screen scroll needs frames of about 160 ms or longer; a color wave that leaves glyphs alone copies attributes only.

### Tests

| Check | Where |
| --- | --- |
| Every frame's VDC screen codes and attributes, timing, 2 MHz, restored mode/`$D030`/`$D506`/VDC registers 10 and 26, untouched character sets, IRQ-masked register selects | `tests/c128-vdc-extra-export.unit.mjs` with the VDC model in `tests/c128-emulate.py` (`display: 'vdc'`, `mode80`) |
| Only changed screen rows / attribute rows written | same file (VDC register-select counts) |
| Editor download → disk → playback matches the editor's frames; readiness; 40/80 enablement | `tests/c64-reu.spec.cjs` |
| MCP `export_native(expanded_memory="c128-bank1")` on C128 80-col; editor/MCP bytes equal | `tests/test_pgl_mcp_smoke.py`, `smoke/editor_parity.py` (`c128-80-bank1`) |
| Real drive load, every frame in VDC RAM, PAL and NTSC timing, restore, `READY.`; color-only change copies within one jiffy | `tests/vice-expanded.integration.mjs` (`x128 -80col`) |

Still open: physical C128 timing (the estimate is VICE-based), 64 KB VDC block-copy storage, run-length fills (VDC fill mode) for uniform rows.

## Phase 6 (proposed, not built): smaller frames

**Goal.** Fit more animation in the same memory by storing each frame in fewer bytes. No new hardware, no change to the standard player.

**Why.** Today every different picture costs two bytes per cell: one screen code and one color (2,000 bytes for 40 × 25). A color needs only half a byte, and many animations repeat a glyph layout or a color layout that is stored again inside each whole picture.

### What was measured

`node scripts/measure-frame-packing.mjs` derives the real frames for 24 of the 27 movements (Diagonal wave, Screen melt and Bonfire are not in the script yet) on a dense 40 × 25 picture (every cell inked, 12 glyphs, 15 inks, 4 s loop) and totals the bytes each scheme needs. Totals over those movements, in KB (the first column leaves out the still drawing, which has one frame):

| Scheme | No color effect | Color wave | Plasma |
| --- | ---: | ---: | ---: |
| Today: whole pictures, one byte per color | 1,709 | 1,781 | 1,967 |
| A. Glyphs and colors stored separately | 1,647 | 1,735 | 1,828 |
| B. Colors at half a byte | 1,282 | 1,336 | 1,475 |
| **C. A and B together** | **1,251** | **1,290** | **1,336** |
| D. Unique rows with a row table per frame | 1,345 | 1,439 | 1,595 |

Reading the table:

- **C saves 27 to 32 percent overall, and never less than 25 percent** for any movement.
- A alone saves 3 to 7 percent. It matters most when only colors change: a color effect on a still drawing drops from 47 KB to 24 KB (A) or 13 KB (C).
- D is uneven. It is far smaller for Replay drawing, Row blinds and Page flip, and larger than today for Scroll, Parallax and Starfield. It is not proposed.

### Proposed format (scheme C)

- **Glyph planes:** unique screen-code layouts, `columns × rows` bytes each, deduplicated on their own.
- **Color planes:** unique color layouts, `ceil(columns × rows / 2)` bytes each, deduplicated on their own. Cell `2k` is the low half of byte `k`; cell `2k + 1` is the high half.
- **Frame record:** a glyph-plane slot and a color-plane slot, in place of one picture slot.
- A 40 × 25 picture costs at most 1,500 bytes (was 2,000).

| Target | Different full-screen pictures today | With scheme C (at least) |
| --- | ---: | ---: |
| C128 extra RAM (97,792 bytes) | 48 | 65 |
| C64 + REU, one D64 (about 168 KB) | about 84 | about 112 |

Out of scope: the C128 80-column player (its attribute byte also carries reverse, underline and blink, so it does not fit in half a byte), the standard player, the Plus/4, and larger disk images.

### Cost on the machine

| Target | Today | With scheme C |
| --- | --- | --- |
| C64 + REU | About 2 ms per frame: the REU copies glyphs and colors straight to the screen. | Glyphs still copy by REU. Colors are fetched to a 500-byte buffer, then unpacked by the processor: about 27 cycles per byte, about 14,000 cycles, **about 15 ms**. |
| C128 extra RAM (40-col) | About 45 ms per frame (`bank1CopyCycles`: the processor already copies every byte). | About the same: unpacking two cells from one byte replaces copying two bytes. |

The 15 ms on the C64 is longer than the time the picture takes to draw (about 12.6 ms of each 20 ms PAL or 16.7 ms NTSC refresh), so colors must be written in step with the display or the frame tears:

1. Wait until the display has passed the top text row.
2. Unpack colors from top to bottom. The display stays ahead, so this refresh still shows the old glyphs with the old colors.
3. A raster interrupt at line 251 (below the last text row) copies the glyph plane by REU, about 1 ms, inside the vertical blank.
4. The next refresh shows new glyphs with new colors.

A frame therefore changes once per refresh at most, which every current loop already satisfies (the shortest frame is several jiffies).

### Steps

Each step leaves the tests passing.

1. **Encoder.** `c64-reu-export.js`: add `encodePlanes({columns, rows, frames})` returning `{charset, glyphBytes, colorBytes, glyphPlanes, colorPlanes, frameGlyphSlots, frameColorSlots}`. Keep `encodeReuPictures` for the 80-column player. Unit tests (`tests/c64-reu.unit.mjs`): round trip for odd and even cell counts, deduplication of each plane, the mixed-charset error.
2. **C128 extra RAM player.** `layoutC128Pictures` places planes instead of pictures; `emitBank1Copy` copies the glyph plane and unpacks the color plane. `bank1CopyCycles` is updated from the emitted code. `tests/c128-emulate.py` must show every frame's screen and color RAM equal to the editor's frames. This step comes first because it has no timing risk.
3. **C64 REU player.** `emitReuCopy`: fetch the color plane to a buffer and unpack it behind the display; raster interrupt for the glyph copy; restore the interrupt vector and `$D01A` on exit. The py65 harness (`tests/c64-emulate.py`) gains a raster counter so the test can assert that no color row is written ahead of the display and that glyphs change only in the blank.
4. **Readiness and diagnostics.** `diagnostics` reports `glyphPlanes`, `colorPlanes` and bytes in place of `pictures`; the readiness panel in `index.html` words them as "glyph layouts" and "color layouts". Mirror in `agents/petscii-preview/pgl-shared.mjs`; run `smoke/editor_parity.py`.
5. **Validation.** `npm run test:vice:expanded` on PAL and NTSC, plus one new case: a Plasma color effect on a still drawing, checked for tearing by sampling screen and color RAM at the same raster line across a frame change.
6. **Docs.** README capacity figures, `docs/c64-output.md`, this page's status, roadmap.

Done when: the disks from steps 2 and 3 play the same frames as the editor in the emulator tests, the C128 extra RAM holds 65 different full-screen pictures, and the VICE tearing check passes on PAL and NTSC.

### Risks

- **NTSC timing on the C64.** The unpack takes about 15.3 ms plus about 1 ms lost to the display's own memory fetches, against a 16.7 ms refresh. If it cannot finish before the display returns to the rows still being written, fall back to scheme A on NTSC (no unpacking, 3 to 7 percent saving) or unpack in two refreshes. Check this first, in VICE, before building the rest of step 3.
- **Raster interrupts and disk loading.** Frame files load before playback starts, so the interrupt is installed only after loading ends.
- **Exact cycle counts are estimates** until the code is assembled; `bank1CopyCycles` and the readiness timing text must be regenerated from it.

## Phases

1. **REU player core (C64).** Multi-file D64 writer; raw-picture encoder with frame deduplication; REU detect/load/DMA player; py65 harness gains REU register emulation and a KERNAL `LOAD` stub that serves D64 files. Unit and emulator tests. No UI yet.
2. **Editor and MCP.** Native program panel adds **Expanded memory: None / REU / C128 bank 1** (C64 and C128 40-col only), shows size against the chosen target, and exports a D64. Validation, snapshot and MCP fields.
3. **C128 extra RAM player.** MMU banking, `SETBNK` loading, common-RAM copier; raw vs delta storage measured. Done: banks 1 and 0, raw pictures.
4. **Hardware validation.** VICE `x64sc -reu -reusize 512` and `x128`, PAL and NTSC: done 2026-12-10 ([VICE validation](vice-validation.md#expanded-memory-c64--reu-and-c128-extra-ram)). Remaining: a physical 1764/Ultimate and C128, RESTORE during a C128 row copy.

## Later

- C128 80-column: done (phase 5 above). Follow-ups: VDC block-copy storage on 64 KB VDC machines; VDC fill mode for uniform rows.
- Plus/4 (no REU; 64 KB machine already uses most RAM).
- GeoRAM, D71/D81 disks, faster loaders.

## Test plan

- Encoder: picture bytes, deduplication table, chunk boundaries, disk directory and file chains (unit tests).
- Player: py65 run with emulated REU: snapshots after each frame match the planned frames; missing REU exits with the message; RUN/STOP during load and play; registers, MMU and stack restored.
- Browser: export from the editor, D64 directory lists `ANIMATION` and chunks, files extract byte-exactly.
- VICE: documented commands and results in [VICE validation](vice-validation.md).
