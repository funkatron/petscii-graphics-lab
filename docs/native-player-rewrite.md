# Native player rewrite — scope and options

**Status:** Fine scroll and backdrop bands shipped in **0.37.0**. **0.37.1** keeps the fine-scroll character step and every scroll-register write in the vertical blank. **0.37.2** starts that color move in the bottom border, so a 16×16 picture does not run the move into the picture. **0.37.3** hops four pixels when a cell has two to seven jiffies, and holds every step of a cell for the same number of television frames. **0.37.4** keeps a 12-second four-trip scroll on that glide, and uses one frame count for the whole loop. **0.37.5** copies a diagonal color window in one pass, so up-left and down-right of a 16×16 picture stay on fine scroll. The replay player remains the path for every other effect. VSP/FLI/AGSP stay out of scope.  
**Owner:**

- Player rewrite is **explicitly on the table** when new animation work needs authentic VIC behavior on real hardware—not blocked by fear of touching `c64-export.js`.
- **Browser-only or GIF-only effects are not product goals.** If frame replay cannot carry an effect, procedural native (possibly via rewrite) is the alternative—not shipping preview without PRG.

This note sits beside [animation types research](animation-types-research.md) and [algorithmic VIC feasibility](algorithmic-vic-feasibility.md). It does **not** schedule implementation; it records what a rewrite would unlock and how to phase it without breaking shipped exports.

## What ships today

| Piece | Role |
| --- | --- |
| [`c64-export.js`](../c64-export.js) (plus C128/VDC/Plus/4 siblings) | Emits BASIC stub + generated 6502 **player** + **byte stream** of frame updates |
| [`buildNativeExportFrames`](../index.html) | Samples the same derived frames as GIF/video/ZIP |
| Renderers | **Fine scroll** and **backdrop bands** when they fit, then **paired** glyph+ink dictionary, **generic** changed runs, optional **native-rows** compiler |

The default player is still a **frame replay engine**: each clock tick it applies screen/color (and charset) **writes** compiled from pre-sampled grids. Two specialized players sit in front of it:

- **Fine scroll** (`c64-fine-scroll.js`) glides `$D016` / `$D011` through 0–7. The next picture is prepared on a spare screen, and the color move starts in the bottom border, then the bank flip and scroll-register write finish before the next picture. A diagonal color move is one walk of the window, so up-left and down-right of a 16×16 picture fit the blank. A color move that does not fit that blank stays on the whole-cell player. Eligible only for Scroll with original colors, no backdrop, and ROM glyphs. Eight jiffies per cell glide one pixel. Two to seven jiffies hop four pixels. A shorter cell stays on the whole-cell player. The KERNAL's PAL flag (`$02A6` on a C64, `$0A03` on a C128) selects one PAL or NTSC frame count for every step in the loop, so a 5-jiffy cell and a 6-jiffy cell take the same hold. The timing budget is the unrolled copy. The GIF stays whole-cell.
- **Backdrop bands** (`c64-backdrop-bands.js`) write `$D020` / `$D021` in eight bands for VIC backdrop animation. The main loop publishes band 0; the raster routine advances the rest. If it does not fit, replay is used.

Replay still does **not**:

- Perform VSP/AGSP-style VC pointer tricks
- Execute DYCP-class **charset CPU** per column on the fly

That design is correct for “what you drew, sampled every N ms” and it fits bank-0 budgets ([c64-output.md](c64-output.md), [c64-capacity.md](c64-capacity.md)). It is the wrong long-term home for **algorithmic** demo tricks that are cheap on hardware but expensive as full-frame diffs.

## Why consider a rewrite now

Priority **#1** prototypes (column-offset waves, FLD-style blinds, optional sub-cell scroll phase) are **cheap in the browser** via `animation-frames.js` but **expensive or approximated** when every sample becomes literal screen writes on a C64.

