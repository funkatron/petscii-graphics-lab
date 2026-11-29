# Diagonal wave / wipe — implementation prep (roadmap #1)

**Status:** Closed 2026-11-28. Candidate A shipped as Movement **Diagonal wave**. Candidate B adds no new wipe pattern: Patterned wipe’s **Diagonal** pattern plus eight directions already covers a diagonal reveal.

**Rank:** [animation-types-research.md](animation-types-research.md) places **diagonal wave** and **diagonal wipe patterns** in tier A/B after validation debt closes.

## Already shipped (do not duplicate)

| Feature | Location | Notes |
| --- | --- | --- |
| Diagonal **scroll** | `scroll` + eight directions | `tests/diagonal-scroll.spec.cjs` |
| Diagonal **wave direction** on row/column wave | `#waveDirection` | `tests/diagonal-wave.spec.cjs` |
| Diagonal **wipe direction** | `#scrollDirection` on wipe | Eight directions, corner-weighted ranks |

This prep covers **new ranking / phase behavior**, not re-adding direction options.

## Candidate A — Diagonal wave (movement)

**User-visible idea:** Color-wave-style **bands that run along a diagonal** across the whole grid, while glyphs may stay still or combine with existing movement.

**Technical sketch**

1. New movement id (proposal): `diagonal-wave` — distinct from `wave` (axis displacement) and from color `color-wave`.
2. Reuse `colorWaveDirection` diagonals for **phase gradient**; displacement is **along** the diagonal normal or along travel — pick one rule in spike and document in maintainer-reference.
3. `animationPlan`: sample budget `max(24, max(W,H))` per motion cycle; shared warning if loop timing tight.
4. **Native gate:** default to **sampled-frame player** (GIF ≡ PRG). Procedural C64 only if movement is scroll-like and passes `c64-capacity.md`; otherwise forbid procedural profile in export check UI.

**Spike acceptance**

- Unit: deterministic frames for 4×4 and 40×25 on `up-left` and `down-right`.
- Playwright: one GIF + one PRG byte fixture on 8×8 art.
- No v3 field additions until id and validation lists are final.

### Spike result (2026-11-27)

**Rule chosen: longitudinal.** **Wave** with a diagonal **Wave direction** already displaces cells *perpendicular* to travel (transverse). The spike adds the missing counterpart: cells sample *along* the travel diagonal, so artwork bunches and spreads as bands pass.

| Item | Spike |
| --- | --- |
| Id | `diagonal-wave` (`DIAGONAL_WAVE_EFFECT`). Now in `MOTION_EFFECTS` and the Movement menu |
| Direction | `waveDirection`, diagonals only; anything else falls back to `down-right` |
| Shift | `round(waveValue(shape, position − phase) × min(3, max(1, min(W, H) / 4)) × amplitude / 100)`, where `position = (dx·x/W + dy·y/H) / 2 × 50 / waveLength` |
| Sample | `(x − dx·shift, y − dy·shift)`, wrapped; source glyph and ink move together |
| Frames | `max(24, W, H)` per motion cycle; minimum 4 per cycle, like other wave-like effects |
| Tests | `tests/diagonal-wave-longitudinal.unit.mjs`: source pairs, along-travel sampling only, shift rule, band travel direction, loop closure, determinism, fallback |

**Owner review:** approved 2026-11-28 from the 40×25 colored-column preview (down-right, sine, 100% amplitude).

**Shipped:** Movement menu **Diagonal wave**, `MOTION_EFFECTS` / v3 validation (four diagonal `waveDirection` values only), sampled-frame C64 player (no procedural profile), README and maintainer contract. Tests: `tests/diagonal-wave-longitudinal.unit.mjs`, `tests/diagonal-wave-longitudinal.spec.cjs` (8×8 GIF, ZIP, PRG, and D64 bytes, plus a py65 screen check of frame 0). Full VICE PAL/NTSC for this effect is still a follow-up; the player itself is the existing sampled-frame program.

## Candidate B — Diagonal wipe patterns

**Decision (2026-11-28): closed, no new pattern.**

Patterned wipe already does this job.

1. Open **Animation → Movement → Patterned wipe**.
2. Set **Pattern** to **Diagonal**.
3. Set **Direction** to a corner: Up left, Up right, Down left, or Down right.

The reveal sweeps from that corner, holds, then hides along the same path. **Checkerboard** and **Blinds** use that same corner when Direction is diagonal. Cardinal directions are unchanged. Tests already cover this in `tests/diagonal-scroll.spec.cjs`.

No new `wipePattern` value, menu entry, or project field. A later pattern would need its own approval before it appears in the menu.

## Recommended order

1. Spike Candidate A. Done: longitudinal `diagonal-wave`, then shipped after owner approval.
2. Owner review of the Diagonal wave preview. Approved 2026-11-28.
3. Candidate B. Closed the same day as already covered by Patterned wipe.

## Out of scope for first spike

- Star Wars crawl, orbital field, IRQ raster bars, FLI/DYCP hardware emulation.

## Links

- [diagonal-movement.md](diagonal-movement.md)
- [product gate](animation-types-research.md#product-gate--real-hardware)
- [native-player-rewrite.md](native-player-rewrite.md)