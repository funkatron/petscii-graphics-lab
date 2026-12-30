# Run your artwork on a Commodore 64, 128, or Plus/4

Use **Download artwork → Native program** to create a runnable still or animation. Choose a direct PRG program or a D64 virtual floppy disk.

The **Machine** setting chooses the player:

| Machine | Load address | Mode | Notes |
| --- | --- | --- | --- |
| Commodore 64 | `$0801` | C64 BASIC 2 | Standard C64 / emulator autostart |
| Commodore 128 (40-col) | `$1C01` | **Native** C128 BASIC 7 | Use a **40-column** VIC display. Same VIC screen/color map as C64 |
| Commodore 128 (80-col) | `$1C01` | **Native** C128 BASIC 7 + VDC | Forces 80-col for playback; restores the **pre-RUN** 40/80 mode on RUN/STOP. The VDC's own color numbers in the attributes (since 0.61.5; before, colors came out wrong); no VIC-style border ink |
| Commodore Plus/4 | `$1001` | Plus/4 BASIC 3.5 | TED text mode; screen `$0C00`, attrs `$0800`; bg drives `$FF15` and border `$FF19` |

### Program memory budgets

Export readiness compares program payload size (excluding the 2-byte PRG load header) to the free BASIC program space you see on real hardware:

| Machine | Budget (bytes) | Matches |
| --- | ---: | --- |
| Commodore 64 | **38,911** | Boot: `38911 BASIC BYTES FREE` |
| Commodore 128 (40-col), ROM glyphs | **58,109** | `PRINT FRE(0)` (bank 0 program text) |
| Commodore 128 (40-col), mixed-bank / custom charset | **43,007** | Stays below VIC screen `$C400` used by that player path |
| Commodore 128 (80-col) | **58,109** | Same `FRE(0)`; VDC charset is not in bank 0 |
| Commodore Plus/4, ROM glyphs | **60,671** | Boot: `60671 BYTES FREE` |
| Commodore Plus/4, mixed-bank / custom charset | **57,343** | Stays below the characters at `$F000` |

BASIC starts a program with ROM mapped over the upper memory: from `$4000` on a C128 and from `$8000` on a Plus/4. Since 0.63.1 a program that reaches that far maps the RAM below the ROM to read its data (`native-memory.js`). Before, C128 programs above about 9 KB and Plus/4 programs above about 28 KB showed wrong characters or stopped. Smaller programs are unchanged.

**C128 80 columns, two players (since 0.63.3).** When the plain player cannot hold or draw an animation, the editor tries the one from C128 extra RAM that stores each different row change once. Here its data is part of the program, in bank 0 from `$4000`, so it needs no data files. It is tried at each frame rate before the rate is lowered. The readiness panel names it **Smaller frames.** The welcome sheet's **Complex abstract** example becomes one program of 46,506 bytes at 15 frames a second.

The C128 power-on banner **`122365 BYTES FREE`** is a static total of bank 0 + bank 1. Bank 1 (`FRE(1)` ≈ 64,256) holds BASIC variables and needs MMU banking; today’s linear player does not use it. Optional C128 bank-1 and REU capacity is planned in [Expanded memory](expanded-memory.md).

The program includes a small 6502 player (tiny BASIC `SYS` stub) and your character/color data.

- **C64 / C128 40-col:** bank-0 artwork uses the machine character ROM. Mixed-bank artwork embeds required patterns in a RAM character set.
- **C128 80-col:** paints VDC private RAM via `$D600`/`$D601`. Atlas reverse → attribute bit 6; alternate bank → bit 7. Mixed-bank artwork installs a padded 16-byte/glyph charset at VDC `$2000`; at exit the KERNAL's `DLCHR` (`$FF62`) puts the ROM characters back (since 0.61.1). Background sets VDC register 26; VDC has no separate border ink like VIC `$D020`.
- **Plus/4:** uses **TED character ROM** with hardware reverse (`$FF07` bit7 clear). Mixed uppercase/lowercase embeds TED patterns in a RAM charset at `$F000`. Stay in character mode (do not enable GRAPHIC/bitmap).

## Download a program

