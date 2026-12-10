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
| **C128 (40-col) bank 1** | Any C128, no expansion | About 48 KB in bank 1 (`$4000`–`$FEFF`) plus spare bank-0 RAM | CPU copies from bank 1 through MMU banking, running from common RAM |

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
   - C128 bank 1: an unrolled copy loop in common RAM switches `$FF00` to bank 1 with I/O visible, reads the frame, and writes screen RAM (in common RAM) and color RAM (`$D800`).
4. **Repeat and exit.** Same repetitions (0 = loop) and RUN/STOP behavior as the standard players: restore display registers and MMU state, clear the screen, return to BASIC.

## Capacity and timing estimates

| Target | Frames at 40 × 25 (2,000 bytes each) | Copy time per frame |
|---|---|---|
| REU 128 KB (1700) | 65 | about 2 ms (DMA) |
| REU 512 KB (1750) | 262 | about 2 ms |
| C128 bank 1 (~48 KB) | 24 | about 25 ms with an unrolled `LDA abs,X / STA abs,X` loop; fits one 60 Hz frame only for smaller canvases or at 2 MHz with the VIC blanked, so phase 3 measures and may store deltas instead |
| Disk (D64) | about 84 | Loading time dominates; a 1541 loads about 400 bytes/s with the KERNAL |

Phase 3 compares raw pictures against the existing delta stream stored in bank 1, because 48 KB of raw pictures holds only 24 full-screen frames.

## Phase 1 status (2026-12-10)

Implemented in `c64-reu-export.js` (`encodeReuPictures`, `createC64ReuProgram`, `createC64ReuDisk`) and `createD64Files()` in `c64-export.js` (`createD64Disk()` now calls it; single-file disks are byte-identical). Single-bank artwork only. The player is about 1.25 KB plus 5 bytes per frame; the load buffer starts on the page after it and runs to `$9FFF`. `tests/c64-emulate.py` gains REU DMA emulation and KERNAL `SETLFS`/`SETNAM`/`LOAD` stubs (`reu`, `files`, `expectClears` inputs). Tests: `tests/c64-reu-export.unit.mjs`. Not yet in the editor UI; no VICE or hardware run.

## Phase 2 status (2026-12-10)

- Editor: **Download artwork → Native program (PRG) → Expanded memory**: None (default) / REU / C128 bank 1 (always disabled until phase 3). The control is disabled outside C64 and C128 40-col. REU is enabled only on Machine C64, because the phase-1 player runs in C64 mode; on C128 40-col it is disabled with a note. REU forces and locks **Disk image (.d64)**.
- Where the setting lives: export-panel state, like file format and repetitions. It is not saved in projects or device preferences, so project files and validation are unchanged. The export cache key includes it.
- The readiness panel shows frames, unique pictures, REU bytes, the smallest REU that holds them, disk blocks, player bytes and data files; mixed character sets and over-full disks show as **Needs adjustment**.
- Download name: `<project>-c64-reu-<effects>-<W>x<H>.d64`.
- MCP: `export_native(expanded_memory="reu")` (`pgl_cli.mjs export-native --expanded-memory=reu`, `nativeProgram({expandedMemory})` in `pgl-shared.mjs`) writes the same disk; `smoke/editor_parity.py` compares it byte for byte with the editor's download.
- Tests: `tests/c64-reu.spec.cjs` downloads an REU disk from the editor, reads every directory entry and sector chain, runs the player under py65 with a 128 KB REU, and compares each change on screen with the editor's planned frames.

## Phases

1. **REU player core (C64).** Multi-file D64 writer; raw-picture encoder with frame deduplication; REU detect/load/DMA player; py65 harness gains REU register emulation and a KERNAL `LOAD` stub that serves D64 files. Unit and emulator tests. No UI yet.
2. **Editor and MCP.** Native program panel adds **Expanded memory: None / REU / C128 bank 1** (C64 and C128 40-col only), shows size against the chosen target, and exports a D64. Validation, snapshot and MCP fields.
3. **C128 bank 1 player.** MMU banking, `SETBNK` loading, common-RAM copier; raw vs delta storage measured.
4. **Hardware validation.** VICE `x64sc -reu -reusize 512` and `x128 -reu`, PAL and NTSC; then a physical 1764/Ultimate and C128.

## Later

- C128 80-column (VDC has 16/64 KB of its own RAM; VDC block copy can play frames without the CPU).
- Plus/4 (no REU; 64 KB machine already uses most RAM).
- GeoRAM, D71/D81 disks, faster loaders.

## Test plan

- Encoder: picture bytes, deduplication table, chunk boundaries, disk directory and file chains (unit tests).
- Player: py65 run with emulated REU: snapshots after each frame match the planned frames; missing REU exits with the message; RUN/STOP during load and play; registers, MMU and stack restored.
- Browser: export from the editor, D64 directory lists `ANIMATION` and chunks, files extract byte-exactly.
- VICE: documented commands and results in [VICE validation](vice-validation.md).
