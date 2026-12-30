# Expanded memory: REU, C128 bank 1 and Plus/4 — design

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
| **C128 (40-col) extra RAM** (menu value `c128-bank1`) | Any C128, no expansion | 97,790 bytes: `$4000`–`$FEFE` of bank 1, then of bank 0 under the ROMs | CPU copies through MMU banking, running from common RAM (phase 3, implemented) |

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
| C128 extra RAM (97,790 bytes) | 48 | about 50 ms at 1 MHz (measured estimate: 44 cycles per cell plus 200 per row); frames shorter than 3 jiffies play late on a full screen |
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

Decision: keep raw pictures (fixed copy time, simple player) and store them in **bank 1 and bank 0 above `$4000`** (the bank-0 RAM under the BASIC and KERNAL ROMs). That doubles capacity to 97,790 bytes (48 full-screen pictures), so dense movements that no standard player holds now play on a stock C128. Sparse animations should keep **None**; the standard player is smaller for them. Storing delta streams in banks 0/1 would hold more, but needs the standard decoder to run banked with IRQs masked for a whole frame; left for later.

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

**Tests.** `tests/c128-emulate.py` runs the PRG in py65 with MMU banking (`$FF00`, `$D506` common RAM, I/O and ROM areas, `SETBNK` loads). It checks that any non-caller MMU setup runs only with IRQs masked and only from common RAM, that RAM outside `$4000`–`$FEFF` is untouched, that a file ending at `$FF00` fails to load as it does in the KERNAL, and that registers, `$FF00`, `$D506` and the stack are restored. `tests/c128-bank1-export.unit.mjs` (7 tests): full-screen playback across both banks with steady timing, deduplication and held last frame, RUN/STOP, missing file, capacity errors, short-frame warning, disk layout. The editor spec `tests/c64-reu.spec.cjs` downloads an extra RAM disk, runs it and compares every frame with the editor's planned frames. Editor/MCP parity compares the disk byte for byte. No VICE `x128` or hardware run yet (phase 4).

## Phase 4 status (2026-12-10)