1. Set **Machine** to C64, C128 (40-col), C128 (80-col), or Plus/4. Draw with that machine’s glyphs. Canvas max is **40 × 25** except C128 80-col (**80 × 25**).
2. For animation, open **☰ → Animation**. Choose **Movement / reveal**, **Color animation**, and **Loop duration**. Preview with **Play**.
3. Open **Download artwork → Native program**.
4. Under the host **program** control, choose **Still drawing** or **Selected animation**.

For **Scroll**, **Sine scroller**, or **Column wave (DYCP-style)** movement, the download panel shows scroller-style guidance. Animated PRG and D64 filenames include the movement (and color/backdrop) effect ids joined with `_` when several are active, for example `my-project-c64-scroll-x_color-wave-40x25.prg` or a single-effect `my-project-c64-scroll-x-40x25.prg`. A cycle count above one trip is added on that effect, as in `scroll-y-4x_color-cycle-8x`. The **Downloads as:** line in the download dialog shows the exact name before you save.
5. For animation, set **repetitions**. **0** repeats continuously. **1–100** plays that many complete loops, then holds the last frame.
6. Set **file format** to **Program (.prg)** or **Disk image (.d64)**, then use the Download button.

Smaller drawings and animations are **centered** on the host screen (40 × 25 VIC/TED, or 80 × 25 VDC). Placement uses whole character cells; an odd extra blank cell goes on the right or bottom. The entire canvas stays fixed throughout animation, including its empty cells. The rest of the screen is blank. On VIC and TED, the canvas background also becomes the border color (`$D020` / `$FF19`). On VDC 80-col there is no separate border ink—only the shared background.

Image resolution and export-background choices do not affect native program output. Programs always use character cells, per-cell ink, and the canvas background.

### Backdrop on C64, C128 (40-column), and Plus/4

When **Backdrop** is enabled in Animation, native **VIC and TED** export paints **empty** canvas cells as a **solid block** with the animated backdrop color in **color RAM** (C64/C128) or **TED screen attributes** (Plus/4). Spatial backdrop waves (rainbow, plasma, raster, and similar ramps) then play on real hardware. Cells that already hold your artwork keep their glyphs and cell color animation; the block layer only appears where the drawing is empty. Transparent areas inside a glyph still show the shared screen background color (`$D021` on VIC, TED background on Plus/4), not the per-cell wave. C128 **80-column VDC** export does not use this block-paper path.

## Load and run it

### In VICE

1. Start the matching emulator: **x64sc** (C64), **x128** (C128 40-col or `x128 -80col` for 80-col), or **xplus4** (Plus/4). Prefer VICE ≥ 3.7 for VDC work; assert the **VDC** window for 80-col, not VIC `$0400`.
2. Use **File → Autostart disk/tape image** and select the downloaded `.prg` or `.d64`. Menu wording may vary by VICE interface.
3. If it loads without starting, type `RUN` and press Return.
4. Press the emulated **RUN/STOP** key to exit. The player clears the picture and returns to BASIC. For C128 80-col, exit restores the display mode that was active when RUN started (stay in 80-col if you started there; return to 40-col if you started there).

