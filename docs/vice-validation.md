# Check the C64 player in VICE

Run this optional integration suite when changing the C64 player or disk writer. It starts a complete emulated C64 with its ROM, VIC-II video chip, CIA timers, and a 1541-II drive.

The ordinary browser tests still use py65 for faster CPU checks. This suite adds machine-level coverage; it is not part of the default browser CI job.

## In CI

The **emulated machines** job in `.github/workflows/ci.yml` runs all four suites (`test:vice`, `test:vice:hosts`, `test:vice:standard`, `test:vice:expanded`) when an exporter, a player or an emulator test changes, every week, and for release tags. The Validation gate requires it. It installs Ubuntu's `vice` package and fetches the ROM images from the VICE source mirror, at a fixed commit, into a folder outside the checkout.

A new native player needs an emulator test that asserts its `diagnostics.renderer`; `tests/vice-coverage.unit.mjs` fails without one.

## Prepare the emulator

You need Node.js 22 or later and **VICE x64sc**. These checks passed with **VICE 3.7.1**, in console mode, without a desktop display.

Keep the emulator and ROM files outside this repository. Set up a VICE data directory containing these files:

| Relative path | Purpose |
| --- | --- |
| `C64/basic-901226-01.bin` | BASIC interpreter |
| `C64/kernal-901227-03.bin` | C64 operating-system routines |
| `C64/chargen-901225-01.bin` | Both character sets |
| `DRIVES/dos1541ii-251968-03.bin` | 1541-II disk-drive firmware |

### Get VICE running on Ubuntu

These steps were run on Ubuntu 24.04 on 2026-12-16. Nothing they download goes into this repository.

1. Install the emulators. The package needs the `multiverse` component, and it leaves out the ROM files.

   ```sh
   sudo apt-get update
   sudo apt-get install -y --no-install-recommends vice xvfb
   ```

2. Download the matching VICE source archive **to a folder outside the repository**, and unpack only its `data` folder. It holds the ROM files in the layout the tests expect.

   ```sh
   mkdir -p ~/vice-data && cd ~/vice-data
   curl -L -o vice-3.7.1.tar.gz https://downloads.sourceforge.net/project/vice-emu/releases/vice-3.7.1.tar.gz
   tar xzf vice-3.7.1.tar.gz vice-3.7.1/data
   ```

3. From the repository, point the tests at both. `xvfb-run` supplies the display the emulator asks for on a machine without one.

   ```sh
   export VICE_EXECUTABLE=/usr/bin/x64sc
   export VICE_DATA_DIR=$HOME/vice-data/vice-3.7.1/data
   xvfb-run -a npm run test:vice:hosts
   ```

   Expect `# pass 3` and `# fail 0`. Then run `npm run test:vice` and `npm run test:vice:expanded` the same way.

**Result with this setup (2026-12-16, main at 0.45.0):** `test:vice:hosts` 3 of 3 passed; `test:vice:expanded` 8 of 8 passed; `test:vice` 16 of 20 passed. The four failures are the procedural-v2 cases (column-wave and fld-blinds, PAL and NTSC): the player left BASIC's text around a small canvas and skipped the last frame of each loop. Both are fixed in 0.45.1 (branch `claude/procedural-clear-screen`), after which `test:vice` passes 20 of 20. One standard-player timing case (NTSC, full-screen fragmented runs) failed once in five runs and passed on every rerun; treat it as intermittent until explained.