`npm run test:vice:expanded` (`tests/vice-expanded.integration.mjs`) passes 5 of 5 in VICE 3.7.1: C64 + 512 KB REU (PAL, NTSC), C64 without an REU, and C128 extra RAM (PAL, NTSC). Disks load through the emulated 1541-II with the real KERNAL and drive ROMs. Each copied picture matches the plan with no timing drift; files land in bank 1 and in bank-0 RAM under the ROMs; RUN/STOP restores the machine and returns to `READY.`. Details: [VICE validation](vice-validation.md#expanded-memory-c64--reu-and-c128-extra-ram). The players now also return host-only `debugSymbols`; program bytes are unchanged.

Still open: physical C64 + REU and C128, real RUN/STOP and RESTORE keys.

## Phase 5 status (2026-12-11): C128 80-column

**Expanded memory → C128 extra RAM** now also works on **Machine → C128 80-col**. Pictures are stored raw in banks 1 and 0 above `$4000` (the same 97,790 bytes as the 40-column player) and copied to the VDC (the C128's 80-column video chip) with the CPU at 2 MHz.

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

### Shared row changes (in the app since 0.61.0)

A second 80-column format stores only the rows that change, each different change once, as numbers of short phrases of cells. It brings its own characters, so both character sets can be mixed. The encoder is `encodeVdcShared()` in `c128-vdc-shared.js`, which describes the row records; the placement and the player are in `c64-reu-export.js`. `createC128VdcExtraProgram()` and `createC128VdcExtraDisk()` choose between it and whole pictures when they get `glyphBits`; the app and the MCP server always pass it.

| Step | Code | Detail |
| --- | --- | --- |
| Place records | `layoutVdcShared()` | Frame records first, in bank 1 from `$4000`: the start picture, frame 1 to the last, then frame 0. The player goes back to frame 1 after frame 0. A frame record is ticks (2 bytes), changed-row mask (4), bank mask (4, 1 = bank 0) and one address for each changed row. Row records follow in bank 1, then bank 0; none crosses banks. The first byte of a stored row record is its length, in place of the encoder's segment count. |
| Keep one byte free | `REGION_BYTES` | The KERNAL's `LOAD` fails when a file's end address reaches `$FF00`, so each bank holds 48,895 bytes: 97,790 in all. |
| Start | `emitVdcSharedSetup()` | Paints the screen in the background color, writes the characters to VDC `$2000`, points register 28 there, then clears to blank cells in the start color. |
| Draw a frame | `emitVdcShared()` | For each changed row: copy its record to common RAM, write all its cells, then the colors of the segments that change them. IRQs are masked for one of these at a time. |
| Exit | `emitVdcSharedExit()` | Hides the picture, restores register 28, and calls the KERNAL's `DLCHR` (`$FF62`), which copies the ROM characters back to VDC RAM. IRQs stay masked for that call: it sets the VDC address only once. |

Draw times in VICE 3.7.1 `x128`, FAST, measured with the CIA 2 timers over two loops of the 80 × 25 fern (8 seconds):

| Frames a second | Extra RAM | Average draw, PAL | Average draw, NTSC | Time for a frame | Keeps time |
| --- | --- | --- | --- | --- | --- |
| 40 | 62,538 bytes | 34.6 ms | 36.2 ms | 25 ms | No |
| 30 | 57,619 | 42.6 ms | 44.9 ms | 33.3 ms | No |
| 20 | 49,924 | 51.4 ms | 54.6 ms | 50 ms | No, by up to 9% |
| 15 | 37,291 | 58.4 ms | 62.0 ms | 66.7 ms | Yes |

At 15 frames a second the first picture takes about 150 ms on NTSC. The frames after it start up to 8 jiffies (0.13 s) late and catch up; in the second loop none starts more than 5 jiffies late. The delay does not build up.

`vdcSharedMs({bytesWritten, phrases, segments, rows})` fits the NTSC figures (0.0269 ms a byte, 0.0201 ms a phrase, 0.0639 ms a segment, 0.252 ms a row) plus 5%. A phrase or segment that writes cells and colors counts twice. Diagnostics `copyMs` (slowest picture) and `averageCopyMs` (the loop) come from it. By this estimate a full-screen Kaleidoscope needs 86 to 98 ms a frame. It keeps time when its frames last 100 ms, as in an 8-second loop (measured in VICE: 78.1 ms PAL, 83.6 ms NTSC), and not in a 4-second loop at any rate.

**Which player, and at which rate**

| Step | Code | Detail |
| --- | --- | --- |
| Delay | `mostLateMs()` | Walks the start picture and two loops: a frame starts at its time or when the one before is drawn. Diagnostics `lateMs`. It uses the fitted times without the 5% margin, which would add up from frame to frame. |
| Keeps time | `copyTooSlow` | True when the average draw, with the margin, is longer than the average frame, or `lateMs` is over 150 (owner decision, 29 December 2026). |
| Player | `bestVdcProgram()` | Of the players that fit, one that keeps time; if both do, fewer disk blocks; if neither, the lower `averageCopyMs`. More than 256 different cells (`VdcSharedIneligible`) means shared row changes do not fit. |
| Rate | `firstFrameRateThatFits(source, attempt, C128_80_FRAME_RATES)` | The editor's, 30, 20, then 15. A late result counts as not fitting (`{ok: false, late: true}`). If every rate is late, the lowest is used, with a warning. |

**Without extra RAM (0.61.8).** `createC128VdcSharedPrg()` builds the same player as one program: `layoutVdcShared()` places every record in bank 0 (48,895 bytes from `$4000`), nothing is loaded, and the space between the player and `$4000` is zeros. `c128-vdc-standard.js` chooses it for a standard download only when the plain player does not fit or is too slow, and only if it keeps time by the rules above. In VICE the fern at 15 frames a second draws as fast as from extra RAM: 59.0 ms PAL and 62.1 ms NTSC on average, at most 5 and 8 jiffies late.

The delay estimate against VICE, in the most any frame started late:

| Animation | Estimate | PAL | NTSC |
| --- | --- | --- | --- |
| Fern, 15 frames a second | 129 ms | 4 jiffies (67 ms) | 8 jiffies (133 ms) |
| Kaleidoscope, 8 seconds | 125 ms | 3 jiffies (50 ms) | 9 jiffies (150 ms) |

| Check | Where |
| --- | --- |
| Records read back through address and bank bit; every frame through two loops; one frame; blank frames; narrow canvas; both banks; 40-column start; RUN/STOP; repetitions; restored registers and characters | `tests/c128-vdc-shared-export.unit.mjs` |
| Player choice, delay, rates and limits | `tests/c128-vdc-choice.unit.mjs`; in the app, `tests/c64-reu.spec.cjs` |
| The fern and a Kaleidoscope from a real drive load, PAL and NTSC: every cell's shape and ink over two loops, draw time, delay, VDC registers 10, 26 and 28 and the ROM characters after RUN/STOP | `tests/vice-expanded.integration.mjs` |

Still open: a physical C128; using the VDC's fill for runs of one color; reading row records without the copy to common RAM.

## Phase 6 (in progress): smaller frames at full frame rate

**Status (2026-12-16):** steps 1 to 3 are built: the encoder, the C64 + REU player, and measured cycle costs. The new player sits behind an internal option (`layouts: true` in `createC64ReuProgram`); the editor does not offer it yet, so downloads are unchanged.

| Check | Result |
| --- | --- |
| Unit tests with the py65 harness (`tests/c64-reu-export.unit.mjs`) | 19 of 19 passed |
| VICE 3.7.1, PAL and NTSC, 512 KB REU, three workloads each (`npm run test:vice:expanded`) | 14 of 14 passed, the six new cases included |

In VICE every picture was complete within one jiffy of its schedule, with no drift, at 6, 2 and 1 jiffies a frame. Not checked: real hardware.

**Goal.** Play the whole animation, as smoothly as the hardware allows, on every supported machine. Store frames in fewer bytes so that longer animations fit, without slowing playback to do it.

**The rule the exporter follows** (owner decision, 2026-12-16):

1. The whole animation must play. Nothing is cut short.
2. Among the ways that fit, pick the smoothest. Packing must never make a frame late.
3. Only when the full frame rate cannot fit in memory, lower the frame rate: first to 30 frames a second, then to 20. The Download panel says when this happened and why.
4. If 20 frames a second still does not fit, say so and give the size needed.

A **jiffy** is 1/60 of a second, the unit the players count in. The editor never makes a frame shorter than 20 ms, which is one jiffy on the machine.

### What was measured

`node scripts/measure-frame-packing.mjs` derives the real frames for 24 of the 27 movements (Diagonal wave, Screen melt and Bonfire are not in the script yet) on a dense 40 × 25 picture (every cell inked, 12 glyphs, 15 inks, 4 s loop). Totals over those movements, in KB:

| Scheme | No color effect | Plasma | Plays on time? |
| --- | ---: | ---: | --- |
| Today: whole pictures, one byte per color | 1,709 | 1,967 | Yes |
| Glyphs and colors stored separately | 1,647 | 1,828 | Yes |
| Separate, colors at half a byte | 1,251 | 1,336 | Only frames of two jiffies or longer |
| Changes only, limited to one jiffy of preparation | 1,514 | 1,718 | Yes, any frame |
| **Changes only, prepared ahead** (built for C64 + REU) | **946** | **1,091** | **Yes, any frame** |
| Changes only, with no time limit | 781 | 882 | No: busy frames play late |

Reading the table:

- **The proposal stores about 55 percent of today's bytes and keeps every frame on time.** These two rows come from the exporter's own encoder (`encodeLayouts`), so they include one whole first frame per animation.
- Savings are uneven. Replay drawing, Life, Page flip, Wipe and the three solids shrink to a tenth or less. Scroll and Column wave save about a fifth. Starfield saves almost nothing, because nearly every cell changes on every frame.
- In these 4-second loops the shortest frame was two jiffies (Starfield); most were five or more. Shorter loops do reach one-jiffy frames.
- Unique rows with a row table (measured earlier) is uneven and is not proposed.

The cycle costs behind "plays on time" were measured from the assembled C64 + REU player in the py65 harness (`LAYOUT_CYCLES` in `c64-reu-export.js`): 120 cycles per change record, 126 per run, 20 per changed byte, and for 40 × 25 about 1,050 per whole layout and 9,200 to stash and show a frame. The KERNAL's interrupt is allowed 1,200 cycles a jiffy; that figure is an allowance, not a measurement.

### Proposed format

Glyphs and colors are stored as two separate **layouts** per frame. Each layout of each frame is stored in one of two ways:

| Kind | Bytes | Time to apply |
| --- | --- | --- |
| **Whole layout** | `columns × rows`, stored once however many frames use it | One REU copy, about 1 ms |
| **Changes** from the frame before | Runs of `[skip][count][count bytes]` | Grows with the number of changed cells |

The exporter chooses per frame, per layout:

1. Use changes when they are smaller than a whole layout and can be applied in the time available.
2. Otherwise use a whole layout. This is exactly as fast as today, so a frame is never later than it is now.

"Time available" is the time the frame before is on screen (prepared ahead, below), or one screen refresh when that frame lasts a single jiffy.

### Preparing the next frame ahead (C64 + REU)

Unpacking every frame in advance would use the memory the packing saved. Unpacking only the **next** frame costs one picture's worth of space:

1. Keep a working copy of the picture (2,000 bytes for 40 × 25) in main memory.
2. While the current frame is on screen, apply the next frame's changes to the working copy. Nothing on screen changes, so this can take several refreshes.
3. Stash the working copy into a fixed scratch area in the REU (about 2 ms).
4. When the frame is due, the REU copies the scratch area to the screen and color memory (about 2 ms), as today.

Cost: one picture of REU and one picture of main memory, once.

### Each machine

| Machine | Today | Proposed |
| --- | --- | --- |
| C64 + REU | 2 ms per frame; limited by one disk (about 84 different full-screen pictures) | Same speed, about half the bytes. Build first. |
| C128 extra RAM (40-col) | About 45 ms per frame, so at most about 20 frames a second; 48 pictures | Built (0.47.0). Changes are faster than a whole copy when few cells change, so frames appear sooner and more of them fit. A whole layout costs no more than a whole picture did. |
| C128 80-column | Already stores runs and changes in VDC memory | No change in this phase |
| C64 standard player, Plus/4 | Already store changes in main memory | No change in this phase; the frame-rate rule (step 5) applies to them too |

### Steps

Each step leaves the tests passing.

1. **Encoder (done).** `c64-reu-export.js`: `encodeLayouts({columns, rows, frames, cycleBudget})` returns the whole layouts, the change records and, per frame, which kind each layout uses. `cycleBudget(frameIndex)` defaults to `layoutCycleBudget`, from the frame durations. The first frame is always stored whole, so playback can start from nothing and a loop can restart from any state. `decodeLayouts` is the reference decoder for the players and tests. `encodeReuPictures` stays for the current players. Unit tests (`tests/c64-reu-export.unit.mjs`): every kind of difference round-trips; decoding reproduces every frame; a frame over budget falls back to a whole layout, costliest first; malformed records and mixed character sets are rejected.
2. **C64 REU player (done; in the editor since 0.46.0).** `createC64ReuProgram` builds both players and keeps the one that needs fewer disk blocks (`layouts: true` or `false` forces one). The player keeps a working copy in the load buffer. For each frame it fetches whole layouts or applies change records (`emitLayoutPrepare`), stashes the result after the data in the REU, waits out the frame before, then shows it with the existing row copy. Frame records hold the wait for the frame before, so the last frame of a loop gets its full time. RUN/STOP is read during the wait, so it can take up to one frame to respond.
3. **Calibrate (done).** Costs measured in the py65 harness replaced the estimates; the table above was re-run.
4. **C128 extra RAM player (done 0.47.0, 40-column).** `buildC128Bank1Layouts` stores each layout as a screen-width strip (rows × 40), so changes apply straight to the screen and no working copy is needed. `fetch` copies banked bytes to common RAM a page at a time with interrupts masked; whole glyphs go straight to screen memory, and whole colors and every change record pass through a buffer just below `$4000`, because color memory is hidden while a RAM bank is mapped. A frame may cost at most what a whole picture costs today. `createC128Bank1Program` keeps whole pictures unless smaller frames are needed or better: when whole pictures do not fit, when only smaller frames keep time, or when they are smaller on disk and no frame draws more slowly. Measured on a 48-frame full-screen color effect: 96,000 bytes and 386 disk blocks as whole pictures, 9,535 bytes and 46 blocks as smaller frames. A narrow canvas that changes everywhere stays on whole pictures, because padded strips would draw more slowly. The 80-column player is unchanged.
5. **Frame-rate rule (done: 0.48.0 for the extra-memory players, 0.50.0 for the standard players).** `firstFrameRateThatFits(source, attempt)` in `animation-frames.js` builds the download at the editor's timing first. Only if that cannot be built does it re-plan the frames with a shortest frame of 1/30 s, and only if that fails too, 1/20 s (`NATIVE_FRAME_RATES`, passed as the transient `minFrameMs`, never saved). A lower rate that would not remove a frame is skipped. The rate is lowered only when the animation does not fit; frames that merely draw late on the C128 in 40 columns keep their warning and the full rate. In 80 columns with extra RAM, late frames lower the rate too (0.61.0). The Download panel states the rate when it was lowered. The standard programs apply it when the program is too large or the frames change too much to draw in time; the suggested longer loop is offered only if no lower rate fits.
6. **Readiness and diagnostics (done).** Report whole layouts, change bytes and the frame rate used. Mirror in `agents/petscii-preview/pgl-shared.mjs`; run `smoke/editor_parity.py`.
7. **Player information and limits in the Download dialog (done 0.50.0: a table with bars, `editor/readiness-panel.js`; the panel is not a live region, so a screen reader reads it when focused, not on every update).** For each native format, the panel states, in plain words and before the download starts:
   - which player the file contains and what hardware it needs (for example a 512 KB REU, or a C128 in 40-column mode);
   - the frame rate it will play at, and when that is lower than the editor's, the reason ("30 frames a second, so the animation fits in the REU");
   - how much memory and disk the animation uses out of what is available;
   - anything that will not play as shown: frames that may run late, a loop too long to fit even at 20 frames a second (with the size needed), a color or cell-shape setting the machine ignores.
   Each limit is one sentence that says what happens and what to change. Text is not conveyed by color alone and is announced through the panel's existing live region. Playwright tests assert the wording for one case of each kind: full rate, reduced rate, and does not fit.
8. **Validation (done 2026-12-17: `test:vice:expanded` 22/22, `test:vice` 20/20).** `npm run test:vice:expanded` on PAL and NTSC, plus a Plasma color effect on a still drawing and a one-jiffy-frame loop.
9. **Docs (done 0.50.0).** Update every place that describes the players, so none still describes whole pictures: README (capacity figures and a "what each machine can play" table), `docs/c64-output.md` (player, frame format, limits), the maintainer reference (stream format, cycle costs, the frame-rate rule), this page's status, and the roadmap. State known limits plainly, including what has only been checked in an emulator.

Done when: the emulator tests show every frame equal to the editor's and no frame later than with today's player; the dense test set needs no more than 60 percent of today's bytes; the VICE checks pass on PAL and NTSC.

Out of scope here, listed under Later: a general decompressor (about a quarter of today's bytes, but too slow for fast frames), Scroll stored as one wide picture, color effects computed from a table, and disk images larger than one D64.

### Risks

- **Cycle costs are estimates** until step 3. If changes cost more than assumed, more frames fall back to whole layouts and the saving shrinks; playback stays on time either way.
- **One synthetic picture.** Real drawings with empty areas should do better; none has been measured.
- **The one-disk limit** (about 168 KB) still caps the C64 + REU before the REU itself does.
- **An earlier decision** kept whole pictures on the C128 for a fixed copy time. Step 4 changes that, which is why it follows the C64 work.

## Phase 7 (built 0.49.0): Plus/4 memory expansions

**Goal.** Give the Plus/4 an extra-memory option, as the C64 and C128 have, following the same rule as phase 6: the whole animation, as smooth as the machine allows.

**Status.** The Hannes 256 KB player is built, in the editor, and checked in VICE on PAL and NTSC. No physical board has been tried.

**What exists.** The Plus/4 has no REU. Its expansions are internal boards that add **banks**: extra blocks of memory swapped into the same addresses. VICE 3.7.1 emulates four (resource `MemoryHack`):

| `MemoryHack` | Board | Result of the spike |
| ---: | --- | --- |
| 1 | Csory 256 KB | Does not answer `$FD16`. Not supported. |
| 2 | Hannes 256 KB | Three extra 64 KB banks. Supported and tested. |
| 3 | Hannes 1 MB | Same register with more bank bits. Answers the player's values the same way; not run through the full suite. |
| 4 | Hannes 4 MB | As 1 MB. |

### What the spike found (2026-12-16, `xplus4` 3.7.1)

- **Register `$FD16`.** Bits 0 and 1 choose the bank; bank 3 is the built-in memory and `$FF` is the reset value. Bit 7 set keeps everything below `$4000` in the built-in memory; clear, only what is below `$1000`. This matches VICE's source (`src/plus4/plus4memhannes256k.c`).
- **Each bank keeps its own memory** at `$5000` and at `$9000` (read with the ROM mapped out). The screen (`$0C00`) and attributes (`$0800`) stay visible whichever bank is chosen.
- **The KERNAL loads a file into the selected bank.** `POKE 64790,128:LOAD"F00",8,1` put the file in bank 0 and left the built-in memory untouched, through both the virtual drive and the emulated 1541-II.
- **Interrupts.** The interrupt handler is in the ROM. Memory under the ROM is read with the ROM mapped out (`$FF3F`), so interrupts must be masked for that time.
- **VICE crash.** `xplus4 -memoryexphack <n>` on the command line crashes this build. Setting `MemoryHack` through the monitor at run time works.
- **The disk is the limit.** Banks 0 to 2 and the built-in memory hold 193,536 bytes above `$4000`; one disk holds 664 blocks, about 165 KB. So the larger boards add nothing with a single disk.

### Design as built

- The player and the screen stay below `$4000`. Frame data fills `$4000`–`$FCFF` of banks 0, 1 and 2, then the built-in memory. One disk file per bank.
- Frames use the **standard Plus/4 change runs** (the same encoder), one block per frame with a pointer to the next block. This replaced the phase 6 layout stream for this machine: the standard Plus/4 program already stores only changes, so nothing is gained by a second format.
- The player draws **straight from the bank**: for each run it masks interrupts, selects the bank, maps the ROM out, draws, and puts everything back. A first version copied each frame into a buffer first; that doubled the work for a whole-picture frame and was dropped.
- The frame-rate rule applies when the frames do not fit and also when they change too much to draw in time.

Details and test list: [maintainer reference](maintainer-reference.md#plus4-memory-expansion-player-0490).

### Steps

1. **Spike in VICE.** Done; findings above.
2. **Decide the boards.** Done: Hannes 256 KB; the 1 MB and 4 MB boards are the same design; Csory is not worth a second code path while one disk is the limit.
3. **Player.** Done: `plus4-extra-export.js`, `tests/plus4-emulate.py`.
4. **Editor.** Done: **Expanded memory → Plus/4 256 KB expansion (Hannes)**, readiness text, MCP mirror.
5. **Validation.** Done in VICE on PAL and NTSC ([VICE validation](vice-validation.md#expanded-memory-plus4--hannes-256-kb)).
6. **Docs.** Done.

### Risks and open items

- **Rare hardware.** These boards were hobbyist modifications. Emulator support may be the only practical way most people run the result.
- **Timing model.** The cost estimate is the standard Plus/4 player's flat cycles-per-jiffy figure. The TED runs the processor at two speeds; VICE playback kept time in every tested case, but the margin on real hardware is not measured.
- **More than one disk** would be needed to use the 1 MB and 4 MB boards.

## Phases

1. **REU player core (C64).** Multi-file D64 writer; raw-picture encoder with frame deduplication; REU detect/load/DMA player; py65 harness gains REU register emulation and a KERNAL `LOAD` stub that serves D64 files. Unit and emulator tests. No UI yet.
2. **Editor and MCP.** Native program panel adds **Expanded memory: None / REU / C128 bank 1** (C64 and C128 40-col only), shows size against the chosen target, and exports a D64. Validation, snapshot and MCP fields.
3. **C128 extra RAM player.** MMU banking, `SETBNK` loading, common-RAM copier; raw vs delta storage measured. Done: banks 1 and 0, raw pictures.
4. **Hardware validation.** VICE `x64sc -reu -reusize 512` and `x128`, PAL and NTSC: done 2026-12-10 ([VICE validation](vice-validation.md#expanded-memory-c64--reu-and-c128-extra-ram)). Remaining: a physical 1764/Ultimate and C128, RESTORE during a C128 row copy.

## Later

- C128 80-column: done (phase 5 above). Follow-ups: VDC block-copy storage on 64 KB VDC machines; VDC fill mode for uniform rows.
- Plus/4 memory expansions: proposed as phase 7 above.
- GeoRAM, D71/D81 disks, faster loaders.
- After phase 6: a general decompressor for slow loops, Scroll stored as one wide picture plus an offset, color effects computed from a per-frame table.

## Test plan

- Encoder: picture bytes, deduplication table, chunk boundaries, disk directory and file chains (unit tests).
- Player: py65 run with emulated REU: snapshots after each frame match the planned frames; missing REU exits with the message; RUN/STOP during load and play; registers, MMU and stack restored.
- Browser: export from the editor, D64 directory lists `ANIMATION` and chunks, files extract byte-exactly.
- VICE: documented commands and results in [VICE validation](vice-validation.md).