| Effect class | Browser (derived frames) | Today’s native export | After plausible rewrite |
| --- | --- | --- | --- |
| Dense movement/color combo | Fine | Often fits paired/generic; timing risk on big updates | Same path retained |
| Column-offset / Tec-Tec | Fine | Full-screen or huge runs → **capacity/timing** | **Table-driven** remap or charset path |
| Fine scroll phase 0–7 | Fine | **Shipped** for eligible Scroll; other effects stay whole-cell | Register + occasional RAM shift |
| Backdrop raster (VIC) | Matte + block cells | **Shipped** as eight bands when the player fits; otherwise block + color RAM | IRQ on border/background |
| VSP / AGSP | Poor grid fit | Not attempted | Still **out of product scope** (unsafe / display fraud) |

**Owner intent (2026-11-16):** Use the browser to **prove visuals and loop closure** in derived frames, but **do not ship** new Animation types until **native export** is designed (replay, procedural profile, or rewrite). Prefer designing a **second player generation** over shipping effects that only exist in GIF/video.

## Design directions (not a mandate)

### 1. Hybrid export (recommended default)

Keep the **current stream player** as renderer `replay` for arbitrary artwork and legacy downloads. Add a **procedural profile** selected when export analysis proves replay is oversized or over budget:

- **Snapshot once:** initial screen, color RAM, optional RAM charset, placement, loop ticks, repetition count (unchanged UX).
- **Emit descriptors:** small typed records (e.g. `SCROLL_PHASE`, `COLUMN_Y[]`, `ROW_GAP[]`, `COLOR_CYCLE`, `BACKDROP_IRQ`) interpreted by a **new 6502 core**.
- **Readiness:** Separate CPU model for IRQ paths vs copy loops; stricter VICE tests per descriptor type.

Existing PRGs stay byte-identical; new effects opt in per animation id.

### 2. Modular player core

Split generated code into:

- **Runtime** (fixed, versioned, testable in VICE once)
- **Data** (tables + optional compressed artifact region)

Reduces codegen churn in `c64-export.js` and mirrors how demotools ship a stable IRQ stub + tables.

### 3. Machine matrix

| Machine | Rewrite pressure | Notes |
| --- | --- | --- |
| C64 / C128 40-col VIC | Highest | IRQ, `$D016`, color RAM |
| C128 80-col VDC | Medium | Different timing; procedural value is lower |
| Plus/4 TED | Medium | TED attrs + TED backdrop; no VIC IRQ story |

Plus/4 and VDC must keep **replay fallback** even if VIC procedural path ships.

### 4. Non-goals (even with rewrite)

- FLI/SHIFLI/bitmap canvas modes
- VSP/AGSP as user-facing animation types
- Sprite multiplex starfields as native requirement (screen-code starfield stays valid)
- Breaking RUN/STOP exit, D64 packaging, or bank-0 default budgets without explicit opt-in

## Suggested phasing

1. **Design native** for the effect (replay vs procedural ops); reject spikes with no C64 story.
2. **Browser:** Implement derived-frame logic and export analysis (“would procedural profile fit?”).
3. **VIC runtime v2 spike:** `c64-procedural-vic.js` emits `renderer: procedural-v2` in analysis for `column-wave` / `fld-blinds` (table encode + budgets; PRG codegen + VICE still open).
4. **Productize:** Expose in Animation picker only when **Native program** readiness passes for representative art.
5. **Capacity track:** REU / C128 bank-1 ([roadmap](roadmap.md)) remains **optional**; procedural tables may reduce need for extra RAM.

## Testing bar (same as today, stricter per path)

- Playwright: export bytes + still frames unchanged for replay path
- Unit: descriptor encoding round-trips
- VICE: PAL/NTSC for each new procedural opcode; physical hardware spot-check before claiming parity
- Do **not** drop paired/generic/native-rows tests until procedural path covers their workloads

## Cross-links

- [algorithmic-vic-feasibility.md](algorithmic-vic-feasibility.md) — per-trick ratings  
- [maintainer-reference.md](maintainer-reference.md) — current player contracts  
- [petscii-editors-landscape.md](petscii-editors-landscape.md) — competitors rarely ship native players; rewrite is a differentiator