**Result on 2026-12-25 (main after #333):** `test:vice:hosts` 3 of 3 passed; `test:vice` 30 of 30 passed; `test:vice:expanded` 22 of 22 passed. `test:vice` now includes a program with two movements and two color effects in their own areas, on PAL and NTSC.

**Claude Code cloud sessions.** The `petscii-graphics-lab` cloud environment's setup script installs `vice` and `xvfb` and unpacks the data folder to `/opt/vice-data`, outside the repository. It also sets `VICE_EXECUTABLE` and `VICE_DATA_DIR`. In such a session, run `xvfb-run -a npm run test:vice` with no other setup. (Saved 2026-12-25; not yet proven in a fresh session.)

**Rule: never commit ROM files** (owner decision, restated 2026-12-16). The ROM images are Commodore's code. They are not open source, although VICE distributes them. They stay outside the repository for any reason: not as fixtures, not in a branch, not in a pull request. `.gitignore` blocks the usual folder names as a backstop.

The open-source [MEGA65 Open ROMs](https://github.com/MEGA65/open-roms) start a C64, but cannot replace these files here: they redraw the character set (these tests check the original's fingerprint), and they do not cover the 1541 drive, the C128 or the Plus/4.

Use an installed VICE data directory, including its keyboard maps and supporting files. The suite passes explicit ROM paths to the emulator and checks the character ROM fingerprint. It does not download or redistribute ROMs.

## Run the checks

From the repository directory, replace the two example paths and run:

```sh
VICE_EXECUTABLE=/path/to/x64sc \
VICE_DATA_DIR=/path/to/vice/data \
npm run test:vice
```

The paths must be absolute. Missing configuration fails with an explanation, rather than producing skipped tests. Tests run one at a time, bind the debugger only to localhost, and remove their temporary disk/program files afterward.

## Procedural-v2 (column-wave / fld-blinds)

When changing `c64-procedural-codegen.js`, also run the optional suite with VICE. Four additional cases exercise **movement-only** procedural players through the same load/clock/STOP path as the replay player (8×5 column-wave and 8×6 fld-blinds sparse fixtures, PAL + NTSC). They compare all **screen and color RAM** cells after every frame against `proceduralFramePicture` and finish on `READY.`.

Py65 regression stays in CI (`tests/c64-procedural-playback.spec.cjs`); VICE is host-only like the scenarios below.

## What passed

**16 integration scenarios passed, with no skips**, covering PAL (`c64`) and NTSC models (plus four procedural-v2 cases when those fixtures are present). The original eight exercise both character sets; eight more measure full-screen updates:

- Load PRGs through VICE autostart and D64s through hardware-level 1541-II emulation. Virtual-device shortcuts are disabled for disk loading. Compare loaded memory with the original program bytes.
- Display all 256 screen codes in each character set, including code 0 and inverse slots. Compare every artwork pixel from VIC-II output against the reference character ROM and contrasting foreground inks.
- Check all 1,000 screen and color cells, including blank space outside the artwork and the 40-byte row stride.
- Run a sampled movement/color combination for two finite loops or at least three continuous loops. Check every frame and its cumulative duration against the real KERNAL clock, including low-byte wrap.
- Hold the final frame after finite playback. Execute the real KERNAL STOP and clear-screen routines, restore display/scratch state, balance the SYS stack, and reach BASIC's `READY.` prompt.

Breakpoints observe completed frame copies; they do not replace the clock, interrupts, player instructions, or ROM routines. Test-only debug addresses are returned as host metadata and add no bytes to the generated program.

The stop check injects the KERNAL's RUN/STOP scan result at `$91`. It does **not** simulate a physical key or independently verify keyboard-matrix scanning. PRG autostart uses VICE's memory-injection mode; D64 tests use the emulated drive. Pixel checks use stable stills, not a claim that animated updates are free of tearing.

VICE 3.7's display response can omit four trailing border bytes and report the inner screen one raster line late. The test handles those two debugger-format details while requiring an exact match for every artwork pixel.

## Full-screen performance

The suite measures four 40×25 workloads on each machine model. Each plays two loops, checks all 1,000 glyphs and colors after every copy, measures decoder time with the real KERNAL clock, and checks cumulative frame deadlines and return to BASIC.

| Workload | Frame duration | Maximum copy time, PAL / NTSC | PRG size |
| --- | --- | --- | --- |
| Whole screen changes to one repeated glyph and color | 100 ms | 1 / 1 tick | 500 bytes |
| Every glyph and color changes to differing adjacent values | 8 ticks (about 133 ms) | 6 / 6 ticks | 6,500 bytes |
| One vertical stripe moves across a mostly unchanged screen | 50 ms | ≤1 / ≤1 tick | 2,112 bytes |
| Detailed full-screen changes with unequal holds | 500, 400, 450 ms | 6 / 6 ticks | 8,536 bytes |

One tick is 1/60 second. Measurements have one-tick granularity; a zero-tick result would not mean a free copy. The tests pause emulation at decoder entry and completion, so host debugger latency is excluded. They also verify that decoder entry and the final hold stay within one tick of cumulative deadlines. Initial decoding happens before the loop clock starts and is excluded from the update maximum.

Before literal runs were added, the two-picture fragmented workload took up to **18 PAL ticks / 17 NTSC ticks** per update and produced a **24,381-byte PRG**, at a 22-tick frame duration. The new player groups different adjacent bytes into literal runs; that sample now needs **6 ticks** and **6,500 bytes**, and passes at an 8-tick frame duration. The unequal-hold sample fell from 32,385 to 8,536 bytes. These are measured samples, not size or speed guarantees for every drawing.

### Raster timing decision

A six-tick copy lasts about 0.1 seconds and spans several video refreshes. Waiting for one preferred raster position before such a copy cannot make it atomic. Keep the existing player unsynchronized until a measured implementation can preserve PAL/NTSC deadlines, keep RUN/STOP responsive, and account for both screen memory and color RAM. Evaluate faster decoding, staged updates, or procedural native effects before promising tear-free full-screen playback.

These tests verify completed memory states and bounded timing, not intermediate animated pixels or absence of tearing. Still-image pixel checks remain separate.

## Reference ROM fingerprints

SHA-256 values for the local validation setup:

```text
basic-901226-01.bin
89878cea0a268734696de11c4bae593eaaa506465d2029d619c0e0cbccdfa62d

kernal-901227-03.bin
83c60d47047d7beab8e5b7bf6f67f80daa088b7a6a27de0d7e016f6484042721

chargen-901225-01.bin
fd0d53b8480e86163ac98998976c72cc58d5dd8eb824ed7b829774e74213b420

dos1541ii-251968-03.bin
326c289c38753323d7e8167897447cf61ef35189d82eb8d75210ece949adda7c
```

## Plus/4 and C128 80-col smoke

Run this when the Plus/4 or C128 80-column player changes. It is separate from `npm run test:vice`, so the C64 suite still runs with only `x64sc` and the C64 ROMs.

```sh
VICE_EXECUTABLE=/path/to/x64sc \
VICE_DATA_DIR=/path/to/vice/data \
npm run test:vice:hosts
```

`xplus4` and `x128` are taken from the same directory as `x64sc`. Override them with `PLUS4_EXECUTABLE` and `C128_EXECUTABLE`. Missing emulator or ROM files fail with an explanation.

| Relative path | Purpose |
| --- | --- |
| `PLUS4/kernal-318005-05.bin` | Plus/4 kernal. The 2 KB chargen at offset `0x1000` must match the TED atlas |
| `PLUS4/basic-318006-01.bin` | Plus/4 BASIC |
| `PLUS4/3plus1-317053-01.bin` | Function ROM low (`-functionlo`) |
| `PLUS4/3plus1-317054-01.bin` | Function ROM high (`-functionhi`) |
| `C128/kernal-318020-05.bin` | C128 kernal |
| `C128/basiclo-318018-04.bin` | C128 BASIC low |
| `C128/basichi-318019-04.bin` | C128 BASIC high |
| `C128/chargen-390059-01.bin` | C128 character ROM |
| `C128/kernal64-901227-03.bin` | C64-mode kernal, same image as the C64 suite |
| `C128/basic64-901226-01.bin` | C64-mode BASIC, same image as the C64 suite |

`xplus4` has no `-chargen` switch. The character generator is the 2 KB image at kernal offset `0x1000`. Its SHA-256 is `978c07ee0c9c30ad7fa2193e64e4196da8d10d614554132741f0033d1a0872a8`. The C128 chargen is pinned to the published SHA-1 of `390059-01`: `29ed066d513f2d5c09ff26d9166ba23c2afb2b3f`.

Each scenario autostarts one still PRG and stops at the player’s host-only `debugSymbols`. The Plus/4 check compares TED screen RAM `$0C00`, attribute RAM `$0800`, and border `$FF19` for a ROM glyph, an empty cell, and TED ink 80. The C128 check starts with `-80col`, confirms `$D7` bit 7, and compares VDC screen `$0000` and attributes `$0800` through the monitor memspace whose name contains `vdc` (not CPU `$0400`).

STOP is the same idea as the C64 suite. `$FFE1` must jump to `LDA $91` / `CMP #$7F`. The test pokes `$7F` into that flag. On the Plus/4 and the C128, `$91` is the published STKEY flag. This does not press a key. After exit, the screen must contain `READY.`. The C128 player must still be in 80-column mode.

Out of scope for this smoke: display pixels, D64 loading, NTSC models, full-screen timing, and physical keys.

## Standard programs on every machine

Run this when any standard exporter changes: `c64-export.js`, `c128-vdc-export.js`, `plus4-export.js`, `native-memory.js` or a player they choose. It needs `x64sc`, `x128` and `xplus4` with the ROMs listed above and `DRIVES/dos1541ii-251968-03.bin`.

```sh
VICE_EXECUTABLE=/path/to/x64sc VICE_DATA_DIR=/path/to/vice/data npm run test:vice:standard
```

| Scenario | Checks |
| --- | --- |
| C64, C128 (40 and 80 columns) and Plus/4, PAL and NTSC; small programs and programs that reach under BASIC ROM, the KERNAL and I/O; ROM characters and characters of their own | Player loaded byte-exactly from the 1541-II; every picture of the loop in screen memory; at most 3 jiffies late, not building up; RUN/STOP; scratch bytes and stack restored; `READY.` |
| Bonfire and Intro screen on C64 and C128, through the MCP server's copy of the editor's export | The paired player is chosen; the same checks |
| Backdrop field with movement on C64 and C128, PAL and NTSC, small and large | Every picture; the background and border color of all eight bands, each at most 5 raster lines after its own; the same timing and exit checks |
| The native-row player on C64 and C128; Column wave and FLD blinds on the C128 | Every picture; the same exit checks |
| Fine scroll on C64 and C128, PAL and NTSC | The row on screen is always the drawing's, moved one cell at a time through the loop; the same exit checks |

<<<<<<< HEAD
**Result (2026-12-30, VICE 3.7.1, Ubuntu):** 48 of 48 passed in about 5 minutes. Before 0.61.4 every C128 case past `$4000`, every Plus/4 case past `$8000` and fine scroll on the C128 failed; before 0.61.5 the backdrop field froze on both machines, and the C128 had no Column wave or FLD blinds download.
=======
<<<<<<< HEAD
**Result (2026-12-30, VICE 3.7.1, Ubuntu):** 46 of 46 passed in about 5 minutes. Before 0.61.6 every C128 case past `$4000`, every Plus/4 case past `$8000` and fine scroll on the C128 failed; before 0.61.7 the backdrop field froze on both machines, and the C128 had no Column wave or FLD blinds download.
=======
**Result (2026-12-30, VICE 3.7.1, Ubuntu):** 36 of 36 passed in about 4 minutes. Before 0.61.6 every C128 case past `$4000`, every Plus/4 case past `$8000` and fine scroll on the C128 failed.
>>>>>>> c128-standard-ram-under-rom
>>>>>>> c64-backdrop-freeze

## Expanded memory: C64 + REU and C128 extra RAM

Run this when `c64-reu-export.js` changes (see [Expanded memory](expanded-memory.md)). It needs `x64sc` and `x128` with the C64 and C128 ROMs listed above, plus `DRIVES/dos1541ii-251968-03.bin`. The same command also runs the [Plus/4 expansion checks](#expanded-memory-plus4--hannes-256-kb), which need `xplus4` and the Plus/4 ROMs.

```sh
VICE_EXECUTABLE=/path/to/x64sc VICE_DATA_DIR=/path/to/vice/data npm run test:vice:expanded
```

Each scenario writes the D64, attaches it at start-up (`-8`), waits for BASIC, and types `LOAD"ANIMATION",8` and `RUN` through the monitor's keyboard feed. Loading uses the emulated 1541-II (true drive on, virtual device off). Breakpoints use the players' host-only `debugSymbols` (`entry`, `copy`, `drawn`, `noReu`, `exit`).

| Scenario | Checks |
| --- | --- |
| C64 PAL and NTSC, `-reu -reusize 512`, 12 full-screen pictures | Player loaded byte-exactly; all 1,000 screen codes and every artwork color after each of 26 copies (two loops plus two); no timing drift; RUN/STOP; display registers, scratch bytes and SYS stack restored; `READY.` |
| C64 PAL, `+reu` | `REU NOT FOUND` on screen, no clear, stack balanced, `READY.` |
| C128 PAL and NTSC (`x128 -80col`), 24 full 80 × 25 pictures, 200 ms frames | Frame files byte-exactly in `ram01`/`ram00`; VDC screen codes and attributes (monitor bank `vdc`) after each of 50 copies; at most one jiffy of jitter, no drift; 2 MHz during playback; RUN/STOP; `$D030`, `$D506`, `$D7` (80-column mode), `$FF00`, scratch and stack restored; `READY.` on the VDC screen |
| C128 PAL and NTSC (`x128 -80col`), shared row changes: the 80 × 25 fern at 15 frames a second, and a full-screen Kaleidoscope | Shape and ink of every cell after each of 242 and 162 draws; average draw time against the estimate; no frame more than 0.15 s late and no growing delay; after RUN/STOP, VDC registers 10, 26 and 28 and the ROM characters in VDC RAM |
| C128 PAL and NTSC (`x128 -80col`), standard program with 250 characters of its own | Shape and ink of every cell; after RUN/STOP, VDC registers 10, 26 and 28 and the ROM characters in VDC RAM |
| C128 PAL `x128 -80col`, one color row changing per frame | Each later copy finishes within the jiffy it starts (attribute row only); every picture in VDC RAM |
| C128 PAL and NTSC (`x128 -40col`), 30 full-screen pictures | Player loaded at `$1C01`; frame files found byte-exactly in bank 1 (`ram01`) and in bank-0 RAM under the ROMs (`ram00`); every picture after each of 62 copies; no timing drift; RUN/STOP; display registers, `$D506`, `$D8`, `$0A2C`, `$FF00`, scratch and stack restored; `READY.` |

`x128` loads every national KERNAL and character ROM at start-up and exits if one is missing, so `c128RomOptions()` in `tests/vice-c128-roms.mjs` points those options at the international images. Both C128 suites use it. Two VICE 3.7.1 monitor details are handled in `at()`: creating a checkpoint resumes the machine, and a second resume would restart a machine that has already stopped, so the suite waits for the hit and confirms the PC.

**Result (2026-12-10, VICE 3.7.1 console mode, Ubuntu `vice` package with ROMs from the VICE source tree):** 5 of 5 passed in about 28 s. Every picture was complete within the same jiffy offset of its schedule on every frame (no drift). A deliberate mutation (expecting the next frame) failed at frame 0 on both machines.

**Result (2026-12-11, same setup):** 8 of 8 passed, including the three 80-column scenarios. The 80-column copy timing in [Expanded memory](expanded-memory.md#timing-vice-calibrated) was measured here (40 copies per size, PAL and NTSC).

Not covered: physical keys (RUN/STOP is injected at `$91` as in the C64 suite), RESTORE/NMI during a C128 row copy, display pixels and tearing, 1571 or 1581 drives, real hardware.

## Expanded memory: Plus/4 + Hannes 256 KB

Run this when `plus4-extra-export.js` or `plus4-export.js` changes. It is the second file of `npm run test:vice:expanded` and needs `xplus4`, the Plus/4 ROMs listed above and `DRIVES/dos1541ii-251968-03.bin`. To run it alone:

```sh
VICE_EXECUTABLE=/path/to/x64sc VICE_DATA_DIR=/path/to/vice/data node --test --test-concurrency=1 tests/vice-plus4-expanded.integration.mjs
```

The expansion is switched on through the monitor (resource `MemoryHack` = 2), because `xplus4 -memoryexphack 2` on the command line crashes VICE 3.7.1. Changing it restarts the machine. The suite then types `LOAD"ANIMATION",8` and `RUN`, and loading uses the emulated 1541-II (true drive on, virtual device off).

| Scenario | Checks |
| --- | --- |
| PAL and NTSC, 70 full-screen frames where every cell changes, 12 jiffies each | Player loaded byte-exactly; frames fill banks 0, 1, 2 and the built-in memory (144,924 bytes); all 1,000 screen codes and attributes after each of 74 frames; `$FD16` reads `$FF` between frames; no timing drift; RUN/STOP; display registers, scratch bytes and SYS stack restored; `READY.` |
| PAL and NTSC, about 100 separate changes a frame, 2 jiffies each | Every one of 34 frames; at most one jiffy of jitter |
| PAL, mixed character sets, 3 repetitions | Every cell shows its glyph's pattern through the RAM charset at `$3800`; the last frame is held after the third loop |
| PAL, no expansion | `MEMORY EXPANSION NOT FOUND` on screen, `READY.` |

**Result (2026-12-16, VICE 3.7.1 console mode):** 6 of 6 passed. Pictures were complete 0 jiffies (PAL) and 0 to 1 jiffies (NTSC) after their scheduled start.

Not covered: a physical board, the 1 MB and 4 MB boards (their register was only probed by hand), physical keys, display pixels and tearing.

## C64 Kaleidoscope player

`tests/vice.integration.mjs` runs the Kaleidoscope player (0.51.0) on PAL (`c64`) and NTSC models with a dense 40 × 25 drawing, in **Four-way** moving left and **Left and right** moving down and right. Each case plays two loops and checks every screen and color cell of every frame, that each frame is drawn before the next is due and starts on time, that the two loops end on their cumulative deadline, the VIC-II pixels of the held last frame, and the return to BASIC after RUN/STOP.

**Result (2026-12-17, VICE 3.7.1):** 4 of 4 passed. Programs were 16,204 bytes (Four-way) and 12,096 bytes (Left and right).

## C64 Screen melt player

The same checks run the Screen melt player (0.52.0) on PAL and NTSC with a 40 × 25 drawing of varied glyphs and inks, in **Drips** melting down and **Sweep** melting up, 2-second loops. The ink of a blank cell is not compared, because a blank cell shows only the background.

**Result (2026-12-17, VICE 3.7.1):** 4 of 4 passed, with every drawing finished within 1/60 s. Programs were 20,296 bytes.

## Breakpoints and lost stops (fixed 0.52.0)

Setting a temporary checkpoint makes VICE leave its monitor at once, so the emulator is already running when the command returns (`exit_mon` in VICE's `mon_breakpoint.c`). The test client used to send a run command after it anyway. When the CPU reached the checkpoint before VICE read that command, the command ran it on again, and the test read the screen in the middle of the next drawing. `tests/vice-monitor.mjs` now notes that VICE is running after a temporary checkpoint and only waits for the stop. If a stop ever arrives before VICE has handled a run command, the run fails with a message that says so, instead of reading the wrong screen.

**Pixel captures in the bottom border (fixed 0.52.0).** About 1 run in 25 of `c64: Kaleidoscope sides down-right` used to fail its VIC-II pixel check at the hold. Screen and color memory were correct, but VICE's display capture showed the right end of the last text row (from about column 31) as background. It happened only when the emulator stopped at raster line 209. Two captures one video frame apart showed the cause: the stop at line 209 gave the wrong capture, and one video frame later the same still picture captured correctly. The tests now stop at the hold again once the beam is below line 250 (`stopInBottomBorder`: a checkpoint with the condition `RL > $fa`) before every pixel check, and assert where it stopped. Every pixel must still match. After the change the full suite passed 28 of 28, and that case passed 12 of 12 runs. Why VICE's capture is wrong at line 209 is not known.

## What remains

- Physical PAL/NTSC C64 playback, RUN/STOP key handling, and transfer to real storage devices.
- Broader performance and tearing checks with complex, high-change animations.
- Raster-synchronized updates and smaller procedural effect routines.

Protocol reference: [VICE binary monitor](https://vice-emu.sourceforge.io/vice_13.html). See [C64 output](c64-output.md) for ordinary loading instructions.
