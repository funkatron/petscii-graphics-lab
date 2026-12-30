# PETSCII Graphics Lab

Draw with Commodore 64 character graphics using a finger or mouse.

**[Open the editor](https://funkatron.github.io/petscii-graphics-lab/)** — it runs in your browser. No installation or extra glyph download is needed.

**Explore the illustrated field guide** in **Commands → Settings and help → Help topics → Field guide**. Choose **Inside a cell** to inspect your current drawing. The other chapters use examples. The guide is in English. Select **Original plate** for the full illustration or **Back to help** to return without changing your work.

## Verified on real Commodore hardware

In November 2026, an animation exported from PETSCII Graphics Lab as a Commodore 64 PRG was written to a physical floppy disk and successfully loaded and displayed on a **Commodore 128 in C64 compatibility mode**, using a **Commodore 1541 disk drive** and a **Magnavox CRT monitor**.

**Verified path:** Browser editor → C64 PRG export → physical floppy → 1541 → C128 in C64 mode → CRT.

The recorded demonstration shows graphics and animation changing on the CRT. It does **not** independently establish exact frame timing, byte-for-byte readback integrity, or successful execution on a standalone C64.

A short animated GIF from the hardware recording can be added here when its final version is ready. The original footage should be retained as primary evidence.

See [real-hardware validation notes](docs/real-hardware-validation.md) for the procedure, observations, and limitations.

For faster physical-floppy iterations, see the [ZoomFloppy quick-transfer guide](docs/zoomfloppy-quick-transfer.md).

## Start with an example

When the Lab opens, a welcome sheet offers four example projects and **Start blank**.

1. Tap an example to open it. It opens as a copy and starts playing in the Motion monitor.
2. Or tap **Start blank** for an empty 40 × 25 canvas, the full C64 text screen.
3. If you were already drawing, **Keep drawing** returns to your picture. Opening an example or starting blank asks first, and **Undo** brings your drawing back.

| Example | Machine | What moves |
| --- | --- | --- |
| **Intro screen** | C64 | A logo waves, stars rush past and letters scatter, each in its own area |
| **Bonfire** | C64 | Glyphs rise and flicker as flames |
| **Complex abstract** | C128, 80 columns | Four movements stacked in one picture. The animation is too busy for the standard C128 program; it downloads as a disk with [C128 extra RAM](#use-the-c128s-extra-ram), at 15 frames a second |
| **Chipmaker** | Plus/4 | Ripples roll through the Plus/4's colors |

To stop the sheet appearing, tick **Don't show this when the app starts**. To bring it back, turn on **Commands → Welcome sheet at start**. The examples are always in **Commands → Open an example**.

## Draw your first picture

1. Tap **All glyphs** in the dock (the strip along the bottom) and choose a shape. A *glyph* is one 8×8 character image. Shapes you used lately stay in the dock beside it.
2. Tap a color in the dock to set the brush ink. All the inks are always visible.
3. Drag across the canvas to draw.
4. Use **Undo** to reverse your last stroke. Use **Redo** to restore it.
5. Choose **Commands → Save a copy** to keep a file you can edit later.

To share a picture instead, choose **Commands → PNG image**, then **Download PNG**.

## Find a control

The screen has four fixed parts. Controls stay in the same place whatever you are doing.

| Part | Where | Holds |
| --- | --- | --- |
| Top strip | Along the top | **Commands**, the project button (name, machine, size and a save mark), two lines of messages, the **Fit** zoom button, **Grid**, **Symmetry**, **Animation** joined to **Play** |
| Rail | Left edge (a row above the dock when the screen is upright) | The eight tools, then **Undo** and **Redo** |
| Canvas | The middle | Your picture, as large as it fits |
| Dock | Along the bottom | Labelled groups: the **Glyph** and **Ink** brush keys, recent glyphs and **All glyphs**, every ink, **Background**, and a slot that shows **Outline / Filled** while Rect is selected |

### Commands

Tap **Commands** (or press **⌘K** / **Ctrl+K**) to open one sheet with every occasional command, in words. It has five columns:

| Column | Holds |
| --- | --- |
| **Project** | **New project**, **Open project**, **Open text grid**, **Open an example**, **Rename**, **Save a copy**, **Trace a reference image** |
| **Picture** | **Canvas size**, **Clear picture**, **Recolor picture with brush ink**, **Replace one ink**, **Replace glyph**, **Border**, **Checkerboard**, **Swap ink and background**, **Screen look** |
| **Machine** | **Computer**, **Display palette** and **Cell shape**. **Black and white** under Display palette shows the picture as a black-and-white monitor or TV would. |
| **Download** | **Download artwork**, then a shortcut for each format: **PNG image**, **SVG vector**, **Animated GIF**, **Video**, **PNG frames**, **Program**, **Disk image** |
| **Settings and help** | **Cell lines**, **Welcome sheet at start**, **Tap endpoints**, **Show glyph codes**, **Left-handed layout**, **Interface theme**, **Language**, **Help topics**, **About** |

- A command runs when you tap it, and the sheet closes so you see the result.
- A choice (a machine, a palette, a screen look, a theme) applies at once. The chosen row turns pale orange with a bar at its start and shows **On**. The sheet stays open.
- Every command has a small picture in front of its words. **Recolor picture with brush ink** also shows the current brush ink.
- **Canvas size**, **Replace one ink**, **Replace glyph** and **Rename** open a small form under their row.
- With a mouse or trackpad, the sheet opens with the cursor in **Find a command**, so you can type at once. On a touch screen it does not, so the on-screen keyboard stays down. The key beside it (**⌘K** on Mac and iPad, **Ctrl+K** elsewhere) opens the sheet from anywhere. Type to narrow the list; **Enter** runs the first match.
- To change this, tick or clear **Start typing to search** beside the field. This device remembers the choice. **⌘K** / **Ctrl+K** still starts in search.
- **Screen look** starts off. Check **Show a screen look** to turn it on, then choose **Monitor**, **Television**, **Green** or **Amber**; the looks stay dimmed until it is on. A screen look makes drawing slower. PNG, GIF, video and frames show it; SVG, programs and disks stay clean.
- Tap **Back to drawing**, press **Esc**, or tap outside the sheet to close it.

### Project panel

Tap the project name in the top strip to open the **Project** panel under it. It shows:

| Part | What it does |
| --- | --- |
| **Project name** | Edit the name, or tap the refresh icon for a new random one. Same name as **Commands → Rename**. |
| Machine and size line | Shows the machine, display palette and canvas size, for example **C64 · Pepto · 40 × 25**. |
| Save line | **Saved on this device**, or **Not saved** if the automatic draft failed. |
| **New**, **Open**, **Save a copy** | The same as **New project**, **Open project** and **Save a copy** in Commands. |
| **Bring in → Text grid**, **Image to trace** | The same as **Open text grid** and **Trace a reference image** in Commands. |

Close it with ✕, **Esc**, or a tap outside it.

Left-handed? Open **Commands** and tick **Left-handed layout** to move the rail to the right edge.

Prefer a different look? Open **Commands → Interface theme**:

| Choice | Look |
| --- | --- |
| **Match the machine** | The current machine's own colors (the default) |
| **Commodore 64**, **Commodore 128** or **Plus/4** | That machine's colors, whatever machine you draw for |
| **Dark neutral** | Graphite chrome on every machine |

The theme changes only the editor around the canvas. It never changes the machine, its inks, its glyphs or your artwork.

| You want to… | Use |
| --- | --- |
| Choose the host computer or VIC display look | **Commands → Machine** |
| Choose a shape | A recent glyph in the dock, or **All glyphs** |
| Change the brush color | An ink in the dock |
| Change the background color | **Background** in the dock |
| Draw or erase | **Draw** / **Erase** |
| Type letters and numbers | **Text** |
| Repeat strokes across an axis | **Symmetry** |
| Reverse or restore an edit | **Undo** / **Redo** |
| Change canvas dimensions | **Commands → Canvas size** |
| Choose an animation | **Animation** (beside **Play** in the top strip) |
| Keep or open editable artwork | **Commands → Project** |
| Open a pasted or `.txt` glyph grid | **Commands → Open text grid**, or paste under **Download artwork → Raw bytes & text** |
| Download a still, animation, or native program | The **Download** key (a down arrow) at the right end of the top strip, or **Commands → Download** |

## Choose glyphs

Tap **All glyphs** in the dock. The glyph tray rises over the bottom of the picture. Tap a glyph to choose it; the tray closes. The six newest glyphs also stay in the dock's recent strip, one tap away.

The editor combines both authentic C64 source character sets in one palette. **Letters & numbers** starts off, hiding letters and digits in both normal and inverse forms. Turn it on to see uppercase and lowercase together, alongside the full graphics palette. Symbols, punctuation, blank space, and graphic shapes remain available. The authentic solid block (ID 160) is included under **Blocks**.

The tabs along the top of the tray choose what you see. The default **All shapes** tab brings similar shapes together across screen-code pages: **Blocks**, **Lines**, **Corners**, **Diagonals**, **Symbols**, then **Other symbols**. Corresponding inverse shapes sit beside each other.

Choose a shape family tab, **Recent**, or **Favorites** to narrow the view. Use the **Letters & numbers** switch at the end of the tab row to include them; in **All shapes**, they appear in their own section. This switch also applies to Recent and Favorites. Tap **☆** to add the selected glyph to Favorites. Favorites and recent selections are stored on this device.

| Tray | What happens |
| --- | --- |
| Unpinned | It covers the bottom of the picture, which shows faintly through it, and the picture stays where it is. It closes after you choose a glyph, or when you tap anywhere outside it. A tap on the picture only closes the tray; it does not paint. |
| Pinned (pin button) | It takes its own space under the picture, and the picture shrinks to fit above it. It stays open after you choose, so you can keep drawing. |

Portrait starts pinned, because there is spare height under the picture. Your Pin choice is then kept on this device. Close the tray with **✕**, **Escape**, or **All glyphs**.

There is no character-set switch or separate lowercase option. Selecting a letter never changes shapes already in your drawing. The palette hides redundant source-bank copies while keeping inverse pairs together.

Open **Character options** in the glyph tray for glyph-source details.

Choose either member of a light/dark pair directly from the palette. Both remain available with letters hidden, including the blank/solid-block pair. There is no separate Inverse button. The editor preserves the actual C64 inverse glyphs.

The letter toggle changes browsing only. Opening a project or using Undo preserves its artwork without turning the toggle on. If the current brush is outside the view, a notice explains how to find it. The toggle starts off again when the editor reloads.

Glyph codes are hidden by default. Turn on **Commands → Show glyph codes** to display hexadecimal labels. The setting stays on this device. You can draw without learning those numbers. See [C64 terms and data](#c64-terms-and-data) when you need them.

## Draw, color, and resize

### Drawing tools

The rail shows every tool as a picture and a word. The selected tool is highlighted. Undo and Redo stay together at the end of the rail. Tap the question mark in the top strip for help with drawing and saving.

**Brush keys.** The **Glyph** key and the **Ink** key are the first two keys in the dock. Each shows the current glyph or ink; tap a key to switch it on or off. A key that is on is lit; a key that is off is dimmed. They say what the brush changes, and Draw, Fill, Pick, Line and Rect all follow them.

| Glyph key | Ink key | The brush changes |
| --- | --- | --- |
| On | On | Glyph and ink |
| On | Off | Glyph only; each cell keeps its color |
| Off | On | Ink only; each cell keeps its glyph |

One key is always on. Turning off the only lit key turns the other on. Choosing a glyph or an ink turns its key on. The keys are remembered on this device.

The top strip shows two lines of messages, so no words cover your picture. The first line is the result of your last action. The second line always starts with the tool name, then the option, ink and action — for example, *Draw · Ink only · Light blue · Drag to draw*.

| Tool | Action |
| --- | --- |
| Draw | Drag to draw with the brush, following the brush keys |
| Erase | Drag to empty cells. The brush keys do not affect it |
| Pick | Tap a cell to copy its glyph, its ink, or both into the brush, following the brush keys |
| Fill | Tap a connected region to fill it with the brush, following the brush keys; empty regions ignore ink when matching |
| Line | Drag to preview a straight line; release to apply |
| Rect | Drag corner to corner; release to apply. **Outline** / **Filled**, at the end of the dock, chooses the style and is remembered on this device. The two buttons show only while Rect is selected; their place stays empty otherwise, so nothing moves |
| Select | Drag a rectangular marquee, then drag inside it to move the region |
| Text | Tap a starting cell, type, then choose Apply text |
| Duplicate | Select a region, choose Duplicate, then drag inside it to place a copy |
| Flip (two keys) | Turn the selected region over, left to right or top to bottom. It stays selected, so you can flip it again or move it. Glyphs without a mirror image, such as most letters, keep their shape |
| Delete | Remove the selected region |

Each completed drawing operation is one Undo step. Escape or an interrupted pointer gesture cancels a shape preview. Deselect clears the marquee. Moves preserve empty cells as well as artwork; duplicates and stamps treat empty cells as transparent. Placement stays within the canvas.

Stamps have been removed; use Select and Duplicate to repeat artwork. Old device-local stamp data is left untouched. The canvas is read-only during animation preview.

For lines, rectangles and selections, enable **Tap endpoints** to mark two points instead of dragging. Move and Duplicate accept a tap on the destination. On a focused canvas, use arrow keys to position the cursor and Enter to draw or mark endpoints. Cancel and Escape abandon unfinished operations. Undo preserves the active tool.

Optional explanations are available through compact question marks beside section headings. Help closes when you tap anywhere outside it, press Escape, or tap its ✕. A tap on the picture only closes help; it never paints. Selection actions (**Move**, **Duplicate**, two **Flip** keys, **Delete**, **Deselect**) float just above the selection, or below it when there is no room above. Help supports keyboard activation, Close and Escape. Editor settings start closed on every screen.

The C64 download panel checks readiness before downloading: dimensions, distinct patterns, program memory and estimated update time. PRG and D64 share the same limits. When the animation does not fit or changes too much at the editor’s timing, the editor tries 30 frames a second and then 20, and the panel shows a **Frame rate:** line when it does. If that is not enough, a longer loop is offered only after the exporter accepts that candidate. Applying it is undoable. When needed, the exporter tries a faster row renderer while preserving the sampled frames and requested speed. If timing is the remaining blocker, check **Download despite timing warning** to try the animation anyway. The warning stays visible; memory and artwork limits still apply. Changing the artwork or animation settings clears this choice. These estimates do not guarantee smooth physical-hardware playback; broader capacity validation remains on the roadmap.

**What each machine can play.** Limits are for the animation data; the readiness panel shows your exact numbers. All were checked in the VICE emulator only, not on physical hardware.

| Machine and option | Program or frame memory | Notes |
|---|---|---|
| C64, standard | 38,911 bytes | One PRG or D64. |
| C64 + REU | One disk, 664 blocks (about 165 KB) | Needs the REU size the panel names. |
| C128 (40-col), standard | 58,109 bytes | One PRG or D64. |
| C128 extra RAM | 97,790 bytes in banks 0 and 1 | 40 or 80 columns. |
| Plus/4, standard | 60,671 bytes | One PRG or D64. |
| Plus/4 256 KB expansion (Hannes) | 193,536 bytes of frames | One disk limits it to about 165 KB. |

Every option plays at the editor's frame rate first. It drops to 30, then 20 frames a second only when the animation would not play otherwise, and the panel says so. C128 extra RAM in 80 columns can also drop to 15.

**Reading the readiness panel.** Since 0.50.0 the panel is a short table. Its heading says **Ready**, **Timing warning** or **Needs adjustment**. Under it, each row names one fact: the machine, the canvas, the program or frame memory, the disk blocks, and how much of its time budget the slowest update uses. Rows that have a limit also draw a bar, and every bar has its numbers written beside it. **Player** says how the frames are stored. **Limits** lists what the check cannot promise, such as hardware that was only tested in an emulator. Notices (such as a lowered frame rate) and problems come last.

### Shortcuts

| Do this | Result |
| --- | --- |
| Hold one finger still on a cell (Draw or Erase) | Pick its glyph and ink, following the **Glyph** and **Ink** keys; the tool stays selected |
| Pinch with two fingers | Zoom between **Fit** and 300%, centered on your fingers. Pinch almost all the way out to return to **Fit** |
| Drag with two fingers (zoomed in) | Move around the canvas |
| Tap with two fingers | **Undo** |
| Tap with three fingers | **Redo** |
| Hold **Option** (Mac) or **Alt** | Pick from the canvas; release to return to your tool |
| Hold **Space** and drag (zoomed in) | Move around the canvas without drawing |
| **⌘Z** / **Ctrl+Z**, **⇧⌘Z** / **Ctrl+Y** | Undo / Redo |

### Type letters and numbers

1. Choose **Text** (the T icon), then tap a starting cell on the canvas.
2. Type in **Text to place** using the on-screen or physical keyboard. It is a one-line box in the top strip, in place of the zoom and Grid controls while **Text** is selected, so the on-screen keyboard does not cover it; Return still starts a new line. The canvas previews the C64 glyphs. Tap another cell to reposition the draft.
3. Choose **Apply text** to place the whole draft as one undoable edit, or **Cancel text** to discard it.

Uppercase, lowercase, digits and spaces use authentic C64 glyphs and the current brush ink. Typing does not turn on **Letters & numbers** in the palette. Spaces overwrite cells with the C64 space glyph.

For keyboard-only placement, focus the canvas, use arrow keys to position the starting cell, then press **Enter** to focus text entry.

**Enter** starts a new line at the starting column. Long lines wrap at the canvas’s right edge and continue from that column. Use normal text selection, Backspace and Delete to correct the draft. **Ctrl/Command + Enter** applies it; **Escape** cancels it.

Common punctuation from `!` through `?`, plus `@`, `[` and `]`, is supported. Other characters, including accented letters, emoji, backslash and underscore, show an error. Text that extends below the canvas also shows an error. Correct or reposition the draft before applying; the editor does not silently drop characters.

Drafts are excluded from downloads and automatic saves. Switching drawing tools, applying another artwork edit, opening a project, or starting animation discards the draft. Choose **Apply text** first to keep it. Text is unavailable during read-only animation preview.

### Change colors

The dock shows every ink. Tap a swatch to make it the brush ink; nothing opens or closes. Each swatch shows its color number (`0` to `F`), and its name appears when you point at it.

On **Plus/4**, which has 121 inks, the dock shows black and the 15 hues at one brightness, with a row of eight brightness keys (`0` to `7`) beside them. Tap a brightness to change the row of inks shown, then tap an ink.

**Background** opens a small palette above the dock. Choose a swatch to set the shared background; use **Escape**, **✕**, or tap outside to dismiss it.

Each painted cell keeps its own **Ink** color. Changing the brush affects future strokes. Paint over a cell to give it the current glyph and ink.

Every tool button shows a picture and a word. **Draw** and **Erase** consistently select their named tools, even when tapped again. The text beneath the canvas identifies the current tool.

The **Background** color is shared by the whole canvas.

| Control | What changes |
| --- | --- |
| An ink in the dock | Brush color for future strokes |
| **Background** in the dock | Shared canvas background |
| **Commands → Swap ink and background** | Those two settings; existing cell ink stays the same |
| **Commands → Picture** | **Recolor picture with brush ink**, **Replace one ink**, **Replace glyph**, **Border**, **Checkerboard**, and **Clear picture**; one undo per action. With a selection, Recolor and Replace change only the selected cells. In **Replace one ink**, **From ink** lists only the inks you can see on the canvas (or in the selection), and starts on your brush ink when it is there. **To ink** offers every ink and starts on the most-used other ink. The line under the swatches names both colors. Tap **?** beside **Picture** for details. |

The 16 colors use the [Pepto PAL palette](https://www.pepto.de/projects/colorvic/2001/), an RGB approximation of C64 color. The default is Light blue ink on Blue. Glyph thumbnails stay white on black so their shapes remain visible at any brush color.

### Repeat a stroke or change the whole drawing

**Symmetry** lives in the top strip (with zoom and **Grid**). It places the selected glyph in matching cell positions across the chosen axis. Symmetry is available when **Draw** or **Erase** is active.

By default every copy repeats the same glyph. To make copies look truly reflected:

1. Open **Symmetry** and choose an axis.
2. Turn on **Mirror glyph shapes**.

Each copy now uses the glyph whose pixels are the reflection of your brush glyph. For example, a lower-right triangle becomes a lower-left triangle in the left/right copy. Glyphs without a reflected partner, such as most letters, stay as they are. The checkbox is dimmed while Symmetry is **Off**, and the setting is saved with the project.

**Commands → Canvas size** holds dimensions and staged resizing. **Commands → Picture** holds the whole-grid commands. The top strip offers the **Fit** button for editor zoom (tap it to choose Fit through 300%; the button then shows the zoom you chose) and **Grid** (center guides) for the middle column and row when working with symmetry. **Commands → Cell lines** shows or hides the outline around every cell; it starts on and stays as you left it on this device. **Commands → Tap endpoints** is a saved setting for Line, Rect and Select; zoom, guides and cell lines affect the editor only, not PNG/SVG/animation exports. **Pinch** with two fingers, on the screen or a trackpad, to zoom smoothly; the button then shows the exact zoom, such as **137%**. Hold **Ctrl** or **⌘** and turn a mouse wheel on the canvas to step through the listed levels. When zoomed in, **two-finger drag on the canvas pans**; one finger still paints or erases. **Colors** keeps swap and screen look only.

### Resize the canvas

1. Open **Commands → Canvas size**.
2. Choose **Columns** and **Rows**. Each can be 1–40; a standard C64 screen is 40×25.
3. Inspect the preview and its count of painted cells that will be cropped.
4. Choose **Apply size**, or **Cancel** to keep the current size.

Resizing keeps the overlapping artwork at the top left. Applying both dimensions is one undoable edit, including any cropped cells.

## Keep an editable project

**Commands → Save a copy** offers the saving action supported by your browser. It saves a JSON project file containing the drawing, cell colors, animation settings, and drawing replay. Use **Open project** to resume editing on this or another device.

Only one **Save a copy** appears: it opens the share sheet when native file sharing is supported, and downloads the file otherwise. Both produce editable JSON files.

**Commands → New project** starts a blank 40 × 25 drawing (the full screen) with default colors and animation settings. If you have artwork, replay or unplaced text, confirm before replacing the automatic draft. Save an editable project first to keep a separate copy. **Undo** restores the previous drawing and settings; names stay outside drawing history.

If a saved drawing cannot be opened when the editor starts, it is kept. Choose **Commands → Download kept draft** to save it as a file.

**Commands → Rename** shows the project name. It starts with two words: an adjective followed by a noun, such as `electric-raven`, picked from a large built-in word pool so casual regeneration is unlikely to repeat. Edit it freely, or tap the refresh icon beside it to generate another name without changing your drawing. The name is saved in editable JSON project files and in this browser’s autosave draft; opening a project restores its name. Every download uses this name: editable JSON, SVG, PNG, text, binary data, GIF, video, frame ZIP and C64 PRG/D64. Animation downloads append movement, color, and backdrop effect ids (for example `scroll-x_color-wave` with `_` between effect ids), then pixel dimensions. A cycle count above one trip is added on that effect, as in `scroll-y-4x_color-cycle-8x`. One trip is left unmarked. Native programs and disks also include the machine slug (`c64`, `c128`, `c128-80`, `plus4`) and grid size. Characters unsuitable for filenames are replaced with underscores; trailing dots and spaces are removed. An empty name must be corrected before exporting.

Names are an export preference for the current page session, not part of the v3 drawing file or automatic draft. Renaming affects subsequent downloads; an export already running keeps the name captured when it started. A frame ZIP keeps its standard internal `project.json`, `timing.json` and numbered frame paths.

On devices that support file sharing, **Commands → Save a copy** opens the native share sheet. On iPad, choose **Save to Files** and select a folder. This is the saving action shown on supported devices. Canceling leaves your artwork unchanged. Download status means the browser received the request; check Downloads or Files to confirm the file was saved.

**Commands → Open text grid** opens a `.txt` glyph-grid file downloaded from the editor. It detects glyph-only or color text automatically, replaces the drawing, and supports Undo. Color text restores cell inks and background; glyph-only text uses the current brush ink and keeps the background. Text grids omit animation settings and replay; use an editable project to preserve those. Invalid files leave your work unchanged.

**Commands → Trace a reference image** places a semi-transparent PNG or JPEG over the canvas for tracing. The picture keeps its own shape. **Fit** shows the whole picture and leaves empty margins; **Fill** covers the whole canvas and crops the edges that do not fit. Adjust opacity, then **Apply as import**. The importer reads the picture at the glyph's own pixel size, stretches a flat photo's contrast, tries the most common colors as the project background, and picks the ink and the glyph shape that best match each cell. It fills in-between tones with the checkerboard glyph and reduces the yellow tint of lamp light. Neighboring cells settle near-ties together, so even areas stay one color. Plain paper stays empty, muted colors keep their hue, and thin dark type stays dark. It uses only graphics glyphs, never letters, digits, punctuation or card suits, so small text needs a bigger grid: a quote that is unreadable at 40 × 25 reads well at 80 × 45. The import is one undo step, which also restores the old background, and is not saved as a layer in the project file. **Remove overlay** dismisses the picture without changing art.

The editor also keeps **one automatic draft on this device**. Look for the check mark (✓) at the end of the line under the project name: it means your work is saved on this device. If saving fails, the words **Not saved** replace the check mark and the editor shows a backup notice.

- Download an editable project before clearing browser storage or changing devices. Browser storage may be cleared or unavailable, including in private browsing.
- Undo history lasts for the current session; it is not included in the project file.
- If several tabs edit the draft, the last tab to save replaces it.

The editor opens version 3 projects containing numeric glyph IDs across both source banks. Older projects, including version 2, are unsupported; this early-development format change has no migration. The new automatic draft is separate from the old one. Project files store glyph IDs and settings, without the ROM binary.

## Preview an animation

The animation tray has two sides. The left side lists everything that animates: your **Movement** effects, your **Color** effects, the **Backdrop**, and the length of the **Loop**. The right side shows the settings of the one you tapped. Movement, Color and Backdrop stack: glyphs move, cell inks change, and the shared background can step independently.

No setting opens a menu. Every choice applies at once and the tray stays open.

| Control | What it sets | How to use it |
|---|---|---|
| Buttons | A choice in words, such as a movement or a waveform | Tap the one you want |
| **− value +** | An amount, such as speed, wavelength or an angle | Tap **−** or **+** to step through the values |
| Arrow pad | A direction | Tap the arrow that points the way you want. Arrows a movement cannot use are dimmed |

1. Tap **Animation** beside **Play** in the top strip. The animation tray rises from the bottom of the picture. Tap **Animation** again, **✕**, or the picture to close it. A tap on the picture only closes the tray; it does not paint.
2. Tap **?** in the tray for the **Animation timing** help, which includes a glossary of generated frames, cycles, and exports.
3. Under **Movement**, tap **+ Add** and choose a movement. **Recent** shows eight; **Basics**, **Waves**, **Effects** and **3D** show the rest. The choices stay open so you can try several.
4. Tap **←** to see the movement's settings. **Change** brings the choices back, and **Remove** takes the movement away.
5. Under **Color**, tap **+ Add** and choose a color effect. For example, combine **Scroll** with **Rainbow wave**. Either one also works alone.
6. Tap **Backdrop** to animate the background behind the picture.
7. Set **Loop**, the length of the complete timeline: half a second to 12 seconds. It covers all effects, not only the backdrop beside it.
8. Set **Speed** for each effect from **1× through 16×** (1, 2, 3, 4, 5, 6, 8, 10, 12, 14, 16). It is how often the effect repeats in one loop. A higher speed does not change the length of the loop.
9. Press **▶** in the header to play.

The animation plays in a small **monitor** in the lower-right corner of the picture. You can keep drawing while it plays: every tool works, and new strokes appear in the monitor within one loop.

| To | Do this |
| --- | --- |
| Make the preview nearly fill the screen | Tap the arrows in the monitor's top-right corner. Tap them again, or press Escape, to shrink it. |
| See the animation over your picture | Hold your finger (or the mouse button) on the monitor. Let go to return to your picture. With a keyboard, focus the monitor and hold Space. |
| Pause or resume | Tap **❚❚** in the header, or **Pause** under the monitor. |
| Stop and put the monitor away | Tap **✕** under the monitor. |
| Keep the tray open while you draw | Tap the pin in the tray. The picture moves up to make room. Tap the pin again to let the tray close when you tap elsewhere. |

When the tray is open and not pinned, the monitor moves up above it so you can watch while you change settings. Only one tray is open at a time: opening **All glyphs** closes the animation tray, and the other way round.

If a setting cannot play (for example, too many cycles for a short loop), the monitor stays open with the picture dimmed and the reason under it. Change the setting, for example a longer **Loop duration**, and the animation starts again.

The animation never changes your picture. Playback pauses when the browser tab is hidden and stays stopped when a project is reopened.

| Effect | What you see |
| --- | --- |
| **Still drawing / Original colors** | Disable movement or color animation independently. |
| **Replay drawing** | Paint, erase, and repaint actions appear in recorded order. The finished picture holds for the last quarter of each cycle. |
| **Scroll** | The drawing wraps around in any of eight directions. Choose **Scroll direction**. Diagonal movement crosses one canvas width and height per cycle, following the canvas diagonal. A C64 or C128 40-column program glides one pixel at a time when color is **Original colors** and backdrop is off, and each step lasts long enough for the glide. A faster loop hops four pixels. Every step in the loop stays on screen for the same number of television frames, so the glide does not hesitate. One trip of a 12-second loop runs for about 12.8 seconds on the C64. Four trips of that loop still glide one pixel. The character move starts in the bottom border. Up left and down right copy color in one pass, so a 16×16 picture in those directions uses this player too. A picture whose color move does not fit that blank stays on the whole-cell program, as do the fastest loops, color animation, and backdrop. The GIF still steps whole cells. |
| **Wave rows / columns** | Rows or columns shift in a repeating wave. Choose its travel direction and waveform. On a diagonal, cells shift sideways across that diagonal. |
| **Diagonal wave** | Cells slide along a diagonal. Direction is Up left, Up right, Down left, or Down right. Bands bunch and spread as they pass. Waveform, Wavelength, and Height shape the slide. Glyphs and their inks move together. C64 programs play the same frames as the GIF. |
| **Column wave (DYCP-style)** | Scroll **left** or **right** while bending each column vertically (classic DYCP-style motion on this grid). Waveform, wavelength and height shape the bend. Stack any **Color animation** like Scroll or Sine scroller. C64 **procedural** PRGs need **Original colors** and no backdrop; otherwise export uses the sampled-frame player. |
| **Row blinds (FLD-style)** | Open and close blank gaps between your rows (stylized blinds, not hardware badlines). Height sets maximum gap depth; wavelength staggers gaps. Same color-combo and C64 rules as Column wave. |
| **Kaleidoscope** | The drawing scrolls, wrapping, inside one segment of the canvas, and the other segments show its mirror images, meeting at the center. **Mirrors** chooses **Four-way**, **Left and right**, or **Top and bottom**. **Direction** has eight choices. Directional glyphs such as arcs, corners and triangles switch to their mirrored partners so shapes line up across the mirror; letters and other glyphs without a partner keep their shape. Stack any **Color animation**. C64 programs play the same frames as the GIF. When a large Kaleidoscope does not fit the standard C64 player, the program stores the drawing once and builds each frame from it, so a full 40 × 25 canvas fits; the readiness panel then names the **Kaleidoscope** player. This player is for C64 programs with **Color animation** and **Backdrop** off, drawn only with glyphs from the uppercase and graphics set. |
| **Page flip** | Rows or columns turn over like cards in a wave, show their back face, then turn back. A strip seen edge-on shows as a line. **Flip**: Rows or Columns. **Back**: Inverse (reverse video; gaps become solid blocks) or Mirror (the drawing reflected across the flip direction; each glyph keeps its shape). **Stagger** spreads the wave; at 0% every strip turns together. Plays on a stock C64. |
| **Game of Life** | The drawing erodes under Game of Life rules, then the same generations play backwards so it regrows into your drawing. Every visible glyph is alive (spaces count as empty); a newborn cell copies the most common glyph and ink around it. **Life rule**: Conway (erodes, often to a small remnant), HighLife (adds wandering replicators), or Maze (grows corridors). **Generations** sets how far it runs (10% = 4, 100% = 32). |
| **Reassemble** | Every glyph leaves its place, rests apart, then flies home and settles. **Scatter style**: Scatter (random spots on the canvas), Explode (out past the edges), or Gather (into the center). **Stagger** sets how far apart glyphs leave and land. Glyphs keep their inks; when two meet, the one nearer home shows. |
| **Screen melt** | Columns slide out of the picture one after another, speeding up as they fall, then drop back into place from the other edge. The loop holds the drawing, melts it, shows a brief empty screen, and returns. **Melt direction** is Down or Up. **Drip pattern** sets which columns go first: **Drips** (neighbouring columns start close together, like dripping paint), **Sweep** (left to right), **Center first**, or **Edges first**. **Stagger** sets how far apart the first and last columns start. Glyphs keep their inks; nothing wraps. Stack any **Color animation**. C64 programs play the same frames as the GIF. When a dense melt is too slow for the standard C64 player, the program stores each column once and moves it into place for each frame, so a full 40 × 25 melt plays in a 2-second loop; the readiness panel then names the **Screen melt** player. This player is for C64 programs with **Color animation** and **Backdrop** off, drawn only with glyphs from the uppercase and graphics set. A 1-second loop can still be too fast; the Native program tab says so. |
| **Ripple** | Waves radiate from the canvas center, shifting glyphs and their inks. Choose waveform, wavelength and height in Movement. The center stays fixed; edges can move out of view. |
| **Sine scroller** | Scroll the whole drawing while bending it along a sine wave. Choose any of eight directions. Diagonal travel crosses one canvas width and height per cycle, bending perpendicular to that path. Movement → Height controls the bend; Wavelength controls its spacing. Glyphs and their inks move together. |
| **Bouncing logo** | Move the occupied part of the drawing around the canvas. Leave empty margins for travel. Movement → Travel sets how far it moves. |
| **Stretching logo** | Squeeze and release the occupied area horizontally and vertically. Movement → Squeeze sets the amount. Whole C64 glyphs stay intact; shrinking can skip cells. |
| **Perspective floor** | Repeat the drawing through depth. **Still horizon** keeps the top of the picture as you drew it: top edge, 1/8, 1/4, 3/8, or 1/2 of its height. The floor starts under that line and repeats the rows below it. Leave those top rows empty for open sky. |
| **Curved road** | Texture a widening road with looping bends; the sides stay empty. |
| **Tunnel flight** | Wrap artwork around a tunnel and move through its depth; the central opening stays empty. |
| **Rotating cube** | Wrap the drawing around six faces of a tumbling cube. |
| **Spinning globe** | Wrap the drawing around a tilted rotating sphere. |
| **Rolling drum** | Roll the drawing around a cylinder with textured end caps. |
| **Space warp** | Sparse glyphs approach or recede through depth. Choose **Depth travel**; near glyphs cover distant ones. Glyphs stay whole. Objects can pop as their depth wraps. |
| **Parallax** | Move each ink, or each glyph, as its own layer. Direction uses the eight scroll directions. Spread holds the lowest group and lets later groups travel 1, 2, or 4 extra cells, or Together moves them as one. Opposite reverses every other layer. Two line glyphs make a moiré. A two-ink checker makes a chessboard. Empty cells stay put. |
| **Patterned wipe** | Reveal, hold, then hide the drawing. Choose Wipe direction and a Diagonal, Checkerboard or Blinds pattern. |
| **Plasma field** | Intersecting color waves flow across occupied cells. Color → Direction, Waveform, Height and Cycles / loop shape the field; Sine is the starting waveform. Glyphs and the shared background stay unchanged. |
| **Raster-style bars** | Blue/cyan/white bands move across occupied cells. Color → Direction, Waveform and Height shape the bands. Empty cells and the shared background stay unchanged. |
| **Inverse pulse** | Under **Color animation**: glyphs alternate with their inverse slots. Stacks with movement (for example Scroll + Inverse pulse). |
| **Color cycle** | Each cell cycles through all 16 inks, starting with its original color. |
| **Rainbow wave** | Bands of eight C64 colors change the ink. Choose a cardinal or diagonal direction and a waveform. Glyphs remain stationary with **Still drawing**. |
| **Bonfire** | Build rising, tapering flames using the drawing’s glyphs and inks as texture. Even one painted cell supplies the texture; empty drawings stay empty. Pair with Bonfire colors for a fire palette. |
| **Bonfire colors** | Apply flickering brown/red/orange tips and yellow-white cores to occupied cells. Works independently of movement; the shared background stays fixed. |
| **Warm glow** | Ink moves through brown, orange, red, light red, yellow, and white, then back. |
| **Backdrop** | Paints the paper behind glyphs with any ramp except Backdrop and Inverse pulse: color cycle, warm glow, rainbow wave, raster-style bars, plasma field, or bonfire colors. **Direction**, **Waveform**, **Wavelength**, and **Height** shape those bands and are independent of **Color** wave controls, so stacked cell and backdrop waves do not share one knob. **Play direction** is forward or reverse along the ramp. On a C64 or C128 40-column animation, the border and the background can change in eight bands down the screen. If that program does not fit, the download keeps the whole-frame player. On C128 80-column the border matches the background. Cell glyphs and inks stay as the movement effect left them. |

Movement carries each cell’s ink with its glyph. Color animation then changes the resulting ink; Rainbow wave uses the cell’s new position. **Backdrop** steps the shared background on its own cycle rate, and can run together with movement and cell color. Still-image downloads use the original drawing, even when an animation is paused.

For example, an **8-second loop** with **4× movement** and **8× color** repeats movement every 2 seconds and color every 1 second. Both return to their starting phase at the loop boundary. Video repetitions still count complete 8-second loops.

Faster rates use fewer intermediate positions or colors per cycle. Increase loop duration for more detail. Very short loops cannot represent every high cycle rate reliably. If a warning appears, increase **Loop** or lower **Speed**. Preview and animation downloads wait for a supported combination instead of silently skipping whole cycles. Repeated replay completes and holds the finished drawing within each cycle.

### Animate part of the picture

Movement and color can each play in their own part of the picture. For example, scroll the credits line, cycle the colors of the logo, and leave the rest still.

1. Tap **Animation**, then tap an effect under **Movement** or **Color**.
2. Beside **Plays in**, tap **Marked area**. The tray closes, and a marking bar covers the top strip.
3. Drag a box over the cells to animate. They play in place as soon as you let go.
4. Tap **Done**. The tray returns, and the small map beside the effect's name shows its area.

If you already have a selection from **Select**, step 2 uses it as the area straight away.

| Control | What it does |
| --- | --- |
| **Whole picture** / **Marked area** | Switches between the two. **Whole picture** keeps your marks for later. |
| **Edit area** | Opens the marking bar again. |
| **Box** / **Brush** | Mark with a rectangle, or paint cells one by one. |
| **Add** / **Remove** | Choose whether a drag marks cells or unmarks them. |
| **Copy from…** | Lists your other areas. Tap one to use the same cells here. Narrow screens show **Copy**. |
| **Clear** | Removes every mark. |
| **Pause** / **Play** | Stops or starts the animation while you mark. |

- **Edges.** Movement wraps inside its area. Marked places that do not touch each move on their own. A color effect runs across the whole picture and shows only in the marked cells.
- **Outlines.** While the tray is open, a line shows the area of the effect you tapped. While you mark, the area you are marking is bright with a white line and a white label, and the rest of the picture dims. Every other area shows as a see-through fill in its effect's color, the same as the small map on its row. The line is solid for movement, dashed for color. The lines are never part of your artwork or downloads.
- **Move an area.** Drag its white label. The area stops at the edge of the picture.
- **Edit another area.** Tap its label. You do not need to tap **Done** first.
- **Backdrop** always covers the whole screen.
- **Undo.** Each mark, move or copy is one step.
- **Keyboard.** Arrow keys move a cell cursor. Press Enter to start a box and again to finish it; with **Brush**, Enter marks one cell. Shift and an arrow key move the whole area by one cell. Escape cancels a drag, then closes the bar.
- **C64 programs.** **Scroll** in an area moves one character at a time, as in the preview. Smooth scrolling needs the whole picture.

### Use different effects in different areas

A picture can hold up to four movements and up to four color effects. For example, wave the logo, scroll the credits line, and leave the rest still.

1. Tap **Animation**. Choose the first movement as usual.
2. Under **Movement**, tap **+ Add**.
3. Choose a movement. The marking bar opens. Drag a box over the cells for it, then tap **Done**.
4. Tap **+ Add** again for more, up to four. Each row shows the movement's name and a small map of its area.

- **Each movement keeps its own settings.** Tap its row to see and change it. **Edit area** marks its cells again.
- **Where areas overlap,** the movement lower in the list shows.
- **Added movements always play in an area.** Only the first can play on the **Whole picture**, and only the first offers **Replay drawing**.
- **To remove a movement,** tap its row, then **Remove**. Later rows move up to fill the gap.
- **Programs for a real computer.** With more than one movement, **Scroll** moves one character at a time, as in the preview.

Color effects work the same way, with **+ Add** under **Color**.

- **Added color effects always play in an area.** Only the first can cover the **Whole picture**.
- **Where color areas overlap,** the color effect lower in the list shows.
- **Movement and color are separate.** A cell can be in a movement area and a color area at once.
- **Changing the computer** removes color effects the new computer does not have. Undo brings them back.

### Try the intro effects

For **Bouncing logo**, draw a small logo with empty space around it. Playback centers its travel within the canvas; a full-canvas drawing has no room to move. **Travel** ranges from 10% to 100% of the available space.

**Stretching logo** keeps the occupied area in its original position. At **100% Squeeze**, it shrinks to about half width and half height at different points in the loop. At 10%, the change is small. It resamples whole cells, so small details can disappear temporarily and narrow artwork may look unchanged.

For **Starfield**, scatter small glyphs across the canvas. The effect uses those glyphs and their inks as stars, with three wrapping depth layers. Each layer completes one, two or three crossings per movement cycle. It uses your artwork rather than adding random stars.

**Patterned wipe** starts hidden, reveals the complete drawing, holds it, then hides it again. **Wipe direction** uses eight choices (including diagonals) so the sweep starts from the chosen corner; **Diagonal** pattern on cardinals still blends both axes. Checkerboard and Blinds follow the same direction. All four intro effects can combine with any color animation.

### Try the 3-D objects

Choose **Rotating cube**, **Spinning globe**, or **Rolling drum** under **Movement**. Start with a colorful pattern or a picture with a border, preferably on a 40 × 25 canvas. Small canvases show only a coarse silhouette.

Use **Camera distance** to move closer or farther away, **Camera orbit** to circle the object, and **Camera elevation** to look from above or below. Very close views can crop the object at the canvas edges. **Camera motion** defaults to **Fixed**. Choose **Orbit once per movement cycle** to circle the spinning object from the selected starting angle. Choose **Move in and out** to move toward the object and back, or **Orbit and move in and out** to combine both. At **Very close**, the camera moves back first. Each move starts and ends at your chosen distance, and exports use the same motion as the preview.

The drawing becomes the surface texture; glyphs remain whole and keep their inks. The nearest surface hides the back, even where the texture is empty. Empty texture cells show the background. Fine details may disappear as the surface turns. No shading changes your chosen colors.

Use **Loop** and **Speed** to set the pace, and combine with any **Color animation**. Each movement cycle returns to its starting orientation. These effects share the preview and animation download frames, including C64 output subject to its existing memory and timing limits. Your original artwork never changes.

### Shape a wave

Wave controls appear only when their effect is selected. Sine scroller uses a fixed sine curve and exposes travel direction, movement height and wavelength. Raster-style bars and Plasma field expose the same color direction, waveform, height and wavelength controls as Rainbow wave. Movement, Color, and Backdrop each have their own wave direction and waveform when relevant; Color waves recolor glyph inks, Backdrop waves pattern the paper. **Direction** is where the pattern travels. For **Wave rows / columns**, Up/Down shifts rows sideways and Left/Right shifts columns vertically. **Diagonal wave** uses only the four corner directions, and cells slide along that corner.

| Waveform | How it changes |
| --- | --- |
| **Sine** | Smooth, rounded motion |
| **Triangle** | Even rise and fall |
| **Square** | Switches between two levels |
| **Sawtooth** | Rises steadily, then jumps back |
| **Reverse sawtooth** | Falls steadily, then jumps back |

**Wavelength** changes the spacing between waves. Movement, Color, and Backdrop each have their own setting where wave controls appear: **10%, 25%, 50%, 75%, or 100%**. **50% matches the original appearance; 100% is twice as long**, and 25% is half as long. Shorter wavelengths fit more waves into the same area. This changes spacing independently of height and cycles per loop. Movement wavelength applies to Wave rows / columns, Diagonal wave, Column wave, Row blinds, Sine scroller and Ripple; color wavelength applies to Rainbow wave, Raster-style bars and Plasma field; backdrop wavelength applies to backdrop ramps on the paper. Existing projects start at 50%.

**Movement → Height** sets movement distance to **10%, 25%, 50%, 75%, or 100%** of the expanded movement range. At 100%, the maximum distance is twice the previous range; 50% matches the previous range. Height changes distance independently of direction, waveform, loop duration and cycles. **Color → Height** offers the same percentages for **Rainbow wave** and **Raster-style bars**, independently of movement and backdrop. **Backdrop → Height** does the same for paper bands behind glyphs. At 100% it uses the full ramp excursion; lower heights narrow it. Color cycle and Warm glow do not use waveforms and have no height control. Low color heights may hold a single color.

Character movement uses whole cells, so even smooth waveforms appear stepped on a small grid. Low heights can round to no movement on small canvases. Short wavelengths can repeat the same sampled phase on small grids, producing stripes or little visible variation. Color waveforms choose from eight palette inks. A square color wave switches between two ramp positions.

Settings apply to preview, GIF, video, PNG frames, and C64 animation programs, and are saved with the editable project.

Raster-style bars color the artwork at character-cell resolution; they do not change the background on individual display scanlines. Combine them with Sine scroller for moving artwork and color bands together. As with other effects, C64 output remains subject to memory and timing checks.

### What replay records

New strokes are recorded automatically. Replay follows their order at the selected cycles-per-loop rate; it does not reproduce the pauses you took while drawing.

Imported artwork without a recording, patterns, and resized canvases reveal in grid order: left to right, then down. After 20,000 cell changes, the recording is condensed to a reveal of the current picture. Undo/redo retain the matching recording.

Long recordings use selected points from the recording instead of showing every change as a separate frame. The editor creates effects and drawing replays; it does not provide a manual frame timeline.

## Download artwork

Open **Download artwork**, choose a tab and format, then use its **Download** button. Scroll-family movements (**Scroll**, **Sine scroller**, **Column wave**) show extra guidance on the **Animation** and **Native program (PRG)** tabs when those effects are selected in **Animation** settings. The preview shows output dimensions in pixels and, for animations, duration and frame count. Editing grid lines are omitted.

In **Animation**, use **Play preview** to watch the selected animation directly in the download panel. It plays only there; the drawing behind the panel stays still, and closing the panel stops it. **Stop preview** resets it to the first frame. The same control appears in **C64 data** when **Selected animation** is chosen. The C64 preview uses the drawing’s background color; it previews the animation in the browser, not C64 execution speed.

| Goal | Tab and format | Result |
| --- | --- | --- |
| Share a still picture | **Image → PNG image** | A still image at 16, 32, 64, or 128 pixels per cell |
| Scale a picture | **Image → SVG vector** | Shapes that scale without blurring |
| Share a repeating animation | **Animation → Animated GIF** | An animation that loops continuously |
| Save a video with a set duration | **Animation → Video (MP4 / WebM)** | A silent clip with 1–100 complete loops |
| Edit frames elsewhere | **Animation → PNG frames (.zip)** | Full PNG images, timings, and an editable project |
| Run artwork on a C64 | **C64 data → C64 program** | A runnable still or animation, as a `.prg` program or `.d64` virtual disk |
| Work with glyph data | **C64 data → Raw bytes & text** | Text, two-byte glyph IDs, or separate color bytes |

Image backgrounds can use the canvas color, white, black, or transparency. Animation backgrounds can use the canvas color, white, or transparency. **Video uses the canvas color when Transparent is selected.**

GIF, video, and frame ZIP share resolution choices of 8, 16, or 32 pixels per cell. PNG frames preserve exact pixels; video compression may slightly change colors and edges.

**Colors → Screen** can show the picture on a monitor, a television, a green monitor, or an amber monitor. Monitor and television keep the painted colors, with thin scanlines, a little phosphor, and a slight color edge. Green and amber are one phosphor: a bright ink stays bright and a dark ink stays dark, and the original hues are gone. None leaves the picture alone. PNG, GIF, video, and frame ZIP match that choice. SVG, PRG, and disk images stay the clean drawing.

### Video repetitions

In **Animation → Video (MP4 / WebM)**, set **Video repetitions (total loops)**. One plays once; the maximum is 100.

For example: **2 seconds per loop × 5 repetitions = a 10-second video**.

The editor prefers H.264 MP4 and uses VP9/VP8 WebM when needed. If the browser cannot encode video, use GIF or PNG frames. Videos contain no audio and require no camera, microphone, or screen-recording permission.

Repetitions change the video file only. GIF and preview looping, and the frame ZIP’s one-loop timeline, keep their existing behavior.

### While a file is being prepared

Animation downloads show a progress bar and frame counter (for example `Rendering GIF: 3 / 48`) and provide **Cancel export**. You can close the download panel and keep drawing. Each export uses a copy of the artwork and settings from when it started.

Tap the same animation Download button again to reuse the completed file. Changing artwork or output settings makes the editor prepare a new file. Canceling or failing to prepare a file preserves the previous completed download.

### Use a frame ZIP

Keep these files together:

| File | Purpose |
| --- | --- |
| `frames/frame-0001.png`, and later numbers | Complete images in playback order |
| `timing.json` | Dimensions, glyph encoding, colors, loop duration, and each frame’s start time and duration |
| `project.json` | Editable artwork captured when export started |
| `README.txt` | Instructions for the frame sequence |

Frame durations can differ, especially during the final hold in replay. Use `timing.json` when importing frames into another tool. Giving every frame the same duration can change the animation’s timing.

### Run a C64 program

1. Choose **Download artwork → C64 data**.
2. Set **C64 program** to **Still drawing** or **Selected animation**.
3. For animation, set **C64 repetitions**: 0 repeats continuously; 1–100 plays that many loops and holds the last frame.
4. Choose **C64 file format**: **Program (.prg)** for a direct program, or **Disk image (.d64)** for a virtual 1541 floppy containing that program.
5. Leave **Expanded memory** at **None** for the standard player. See [Use a RAM Expansion Unit](#use-a-ram-expansion-unit) for large animations.
6. Use the Download button. Load the program in a standard C64 emulator or transfer it to your C64, then `RUN`. For a D64, attach the disk as device 8, type `LOAD "*",8,1`, then `RUN`.
7. Press **RUN/STOP** to exit.

The program uses your cell colors and canvas background. **Scroll** with original colors and no backdrop can glide one pixel at a time, or hop four pixels when the loop is faster. Every step in the loop stays up for the same number of television frames. One trip of a 12-second loop runs for about 12.8 seconds on the C64, and four trips of that loop still glide one pixel. The character move starts in the bottom border. Up left and down right copy color in one pass, so a 16×16 picture in those directions uses this player too. A canvas whose color move does not fit that blank, or whose loop is faster still, stays on the whole-cell program. **Backdrop** animation can change the border and background in bands down the screen. Other effects keep the whole-frame player. Graphics-only source-bank-0 artwork uses the C64’s own character ROM. Mixed-bank artwork includes a RAM character set containing the patterns it needs. C64 output allows at most **256 distinct patterns across the entire animation, including a blank**. This limit does not apply to images or videos. Drawings must fit within 40×25 cells. Smaller drawings and animations are centered on the C64 screen. Large or very fast animations may exceed memory or processing limits; the exporter explains what to change.

The player has automated CPU checks. The original ROM-backed path also has full PAL/NTSC VICE checks for representative stills, animation, and disk loading; full-machine verification of the new mixed-bank RAM path and physical C64 checks remain open. See the [C64 output guide](docs/c64-output.md) for loading instructions and timing limits.

### Use a RAM Expansion Unit

A **RAM Expansion Unit (REU)** is a Commodore cartridge with extra memory (1700, 1764, 1750, or a compatible device such as an Ultimate cartridge or VICE’s emulated REU). With **Expanded memory → REU**, every frame is stored in the REU, so animations that are too large for the standard player, such as a full-screen **Kaleidoscope**, can still play.

1. Set **Commands → Machine** to **Commodore 64**. The REU player runs in C64 mode, so a C128 can run it after `GO64`.
2. In **Download artwork → Native program (PRG)**, set **Expanded memory** to **REU**. The file format switches to **Disk image (.d64)**, because the frames load from disk.
3. Check the readiness panel. It lists the REU bytes, the smallest REU that holds them, the disk blocks used (664 fit on one disk), and which player the disk will hold (see the table below).
4. Download the disk. It holds `ANIMATION` and frame files `F00`, `F01`, ….
5. With the REU attached, type `LOAD "ANIMATION",8` and `RUN`. The player loads the frame files into the REU, then plays. Without an REU it prints `REU NOT FOUND` and returns to BASIC.

The editor picks the player that makes the smaller disk. You do not choose it.

| Readiness panel says | What the disk holds |
| --- | --- |
| **Player → Smaller frames.** | Only what changes from one frame to the next. Long or busy animations need roughly half the REU memory and disk space. RUN/STOP can take up to one frame to respond. |
| **Player → Whole pictures.** | Every frame as a complete picture. Used when storing changes would not be smaller. |

Both play at the editor's timing.

**If the animation still does not fit**, the editor tries it at 30 frames a second, and then at 20. It does this only when the animation cannot be made to fit otherwise, and the readiness panel says so on a line that starts **Frame rate:**. The loop keeps its length; it has fewer, longer frames. The same rule applies to **C128 extra RAM**.

Limits: one character set per animation (mixed sets need the standard player), up to 40 × 25 cells, one D64 disk. Checked in VICE (PAL and NTSC, emulated disk drive); real-hardware checks are still to come. See [C64 output](docs/c64-output.md#use-a-ram-expansion-unit-reu).

### Use the C128's extra RAM

A C128 has 128 KB of RAM. **Expanded memory → C128 extra RAM** puts every frame in the RAM the standard program does not use, with no cartridge. It holds 48 different full-screen pictures, so a full-screen **Kaleidoscope** plays on a stock C128.

1. Set **Commands → Machine** to **Commodore 128 (40-col)**.
2. In **Download artwork → Native program (PRG)**, set **Expanded memory** to **C128 extra RAM**. The format switches to **Disk image (.d64)**.
3. Check the readiness panel: which player the disk will hold, bytes used of about 96 KB, how long a frame takes to draw, and disk blocks.
4. Download the disk, then on the C128 type `DLOAD "ANIMATION"` and `RUN`.

The editor picks the player. You do not choose it.

| Readiness panel says | What the disk holds |
| --- | --- |
| **Player → Whole pictures.** | Every different frame as a complete picture: up to 48 full-screen pictures, each drawn in about 50 ms. |
| **Player → Smaller frames.** | Only what changes from one frame to the next. More frames fit, and a frame with few changes appears sooner. Used when whole pictures do not fit, or when it is smaller and no frame draws more slowly. |

Keep **None** for animations that already fit: the standard program is smaller for them. Same limits as the REU option, and the same testing status (VICE PAL and NTSC; real hardware still to come). See [C64 output](docs/c64-output.md#use-the-c128s-extra-ram).

**In 80 columns:** on **Commands → Machine → Commodore 128 (80-col)**, the same option plays full-screen animations, such as the **Complex abstract** example. Both character sets can be mixed. The editor again picks the player:

| Readiness panel says | What the disk holds |
| --- | --- |
| **Player → Smaller frames.** | Each different row change once. Used for most animations. |
| **Player → Whole pictures.** | Up to 24 different 80 × 25 pictures. Used when the animation has more than 256 different pairs of character and color, or when this makes the smaller disk. |

The 80-column screen is slow to draw: a busy full screen takes about 60 to 90 ms. Two lines in the panel tell you what that means for your animation:

- **Frame rate:** the editor lowered the rate, to as few as 15 frames a second, so that the frames are drawn in time.
- **Timing:** some frames appear a little late, never by more than about 0.15 seconds. The animation catches up.

If the animation is too busy even then, the panel warns that frames play late. You can still download it, but it plays more slowly than in the editor. Use a longer loop or a smaller canvas.

To play it, type `DLOAD "ANIMATION"` and `RUN`. The player switches to 80 columns if needed, and back at exit.

### Use a Plus/4 memory expansion

The Plus/4 has no REU. Its extra memory comes from an internal board; the editor supports the **Hannes 256 KB** board. It is a rare hobbyist part, and the VICE emulator includes it. **Expanded memory → Plus/4 256 KB expansion** stores the frames there, so animations too large for the standard program can play.

1. Set **Commands → Machine** to **Commodore Plus/4**.
2. In **Download artwork → Native program (PRG)**, set **Expanded memory** to **Plus/4 256 KB expansion (Hannes)**. The format switches to **Disk image (.d64)**.
3. Check the readiness panel. It lists the bytes of frames, the disk blocks used (664 fit on one disk), and how much of its time on screen the slowest frame needs to draw.
4. Download the disk and attach it as device 8.
5. Type `LOAD "ANIMATION",8` and `RUN`. The player loads the frame files into the expansion, then plays. RUN/STOP exits. Without the expansion it prints `MEMORY EXPANSION NOT FOUND` and returns to BASIC.

The player stores only what changes between frames, as the standard Plus/4 program does, so drawing speed is about the same. One disk holds about 165 KB of frames, nearly three times the standard program. If the animation does not fit, or changes more than the Plus/4 can draw in time, the editor tries 30 frames a second and then 20, and the readiness panel says which it used.

Tested in VICE only (`xplus4`, PAL and NTSC); no physical board has been tried. The Hannes 1 MB and 4 MB boards use the same control and should work. The Csory 256 KB board works differently and is not supported. See [C64 output](docs/c64-output.md#use-a-plus4-memory-expansion).

## C64 terms and data

You can skip this section for ordinary drawing and image downloads.

| Term | Meaning here |
| --- | --- |
| **Glyph** | One 8×8 character image |
| **Cell** | One position in the canvas grid |
| **ROM** | Read-only memory; the original C64 stores its character patterns here |
| **Character set / bank** | One collection of 256 glyphs |
| **Screen code** | A number selecting a glyph in the chosen bank |
| **Glyph ID** | An editor atlas slot, 0–511: source bank × 256 + screen code |
| **PETSCII** | A separate C64 text encoding; screen-code bytes are not PETSCII bytes |
| **Row-major** | Left to right across the top row, then each row below it |
| **Inverse glyph** | A glyph from the inverse half of the character set; actual source slots are preserved |

### Text and binary formats

- **Glyph-ID text:** a labeled grid with dimensions. Enable **Include colors in text** to preserve cell inks and background as well as glyph IDs and empty cells.
- **Glyph IDs (.bin):** two bytes per cell, little-endian, in row-major order. Empty cells use `FFFF`. These are not native C64 screen bytes or PETSCII bytes.
- **Color RAM (.bin):** one foreground color index, 0–15, per cell, including empty cells. Pair it with the glyph-ID file.

Binary files omit dimensions and a C64 load address. Glyph-ID files also omit colors. Use the editable JSON project to preserve the full drawing and replay.

### Use the binary files on a C64

The two `.bin` files describe a **still picture**. They are data, not runnable programs, and contain no animation timing.

See [Use your artwork on a Commodore 64](docs/c64-output.md) for the file contents, an emulator reference workflow, and runnable still/animation `.prg` downloads.

### Labeled text example

```text
# PETSCII-GLYPHS 1 2 2
100 0A0
-- 180
```

The header gives **format version, columns, and rows**. Here it means version 1, two columns and two rows. Each cell chooses its own source-bank glyph.

Each row must have one space-separated token per column:

- Three hexadecimal digits, such as `000` or `180`: a glyph ID, at most `1FF`.
- `--`: an empty cell.

To copy or download colors too, open **Download artwork → C64 data → Raw bytes & text** and check **Include colors in text**. Version 2 adds a hexadecimal background index to the header and a colon plus ink index to every cell:

```text
# PETSCII-GLYPHS 2 2 2 6
100:F 0A0:0
--:7 180:2
```

On VIC and VDC machines, color indices run from `0` to `F` (0–15). On Plus/4 the same checkbox writes version 3, with two hex digits from `00` to `78` (TED indices 0–120):

```text
# PETSCII-GLYPHS 3 2 1 50
0A0:50 --:00
```

Empty cells retain their ink index. Paste any of these versions into the text box and choose **Import text**; the header determines the format, independently of the checkbox. A version 2 grid opened on Plus/4 is remapped onto TED. A version 3 grid opened on a VIC or VDC machine is remapped onto that machine’s 16-color palette. Color text restores the background and cell inks, while leaving the brush ink unchanged. Glyph-only text uses the current brush ink and keeps the current background. One **Undo** restores the previous drawing. Use an editable JSON project to retain animation and replay settings.

An empty cell differs from a deliberately placed space glyph (ID `020` in hexadecimal). Import checks the whole document before changing the drawing. The older PETSCII-GRID format is unsupported.

## If something does not work

| What you notice | Next step |
| --- | --- |
| C64 glyphs are unavailable | Open **All glyphs → Character options → Reload C64 glyphs**. Numeric codes are retained. Reload glyphs to resume drawing. |
| A backup notice appears | Use **Commands → Save a copy**. |
| An animation download does not start | Tap its Download button again to reuse the completed file. |
| Video encoding is unavailable | Choose GIF or PNG frames. |

Image export waits for C64 glyph data rather than omitting unavailable glyphs. Text, JSON, and glyph-ID files can still preserve numeric IDs.

Physical iPad finger gestures and Files/Photos handoffs still need testing on a real device.

## Develop or maintain the editor

Start with [agents/project.md](agents/project.md) for project rules, [AGENTS.md](AGENTS.md) for how work is done here, and the [maintainer reference](docs/maintainer-reference.md) for file formats, rendering, timing, glyph provenance, and export requirements.

Tests need Node.js/npm, Python 3 with the py65 CPU emulator, and FFmpeg with `ffprobe`. GitHub Actions uses Node.js 22.

For every suite, including iPad WebKit, the drawing agent and the VICE emulator checks, follow [Set up the tests](docs/test-setup.md).

Run from the repository directory:

```sh
npm ci
npx playwright install --with-deps chromium webkit
python3 -m pip install py65==1.2.0
```

Install FFmpeg with your platform’s package manager, then run:

```sh
npm test
```

Playwright tests desktop Chromium and Chromium at iPad landscape and portrait sizes on every run. A focused set of engine-sensitive tests runs on iPad WebKit weekly and on request (PR label `ci: webkit`); release tags run everything on WebKit. Tests inspect downloaded files, pixels, timing, saved projects, touch input, and undo/redo. Video checks decode output independently with FFmpeg/FFprobe. C64 checks execute downloaded PRGs with py65, using simulated KERNAL calls and a clock. Use a Python virtual environment if your platform requires one.

`CHROMIUM_EXECUTABLE_PATH` can select a local Chromium executable. Standard development and CI use Playwright’s browser builds and the committed npm lockfile.

## Other documentation

- [Planned work](docs/roadmap.md): completed animation/player milestones and requested follow-ups.
- [Draw with an AI agent](agents/petscii-preview/README.md): let Cursor or Claude Code draw, animate, and export projects through the petscii-preview MCP server.

- [C64 output guide](docs/c64-output.md): raw binary files and runnable still/animation programs.
- [Maintainer reference](docs/maintainer-reference.md): implementation contracts and source references.
- [Interface languages](docs/localization.md): how to see the German draft and how translations are stored.
- [Set up the tests](docs/test-setup.md): what to install and which command runs each check.
- [Architecture overview](docs/architecture.md): module map and data flow.
- [Physical device checklist](docs/physical-device-checklist.md): manual phone/iPad verification steps.
- [UI review](docs/ui-review.md): layout decisions, implemented changes, and follow-ups.
- [Raskin UI review, November 2026](docs/ui-review-raskin-2026-11.md): current findings and proposed fixes.
- [Audit history](AUDIT.md): earlier findings and results from each development stage.
- [Credits](CREDITS.md): the people and projects the editor builds on.
- [Bundled dependencies](vendor/README.md): versions, build fingerprints, and licenses.
- [Project license](LICENSE): BSD 3-Clause terms for the project code.