VICE’s [startup documentation](https://vice-emu.sourceforge.io/vice_4.html) describes autostart. Representative C64 PRG/D64 loading, still pictures, and composite playback have passed full PAL/NTSC VICE checks. Plus/4 and C128 80-col stills have an optional smoke check (`npm run test:vice:hosts`) for screen memory and return to BASIC. See [the validation setup and limits](vice-validation.md).

### On physical hardware

Transfer the `.prg` using your storage device’s normal workflow. For a disk drive or compatible device using device number 8, a typical BASIC command is:

```basic
LOAD "PICTURE",8,1
RUN
```

Replace `PICTURE` with the filename as your device displays it. Device-specific menus and transfer tools can differ. Use a Plus/4 or C16 for Plus/4 programs; C64/C128 players are not interchangeable with TED.

### Use a D64 virtual disk

A D64 is a file representing a 1541 floppy disk. It contains one program, named **PICTURE** for a still or **ANIMATION** for an animation. It has the same player, colors, timing, repetitions, and memory limits as the PRG download.

1. Download **Disk image (.d64)**.
2. Attach or mount it as device 8 in an emulator or a storage device that supports D64 images.
3. Type `LOAD "*",8,1` and press Return. The asterisk selects the first program on the disk.
4. Type `RUN` and press Return.

A physical 1541 cannot read a D64 file directly: it needs a compatible tool to write the image to an actual floppy. Loading through VICE’s emulated 1541-II drive has passed; transfer to physical storage remains to be checked. This option packages one drawing; it does not add a multi-picture disk menu or stream animation from disk.

### Use a RAM Expansion Unit (REU)

**Expanded memory → REU** writes a disk with a small player, `ANIMATION`, and frame files `F00`, `F01`, …. The player checks for an REU, loads each frame file with the KERNAL from the drive it was loaded from (device 8 by default), copies it into the REU, and then plays each frame by DMA into screen and color memory. Repetitions, RUN/STOP and the exit path match the standard player.

Since 0.46.0 the editor builds two REU players and keeps the one that needs fewer disk blocks. The readiness panel names it:

- **Player → Whole pictures.** stores each different picture complete, as described above.
- **Frame rate.** Since 0.48.0 (and since 0.50.0 for the standard C64, C128 and Plus/4 programs too), when an animation does not fit at the editor's timing, the REU, C128 extra RAM and standard downloads are tried at 30 frames a second and then at 20. In C128 80 columns, 15 comes after that (since 0.61.0 with extra RAM, since 0.61.3 for the standard program). This happens only when nothing else fits; the readiness panel then shows a line starting **Frame rate:**. Animations whose frames already last 50 ms or more are not changed by this.
- **Player → Smaller frames.** stores each frame's characters and colors either complete or as the changes from the frame before. It prepares the next frame in main memory while the current one is on screen, then shows it with the same DMA copy, so frames are never later than with whole pictures. It reads RUN/STOP only between frames, so stopping can take up to one frame.

1. Attach the REU. In VICE, start `x64sc -reu -reusize 512` (any size the readiness panel names or larger), or turn on **Settings → Cartridge → RAM Expansion Module**.
2. Attach the `.d64` as device 8.
3. Type `LOAD "ANIMATION",8` and press Return, then `RUN`.
4. Wait while the frame files load (a real 1541 reads about 400 bytes per second with the KERNAL). Playback starts after the last file.

| Message | Meaning |
| --- | --- |
| `REU NOT FOUND` | No REU answered at `$DF00`. Attach one and RUN again. |
| `LOAD ERROR` | A frame file could not be loaded. Check the disk and the drive number. |

Limits: C64 machine only (the player runs in C64 mode; a C128 can use it after `GO64`), one character set, up to 40 × 25 cells, at most 7 frame files and 664 blocks on one D64. Verified in the py65 CPU harness and in VICE 3.7.1 (`x64sc -reu`, PAL and NTSC, emulated 1541-II); physical hardware checks are open. Design and phases: [Expanded memory](expanded-memory.md).

### Use the C128's extra RAM

On **Machine → C128** (40-col), **Expanded memory → C128 extra RAM** stores every frame in the C128's own second 64 KB (bank 1) and in the bank-0 RAM under its ROMs. No cartridge is needed. It holds 97,790 bytes: 48 different full-screen 40 × 25 pictures, or more for a smaller canvas.

1. Download the disk. It holds `ANIMATION` and frame files `F00`, `F01`, … (16 KB each).
2. On the C128 in native 40-column mode, attach the disk as device 8 (VICE: `x128`, then attach the `.d64`).
3. Type `DLOAD "ANIMATION"` (or `LOAD "ANIMATION",8`) and press Return, then `RUN`.
4. Wait while the frame files load into banks 1 and 0, then the animation plays. RUN/STOP exits.

Since 0.47.0 the 40-column player comes in two forms, and the readiness panel names the one the editor picked:

- **Player → Whole pictures.** stores each different picture complete (48 full-screen pictures at most) and copies one in about 50 ms.
- **Player → Smaller frames.** stores each frame's characters and colors either complete or as the changes from the frame before, and redraws only what changed. The editor uses it when whole pictures do not fit, when only it keeps time, or when it is smaller on disk and no frame draws more slowly.

Use it when the standard program reports that the animation does not fit, for example a full-screen **Kaleidoscope**. For sparse animations, **None** is smaller and loads faster. Copying a full-screen picture takes about 50 ms, so frames shorter than that play late; the readiness panel says so. Start from a fresh BASIC session: the frames overwrite BASIC variable memory. Verified in the py65 CPU harness with MMU banking and in VICE 3.7.1 `x128` (PAL and NTSC, emulated 1541-II); physical C128 checks are open.

#### In 80 columns

On **Machine → C128 80-col**, **Expanded memory → C128 extra RAM** uses the same banks and draws each frame on the VDC screen at 2 MHz. The welcome sheet's **Complex abstract** example (80 × 25, four stacked movements) downloads this way too: 120 frames at 15 frames a second, 37,291 bytes of extra RAM.

1. Download the disk and attach it as device 8 (VICE: `x128 -80col`).
2. Type `DLOAD "ANIMATION"`, press Return, then `RUN`. From 40 columns the player switches to 80 columns and back at exit.
3. RUN/STOP exits.

Since 0.61.0 there are two 80-column players, and the readiness panel names the one the editor picked:

| Player | Stores | Limits |
| --- | --- | --- |
| **Smaller frames.** | Each different row change once, with characters of its own, so both character sets can be mixed | 97,790 bytes; at most 256 different pairs of character and color |
| **Whole pictures.** | Each different picture complete, and copies only the rows that change | 24 different 80 × 25 pictures; one character set |

The editor uses the player that fits and draws its frames in time. If both do, it uses the one with the smaller disk.

- **Frame rate.** The editor's rate comes first, then 30, 20 and 15 frames a second, until the frames are drawn in time. Only the 80-column downloads go down to 15.
- **Timing.** The first picture takes about 150 ms, so frames after it can start late. Up to 0.15 seconds is accepted if the animation catches up, and the panel says so on a line that starts **Timing:**. The figure is an estimate; in VICE frames were up to 0.03 seconds later than it said.
- **Too busy.** If no rate is slow enough, the panel warns that frames play late, and the disk holds the lowest rate. It plays more slowly than in the editor.

Verified in the py65 harness with a VDC register model and in VICE 3.7.1 `x128 -80col` (PAL and NTSC); physical C128 checks are open.

### Use a Plus/4 memory expansion

On **Machine → Plus/4**, **Expanded memory → Plus/4 256 KB expansion (Hannes)** stores the frames in a Hannes 256 KB memory expansion. This is an internal board that adds three extra 64 KB **banks** (blocks of memory swapped into the same addresses). It is a rare hobbyist part; VICE emulates it.

1. Download the disk. It holds `ANIMATION` and one frame file for each bank used: `F00`, `F01`, ….
2. Attach the disk as device 8. In VICE use `xplus4` with its Hannes 256 KB memory expansion switched on.
3. Type `LOAD "ANIMATION",8` and press Return, then `RUN`.
4. Wait while the frame files load, then the animation plays. RUN/STOP exits.

What to expect:

- **Capacity.** Each bank holds 48,384 bytes of frames (`$4000`–`$FCFF`). Three expansion banks and the built-in memory give 193,536 bytes, but one disk holds 664 blocks, about 165 KB. The disk is the real limit. The standard Plus/4 program holds 60,671 bytes.
- **Speed.** The player draws the same change runs as the standard Plus/4 program, straight from the bank. It costs about 30 cycles more for each run. A full-screen frame where every cell changes can take up to about 40 ms, so the busiest animations play at 20 frames a second; frames with few changes play at up to 60.
- **Frame rate.** When the animation does not fit, or changes too much to draw in time, the editor tries 30 frames a second and then 20. The readiness panel says so.
- **Character sets.** Mixed uppercase and lowercase artwork uses a character set in memory at `$3800`, below the banks.
- **No expansion.** The player prints `MEMORY EXPANSION NOT FOUND` and returns to BASIC.

Verified in the py65 harness with a model of the bank register and in VICE 3.7.1 `xplus4` (PAL and NTSC, emulated 1541-II). No physical board has been tried. The Hannes 1 MB and 4 MB boards answer the same register in VICE and should work; the Csory 256 KB board does not answer it and is not supported.

Start from ordinary C64 BASIC. The first player does not target cartridge environments, alternative KERNAL firmware, accelerators, or other Commodore models.

## Supported effects and limits

| Feature | Current behavior |
| --- | --- |
| Glyphs | Both authentic source sets together, including inverse slots and glyph ID 0 |
| Mixed-bank character limit | At most 256 distinct patterns across all frames, including a reserved blank; images/video are unrestricted |
| Colors | One foreground ink per cell and one shared background |
| Still drawing | Original artwork, held until RUN/STOP |
| Animation | Replay, scrolling, row/column waves, inverse, color effects, and their combinations |
| Repetitions | Continuous, or 1–100 loops followed by a held final frame |
| Canvas | 1–40 × 1–25 (VIC/TED) or 1–80 × 1–25 (C128 80-col), centered on screen |
| Larger/unsupported drawings | Export stops with an explanation; it never silently crops |
| Memory / speed | Export checks program size and estimated update work; simplify or slow the animation if rejected |

The editor uses authentic numeric C64 glyphs throughout. Animation cycle counts, directions, and waveform settings use the same sampled frames as modern outputs.

For ROM-backed animations, the exporter prefers a player that writes glyphs and colors together. It stores up to 256 distinct glyph-and-ink pairs as one-byte indexes and writes both planes in one pass. When the paired player is unavailable or exceeds either limit, the exporter tries its compact general player and compiled row routines. Stills use the general player. Readiness, PRG and D64 use the same checks and preserve frame count and loop duration. The two-second reference animation was manually checked in Poke on iPad, including RUN/STOP. Broader PAL/NTSC and physical-machine checks remain open.

The player stores the same **sampled frames** used by GIF, video, and frame ZIP, as character/color changes. It does not run a native mathematical implementation of each effect. Long replays may skip recorded steps, just as the other animation downloads do.

**Kaleidoscope player (since 0.51.0).** A full-screen **Kaleidoscope** changes every cell on every frame, so its frames do not fit the standard player. When that happens on the C64, the exporter tries a player that stores the drawing once, with its mirrored copies, and draws each frame by copying shifted rows of it. It only agrees to build the program after checking that every frame it would draw equals the sampled frame. A dense 40 × 25, 2-second Kaleidoscope takes 16,202 of 38,911 bytes, and its slowest update uses 60% of its time. It needs **Color animation** and **Backdrop** set to **None**, and only glyphs from the first character set (uppercase and graphics, glyph IDs 0–255). Otherwise the exporter uses the other players, and **Expanded memory → REU** still plays it. The readiness panel's **Player** row says **Kaleidoscope.** when this player is used. Checked in py65 and in VICE (PAL and NTSC); not yet on a physical C64.

**Screen melt player (since 0.52.0).** A dense **Screen melt** moves most of the screen on most frames, so the standard player can run out of time: a 40 × 25 melt of varied glyphs and inks needs about twice the time it has at 2 seconds. On the C64 the exporter then tries a player that stores each column of the drawing once and copies every column at its own height for each frame, skipping columns that did not move. The same melt takes 20,294 of 38,911 bytes, and its slowest update uses 34% of its time. Every frame must look the same as the sampled frame before the exporter uses it. The ink of a blank cell is not compared, because a blank cell shows only the background. The same conditions apply as for the Kaleidoscope player, and the **Player** row says **Screen melt.** when it is used. Checked in py65 and in VICE (PAL and NTSC); not yet on a physical C64.

### Timing

The program uses the standard KERNAL clock, which counts **60 ticks per second**. Frame boundaries are rounded cumulatively to those ticks, keeping the loop duration balanced. Commodore documents the clock interval in its [TIME description](https://www.devili.iki.fi/Computers/Commodore/C64/Programmers_Reference/Chapter_2/page_089.html).

The first picture loads before the loop clock starts. Later updates use paired glyph-and-color writes, general changed runs, or compiled row routines. A glyph used in three colors needs three dictionary entries. An animation that exceeds 256 pairs can still export if another player fits.

The readiness percentage asks: **can the player finish this screen update before the next frame is due?** It is independent of the memory check. A small program can still require too much processing per frame.

For each timed update, the exporter estimates its CPU cycles, including command/dispatch overhead and the writes it performs. It divides that estimate by the cycles available during that frame’s rounded clock interval, using the slower PAL CPU frequency of 985,248 Hz. The displayed percentage is the **worst individual update**, including the loop transition, rather than an average.

| Percentage | Meaning |
| --- | --- |
| 50% | Estimated drawing work takes half the available interval |
| 100% | Estimated work fills the interval |
| 120% | Estimated work exceeds the interval; explicit timing override is required |

For example, 192 samples over eight seconds average about 24 frames per second. The C64 clock schedules them in two- or three-tick intervals (about 33 or 50 ms); it does not require 60 pictures per second. Faster requested loops leave fewer cycles per update. Longer loops can ease that limit without reducing sample count.

When timing is the remaining blocker, the C64 panel offers **Download despite timing warning**. Check it to experiment at the requested speed. The warning remains visible and playback may run late or stutter. This bypasses only the timing estimate: program memory, dimensions, valid frames and glyph limits are still enforced. Consent applies to the current artwork and animation settings; changing them clears it. PRG and D64 share the same choice.

This is a software work estimate, not a direct measurement of the complete C64. It allows for player overhead but does not explicitly simulate video-chip bus contention or KERNAL interrupt delays. A pass is useful screening, followed by CPU-emulator checks and full-emulator or hardware testing; it does not promise tear-free display.

Repeated bytes use short repeat instructions. Scattered changes are packed together as literal bytes, so detailed pictures use less program memory and copy faster. Color literals can store two inks per byte, reducing animation size without changing frames or colors. The exporter uses this only when it saves space after accounting for the decoder. Identical frame-update instructions can also share storage while keeping each frame’s duration. The exporter includes that decoder only when it saves space. Literal and packed-color updates also use faster copy loops. You do not need to select a compression mode.

Updates are not synchronized with the video chip’s scan position, so tearing or small timing variations are possible. The processing check is an estimate, not a guarantee for every machine configuration. Representative PAL/NTSC interrupt timing and still-image video output have passed full VICE checks. Complex animations and physical machines still need further checks.

Full-screen performance checks also pass on PAL and NTSC. In the detailed test picture, copying a frame takes up to about 0.1 seconds. The animation keeps its overall timing, but part of the next picture can become visible before the copy finishes. Use smaller or simpler drawings for faster changes. See the [measured workloads and limits](vice-validation.md#full-screen-performance).

### Verification so far

Automated tests download the actual PRG and execute it with the independent **py65 6502 CPU emulator**. They check:

- BASIC start entry, screen-code values, character-set selection, colors, and 40-column row placement.
- Combined movement/color frames, repeated playback, held final frames, and clock-byte wrap.
- Timing at PAL and NTSC CPU speeds, with a simulated 60 Hz KERNAL clock.
- RUN/STOP exit, balanced stack, restored scratch/display state, and writes staying inside screen/color memory.
- Rejection of unsupported sizes, invalid screen codes, excessive memory, invalid repeats, and excessive update work.
- D64 directory, file-sector chains, allocation records, full/partial final sectors, and disk capacity. Tests extract the PRG independently, compare it byte for byte with the direct download, and execute the extracted program with py65.

The tests simulate the clock and documented KERNAL calls. **The py65 tests do not emulate the VIC-II/CIA chips, actual KERNAL ROM, disk loading, or a physical C64.** Mixed-bank RAM output is checked against independent SVG patterns in py65. A separate [full VICE suite](vice-validation.md) covers the earlier ROM-backed path: 16 scenarios passed across PAL/NTSC, with no skips. Those results do not validate the new RAM-backed display path or the current optimized literal, packed-color and shared-update decoders. Its STOP check injects the KERNAL scan result; full VICE checks for mixed-bank output, physical key handling and hardware testing remain open.

Centered placement has CPU/browser regression coverage, including blank margins and page crossings. The updated full VICE centering checks were not run in this runtime.

The D64 writer was also checked locally with **VICE c1541 3.7.1**: disk validation and file extraction passed for partial sectors, exact 254-byte sector boundaries, track-density changes, and a full 664-block data area. Extracted files matched their inputs byte for byte. This checks disk structure; it is not a full emulated-drive loading test.

## What is in the `.bin` files?

Open **Raw bytes & text** under **C64 data** for these separate data downloads.

`.bin` means binary data. These files describe one still picture; they do not contain runnable instructions.

| Download | Contents | Size |
| --- | --- | --- |
| **Glyph IDs (.bin)** | One two-byte little-endian atlas ID (0–511) per cell | Columns × rows × 2 bytes |
| **Color RAM (.bin)** | One foreground color number, 0–15, per cell | Columns × rows bytes |

Both list cells left to right, then top to bottom. A 40×25 drawing produces 2,000 glyph-ID bytes and 1,000 color bytes. Empty glyph cells use FFFF; their color entries remain included. IDs are source bank × 256 + screen code, not native screen-memory bytes.

The raw files omit dimensions, background, timing, and animation. Keep an editable JSON project with them. **Renaming `.bin` to `.prg` will not make it runnable.** Use the program download to map glyph IDs and build any required RAM character set.

## Display memory reference

A normal C64 screen has 40 cells per row and 25 rows. The player maps editor IDs to one-byte native screen slots, with a 40-byte destination stride.

| Display data | Default address | Contents |
| --- | --- | --- |
| Screen characters | `$0400` / 1024 | 1,000 screen codes |
| Foreground colors | `$D800` / 55296 | 1,000 four-bit color values |
| Background | `$D021` / 53281 | One shared color |
| Character selection | `$D018` / 53272 | `$15` uppercase/graphics; `$17` lowercase/uppercase, in VIC bank 0 |

Mixed-bank programs instead select VIC bank 3, screen memory `$C400`, character patterns `$C800`, and `$D018=$12`. The character set is built once from all sampled frames and stays fixed throughout playback. The exporter reserves one blank slot and refuses an over-limit animation instead of silently dropping shapes.

See Commodore’s [screen/color memory description](https://www.devili.iki.fi/Computers/Commodore/C64/Programmers_Reference/Chapter_3/page_101.html), [character memory table](https://www.devili.iki.fi/Computers/Commodore/C64/Programmers_Reference/Chapter_3/page_104.html), and [background example](https://www.devili.iki.fi/Computers/Commodore/C64/Programmers_Reference/Chapter_3/page_117.html).

### Plus/4 TED display memory

| Display data | Address | Contents |
| --- | --- | --- |
| Screen characters | `$0C00` | 1,000 screen codes |
| Attributes | `$0800` | 1,000 chroma+luma bytes (`tedToAttr`) |
| Background / border | `$FF15` / `$FF19` | Same attr as canvas background |
| Char ROM / RAM | `$FF12` bit2, `$FF13` | ROM upper `$D000` / lower `$D400`, or RAM charset `$F000` |

Default text mode keeps `$FF07` bit7 clear so screen codes 128–255 are hardware-reversed. Mixed-bank exports install a 2 KB TED pattern table at `$F000`. Player scratch uses ZP `$D8+` and jiffy `$A5` (not C64 `$FB` / `$A2`).

### Raw data is not screen memory

Do not load the two-byte glyph-ID file directly into C64 screen memory. It needs decoding and pattern-to-slot mapping first. Use the PRG or D64 download for a ready-to-run picture; use raw IDs for your own conversion tools.

## Next steps

- Verify physical PAL/NTSC playback and RUN/STOP key handling; broaden complex-animation performance and tearing checks.
- Evaluate scan-synchronized updates and more compact native effect routines.
- Validate transfer to physical storage devices. Full emulated 1541-II loading has passed. The image layout follows the [VICE D64 specification](https://vice-emu.sourceforge.io/vice_17.html); the [c1541 utility](https://vice-emu.sourceforge.io/vice_14.html) can inspect or extract it.

Other Commodore models need separate players and compatibility checks.
