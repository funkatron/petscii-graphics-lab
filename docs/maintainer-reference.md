# Maintainer reference

Use this document when changing rendering, project files, animation, exports, or workspace behavior. The requirements here supplement [AGENTS.md](../AGENTS.md).

For drawing instructions, start with the [user guide](../README.md).

## Find the relevant requirements

| Working on | Read |
| --- | --- |
| Glyph loading, rendering, or saved files | [Built-in glyphs](#built-in-glyphs-and-project-files) |
| Preview, replay, GIF, ZIP, or video | [Animation and export](#animation-and-export) |
| Download buttons and cached files | [Download actions](#download-actions) |
| Animated colors | [Color cycling](#color-cycling) |
| Panels, controls, or resizing | [Workspace navigation](#workspace-navigation); [UI review — where controls belong](ui-review.md#where-controls-belong) |
| Brush and cell colors | [C64 colors](#c64-colors) |
| Machine modes, display palettes, Plus/4 TED, chrome | [Machine modes design](machine-modes.md) |
| Application chrome layers (System / Project / Editor) | [UI review](ui-review.md#where-controls-belong); [`.cursorrules/app-like-ui-ia.md`](../.cursorrules/app-like-ui-ia.md) |
| Source data and rebuilding glyphs | [Glyph provenance](#glyph-provenance-and-rebuilding) |
| Agent drawing server (MCP) | [MCP server](#mcp-server-agentspetscii-preview) |

## Terms used here

- **Glyph:** one 8×8 character image.
- **ROM:** read-only memory; the original C64 character patterns live here.
- **CI:** the automated checks run by GitHub Actions.
- **Bank / character set:** one collection of 256 glyphs.
- **Screen code:** the number selecting a glyph within a bank.
- **PETSCII:** a separate C64 text encoding. Screen-code files are not PETSCII streams.
- **Row-major order:** left to right across each row, starting at the top.
- **Snapshot:** a copy of artwork and settings taken before export work starts.
- **Raster:** an image represented by pixels.
- **Indexed palette:** a color table; each pixel stores an entry number.
- **Frame:** one still image in an animation.
- **Codec:** the method used to encode or decode video.
- **Encoder backpressure:** waiting for the encoder to accept a frame before sending more work.
- **Muxer:** the component that packages encoded video into an MP4 or WebM file.
- **Atomic validation/publication:** accept the whole input or publish the completed output; do not leave a partial result.
- **Asynchronous work:** work that can finish later while the editor remains usable.
- **Tree-shaken bundle:** a packaged module with unused code removed.
- **Blob URL:** a temporary browser address for a generated file.
- **Centisecond:** one hundredth of a second; GIF timing uses this unit.
- **CDN:** an external content-delivery service. Bundled encoders do not need a runtime CDN request.
- **WebAssembly (WASM):** a browser code format; the video exporter uses native browser encoding instead.
- **CRC:** a checksum used to detect damaged archive entries.

## Built-in glyphs and project files

- **Built-in source.** The editor is a ready-to-draw C64 graphics tool. Both character sets and inverse slots load from **`assets/c64-glyphs.svg`**. There is no ROM-import or ROM-storage workflow. The project owner explicitly deprioritized experimental custom-project backward compatibility; do not reintroduce that complexity by default.

- **Asset contents.** The project owner requested converted SVG artwork without the original ROM binary. The sheet contains 512 vector symbols (IDs such as `c64-0-64`) plus a viewable 16-column, 32-row layout. Keep source history and fingerprints in this document, linked from README. Do not add the original binary or an encoded ROM byte array.

- **Rebuild tool.** `scripts/build_glyphs.py` reproducibly converts a developer-supplied 4 KB reference ROM into horizontal integer rectangle runs. This is a development tool, not an editor flow.

- **Byte layout.** Startup reads SVG geometry into an in-memory bitmap table; address = `bank * 2048 + screenCode * 8`. The most significant bit (MSB) is the left pixel; bytes run top to bottom. Full SVG reconstruction SHA-256 must match `fd0d53b8480e86163ac98998976c72cc58d5dd8eb824ed7b829774e74213b420`. Preserve the source's one-bit @/inverse-@ discrepancy. Read inverse slots verbatim; never synthesize them by negating the first 128 glyphs.

- **Startup and failure.** Startup awaits validated SVG data before restoring local state and enabling editing. Suppress autosave until restoration completes, so a slow asset cannot erase the saved draft. Failed loads preserve numeric project codes, mark unavailable glyphs, block image export, and offer retry, and block painting and glyph patterns until authentic artwork is available. Glyph-ID/text/JSON backups remain available.

- **Palette filter.** Show letters & numbers is an unchecked session-only checkbox. Exclude codes 1–26 and 48–57 modulo 128 in both banks; also exclude 65–90 modulo 128 in bank 1. Every other code, including blank 32, solid block 160, punctuation and both inverse partners, stays eligible. One combined catalog keeps bank-0 slots and adds only new bank-1 patterns with their inverse partners: 314 selectable IDs (304 distinct patterns), 190 with letters hidden. Uppercase and lowercase pairs share the letter section. No whole-drawing bank switch exists. Apply the filter to grouped browsing, families, recents and favorites. There is no separate Inverse action. Select either partner directly from the paired palette buttons, through the same selection/recents/filter path as every other glyph. Imports, Undo and glyph reload must not enable letters. If the selected brush is outside the current view, show a notice without replacing it or modifying artwork. Numeric code-page browsing is removed; optional code labels and accessible code names remain.

- **Rendering.** Render bitmaps without smoothing, directly in the canvas’s internal pixel buffer. Begin each complete canvas redraw with a reset context and cleared backing pixels (`ctx.reset()`, or width reset where unavailable) so WebKit cannot retain prior-frame ink in newly empty cells after resizing. Reapply grid and glyph styles each time. Avoid depending on a saved high-DPI scaling transform after WebKit resizes. SVG exports literal pixel rectangles; PNG converts the SVG into pixels.

- **Glyph-ID binary.** Binary export is row-major, two-byte little-endian atlas IDs 0–511, with FFFF for empty cells. It is neither native screen data nor PETSCII and contains no dimensions, load address, or colors.

- **Text grid.** Use `# PETSCII-GLYPHS 1 columns rows`, followed by space-separated three-digit hex atlas IDs or `--` empty cells. Optional Include colors in text emits version 2 on VIC and VDC (`# PETSCII-GLYPHS 2 columns rows background`, one hex digit 0–F and `glyph:ink` tokens) or version 3 on Plus/4 (`# PETSCII-GLYPHS 3 columns rows background`, two hex digits `00`–`78`). Empty colored cells are `--:ink`. Values above 120 are rejected. Import detects the version, retains the current brush ink, and applies colored background and cell inks; version 1 keeps the existing background and fills inks from the brush. A version 2 file opened on Plus/4 is remapped with `c64InkToTed`. A version 3 file opened on a VIC or VDC machine is remapped with `tedInkToC64` before validation. Version 3 on Plus/4 stays native TED indices. Allow CRLF and a final newline. Require the header and validate the whole input before changing artwork or undo history. One Undo restores geometry, glyphs, inks, background and replay. Project → Open text grid uses the same importer as pasted text, accepts `.txt` files, and rejects files over 64 KiB before reading. Validate before `remember()` so failed reads/invalid grids preserve artwork, playback and history. Clear the file input after success or failure so the same file can be retried. Imports retain existing animation/brush settings and regenerate row-major replay. The checkbox is output UI state, not project data. Old PETSCII-GRID, Unicode-only and mixed-shape imports are unsupported. Blank drawings use the same explicit header and empty tokens.

- **JSON compatibility.** Format v3 retains `format: "petscii-stencil-lab"`. Every grid, selected glyph and replay value is an integer atlas ID 0–511 or an empty cell. ID = source bank × 256 + screen code; bitmap offset = ID × 8. There is no global charset; reject that field, older versions, string glyphs and explicitly custom sources atomically. Saves include `glyphSource: "builtin"`. Optional `projectName` holds the sanitized export stem (same rules as the Project name field); omit when empty. Older saves without `projectName` remain valid. No migration is required by owner decision. Numeric ID 0 remains valid.

- **Dimensions and saving.** Grid dimensions 1–40 include 40×25. Undo covers strokes, resize/crop, imports and patterns. Autosave (`petscii-graphics-project-v3`) stores one device-local draft, independently of old drafts; explicit JSON downloads are portable backups. Undo history is session-only; if several tabs save, the last save replaces the draft.

- **Removed paths.** There is no legacy-shape palette, Unicode/path renderer, geometry checker, v1 project reader, or single-effect color normalization. Do not add migrations for those abandoned formats. The format identifier remains unchanged for current numeric projects.

- **Coverage.** Regression tests cover all 512 SVG symbols/fingerprint, known glyph shapes, both banks/inverse pixels in canvas/SVG/PNG, real Chromium touch dragging, real WebKit taps plus synthetic touch/pen streams, exports, storage, input rejection, resize, sidebar and undo. Physical iPad/Pencil verification remains a hardware check.

Canvas size uses a sidebar fieldset; whole-grid actions live in `#canvasPopover` (opened from `#canvasTool` on the drawing strip). The sidebar **Background** fieldset (`#backgroundGroup`) keeps background, swap, and screen look only; brush ink is chosen only from the strip Ink popover (`#quickInkPalette`). Raskin review M3: one place per action, so Play/Pause is only the header `#quickPlay` and Return to drawing is only the stage banner `#returnDrawing`. Preserve control IDs (`#recolorDrawing`, `#border`, etc.) and project data during layout changes.

## Animation and export

- **Animation layout.** Use semantic fieldsets for Timeline & preview, Movement and Color. Keep duration, contextual movement/color cycle controls and playback together in Timeline & preview; pair the two cycle controls. Pair direction/waveform and wavelength/height within each effect group using a compact two-column grid. Use short visible Direction/Waveform/Height/Cycles / loop captions within each group, with the original full accessible names. Cycle option labels use `n×` for each `ANIMATION_CYCLES` entry. Keep IDs, bindings and contextual visibility; group containers use display:contents only while visible. Retain native select behavior, section-header help, and sidebar scrolling at default text size (not browser 200% page scaling). Navigation/layout alone must not mutate project data.

- **Effect controls.** Persist optional `scrollDirection` / `waveDirection` (`waveDirection` allows the same eight values as `colorWaveDirection` when `effect:'wave'`; cardinals shift one axis, diagonals shift perpendicular to the wave axis). `effect:'diagonal-wave'` accepts only `up-left`, `up-right`, `down-left`, and `down-right`. Anything else is rejected in a project file. At runtime a missing or cardinal direction falls back to `down-right`. Cells sample along that travel diagonal. `waveShape` / `colorWaveShape` (sine/triangle/square/sawtooth/reverse-sawtooth), and `colorWaveDirection` (cardinal or hyphenated diagonal). Validate present values atomically. Defaults preserve existing frames: scroll-x left, scroll-y up, movement wave up/sine, color wave up-left/sawtooth. Hide irrelevant controls. Snapshots, history, cache keys, JSON and ZIP metadata retain all five fields.
- **Wave height.** Optional numeric `waveAmplitude` accepts 10/25/50/75/100, defaults to 100 for missing fields. Multiply the original movement displacement by 2 × amplitude/100 before the existing whole-cell rounding. Keep frame sampling, timing unchanged. Optional numeric `colorWaveAmplitude` uses the same accepted values/default and persistence paths, independently of movement. For color-wave only, normalize the existing step modulo the eight-color ramp, multiply by color amplitude/100, floor, then add the cell’s starting ramp index and wrap. 100% preserves existing color frames; lower values narrow the excursion. Other color effects are unchanged. Persist through animation settings, history, JSON, autosave, async snapshots/cache identities and ZIP timing metadata (both amplitude fields). The shared frame calculation supplies every animation download, including C64 PRG/D64. Small displacements may round to zero.

- **Wavelength.** Optional numeric `waveLength` / `colorWaveLength` accept 10/25/50/75/100 and default to 50. At 50%, preserve the prior spatial phase exactly; 100% doubles wavelength. Multiply spatial coordinates/offsets by 50/length before sampling, leaving temporal phase, height and frame planning unchanged. Movement applies this to ordinary waves, diagonal-wave, and the fixed spatial sine in Sine scroller. Color applies it to Rainbow wave/Raster-style bars offsets and both normalized Plasma field coordinates. For the sawtooth color path, floor scaled offset plus the existing integer temporal step before modulo/height mapping. Keep source inks, shared background and loop closure. Persist independently through settings, project JSON, history, autosave, async snapshots/cache identity and ZIP timing metadata. Unknown or nonnumeric present values reject atomically. Hide controls outside those five effects; retain paired direction/shape and wavelength/height rows, with cycles in Timeline & preview. Small grids may spatially alias short wavelengths.

- **Directions and waveforms.** Scroll source coordinates advance for left/up, retreat for right/down; frame count uses the chosen axis. Movement waves travel along the selected direction, shifting rows horizontally for up/down and columns vertically for left/right. Sample one periodic signed waveform, round displacement to whole cells and wrap. Sine starts at zero rising; triangle starts at zero rising; square starts high; sawtooth rises -1 to +1; reverse sawtooth falls +1 to -1. Color waves map phase plus signed cell offsets through their independent waveform into the eight-color ramp; default sawtooth retains the original exact integer ramp steps. Color effects never move glyphs. All outputs, including PRG, use the shared frame calculation.

- **Editor semver.** User-visible releases bump `APP_VERSION` in `app-version.js` and the matching `version` field in `package.json`. Startup writes `Version x.y.z` to `#appVersion` (header) and `#editorVersion` (Project menu).
- **Duration and independent rates.** `animation.seconds` sets the whole timeline (0.5/1/2/4/8/12 seconds, default 2). `motionCycles` and `colorCycles` independently select complete periods within that timeline from `ANIMATION_CYCLES` (1, 2, 3, 4, 5, 6, 8, 10, 12, 14, 16; default 1). Hide each rate when its effect is disabled. Validate present values as numbers in that exact set. UI cycle `<select>` options are built from `ANIMATION_CYCLES` at startup. Remove the duration-linked speed slider. Snapshots, JSON, history, cached files and ZIP metadata preserve both rates. Video repetitions count complete timelines.

- **Sampling and closure.** All formats and preview share `animationPlan`, `cyclePhase`, frames and centisecond-balanced durations. Preserve existing one-cycle frame timing. For multiple cycles, choose a uniform frame count divisible by the largest active power-of-two cycle count; each period then has an integer number of samples. Motion and color phases use independent modulo sample indices. Prefer each effect's existing per-cycle samples, bounded by the 20 ms frame budget. Require at least four samples per movement-wave/replay cycle and two for scrolling, inverse and color cycles. Warn and block preview/animation downloads if those minima cannot fit; never alias 16 cycles into a static or slower effect. An inactive rate does not impose a sampling restriction. Repeated replay reaches the finished picture at 75% of each cycle and holds it. Plain one-cycle replay retains its existing variable final hold.

- **Demoscene-inspired effects.** `sine-scroll` scrolls in `scrollDirection` while shifting perpendicular to travel by a fixed sine of destination position along the travel axis, so moving glyphs follow a stationary sine curve rather than carrying a frozen bend with them. Height uses the movement amplitude scaling; waveform/direction controls for ordinary waves are hidden. Inverse-map glyphs and inks together with wrapping on both axes. Sample at max(24, travel-axis length) subject to the shared budget/rate rules; use at least four samples per motion cycle. `raster-bars` uses the color ramp [0,6,14,3,1,3,14,6], independent of original occupied-cell ink; direction defaults to up and the existing color shape/height controls apply. Color-wave offsets and stepping remain shared, with starting ramp index zero. Empty cells and shared background stay untouched. These are character-grid color bands, not raster interrupts or per-scanline background changes. Both effect identifiers validate and persist in v3 projects and share all snapshots, previews and export frames.

- **Plasma field.** `plasma` uses ramp [6,4,2,8,7,13,3,14], independent of original inks. Reuse color direction, shape, amplitude and cycles. Default missing shape to sine for plasma only; choosing it starts up-left/sine. For normalized destination coordinates x/W and y/H, take the mean of three signed waveforms at x+dx×phase, y+dy×phase and x+y+(dx+dy)×phase. dx is +1 for left, -1 for right, 0 otherwise; dy is +1 for up, -1 for down, 0 otherwise. Clamp (mean+1)/2 to [0,1], scale by amplitude/100, multiply by 8, add a 1e-10 rounding tolerance before flooring, and cap at 7. The tolerance stabilizes exact palette boundaries across floating-point evaluation orders. These integer temporal frequencies close at each loop boundary, including diagonal directions and 1-cell dimensions. Target 24 samples per color cycle and require at least four; retain shared sampling-budget warnings. Apply after movement at destination positions, skip empty cells and preserve source inks/background. All preview/download paths use shared frames.

- **Intro movement effects.** `logo-bounce`, `logo-stretch`, `starfield` and `wipe` derive new cells/inks before the existing color pass. Include identifiers in v3 validation; source/history/replay remain unchanged. Use 24 samples per motion cycle, except starfield targets max(24, 3 × travel-axis length). Require eight samples per logo/wipe cycle and twelve per starfield cycle; shared budget warnings apply. `waveAmplitude` is contextual Travel/Squeeze for the logos (same numeric set/default), with wave direction/shape hidden. Starfield/wipe use `scrollDirection` without converting the selected effect to ordinary scrolling. Wipe accepts the same eight directions as Starfield; diagonal directions use corner-weighted reveal ranks (cardinal diagonal pattern keeps `(u+v)/2`). Wipe alone shows optional `wipePattern` (diagonal/checkerboard/blinds; default diagonal). Validate present values atomically; persist through settings, JSON, history, autosave, snapshot/cache identity and ZIP timing metadata. Contextual help spans the movement fieldset without adding a new section.

  - Bounce uses the occupied bounding box (including occupied space glyphs). Empty input stays empty. For box width w/height h, place its top left at round((W−w)/2 × (1−sin(2πphase) × amplitude/100)), round((H−h)/2 × (1−cos(4πphase) × amplitude/100)). Move complete cells/inks together, without wrapping or clipping. A full-size box stays put.
  - Stretch keeps that box centered within its original bounds. New dimensions are max(1, round(size × (1−amplitude/100 × (1−cos(frequency × phase))/4))), using 2π horizontally and 4π vertically. Floor the centering offset. Sample source cells at floor((destination+.5) × originalSize/newSize), clamped to the source box. Preserve glyph bitmaps; whole-cell resampling can omit details/empty cells temporarily. One-cell dimensions stay one.
  - Starfield assigns occupied cell (x,y) depth 1+(17x+31y) mod 3. Translate each forward by floor(phase × axisLength × depth), negative for left/up, positive for right/down, wrapping on the selected axis. Draw depths 1,2,3 in order; nearer layers win collisions, then later source indices break ties. No randomness or added glyphs; source inks travel with glyphs. Layers return to their original positions at the loop boundary.
  - Wipe progress is min(1, phase/.35, (1−phase)/.35): hidden at the boundary, full from 35% through 65%. For direction right/down use normalized cell-center position u along the travel axis; left/up reverses u. v is normalized cell-center position on the other axis. Diagonal rank=(u+v)/2; checkerboard rank=((x+y) mod 2+u)/2. Blinds repeats stripes of min(4,axisLength) cells, with rank=(axisIndex mod stripeSize+.5)/stripeSize, reversed for left/up. Copy cells whose rank ≤ progress; hide the others without moving glyphs.

- **Kaleidoscope.** `kaleidoscope` (module `kaleidoscope.js`, Movement menu **Kaleidoscope**) samples the artwork as a wrapping texture inside one segment and mirrors that segment. `kaleidoLayout` is `four` (default; segment ceil(W/2) × ceil(H/2), mirrored left↔right and top↔bottom), `sides` (ceil(W/2) × H, left↔right) or `stack` (W × ceil(H/2), top↔bottom); any other value rejects the project, and the editor saves it only while Kaleidoscope is the movement. Output cell (x, y) reads segment cell (lx, ly), where lx = x or W−1−x and ly = y or H−1−y for mirrored cells; with an odd size the centre column or row belongs to the first segment. The texture position is ((lx − vx·round(p·W)) mod W, (ly − vy·round(p·H)) mod H), with (vx, vy) from `scrollDirection` (all eight directions). Mirrored cells pass through `mirrorGlyph()` from `glyph-mirror.js`, using `source.mirrorTables` (index.html `activeMirrorTables()` for the active glyph sheet; MCP `pgl-shared.mjs` builds the same tables per sheet). Glyphs without a partner keep their orientation; inks follow their glyphs. Samples per cycle = W for horizontal, H for vertical, max(W, H) for diagonal motion, so each sample moves at most one cell per axis. Native PRG/D64 use the adaptive sampled-frame player. Every cell changes every frame, so size limits memory: measured with `analyze: true` (2026-12-10, 4 s, dense arcs), 32 × 20 is 24,319 bytes at 25.5% timing; 40 × 25 is about 70,000 bytes against a 38,911-byte limit at any loop length. Tests: `tests/kaleidoscope.unit.mjs`, `tests/kaleidoscope.spec.cjs`.

- **Page flip.** `page-flip` (module `page-flip.js`, Movement menu **Page flip**). Cycle: front 0–0.15, wave to back 0.15–0.45, back 0.45–0.65, wave to front 0.65–0.95, front 0.95–1. `pageFlipTurn(phase, k, n, stagger)` gives each strip's turn (0 front, 1 back); strip delay `k/(n−1) × 0.7 × stagger` (`waveAmplitude`). Turn 0.3–0.7 is edge-on: the whole strip shows screen code 64 (rows) or 93 (columns) in the drawing's character set (majority bank of visible glyphs) and the strip's most common visible ink over both faces; a strip with nothing visible stays blank. `flipBack`: `inverse` (screen code XOR 128 within the bank; an empty cell becomes the bank's solid block, keeping one character set for REU) or `mirror` (strip order reversed across the axis; glyph shapes unchanged). `flipAxis`: `rows` / `columns`. Samples per cycle `max(40, ceil(2.5 × strips))` so every strip shows an edge frame. Tests: `tests/page-flip.unit.mjs`, `tests/page-flip.spec.cjs`.
- **Game of Life.** `life` (module `life.js`, Movement menu **Game of Life**). Life is not reversible, so one cycle is a palindrome: hold generation 0 (0–0.10), generations 1…G (0.10–0.50), rest at G (0.50–0.60), G−1…0 (0.60–1.00). Alive = a glyph that is not blank (`lifeAlive`: not `''` and not atlas 32, 96, 288, 352); cells outside the canvas are dead. Survivors keep glyph and ink; a birth copies the most common (glyph, ink) among live neighbours, ties in N, W, E, S, NW, NE, SW, SE order. `lifeRule`: `conway` B3/S23, `highlife` B36/S23, `maze` B3/S12345. G = `max(4, round(32 × waveAmplitude / 100))` (UI label **Generations**); samples per cycle `ceil(G / 0.4)`, one frame per generation. Generations are cached per drawing and setting (4 entries). Tests: `tests/life.unit.mjs`, `tests/life.spec.cjs`.
- **Reassemble.** `reassemble` (module `reassemble.js`, Movement menu **Reassemble**) moves each occupied cell as a whole glyph with its ink. One cycle: hold 0–0.15, out 0.15–0.45 (ease-in), apart 0.45–0.55, home 0.55–1.00 (ease-out). `reassembleStyle` picks targets from a deterministic hash: `scatter` (a cell inside the canvas), `explode` (along the ray from the center, 1.1–1.6 × the longer side away, so off canvas), `gather` (within a quarter of the shorter side of the center). Per-glyph start delays are hashed; `waveAmplitude` (Stagger) scales them up to 0.6 of each segment. Collisions draw the glyph farthest from home first so landed glyphs end on top. Samples per cycle: `max(36, ceil(1.5 × max(W, H)))`; native PRG/D64 use the sampled-frame player. Tests: `tests/reassemble.unit.mjs`, `tests/reassemble.spec.cjs`.
- **Screen melt.** `screen-melt` (module `screen-melt.js`, Movement menu **Screen melt**) moves whole columns vertically without wrapping. One cycle: hold 0–0.20, melt 0.20–0.55, empty gap 0.55–0.60, return 0.60–1.00. Column x has start order d(x) in 0..1 from `meltPattern`: `drips` (default) is a deterministic random walk (steps hash(x)×2−1, min–max normalized), `sweep` is x/(W−1), `center` and `edges` use distance from the middle (both middle columns of an even width count as the centre), normalized to 0..1. Stagger S = 0.6 × `waveAmplitude`/100. Within a segment at local time t, progress p = clamp((t − S·d)/(1 − S), 0, 1). The melt offset is round(p² × H); the return offset is round((1 − (1 − p)²) × H) − H. `scrollDirection` `down` (default) or `up` sets the sign; any other value rejects the project, as does a `meltPattern` outside `drips`, `sweep`, `center`, `edges`. A missing `meltPattern` means `drips`; the editor saves it only while Screen melt is the movement, so other projects are unchanged. Samples max(32, ceil(1.25 × H)) per cycle with the intro minimum of eight; at 20 or more samples per cycle at least one sample lands in the empty gap. Cells and inks move together; the color pass runs afterward. Native PRG/D64 use the adaptive sampled-frame player. Measured with `analyze: true` (2026-12-08): a dense 40 × 25 picture is 27,835 bytes and 212.7% of the timing budget at 2 s, 79.8% at 4 s; a sparse 40 × 25 picture is 11,424 bytes at 73.9% for 2 s. Tests: `tests/screen-melt.unit.mjs`, `tests/screen-melt.spec.cjs`.

- **Ripple.** `ripple` uses existing movement shape/height/length/cycles; hide cardinal direction and keep waveform visible. Sample 24 frames per cycle with a minimum of four under the shared budget. For destination (x,y), dx=x−(W−1)/2 and dy=y−(H−1)/2, radius=hypot(dx,dy), reach=max(1,hypot((W−1)/2,(H−1)/2)). Evaluate waveValue(shape, radius/reach × 50/length − motionPhase). Multiply by min(3,max(1,min(W,H)/4)) × 2 × amplitude/100, then inverse-map x+dx/radius×shift and y+dy/radius×shift with whole-cell rounding. Keep radius zero fixed; out-of-bounds samples are empty, with destination source ink retained. Move glyphs/inks together before color effects. Existing optional defaults apply, and all preview/download paths share these frames.

- **Screen look.** `screen` is `none`, `monitor`, `tv`, `green`, or `amber` on the project, default `none`. It runs after the picture is drawn. One glyph row is one scanline: the bottom of that row darkens slightly and stays well above black. Phosphor adds a fraction of a glyph-pixel of glow onto darker opaque neighbors. Monitor and television keep the painted colors. Red and blue shift by a fraction of a glyph pixel, farther on television. Green and amber map luminance (`0.299`, `0.587`, `0.114`) onto one phosphor, peak about `120,255,90` or `255,176,40`, with no color shift. A brighter ink stays brighter. Transparent pixels stay clear. The canvas, download preview (except the native tab), PNG, GIF, video, and frame ZIP use it. GIF quantizes the shaded colors and keeps transparent index 0. SVG markup stays the clean drawing. PRG and D64 never read `screen`. Missing `screen` loads as none. Any other value rejects the project.

- **Backdrop and parallax.** Backdrop is its own Animation section (`#animationBackdrop`, `#backdropEffect`). Projects store `backgroundEffect: 'none' | 'field' | 'plus4-field'` and `backgroundCycles` (same allowlist as movement/color). Legacy projects with `colorEffect: 'field'` migrate on load via `normalizeAnimation`. Backdrop stacks with movement and cell `colorEffect`; it does not recolor cells. Every backdrop `fieldRamp` paints a per-cell `backgroundMatte`. Spatial rules use dedicated `fieldWaveDirection`, `fieldWaveShape`, `fieldWaveLength`, and `fieldWaveAmplitude` (independent of cell `colorWave*`). On load, missing `fieldWave*` copies legacy `colorWave*` so older projects keep their look. Cell Color wave knobs affect glyphs only. Preview, GIF, video, and frame ZIP mattes use `backgroundMatte`; `background` and `border` still step along the ramp for border lead and export metadata. Optional `fieldBrightness` (10/25/50/75/100, default 100) remaps backdrop `background`, `border`, and every `backgroundMatte` ink toward darker entries in the active display palette by scaled luminance (glyph inks unchanged). Native PRG/D64 still export undimmed hardware registers. All ramps walk `FIELD_RAMPS` (`cycle`, `glow`, `color-wave`, `raster-bars`, `plasma`, `bonfire` — every cell color animation except `field` and `inverse`), in `fieldDirection` `forward` or `reverse`. The walk starts at the canvas background; a background missing from the glow ramp is prepended for that walk. `fieldLead` is 0, 1, 2, or 4 steps ahead on the same ramp (default 1). C128 80-col hides the lead control and keeps the border equal to the background. `animationCells` returns `background` and `border`. Preview and the Dark matte of GIF, video, and ZIP use that background for empty pixels. White and Transparent mattes stay as they are. Native PRG/D64 still write one background. Movement effect `parallax` groups occupied cells by `parallaxGroup` `ink` or `glyph` (default ink), sorted low to high. `parallaxSpread` 0 moves every layer together; 1, 2, or 4 hold the lowest layer and move each later layer that many extra cells per scroll step (default 1). `parallaxTravel` `opposite` reverses every other layer, starting with the second. Direction reuses the eight `scrollDirection` values, including diagonals, and wraps like scroll. Later layers paint over earlier ones. Empty cells never move. Missing fields use these defaults. A present value outside its list rejects the project. Settings, history, autosave, snapshots, and ZIP timing metadata keep each field.

- **Effects and playback.** The Animation section offers drawing replay, scrolling, Parallax, row/column waves, Sine scroller, Bouncing logo, Stretching logo, Starfield and Patterned wipe. Color options include Color cycle, Rainbow wave, Warm glow, Backdrop, Raster-style bars, Plasma field and Inverse pulse (glyph XOR appearance; stacks with movement). Legacy `effect:'inverse'` loads migrate to `colorEffect:'inverse'`. Header Play/Pause remains accessible with collapsed tools. Playback is opt-in, pauses in hidden tabs, and is never restored as playing from JSON/autosave.

- **Preview state.** Preview is derived from the original grid; never mutate artwork/history/text/autosave on animation ticks. The canvas is read-only throughout preview, including pause: ignore pointer down/move/up without changing artwork, replay, history, autosave, or playback. Starting playback cancels any held stroke and releases its capture. Structural edits stop preview first. Pause holds the preview; Return to drawing restores the original grid and explicitly enables painting.

- **Replay recording.** `drawingReplay` contains a same-size `base` grid and `[cellIndex, glyph]` events, including erasures. New changes record in actual input order. Patterns, resizing and imported projects without recordings reset to a row-major reveal. At 20,000 events condense to current art. History snapshots include the recording.

- **Replay validation.** Validate replay length, indices, values and final reconstruction against the project grid before mutation. v3 saves include animation settings and drawingReplay; optional fields use documented defaults.

- **Shared frames.** Preview/GIF/PNG frame sequences share `animationCells`, frame counts and delays. Replay holds the final picture for the last 25% of each cycle and limits frame count to keep GIF delays at least 20 ms. Animation export snapshots source grid, replay, glyph bits, options and editable project before awaiting work; never pick up later edits mid-export.

### Frame-count limits

These are per-cycle sampling targets. Independent cycle counts multiply those targets; the shared timeline reduces samples to fit the whole-loop 20 ms frame budget while preserving integer cycle subdivisions. Unsupported rates show a warning.

| Effect | Per-cycle sampling target |
| --- | --- |
| Replay | 2–48 frames; sample long recordings across their full event order |
| Wave rows / columns | Up to 24 frames |
| Scroll | Up to one frame per cell along the scrolling axis |
| Inverse pulse (color) | Up to two appearance states |
| Bouncing logo / Stretching logo / Patterned wipe | Up to 24 frames |
| Starfield | Up to max(24, 3 × travel-axis length) frames |
| Sine scroller / Plasma field | Up to max(24, travel-axis length) / 24 frames |
| Color cycle / Rainbow wave / Warm glow | Up to 16 / 8 / 10 ramp steps |

### GIF and frame ZIP

- **GIF encoding.** Export uses vendored MIT `gifenc@1.0.3`, dynamically imported only for GIF encoding. Keep its license/provenance in `vendor/`. GIFs use an indexed palette with background/transparent index 0 and C64 ink indices 1–16, full frames, disposal 2, repeat forever, and centisecond-balanced delays. Resolution is 8/16/32 pixels per cell.

- **Temporary downloads.** Keep the most recent GIF Blob URL alive for the single Download button; revoke replaced links after a grace period. Ordinary downloads retain a 60-second grace period for Safari handoffs.

- **Shared raster.** GIF, ZIP and video share `animationRaster` (indexed pixels) and `animationExportFrames` (centisecond-balanced durations). Validate numeric data in replay base/events as well as the final grid when glyphs are unavailable.

- **ZIP encoding.** Frame ZIP uses a lazily loaded, tree-shaken MIT `fflate@0.8.3` streaming writer. Store already compressed PNGs without another compression pass. Keep its license and build fingerprint in `vendor/`.

- **ZIP contents.** ZIP contains complete numbered PNG frames in `frames/`, `timing.json` (`petscii-animation-frames`, version 2, glyphEncoding: c64-atlas-id), original `project.json`, and `README.txt`. Frame metadata supplies `file`, `startMs`, `durationMs`; all durations must sum to the chosen loop duration. Replay sampling and final hold match GIF. Do not imply a constant frame rate or every cell event is separately exported.

- **Export lifecycle.** Allow only one animation export at once; disable all three export buttons during work, provide Cancel, and restore controls on success/failure/cancellation. Cancellation must never publish an incomplete archive. Retain prior successful GIF/ZIP/video downloads and revoke replaced URLs after a grace period. Editing remains available during export.

### Video output

- **Video module.** `video-export.js` integrates a lazy, unmodified tree-shaken **MPL-2.0 mediabunny@1.61.6** bundle. Retain its copyright/license and pinned source/build provenance in `vendor/`. Prefer native AVC/H.264 MP4, then VP9/VP8 WebM, probing with exact dimensions. No WASM/CDN/backend or media capture permissions. Initialize the HTML media backend before probing WebCodecs to avoid GTK/WPE WebKit initialization failures.

- **Video repetitions.** Video exports 1–100 complete silent loops using explicit frame timestamps/durations and awaited encoder backpressure. `animation.videoRepeats` is optional in v3 imports (default 1), must be an integer from 1–100, and persists through autosave/projects/history. The video-only number input shows total duration; invalid drafts do not replace the last valid saved count, and invalid video exports preserve previous completed downloads. Snapshot the count before async loading, offset each loop by `seconds * 1000`, request a keyframe at each loop boundary, and keep frame raster indices local to the loop. Use an outer loop rather than allocating a repeated-frame array; progress and cancellation span all loops.

  GIF/ZIP timelines and preview remain unchanged. Do not force the shared timings onto a fixed-frame-rate grid during video packaging. For video, Transparent uses the captured canvas background. GIF/PNG retain transparency. Document lossy compression and unsupported-browser behavior.

- **Video cleanup.** Video output/cancellation must close encoders and finalize or cancel the muxer. A canceled or failed output must never replace the last successful cached file. Snapshot artwork/options before module loading, and keep editor mutations independent of ongoing export.

### Independent export checks

- **Video tests.** Tests independently decode video with FFmpeg and inspect metadata/timestamps with FFprobe. CI installs FFmpeg. Exercise native MP4/WebM, replay order/erasures, selected duration/resolution, transparent-to-dark behavior, unsupported encoders, module failure, source edits during loading, and cancellation during loading/finalization. Do not substitute mocked encoders for the native output checks.

- **ZIP tests.** ZIP regressions independently validate CRCs and PNG pixels with development-only `adm-zip` and `pngjs`, compare all frames/timings to GIF, preserve both banks/inverse slots, snapshot edits during loading, and exercise cancellation and encoder failures.

- **GIF tests.** Tests use development-only `omggif` as an independent decoder to verify frame contents, order, erasures, dimensions, repeat count, timing and transparency. Also cover preview pause/stop/edit safety, recording persistence, invalid imports and encoder-load failures.

## Download actions

- **C64 disk packaging.** `createD64Disk` packages the unchanged PRG in a 174,848-byte, 35-track D64 with no error table. Track 18 holds the BAM at sector 0 and one directory sector at 1; file data never uses track 18. The directory contains one closed PRG (`PICTURE` or `ANIMATION`), PETSCII names padded with `$A0`, a little-endian block count, and a valid final-sector byte count. Mark only existing sectors free; allocation counts and bits must agree. Use ten-sector interleave. Format, artwork, glyph IDs, animation and repeats are captured before lazy loading; cache identity includes PRG/D64 format. Changing format during work affects the next download, without relabeling the captured file. Disk format is an output preference and is not saved in project JSON. Keep one contextual Download button. Follow the [VICE D64 layout](https://vice-emu.sourceforge.io/vice_17.html).

- **Visible actions.** Still artwork offers Download PNG / Download SVG. Animation offers exactly one Download GIF, Download video, or Download frame ZIP button per selected format. Do not expose separate Generate/Export and Save controls for the same artifact.

- **Cached file identity.** `animationDownloads` retains one successful `{key,url,name}` result per format. `key` serializes the complete snapshotted project (including artwork, cell colors, recording, glyph IDs, effect, speed, scale, background and repetitions). Compare it before reusing a file; edits during async generation must not make that older result appear current. Repeat taps with matching source download immediately without rendering again, preserving Safari's user-gesture handoff. New inputs regenerate automatically.

- **Progress and recovery.** Primary buttons retain their labels after success/cancel/failure, show Preparing during generation, and disable during any active animation download. Keep progress and cancellation accessible. Cache publication is atomic after completion/checkpoint; failed or canceled attempts preserve the previous result. Replaced URLs get the existing 60-second grace period. Cache state is session-only and never enters project JSON.

- **Download tests.** Tests exercise the real single button for repeat downloads, inspect stable file URLs / bytes, assert regeneration after artwork/settings changes, and retain native video, cancellation, snapshot and failure checks. Primary buttons expose cached file metadata in `data-download-url` / `data-download-name` for regression inspection, not as separate visible actions.

## Color cycling

- **Color ramps.** `COLOR_CYCLES` defines C64 index ramps for `color-cycle` (all 16 colors, starts at each source ink), `color-wave` (eight chromatic inks with diagonal x+y offsets), and `color-glow` (warm shades with a return path). Source inks absent from a restricted ramp start at that ramp’s first color; repeated colors use their first position.

- **Source preservation.** These effects change derived frame inks only. Preserve glyph codes, empty cells, shared background, saved cell colors, replay and history. Return to drawing and still exports retain the original art. Keep movement/reveal and color animation in separate compact selects and use existing loop speed, resolution, background, repetition and export controls.

- **Frame calculation.** At 1×, color alone uses the ramp length (24 samples for Plasma field) and combinations use the larger motion/color sample count. Multiple cycles use the shared animation plan described above, bounded by the same 20 ms frame budget. Combined replay uses a uniform timeline with up to 48 frames and reaches completion at 75% of the loop; plain replay retains its variable final hold. Use floor(frame/count * ramp.length) for phase, without duplicating the first frame at the end. Preview/GIF/ZIP/video must share the same color calculation and source snapshot. Persist independent `animation.effect` and `animation.colorEffect` (`none` or a named color ramp) in v3 metadata and reject unknown effects atomically. The movement control adds `none` for a still drawing. Color animation uses its own `colorEffect` field; movement `none` keeps geometry fixed. Apply movement/reveal first, then animated inks; diagonal bands use destination positions. Add `colorEffect` to ZIP timing metadata (both amplitude fields).

- **Color-effect tests.** Regression tests independently decode all color-effect GIF/ZIP frames, verify exact palette colors, geometry/alpha/background/timing, confirm preview pause/stop and still/project preservation, exercise export snapshots during edits, and decode repeated native video cycles.

## Workspace navigation

- **Drawing tools.** Fill matches four-connected glyph/ink pairs (empty cells ignore ink). Line and outlined rectangle use transient raster previews; pointer-up commits differences through `recordCell` with one history entry. Cancel/Escape never modifies project, replay or autosave. Select captures a rectangle; drag inside moves it using a snapshot, including overlapping moves and cell colors. Duplicate skips empty cells; moves copy them. Selection is transient and cleared by structural edits/history. Stamps are removed from the UI; old device-local stamp storage is left untouched. Disable tools throughout animation preview. Use pointer capture and reject secondary pointers. Symmetry applies to freehand drawing; the region tools operate on their explicit geometry. Show the Symmetry control only while Paint or Eraser is the active tool (hide it during animation preview and for other tools, but keep the saved symmetry value in projects and undo history).

- **Typed entry.** Text uses a native textarea in a dock below the canvas so iPad and physical keyboards share input, correction, selection and paste behavior. Tap a cell to set or relocate the origin; retain the draft on relocation. Map A–Z to bank-0 IDs 1–26, a–z to bank-1 IDs 257–282, U+0020–003F to bank-0 IDs 32–63, @ to 0, [ to 27 and ] to 29. These are atlas IDs, not PETSCII streams; see the [charset reference](https://www.pagetable.com/c64ref/charset/). CRLF/CR normalize to line breaks. Wrap at the right edge back to the origin column; explicit line breaks use that same column. Reject unsupported code points or any occupied row beyond the bottom atomically; never substitute or clip. Space is occupied glyph 32. Preview uses the normal glyph renderer on copied glyph/ink arrays and outlines the origin; output, replay and autosave continue to use committed artwork. Apply uses `commitTool` for a single history entry and per-cell replay, preserves unrelated cells/colors/brush/settings and does not change palette filtering. Normal textarea keys edit the draft; Ctrl/Command+Enter applies and Escape cancels. Clearing tool gestures also clears text draft/origin during tool switches, edits, history, project/text imports or animation start. No project schema change; drafts and text tool state are transient. Automated iPad layout/input tests do not verify the physical on-screen keyboard or Pencil reach.

- **Persistent controls.** Keep Glyphs/brush preview, direct ink access, Paint/Eraser, contextual Symmetry (Paint/Eraser only) and Undo/Redo in a persistent drawing strip outside the settings scroller. Compact tool targets are 38 px. Color swatches are flush edge-to-edge tiles (not chrome buttons) so VIC and denser TED grids stay compact; VIC quick-ink tiles still aim for usable touch size. Validate spacing and physical touch accuracy. Compact visual labels on phones must retain accessible names; symmetry must expose its active state.

- **Quick ink and tool state.** Ink opens a native auto popover anchored beneath the drawing strip, without opening or scrolling settings. Its flush swatch grid selects brush ink through the existing undo path and dismisses to Ink; opening/dismissing alone never edits. Keep native Escape/outside dismissal and do not intercept outside canvas input. Paint/Eraser are idempotent selections and disabled during playing/paused preview; the canvas hint names the active drawing tool and ink. Return to drawing restores tool availability.

- **Settings and resize.** Settings use initially closed Canvas setup, Colors and Animation disclosures with contextual question-mark help. Broad pattern/clear/recolor actions live under explicitly scoped disclosures. Stage columns and rows together, show the proposed crop, and apply once with one undo entry; Cancel leaves art/history unchanged.

- **Download panel.** Header Download artwork opens a native responsive dialog with keyboard-accessible Image / Animation / C64 data tabs, format selection and exact grid-free output previews. Every tab shows a preview: Native program › Still drawing shows the picture centered on the machine screen (40 × 25, or 80 × 25 on VDC), and Selected animation adds Play preview. Retain one action per chosen format, existing download caches and snapshot isolation.

  Project open/editable JSON download live in a separate Project menu. Dialog navigation must not alter art/history/playback. Escape closes only the top surface; dismissing downloads or ink must not also close the glyph panel. Closing it keeps export work running; progress and Cancel remain accessible outside it and inside when open.

- **Modal playback.** Animation and C64 Selected animation expose synchronized Play preview / Stop preview toggles. They share the derived frame clock and playback guards, but dialog playback (`previewTarget === 'dialog'`) renders only into `#downloadPreview`: the editor canvas, preview banner and header ▶ stay in drawing mode. Stop resets the modal to sample zero. C64 still output hides its toggle and shows the still picture on the machine screen; C64 animation uses eight pixels per cell and the canvas background, independent of modern export settings. Modal previews use the same sampled effects/timing as downloads; they do not simulate C64 execution speed. Opening Download pauses a playing editor preview (it stays paused, with Return to drawing, behind the dialog); starting dialog playback ends that editor preview. Closing the dialog, switching to Image, or choosing C64 Still drawing stops dialog playback; switching between Animation and C64 Selected animation keeps it.

- **Preview labels.** Animation preview shows effect name and paused state plus Return to drawing. Loop duration labels use seconds. Static previews/exports always show original art; motion previews use the shared derived frames and selected output background. Display actual output dimensions and sampled frame counts, including video repetitions.

- **Glyph panel.** Default to Grouped by shape: labeled Blocks/Lines/Corners/Diagonals/Symbols sections span code pages, pair each original/inverse, and include every remaining allowed code once under Other symbols, and a separate Letters & numbers section when enabled. Grouping follows the existing curated shape families; it does not change screen codes or artwork. The combined catalog in both checkbox states must remain complete and duplicate-free. Glyph picker retains one independent scrolling surface and authentic high-contrast white-on-black thumbnails. Hexadecimal tile labels default off; Show glyph codes (hex) persists as `showCodes` in the glyph-browser preference, with exact accessible labels retained. Recents (maximum 16) and favorites store validated [0, atlasID] pairs in device-local UI preferences, never project JSON. Families preserve the letter filter; both banks and inverse slots remain accessible.

  Pin is optional at widths 700 px+; normal wide-screen docking starts at 1180 px (11-inch iPad landscape; Raskin review M5, `glyph-dock.spec.cjs`). Overlay selection dismisses; docked selection stays open. Escape/close/backdrop restore focus without painting. Never nest the palette in settings.

- **Save feedback.** Autosave success says Saved on this device; storage failure needs a persistent visible backup notice even at small widths. UI preferences must not prevent art restoration or editing if storage is unavailable.

- **Resize scheduling.** Coalesce ResizeObserver notifications into one requestAnimationFrame fit; do not write canvas layout inside observer delivery. This avoids WebKit resize-loop errors during disclosure, dialog, and contextual-control changes.

- **Navigation tests.** Preserve Canvas ResizeObserver fitting and stroke interpolation. Browser test helpers reveal controls through real dialog/disclosure/tab/picker clicks. Historical resize helpers apply each requested change; dedicated workspace tests exercise staging both dimensions and a single undo.

## C64 colors

Planned C64 / C128 / Plus/4 machine modes, VIC display-palette switching, TED drawing indices, and machine chrome are specified in [machine modes](machine-modes.md). Until that UI ships, the editor remains Pepto `0–15` for drawing; Plus/4 appears only as animation color-effect twins. Do not add conflicting `machine` / TED cell fields without updating that design and this section.

- **Palette.** `C64_COLORS` is the 16-entry Pepto PAL palette, in hardware index order. Reference: https://www.pepto.de/projects/colorvic/2001/ (gamma-corrected hex table). Treat RGB as an approximation of analog C64 output, not a unique exact hardware RGB specification.

- **TED palette.** `PLUS4_COLORS` (`plus4-colors.js`) is black plus chroma 1–15 × luma 0–7, built from measured TED (PAL) parameters: Pepto's Colodore values as used by VICE `src/plus4/ted-color.c` (luma 32, 48, 64, 80, 120, 144, 192, 256 on a 0–256 scale; per-chroma hue angle and direction; phase −9.5°; saturation 56 / 1.75), converted like VICE `src/video/video-color.c` (U/V ÷ 0.493111 / 0.877283 to Cb/Cr, BT.601 to RGB, clamp) with neutral brightness, contrast and gamma. All 120 entries are distinct and every hue rises in luma (`tests/plus4-colors.unit.mjs`). Until 0.35.26 the table used unit-length Pb/Pr vectors on linear luma, which clipped many hues to one colour (purple L0–L5 were all `#ff00ff`). Saved projects keep TED indices, so older Plus/4 artwork renders in the measured colours. VICE's own default display settings (brightness, contrast, gamma) are not applied, so a VICE screen can look slightly different.

- **Color arrays.** `colors: {ink, background}` stores brush ink and shared background indices 0–15. `cellColors` parallels `grid` with one foreground index per cell, including empty cells. Omitted color arrays inherit brush ink (default 14); color 0 is valid. Validate array lengths and integer ranges before mutation.

- **Color actions.** Colors uses Ink/Background targets, a flush swatch tile grid (VIC 4×4; TED 8-wide chroma×luma), Swap brush / background, and explicit Recolor entire drawing. Brush selection changes future strokes and glyph previews only. Swap changes brush/background settings without changing cell ink. Recolor changes occupied cells, records color edits in replay, and is undoable. Color changes stop preview and persist in history, JSON and autosave.

- **Canvas view.** Controls live in `.stage-canvas-view` inside `.stagebar` (`#editorZoom`, `#centerGuides`, `#symmetryMenu` / `#sym`, `#tapEndpointsSlot` / `#tapPoints`). `canvasZoom` (device prefs, levels 1 / 1.25 / 1.5 / 2 / 3) scales editor CSS size after the automatic fit step; zoomed frames scroll inside the bezel. Ctrl/Cmd + wheel on the frame steps zoom. With zoom &gt; 1, two or more touch pointers on `#frame` pan by updating `scrollLeft` / `scrollTop` (centroid tracking); a second pointer cancels an in-progress brush stroke. One finger on the canvas still paints. `centerGuides` draws dashed orange axes through the pixel center on the editor canvas only; PNG/SVG/GIF/video/PRG/D64 ignore guides. `#symmetryMenu` uses `updateSymmetryChrome()` (`inert` when not Paint/Eraser). `#tapEndpointsSlot` uses `inert` when the active tool is outside line/rectangle/select/move/duplicate; clearing the checkbox when the slot goes inactive avoids stale two-tap mode. Neither zoom/guides nor symmetry belong in v3 projects; tap mode is session-only.

- **Painting and resize.** Painting checks both glyph and ink, so stamping an unchanged glyph can recolor it. Erasing writes the current brush index to the emptied cell. Symmetry applies brush ink to all stamped cells; patterns and text import use brush ink. **Mirror glyph shapes** (`#symMirror`, project field `mirrorGlyphs`, optional boolean, default off) swaps each reflected copy's glyph through `glyph-mirror.js`: `pointer-stroke.js` passes per-copy `flipX`/`flipY`, and `buildMirrorTables()` derives partners from the active machine's glyph bytes (C64/C128 and TED tables differ; cached per sheet). A partner is an exact flipped bitmap, else the flip moved one pixel when the edge it leaves is blank (C64 corner triangles 233/95/223/105, M↔W, b↔p, d↔q); same bank wins ties; a glyph that another maps to always maps back (`pairBack`, so 95↔233 and 105↔223 both work and reflecting twice restores the shape); no partner keeps the glyph. The MCP `set_tool_state(mirror_glyphs=…)` uses the same tables via `pgl_cli.mjs mirror-tables`. Tests: `tests/glyph-mirror.unit.mjs`, `tests/editor.spec.cjs` (mirror cases), MCP `tests/test_drawing.py`. Resize preserves overlap colors and fills new empty cells with brush ink.

- **Replay colors.** `drawingReplay.baseColors` and `eventColors` parallel the base grid and two-tuple glyph events. Infer missing arrays from global ink for older recordings. Validate that both final glyphs and colors reconstruct the saved composition, including empty cells. History and async export snapshots clone these arrays. Reset recordings preserve empty-cell color state; events include color-only edits.

- **Tile cache.** Bitmap tile cache keys include atlas ID and cell ink. Drawing-strip brush previews use brush ink; palette thumbnails use white on neutral black for reliable contrast. Canvas and SVG/PNG use each cell’s color; SVG keeps literal pixel rectangles. Still background overrides remain explicit.

- **Frame colors.** `animationCells` returns `{cells, inks}` so replay, scrolling, waves and inverse effects move colors with glyphs. GIF/ZIP/video share the same indexed raster with index 0 reserved for background/transparency and indices 1–16 for C64 inks, preserving opaque black and inks equal to the background under transparency. Video falls back to the snapshotted canvas background. Retain snapshot isolation while editing during export.

- **Color RAM.** Color RAM export is one byte per cell, row-major, values 0–15 including empty cells. Glyph-ID binary exports remain glyph-only. Optional text version 2 preserves cell inks and background. Neither binary has dimensions, character set or a load address. JSON preserves all cell colors and replay.

- **Color tests.** Tests inspect swatch RGB, brush-only selection, same-glyph repaint, recoloring, symmetry, resize, patterns, undo/autosave, old file defaults and invalid array/replay rejection. Independently inspect SVG/PNG/GIF/ZIP pixels, opaque black with transparency, inverse slots, colored replay and decoded native repeated-video colors. Shared FFmpeg helpers are in tests/video-utils.cjs.

## Glyph provenance and rebuilding

The built-in [C64 glyph sheet](../assets/c64-glyphs.svg) contains 512 symbols: `c64-0-0` through `c64-1-255`. Each uses an 8×8 viewBox. The viewable sheet has 16 columns and 32 rows. Plus/4 mode uses [TED glyphs](../assets/ted-glyphs.svg) (`ted-0-0` … `ted-1-255`) with the same atlas ID layout; codes 128–255 are synthesized as hardware inverses of 0–127 (default TED text mode).

Shapes use integer rectangles covering horizontal runs of source pixels. There is no font substitution, tracing, smoothing, or generated inversion.

The C64 source was `characters.901225-01.bin` from the [Zimmers C64 firmware archive](https://www.zimmers.net/anonftp/pub/cbm/firmware/computers/c64/).

```text
C64 display atlas SHA-256
fd0d53b8480e86163ac98998976c72cc58d5dd8eb824ed7b829774e74213b420
MD5     12a4202f5331d45af846af6c58fba946

TED display atlas SHA-256 (hardware-inverse high halves baked in)
279b70a29c84aee936db10dbe8d797600ab2fb4f39807bef738f9affa7d5cf2e
```

Machine switch keeps **identity by atlas ID**; bank 0 graphics match (except atlas 128), and most of bank 1 lowercase matches C64. Locked diff: [`.cursorrules/c64-ted-glyph-diff.md`](../.cursorrules/c64-ted-glyph-diff.md) and `tests/ted-glyphs.unit.mjs`.

The repository contains converted artwork at the project owner's request. The original ROM binary is excluded. Conversion retains ROM-derived shapes and does not establish a separate license for them.

### Rebuild from a local reference ROM

You need Python 3 and a local reference ROM. From the repository root, run:

```sh
python3 scripts/build_glyphs.py /path/to/characters.901225-01.bin
# Plus/4 TED: 2 KB chargen at kernal $D000 image (offset 0x1000). First 1 KB =
# uppercase/graphics, second 1 KB = lowercase/upper. Do not extract 4 KB.
python3 scripts/build_glyphs.py /path/to/kernal.318005-05.bin --machine ted --kernal-offset 0x1000
```

This writes `assets/c64-glyphs.svg` or `assets/ted-glyphs.svg`. C64 tests reconstruct all 512 glyphs and compare the complete SHA-256, including the source's one-bit `@`/inverse-`@` difference in both banks. TED unit tests lock the display SHA, 2 KB source note, hardware-inverse high halves, and the C64↔TED differing-ID set.

### Format and source references

- [Commodore 64 Programmer's Reference Guide: character definitions](https://www.devili.iki.fi/Computers/Commodore/C64/Programmers_Reference/Chapter_3/page_104.html): character-set sizes and memory offsets.
- [Michael Steil's Commodore Charset / PETSCII / Keyboard Reference](https://www.pagetable.com/232): screen-code ordering, inverse glyphs, and PETSCII distinctions.
- [C64 output guide](c64-output.md): binary exports and the runnable C64 player.

## C64 PRG player

`native-backdrop-export.js` holds shared backdrop export helpers (`backdropExportActive`, `prepareNativeBackdropFrames`, block screen code `160`). `c64-export.js` re-exports them for older imports. `c64-export.js` emits a generated 6502 player with a machine-specific BASIC stub: C64 `10 SYS2061` at `$0801`, or C128 native `10 SYS7181` at `$1C01` when `machine:'c128'`. Do not add a ROM binary to the repository. Export uses `buildNativeExportFrames` in `index.html`: when `backgroundEffect` is `field` or `plus4-field`, frames come from `animationCells` (including still frame 0) and `prepareNativeBackdropFrames` writes solid block `160` plus `backgroundMatte` ink into empty cells before compile (VIC color RAM or Plus/4 `tedToAttr`). Occupied cells keep movement/color glyphs. Otherwise still mode uses the live grid; animation mode uses `animationCells`. VIC output always uses the canvas background for both border and background registers; image transparency, white backgrounds and raster resolution settings do not alter native screen data. C128 also sets `$D8=$FF` and mirrors `$D018` into `$0A2C` so the IRQ editor cannot undo VIC setup.

For any ID above 255, snapshot the runtime 4096-byte source atlas and pass it as `glyphBits`. Deduplicate exact patterns across every sampled frame, reserving slot 0 for a blank. Reject more than 256 patterns, including the blank, before creating a download. Map frames to those RAM slots without mutating source cells. Initialize the 2048-byte charset at `$C800` through the first frame's changed-run stream, before starting the clock; it stays constant across frames and loops. Select VIC bank 3 (`$DD00 & $FC`), screen `$C400`, charset `$C800`, `$D018=$12`, and KERNAL screen page `$C4`. Preserve sprite pointers and restoration. New RAM-path checks use py65 and independent SVG patterns; full VICE/hardware validation remains open. Browser image/video output has no 256-pattern limit.

- Validate dimensions 1–40 by 1–25; center the canvas within 40 × 25 cells and preserve 40-byte screen stride. Require numeric codes or empty cells in every exported frame. Empty cells are screen code 32; numeric 0 remains valid.
- Initialize exactly 1000 screen/color cells, preserving sprite pointers and memory beyond the color plane. For ROM-only IDs 0–255, retain screen `$0400`, VIC bank 0 and `$D018=$15` (the low-level ROM-bank-1 API retains `$17`). RAM-backed output uses the addresses above and blank slot 0 instead of ROM space code 32. Both use standard character mode and the chosen background/border.
- Frame stream: little-endian duration in 60 Hz jiffies, then changed runs `[addressLo,addressHi,count,value]` (count 1–255). A zero count instead introduces `[literalLength,...literalBytes]` (length 1–255). Repeated bytes use the original format; adjacent differing bytes share a literal run. A zero literal length introduces packed color data: `[addressLo,addressHi,0,0,cellCount,...packedInks]`, count 1–255, low nibble first. Consume exactly that many cells; ignore the unused high nibble of an odd final byte. Only color-RAM literals use packing. Emit the optional 51-byte decoder only if aggregate stream savings exceed its footprint; otherwise keep the original byte stream and decoder. Never include unchanged cells in a delta run. Address 0 ends a frame/update block. Address `$0001` followed by a little-endian pointer calls a shared update body, then restores the main stream pointer. Blocks contain ordinary run commands and a zero-address return, never further calls. Pool exact duplicate bodies only when savings exceed the optional 41-byte decoder footprint; durations stay in the main frame stream. Duration 0 ends a loop; `$FFFF` redirects to a little-endian stream address. The first frame fully initializes both planes. Subsequent frames and the loop transition write changed runs only. The redirect reuses the frame sequence without duplicating it.
- Round cumulative shared frame boundaries to 60 Hz ticks, so loop duration stays balanced. Keep KERNAL IRQs running, track low-byte clock wrap, and check STOP while waiting. The first picture is decoded before starting the loop clock. Updates are not raster synchronized and may show tearing; very fast complex updates require full-machine validation. The normal KERNAL clock is 60 Hz on PAL/NTSC, independent of video refresh.
- Estimate subsequent and loop-transition CPU work conservatively (repeated runs: 13 cycles/write plus 160/run; literal runs: 20 cycles/write plus 220/run; packed color runs: 40 cycles/write plus 320/run; 2500/frame overhead; 300 additional cycles per shared-block reference) against PAL CPU time for the frame. Reject excessive work with an actionable slower/simpler message. Bound code plus stream below `$A000` (maximum 38,911 loaded bytes, excluding the two-byte load header). This is a conservative first player, not a cycle-accurate performance guarantee.
- C64 repetitions are download-panel state: 0 loops continuously; 1–100 holds the final frame after that many loops. Still output holds until RUN/STOP. Preserve `$FB–$FE` and display registers on the stack, disable the cursor during playback, clear the screen on exit, and return to BASIC with a balanced stack.
- Snapshot source/settings before lazy importing the exporter. Share the active export guard, disabled actions, cancellation during loading, cached completed-file identity, and 60-second replaced-URL grace period with other animation exports. Failed/canceled work must not replace the last completed file.
- Tests use pinned development dependency `py65==1.2.0`, installed in CI, to execute actual downloaded PRG machine code. Documented KERNAL STOP/CHROUT calls and the clock are stubbed. Assert screen/color RAM, both banks, inverse/code-zero values, row stride, loop order and timing at PAL/NTSC CPU speeds, low-byte wrap, scratch/register restoration, sprite-pointer boundaries, stack balance, and exit. This does not emulate VIC-II/CIA chips, IRQ latency, actual KERNAL ROM, disk loading, or physical hardware. The separate `npm run test:vice` suite checks real ROM/chips and D64 loading on PAL/NTSC, with host-only debug symbols, including optional **procedural-v2** column-wave and fld-blinds loops (`tests/vice.integration.mjs`). `npm run test:vice:hosts` is the smaller Plus/4 and C128 80-col smoke (one still PRG each, TED or VDC memory, STOP poke at `$91`, `READY.`). See [VICE validation](vice-validation.md) for setup, 16 C64 scenarios, the host smoke, and STOP-injection limits. Physical hardware checks remain open.

**Expanded memory.** `c64-reu-export.js` holds three players that share one frame loop: `createC64ReuDisk` (C64 + REU), `createC128Bank1Disk` (C128 40-col, banks 1 and 0 above `$4000`) and `createC128VdcExtraDisk` (C128 80-col: the same banks, changed screen/attribute rows copied to the VDC at 2 MHz, `vdcCopyMs()` calibrated in VICE); see [Expanded memory](expanded-memory.md). The editor's `#c64Memory` select (`none`, `reu`, `c128-bank1` labelled **C128 extra RAM**) is export-panel state, not a project field. `expandedMemoryTarget()` returns `reu` only on Machine C64 and `c128-bank1` on Machine C128 or C128 80-col (the export and readiness pick `createC128VdcExtra*` on 80-col); `syncExpandedMemory()` (called from `updateNativeExportLabels()`) disables the select on Plus/4, disables options for the other machine, resets an unavailable choice to `none`, and forces and locks `#c64Format` to `d64` while either is selected. The export key includes the target; filenames add `-reu` or `-ram`. Export uses the same `buildNativeExportFrames()` frames and repetitions as the standard player, with no timing override. The readiness panel calls the matching builder with `analyze:true`. Covered by `tests/c64-reu.spec.cjs`, `tests/c64-reu-export.unit.mjs`, `tests/c128-bank1-export.unit.mjs` and `tests/c128-vdc-extra-export.unit.mjs` (py65 harnesses `tests/c64-emulate.py` and `tests/c128-emulate.py`; the latter models VDC registers 18/19/31 and RAM with `display: 'vdc'`).

KERNAL call contracts: [STOP `$FFE1`](https://www.devili.iki.fi/Computers/Commodore/C64/Programmers_Reference/Chapter_5/page_301.html) returns Z set for RUN/STOP; [CHROUT `$FFD2`](https://www.devili.iki.fi/Computers/Commodore/C64/Programmers_Reference/Chapter_5/page_278.html) sends the clear-screen character after STOP restores default channels. The normal IRQ calls UDTIM; the player must not increment the clock itself.

## CI environment

For a PR limited to motion rendering and small additions to existing motion controls, apply the `ci: motion only` label. CI runs one job each for Chromium, iPad landscape and iPad portrait, covering motion, preview, independent color and movement cycles, and exports. Depth geometry checks still run. Before labeling, confirm the focused list includes the specs for the affected behavior. Remove the label for broader UI or interaction changes.

For a small animation/UI change that should not pull native py65 or video-decode suites (even when those test files appear in the diff), apply `ci: light`. It keeps the change-scoped selection but drops py65/ffmpeg-heavy specs, while still ensuring `tests/animation.spec.cjs` when the animation pipeline changes. Unlabeled PRs, pushes to main and manual workflow runs use the normal focused or full matrix.


GitHub Actions uses the official `mcr.microsoft.com/playwright:v1.58.2-noble` image, matching the pinned npm package. Update both versions together. The image supplies browser builds and OS dependencies; installing them from the runner's slow Ubuntu mirror previously consumed the entire job deadline before tests began. FFmpeg and a Python virtual environment with `py65==1.2.0` provide independent export checks.

Run CI with one worker for stable headless WebKit resource use. The two serial multi-effect/project-color scenarios have explicit 60-second limits; their assertions are unchanged. Each browser runs in a separate matrix job with one worker. Playwright's 20-minute per-browser global timeout leaves time to upload reports inside the 30-minute job budget; obsolete runs on the same ref are canceled automatically. Source: [Playwright CI guidance](https://playwright.dev/docs/ci) and [Docker image guidance](https://playwright.dev/docs/docker).

## Compact cleanup and C64 preflight

Undo/Redo remain grouped. Selection actions occupy a reserved strip below the canvas without covering artwork or changing canvas dimensions. Undo preserves the active tool; project loading restores its saved Paint/Eraser state. Tap endpoints and canvas arrow/Enter input provide alternatives to dragging. Help is a manually activated popover dialog with Close/Escape and focus return; canvas dismissal must consume the gesture. Portrait settings start closed.

C64 `analyze:true` uses the same run encoder and work estimator, returns program size and worst update/budget ratio, and suppresses only memory/work rejection for diagnostics. Ordinary export still enforces both. Preflight snapshots source settings, invalidates stale async results and checks geometry/patterns before generation. Longer-loop remedies must pass the ordinary exporter and apply through history. Estimates are not hardware guarantees. Full PAL/NTSC 40 × 24 wave capacity expansion remains an investigation.

Portrait iPad settings start closed and dock beside the canvas when opened, keeping artwork and export cancellation reachable. Phone settings retain their overlay behavior.

## C64 capacity measurements

The exporter diagnostics also report `playerBytes` and `streamBytes` split into `characters`, `screen`, `color` and `framing`. These are byte counts, not cycle measurements. Their sum equals `programBytes`, excluding the two-byte PRG load address. `packedColorSavings` reports raw stream bytes saved; when nonzero, subtract the optional 51-byte decoder cost for the net program reduction before sharing. `sharedBlockSavings` reports additional stream savings after packing; subtract its 41-byte decoder footprint when nonzero. `sharedBlockCount` and `sharedFrameReferences` expose reuse. Framing includes reference pointers and shared-block terminators. Byte accounting itself does not change acceptance limits.

`tests/c64-capacity.spec.cjs` samples the actual browser animation functions through a test-only route injection; the shipped page exposes no test API. It checks 20 full-screen cases, accepted/rejected agreement, analysis byte identity, RAM-character accounting and exact loop ticks. Its JSON attachment records the capacity matrix for each browser. See [results and next experiments](c64-capacity.md).

Packed-color CPU tests optionally observe `frameStart` / `frameReady` symbols in `c64-emulate.py` without changing player bytes. Distinguish decoder-entry deadlines from completed-frame times: copying a full screen takes measurable CPU time. The full-screen test requires starts within one tick of cumulative deadlines, copies inside each frame budget and exact screen/color states across two loops. The packed decoder still needs new full VICE and physical-hardware validation.

Shared-update regressions execute the real call/return decoder with one level of nesting, including initial-frame pooling, RAM glyph initialization, unequal holds, independent effect rates, continuous/finite loops and clock wrap. The full-screen 96-sample four-cycle case checks two complete eight-second loops at both CPU speeds. Shared code still needs full VICE and physical-hardware validation; prior VICE measurements describe earlier decoders.

Candidate selection compiles actual output sizes: if the shared candidate exceeds timing, retain a valid unshared candidate that fits both timing and memory. Analysis and normal export select the same bytes. A 40 × 4 fast-animation regression preserves viable 2,430-byte output instead of rejecting it for call overhead. Compilation and acceptance checks are separate so diagnostic analysis still reports blockers without relaxing download limits.

The literal decoder copies with `LDA ($FB),Y` / `STA ($FD),Y`, then adds the completed count to `$FB/$FC` once. Do not advance the destination after a run: the next command replaces it. Packed decoding keeps Y at zero and inlines source increments and nibble writes, preserving carry handling on both pages and an exact odd-tail count. Code size is 388 bytes without optional decoders, 439 with packed colors, 480 with both packed and shared blocks. `tests/c64-decoder.spec.cjs` checks actual CPU cycle ceilings against recorded pre-change fixtures, exact byte output and short/255-boundary lengths. Updated work estimates are conservative; full VICE validation remains open.

## Native rows and candidate selection

#### Player selection

The editor uses `createC64AdaptiveProgram` for readiness, tested loop-duration remedies, and PRG/D64 downloads. Inspect `diagnostics.renderer`, `programBytes`, `memoryLimit` and `worstUpdateRatio` when investigating selection.

| Order | Renderer | Selection rule |
| --- | --- | --- |
| 0 | `backdrop-bands` | VIC `field` backdrop, ROM glyphs, at most 255 sampled frames, and both budgets pass (`c64-backdrop-bands.js`). Eight `$D020`/`$D021` bands from the matte, plus the sampled picture. Plus/4 and 80-col never take this path. If it does not fit, replay is used and fine scroll is not a fallback. |
| 0 | `fine-scroll` | `scroll-x`, `scroll-y`, or `scroll-diagonal` with color and backdrop off, ROM glyphs, and every sampled frame at least 2 jiffies (`c64-fine-scroll.js`). Eight jiffies glide `$D016`/`$D011` through 0–7. Two to seven jiffies hop 0 and 4 for the whole loop (`scrollStep` 4). A one-jiffy frame stays on replay. The player counts television frames, not `$A2`. `$02A6` picks the table: 0 is NTSC, 1 is PAL. The whole loop is rounded once, and every step uses that count, so a 5-jiffy cell and a 6-jiffy cell do not take different holds. PAL rounds total jiffies × 50/60, NTSC rounds the total jiffy count, and the minimum is one frame. A 45-jiffy cell holds 5 PAL frames or 6 NTSC frames, so one trip of a 12-second 16-row loop runs about 12.8 seconds. The timing budget is the unrolled copy, 8 cycles a cell plus 40, so four trips of that loop still glide. A diagonal color move walks the window once, so up-left and down-right of a 16×16 picture fit that blank (0.37.5). The GIF still uses jiffies. The next picture is built on a spare screen at `$8400`. The color move starts at raster 251 or later and finishes before the next picture, using the rest of the bottom border and the top border. Scroll-register writes use raster 251–311 or 0–47. A color move over 2800 cycles does not fit that blank and stays on replay. One axis of 16×16 is 2048 cycles and still glides; 16×16 diagonal and 20×20 up do not. Resting scroll during playback is X=0 and Y=0 (`$D011`=$18); exit restores `$1B` / `$08` and copies the spare screen back to `$0400` when that bank is showing. The GIF stays whole-cell. |
| 1 | `paired` | Two or more frames, ROM-backed glyphs, at most 256 distinct screen-code/ink pairs across the sampled frames and any required padding, and both budgets pass. |
| 2 | `generic` | General changed-run player. Used for stills and when paired is ineligible or exceeds either budget and the generic candidate fits. `createC64Program` explicitly requests this renderer. |
| 3 | `native-rows` | Compiled row routines for 2–256 frames when the earlier candidates are unavailable or exceed a budget. Normally selected when both budgets pass. `createC64RowProgram` explicitly requests this renderer. |
| 4 | `procedural-v2` | Table-driven `column-wave` and `fld-blinds` when `motionSource` is present and eligible (`c64-procedural-vic.js` / `c64-procedural-codegen.js`): bend/gap tables replace full-frame replay on movement-only exports. With color or backdrop animation, `motionSource` is omitted and the adaptive stack uses sampled frames like other effects. |

If no renderer fits, the exporter retains the generic diagnostics and errors unless the timing override applies as described below. All candidates consume the same sampled pictures and frame durations (procedural-v2 uses the same loop ticks but estimates per-cell remap work instead of diffing sampled grids).

**Paired stream.** A pair is a native screen code plus a four-bit ink. Empty cells use ROM screen code 32. The dictionary includes the blank/default-ink pair used for padding and counts combinations across the entire animation. For example, one glyph used in three inks consumes three entries. A paired command contains a two-byte screen destination, a one-byte count (1–255), and that many dictionary indexes. The decoder uses separate lookup tables for screen codes and inks and writes both at the same cell offset. The encoder may bridge up to three unchanged cells with identical writes, and it shares identical update bodies using the existing stream mechanism. Paired payload bytes are counted under `streamBytes.screen`. The 256-entry limit and both playback budgets are separate checks.

**Native row stream.** `c64-native-rows.js` plans exact sampled row states grouped by physical page and value. The generated renderer indexes per-frame routine addresses, patches each row's JSR operands, and writes via absolute,Y. It preserves X/Y for subsequent row dispatches. Address `$0002` plus one frame-index byte invokes it from the existing stream. It initializes via the generic first-frame encoder, counts packed savings only for that retained initialization, and retains durations, loop redirect, RUN/STOP and restoration.

Native code/table bytes are included in `playerBytes`; dispatch records and first-frame runs remain in `streamBytes`. Frame counts are limited to 2–256. The native guard uses actual program size and a conservative per-frame work estimate. Analysis and downloads select identical bytes; `analyze:true` suppresses rejection only for diagnostics. The owner confirmed the reference D64 playback and RUN/STOP in Poke on iPad; broader full-machine and physical validation remain open. See [architecture, reference measurements and validation gate](c64-native-rows.md). The optional VICE suite imports the module by file URL so relative planner imports resolve correctly.

Native picture lookup columns are shared across identical complete glyph/color states; empty glyphs normalize to the output blank. `nativeFrameStates` counts distinct columns, while `frameCount`, stream durations, per-original-frame costs and finite-loop semantics remain unchanged. A 192-sample, eight-cycle reference falls from 32,978 to 16,850 program bytes by eliminating duplicate lookup entries, without reducing drawing work. Tests cover 384 samples at PAL/NTSC CPU speeds, unequal holds, color-only differences, code zero/empty equivalence and loop transitions.

`createC64AdaptiveProgram({allowTimingOverrun:true})` permits only timing overflow and still requires the selected candidate to fit program memory. Normal valid-candidate selection remains first. The paired player still requires both budgets to pass. The override may select a memory-fitting native candidate when the generic program exceeds memory or has a higher worst-update estimate. The UI always displays the remaining timing warning, records consent against current project/mode identity, captures the flag before lazy loading, and includes it in download cache identity. Withdrawing consent cannot reuse a cached over-budget export; changed artwork/animation clears consent. Geometry, glyph, frame and memory validation are unchanged.

C64 placement uses `floor((40-columns)/2)` columns and `floor((25-rows)/2)` rows. Apply the same screen offset to initial generic writes, delta writes and native glyph/color destinations. Center the canvas bounds, including empty cells, so motion never shifts the placement itself. Odd spare cells remain on the right/bottom. C64 animation previews display the full 320 × 200 screen with the same padding; other image/animation downloads keep their original dimensions.

## Project save handoff

Editable project downloads use a self-contained base64 data URL with an octet-stream MIME type and JSON filename, avoiding expiring Blob URLs for deferred Safari handoffs. UTF-8 encoding is chunked before base64 conversion. Keep a new-context fallback target with noopener so an ignored download attribute cannot replace the editor. The request remains synchronous with the user gesture. Other artwork downloads keep their existing Blob paths.

Feature-detect file sharing with canShare and a JSON File before exposing Share / Save project. Build the current file synchronously inside the click handler, then invoke navigator.share. Preserve source and autosave, restore the button after success/cancel/failure, and distinguish a browser download request/share handoff from verified disk saving. Native iPad save completion requires physical-device verification; headless WebKit download events alone do not prove the reported Safari error is fixed.

The Project name field is the export stem shared by save actions and every artwork export. Trim whitespace, remove pasted trailing .json suffixes case-insensitively, replace filesystem-reserved/control characters, reject empty or dot-only stems, and append the fixed lowercase `.json` suffix on download. v3 JSON and device autosave store the stem in `projectName` when set; loading a project restores the field. Name changes are not undo history entries.

Generate the initial filename once per page in `project-naming.js` from two 48-word lists (adjectives, nouns) using `crypto.getRandomValues`, joined with a hyphen (2 304 combinations). Regenerate only on the explicit icon button or New Project; `regenerateProjectFilename` retries up to 16 draws so the new stem always differs from the current value. Do not regenerate on menu navigation or saving, and never overwrite a user edit implicitly. Names are convenient defaults, not guaranteed unique identifiers across devices or sessions.

Project navigation groups filename/download/native sharing separately from project/text-grid opening. Keep the menu within the viewport and scrollable at enlarged text sizes. Invalid filenames reopen the menu, retain the entered value, mark the field invalid and focus it for correction; no file request occurs.

Show only the capability-selected saving action: native sharing when available, otherwise project download. Do not reveal a duplicate download action on share failure; keep native retry available. The name field holds a stem with a separate fixed .json suffix. Strip pasted trailing .json suffixes case-insensitively before validation and append exactly one lowercase .json. Other suffixes are part of the stem and cannot change the output file type.

### Diagonal scrolling

`scroll-diagonal` accepts `scrollDirection` up-left/up-right/down-left/down-right, default up-left when omitted. Starfield and Sine scroller also accept all eight scroll directions. Wipe retains cardinal-only scroll directions. At motion phase p, inverse-map source x by floor(p × columns), source y by floor(p × rows), independently wrapped; right/down negate the corresponding offset. Carry glyphs and cell inks together before the shared color pass. Target max(columns,rows) samples per cycle using existing cycle/budget rules. Preserve existing cardinal bytes. Switching to a cardinal-only effect resets a diagonal to a supported direction. Existing v3 projects remain valid; earlier app versions reject the new effect identifier.

The movement menu exposes one `scroll` UI option with all eight directions. `animationSettings()` maps that UI choice to `scroll-x`, `scroll-y` or `scroll-diagonal` from direction before snapshots/serialization; imports map those identifiers back to the one Scroll choice. This preserves existing v3 cardinal identifiers and byte expectations. Changing direction never changes the visible effect choice.

### Phone workspace first pass

At widths up to 600px, or short viewports up to 1000px wide and 500px high, apply safe-area insets to the app and keep settings as an absolute overlay. This overrides the tablet dock rule in short phone landscape windows. Keep viewport fitting and source data unchanged. `phone-workspace.spec.cjs` covers three phone sizes and their rotations with real erase/Undo actions, exact project comparison, exported PNG pixel checks and screenshot attachments. Headless viewport tests do not verify a physical notch, on-screen keyboard or finger reach.

Short phone landscape additionally hides the idle selection dock for Paint/Eraser/Text and visually hides the tool hint while retaining it for assistive technology. Selection/shape tools reserve the dock before pointer-down, avoiding mid-gesture canvas resizing. A regression compares canvas height against the prior reserved-space layout and checks stable selection geometry and reachable Deselect.

### Canvas commands

Raskin review M4. `#canvasTool` sits in `.strip-end` with the Undo/Redo group (wrapping together on phones) and carries a ▾ menu marker, so it no longer reads as a drawing tool. Opening the popover defaults **To ink** to the brush ink and **From ink** to the most-used other ink in scope, unless the user already chose them this session; `#replaceInkSummary` names both. `canvasScope()` limits Recolor and Replace to the selection when one exists (captured before `remember()`, which clears the selection); `magic-replace.js` takes an optional `inScope` filter. When the glyph panel is docked, the popover is placed to its left so Replace glyph can pick from it. Covered by `magic-replace.spec.cjs` and `magic-replace.unit.mjs`.

### Tool options and canvas hint

Raskin review H3. `createToolModeMenu` always renders the first mode's icon on the Paint, Pick and Fill triggers, so tools never share an icon (Paint and Fill ink-only used to show the same droplet). A non-default mode adds `.tool-mode-badge` (`MODE_BADGE`: square = glyph only, drop = ink only, bar = background) and extends the trigger's accessible name, e.g. `Paint: ink only`. `buildDrawingHintText` (`editor/stage-hint.js`) uses one grammar: `Tool · option · ink · action`, omitting parts that do not apply, then ` · Symmetry: …` and ` · Two-finger drag pans`. Covered by `stage-hint.unit.mjs` and `tool-options-visible.spec.cjs`.

### Status feedback

Raskin review M1/M2. `setStatus` clears routine stage messages after `STATUS_FADE_MS` (6 s) so stale text is not read as current state; messages matching `STATUS_PERSIST` (failures, warnings, limits, "first" prompts) stay until replaced. `#downloadStatus` mirrors status only while the Download dialog is open. The header save chip shows its compact word (**Saved** / **Not saved**) beside the icon above 600 px. Covered by `status-feedback.spec.cjs`.
### Shortcuts and quasimodes

Raskin review L1. Implemented beside `strokeAndRedraw` in `index.html`: a confirmed two-finger tap (both touches within 300 ms, lifted within 400 ms, neither moved >12 px) reverts the one-cell stroke the first finger began and then clicks **Undo**; an accidental second touch during a drag is still ignored (`interaction.spec.cjs`). Holding Alt switches to Pick and restores the previous tool on keyup or window blur. Holding Space on a zoomed canvas pans with a mouse or pen drag and stops drawing listeners. L3: `.help-trigger::after` extends the touch area to about 40 px. L4: `.animation-section>.note` spans the grid. Covered by `shortcuts.spec.cjs`.

### Stage layout stability (tablet and desktop)

Above 600px wide and 500px high, stage chrome must not move when state changes (Raskin review H1):

| Element | Rule |
| --- | --- |
| `#dimensions`, `#status` | Equal fixed slots (`clamp(64px,18%,220px)`), truncated with an ellipsis, so the centered zoom/grid/symmetry controls keep their position. |
| `#previewBanner` | Lives inside `.stagebar` and overlays it (leaving the stage help button exposed). `#stageCanvasView` is `inert` during preview. No row is inserted above the canvas. |
| `.stage-footer` | One fixed 46px row holding `#stageHint` and the selection dock. Selecting Select, Line or Rectangle, or making a selection, does not resize the canvas. |
| `#downloadDialog` | Fixed height; `#exportTabs` sits above the two-column layout, so switching tabs keeps tabs and Close in place. |

Phones and short landscape keep the earlier behavior: a `matchMedia` listener moves the hint and selection dock back to their original DOM positions (`.stage-footer` is `display:none`), and the idle selection dock is removed to give space to artwork. The Text tool's entry (`.text-entry`) also moves into the footer as a one-line text box with its status and Apply/Cancel, replacing the hint while Text is active; phones keep the multi-line panel. `canvas-space.spec.cjs` measures canvas, zoom and symmetry boxes across tools, selection, a long status, preview and Return to drawing at five tablet/desktop sizes (including Text with typed text), plus Download tab geometry.


### Perspective floor horizon

Optional numeric `floorHorizon` applies only to `perspective-floor`. Allowed values are `0`, `0.125`, `0.25`, `0.375`, and `0.5` (top edge, 1/8, 1/4, 3/8, 1/2 of the picture height). A missing field means `0`. Any other present value rejects the project. `Math.floor(fraction × rows)` top rows are copied from the source and do not move. The floor is projected into the remaining rows, with depth measured from that line, and its wrapped texture is only those lower rows. Cap the still band at `rows - 1`, so a one-row picture stays a full floor. Other depth effects ignore the field. `0` matches frames from before the control. Persist through animation settings, history, autosave, snapshots, and ZIP timing. Preview and every animation download use `depthSurfaceFrame`.

### Rotating solid surfaces

`solid-motion.js` implements `rotating-cube`, `spinning-globe` and `rolling-drum`. Inverse-rotate perspective rays from camera (0,0,-4) and sample the nearest cube slab, sphere, or capped X-axis cylinder intersection. Fit using the shorter canvas dimension so cells remain square. Cube faces each map the full artwork; the sphere uses longitude/latitude; the drum uses axial/angular coordinates and planar end caps. Clamp planar texture edges and wrap angular seams. Empty nearest-surface samples show background rather than revealing rear faces. No lighting, glyph deformation, randomness or new project fields are introduced.

Normalize phase modulo one before rotation for exact endpoint closure. Cube yaw completes a full turn while tilt oscillates; the globe has fixed tilt; the drum rolls around its axis with a fixed yaw. Select 48 samples per cycle and require 12 when rates compete for the shared budget. The usual independent color pass follows projection. Hide wave and depth-travel controls. All three identifiers validate in v3 and flow through snapshots, cache identity, autosave, JSON and ZIP metadata. Existing files keep their behavior; older application versions cannot open these new effect identifiers.

Geometry tests cover empty and narrow grids, mixed-bank glyph/ink pairs, silhouettes, latitude mapping and source preservation. Browser checks extend the depth export matrix to GIF/ZIP pixel equality, PRG/D64 bytes and repeated video cycles; separate UI tests compare paused preview pixels to GIF, save/reload settings and reject undersampled rates. **`tests/depth-triage.spec.cjs`** attaches sparse vs dense adaptive-export snapshots for perspective floor, curved road, and tunnel flight ([depth-effects-triage.md](depth-effects-triage.md)). Local geometry checks are not browser or physical-device performance evidence.


## Bonfire movement and colors

- Movement identifier `bonfire` derives a centered flame silhouette from the source glyph/ink pairs. `bonfire.js` samples five tapered tongues with integer temporal harmonics. Heat is strongest at the base, with wandering centers and oscillating heights. Threshold heat at 0.10; empty destinations remain empty. Occupied source indices form a row-major texture, sampled by destination x and a source row moving upward twice per cycle. Glyph bitmaps stay intact; source artwork, inks, replay and background are unchanged. Empty input stays empty. This is a procedural flame composition, not a simulation of burning the original picture.
- Color identifier `bonfire` applies the independent periodic heat field at destination coordinates after movement. Clamp heat to [0,1], multiply by six, floor and cap at five; map to C64 inks [9,2,10,8,7,1] (brown, red, light red, orange, yellow, white). Skip empty cells. Original inks do not offset this palette. With Still drawing, only occupied inks change.
- Both use 48 target samples per cycle; movement requires 12 and color four under the existing shared budget warning. Independent cycle rates, export snapshots, cache identity, v3 JSON validation, history and ZIP timing metadata use the existing effect fields. Hide irrelevant direction/wave controls. Loop endpoints normalize modulo one; no mutable random state or warm-up is required. All preview, GIF, ZIP, video and C64 paths use the shared `animationCells` frames. Native exports retain their usual memory/timing checks; no full-screen native performance claim is made.
- Tests: `tests/bonfire.unit.mjs` covers degenerate dimensions, valid source pairs, empty input, deterministic order, taper and exact endpoint closure. `tests/bonfire.spec.cjs` checks controls, independent rates, Undo/autosave, source preservation and preview/GIF/ZIP pixels in Chromium and both iPad layouts. CI results are separate from implementation status; visual review on iPad and physical C64 playback remain pending.


### New project and shared export naming

`projectStem()` validates the transient name for all formats, strips repeated trailing `.json`, replaces reserved/control characters and removes trailing dots/spaces. `projectFilename()` adds the fixed JSON extension. Still text/SVG and binary downloads use the shared download helper. PNG, animation and C64 exports capture the stem before asynchronous work. Animation and C64 cache keys include the captured name so renaming cannot reuse an old filename. ZIP internal paths and C64 disk directory names remain stable; the outer filename uses the project name. No v3 schema or application version change is needed.

`export-filename.js` builds artwork download names: `exportAnimationEffectSlug()` joins active movement, color, and backdrop effect ids with `EXPORT_EFFECT_SEPARATOR` (`_`, not `+`) so compound slugs stay portable on common filesystems (or `still` when all are `none`). An integer cycle count above 1 is appended to that effect as `-4x` (`motionCycles`, `colorCycles`, `backgroundCycles`). One trip is unmarked. Video file repetitions stay after the pixel size. GIF, video, and frame ZIP use `animationRasterFilename(stem, snapshot, width, height, kind, …)`. Still PNG uses `stillPngFilename(stem, width, height)`. Native PRG/D64 use `nativeProgramFilename(stem, machine id, snapshot, {moving, columns, rows, extension})`, which always includes the machine slug (`c64`, `c128`, `c128-80`, `plus4`) and uses `still` when C64 export mode is Still drawing, otherwise the same effect slug as raster exports. The download dialog `#exportFilenameNote` must call these helpers via `updateExportFilenameNote()` — never hand-built filename examples. Use `preferredVideoExtension()` from this module for filename hints (do not import `video-export.js` at app boot; lazy export tests intercept that load).

New Project confirms replacement when artwork, replay events or unplaced text exist, refuses to interrupt an active animation/C64 export, and uses one drawing-history entry. It clears pending tools/text and preview through `remember()`, applies a blank 16 × 16 default project, resets timing consent, generates a fresh name, and immediately autosaves. Undo restores artwork/settings/replay through the existing history contract; the name remains independent of history. A confirmation is not evidence of an external saved backup.

### Diagonal Sine scroller

`sine-scroll` accepts the four diagonal `scrollDirection` values without new project fields. Existing cardinal frames remain unchanged. Each diagonal movement cycle crosses one width and one height, independently wrapped. In cell coordinates, the travel vector is (dx × W, dy × H), where right/down are positive. The bend uses its normalized perpendicular (−dy × H, dx × W). Spatial phase is (x/W + dx × dy × y/H)/2 × 50/waveLength. Multiply its sine by 2 × min(3,max(1,min(W,H)/4)) × waveAmplitude/100, then round each perpendicular component before adding it to the inverse travel lookup. This leaves the sine curve stationary while glyph/ink pairs travel through it. Wrapping and whole-cell rounding can create seams or repeated cells, particularly on small canvases.

Diagonal sampling targets max(24,W,H), retaining the existing shared budget, independent rates and four-sample minimum. Preview, GIF, ZIP, video and C64 exports consume the shared frame function. Missing direction still defaults to left. Save/open and autosave keep the diagonal value; older app versions reject this newly supported combination. `sine-scroll.unit.mjs` covers cardinal regression frames, diagonal geometry, narrow canvases, source preservation, sampling warnings and loop closure; focused browser coverage is in `sine-scroll.spec.cjs` and `diagonal-scroll.spec.cjs`.

### FLD blinds (research only)

`fld-blinds` inserts variable blank rows between source rows on a fixed **W × H** grid using per-row `waveValue` plus motion phase. Uses movement height/wavelength controls; no scroll direction. Movement menu: **Row blinds (FLD-style)**. See [fld-blinds-spike.md](fld-blinds-spike.md) and [fld-blinds-native.md](fld-blinds-native.md). Coverage: `tests/fld-blinds.unit.mjs`, `tests/fld-blinds.spec.cjs`, `tests/research-motion-capacity.spec.cjs` (40×24 matrix).

### Column-wave (research only)

`column-wave` scrolls horizontally (`left` / `right` only) and adds a per-column vertical offset from `waveValue(waveShape, (x/W)×50/waveLength + phase)` scaled like Sine scroller bend. Samples `max(24,W)`. Movement menu: **Column wave (DYCP-style)**. `researchMotionEffect` in `index.html` still preserves effect ids absent from the picker. See [column-wave-spike.md](column-wave-spike.md) and [column-wave-native.md](column-wave-native.md). Coverage: `tests/column-wave.unit.mjs`, `tests/column-wave.spec.cjs`, `tests/research-motion-capacity.spec.cjs` (40×24 matrix; sparse @ 2s exceeds generic timing budget).

`diagonal-wave` (Movement menu **Diagonal wave**) samples along the travel diagonal: `position = (dx·x/W + dy·y/H) / 2 × 50 / waveLength`, `shift = round(waveValue(shape, position − phase) × min(3, max(1, min(W, H) / 4)) × amplitude / 100)`, source cell `(x − dx·shift, y − dy·shift)` wrapped. Height scales that 1–3 cell reach directly (100% is the full reach; this effect does not use the ×2 used by row/column wave). Samples `max(24, W, H)` per motion cycle. Glyph and ink move together. Native C64/C128 export does not set `motionSource`, so the adaptive sampled-frame player is the only profile. Coverage: `tests/diagonal-wave-longitudinal.unit.mjs`, `tests/diagonal-wave-longitudinal.spec.cjs`. See [diagonal-wave-wipe-prep.md](diagonal-wave-wipe-prep.md).

## MCP server (agents/petscii-preview)

The `petscii-preview` MCP server lets coding agents draw and export projects. User setup is in its [README](../agents/petscii-preview/README.md); the change history is in the [MCP improvement plan](mcp-improvement-plan.md). It runs locally over stdio only.

### Layout and data flow

| Part | Role |
| --- | --- |
| `run-mcp.sh` | Launcher used by `.mcp.json` (Claude Code) and `.cursor/mcp.json` (Cursor). Checks the virtualenv and Node.js 22+; `PGL_NODE` selects a Node binary |
| `src/server.py` | Tool, resource and prompt surface (`mcp>=2.3,<3`, `MCPServer`). Typed arguments; failures become `is_error` results |
| `pgl-shared.mjs` | Imports the editor's modules and mirrors named `index.html` functions (below). The only place frame, colour and native-export rules are decided |
| `pgl_cli.mjs` | One-JSON-line Node commands: `validate`, `list-effects`, `plan`, `render-plan`, `export-native`, `export-text-grid`, `import-text-grid`, `plan-text` |
| `src/pgl_export.py` | Rasterizes render plans to PNG/GIF/ZIP/video and writes SVG. No colour or timing decisions |
| `src/drawing.py` | Cell edits, selection, undo/redo, replay recording |
| `src/project_store.py` | Load, editor validation, atomic save, write guard, session folders |

### Editor functions mirrored in `pgl-shared.mjs`

Change these together with `index.html`; `smoke/editor_parity.py` catches drift.

| `pgl-shared.mjs` | `index.html` |
| --- | --- |
| `animationSource()` + `replayFields()` | `animationSource()`, project load, `resetReplay()` |
| `colorTable()` | `animationRaster()` table choice (TED if machine or `plus4-*` effect; VDC; else display palette) |
| `exportFrameTimes()` | `animationExportFrames()` (10 ms rounding) |
| `glyphBits()` / `glyphSheet()` | `loadGlyphSheet()`, `selectActiveRom()` |
| `cellShape()` | `exportCellSize()` |
| `nativeProgram()` / `motionSourceForExport()` | `$('exportC64').onclick`, `buildNativeExportFrames()`, `motionSourceForExport()`; `expandedMemory: 'reu' | 'c128-bank1'` ↔ `expandedMemoryTarget()` |

Animation overrides passed to tools are merged over `project.animation` and checked with `validateProject`, like a saved project. Settings whose plan has a warning are refused (no silent loop lengthening); `plan` reports `suggestedSeconds`.

### Rendering rules

- Every raster export samples each glyph to the cell with `floor(x × 8 / cellW)`: the editor's GIF/ZIP/video `tileFor()`, the editor's still PNG `stillPngPixels()`, and every MCP raster. Square and CRT stills therefore match the MCP pixel for pixel.
- The editor's still PNG used to be a browser rasterization of its SVG. At CRT proportion (1.25 × 1.5 per glyph pixel) that anti-aliased glyph edges and striped solid blocks; it now draws pixels directly (`tests/machine-modes.spec.cjs`: *CRT still PNG is crisp*).
- Per-frame `background` and backdrop `matte` come from `animationCells()`. Transparent GIFs keep alpha only where no matte applies.
- Pillow merges identical consecutive GIF frames and adds their durations; playback timing is unchanged.
- Video uses ffmpeg's concat demuxer with each frame's duration (variable frame rate), matching the editor's WebCodecs timestamps.

### Encodings

| Output | Encoding |
| --- | --- |
| `export_binary(kind="glyph-ids")` | Atlas glyph IDs (bank × 256 + screen code), 16-bit little-endian, `FFFF` empty. Not screen codes alone, not PETSCII |
| `export_binary(kind="color-ram")` | One VIC colour index per cell, row-major; VIC machines only |
| `export_text_grid` | `formatTextGrid()`; TED projects use two-digit inks (`PETSCII-GLYPHS 3`) |
| `read_grid(format="runs")` | `{x, y, ink, glyphs[]}` runs; the same shape `paint_cells(runs=…)` accepts |

### Safety contracts

- Saves write a temporary file beside the target, validate it with `project-validation.js`, then rename. A rejected project leaves the original untouched.
- Arguments (glyph 0–511, coordinates, symmetry, machine limits) are checked before any change. Edits that change nothing add no undo step.
- Brush state and history live in `out/workspace/sessions/<stem>-<sha256 of absolute path>/`.
- Tools refuse to write inside `agents/petscii-preview/examples/`.
- Drawing edits append `[index, glyph]` events to `drawingReplay` in edit order; clear, resize and import reset it like the editor.

### Shading tools

`src/shading.py` turns the shading lessons in `.cursor/skills/petscii-draw/SKILL.md` into two tools and a catalog.

- `petscii://colors/ramps/{machine}`: every ink with its Rec. 709 luma from the editor's colour table (`pgl_cli.mjs color-luminance`, the project palette for VIC machines), sorted darkest first, plus suggested ramps. A test keeps every suggested ramp in increasing brightness on all machines (C64 red 65 is darker than purple 77; VDC red 36 is darker than brown 97).
- `gradient_fill`: rectangle, `ramp` darkest first, `direction` down/up/left/right/radial. Steps between two inks alternate whole cells with a 2×2 or 4×4 Bayer matrix, because a cell blends its ink only with the background. `dither="checker"` uses 102/230 only where a step meets the background ink. Ramp inks equal to the background leave cells empty.
- `shade_shape`: sphere (ellipse outline) or upright cylinder. Lambert light from a named direction, an ambient floor and an optional bounce term on the lower shadow side. With `specular`, the last ramp ink is kept for the single brightest-highlight cell. Sphere outlines use corner sampling (3 corners → triangle, 2 → half block, 1 → nothing, to avoid quadrant spikes). Cylinders fill whole cells. Shapes are opaque: a background-coloured step is a solid cell.
- Neither tool applies brush symmetry. Each is one undo step through `drawing._mutate`; ink range is checked against the machine's colour table first.
- `paint_tone_map` (`src/tone_map.py`): equal-width strings, one character per cell, through a legend of `{ink, glyph?}` (glyph defaults to 160); a transparent character (default `.`) leaves cells untouched. `smooth_edges` turns a solid cell open on exactly two adjacent sides into the matching triangle. Unknown characters, ragged rows, a legend that includes the transparent character, and maps that do not fit are rejected before any change. One undo step.
- Limit: an outline cell's empty half shows the background, not what was painted behind, so a sphere over a gradient gets a thin background-coloured outline.

### Tests

| Check | Command | Runs in CI |
| --- | --- | --- |
| Unit and protocol tests (74) | `cd agents/petscii-preview && .venv/bin/python -m unittest discover -s tests -v` | Yes: **MCP server tests** job, Python 3.12, when MCP files, root `*.js` modules, `assets/` or the CI workflow change |
| Editor parity (28 comparisons) | `agents/petscii-preview/.venv/bin/python agents/petscii-preview/smoke/editor_parity.py` | No: local, needs Playwright Chromium |

`tests/test_mcp_protocol.py` imports the server fresh and fails on any registration warning, then drives it through an in-process MCP client. Last parity result: 28 comparisons, 0 mismatches (square PNGs and GIF playback pixel-identical; SVG cells, fills and sizes equal; PRGs byte-identical for C64, C128 40/80-col and Plus/4; square and CRT PNGs pixel-identical). Set `CHROMIUM_EXECUTABLE_PATH` to use a local Chromium build.

