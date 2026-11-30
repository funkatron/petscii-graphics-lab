# Depth effects triage (floor, road, tunnel)

**Status:** Shipped in the Movement menu. Export behavior is below. A still-frame visual review on 2026-11-30 keeps all three.

## What to compare

| Profile | Grid | Art | Purpose |
| --- | --- | --- | --- |
| **Sparse** | 4×4 | Alternating glyph on ink checker | Motion visible with few painted cells; cheap GIF |
| **Dense** | 7×5 | Full-screen single glyph | Stresses per-frame remap diversity |

Run the matrix:

```sh
npx playwright test tests/depth-triage.spec.cjs --workers=1
```

Chromium attaches `depth-triage-report.json` (frame counts, C64 `renderer`, `fits`, `error`).

## Current findings (2026-11-17)

| Effect | Sparse GIF frames @ 2s | Dense GIF frames | C64 adaptive (sparse) | Notes |
| --- | ---: | ---: | --- | --- |
| **Perspective floor** | 48 | 48 | `generic` / paired-style replay | Floor row always reaches top band on dense export (`depth-surfaces.spec.cjs`) |
| **Curved road** | 48 | 48 | Same class as floor | Road band motion; symmetric tunnel test is separate |
| **Tunnel flight** | 48 | 48 | Same class as floor | Left/right mirror parity on narrow grid (`depth-surfaces.spec.cjs`) |

All three remain **sampled-frame** adaptive exports (no procedural shortcut). Timing/memory warnings on dense 40×24 combined art still follow the global capacity rules (`c64-capacity.spec.cjs`).

## Visual review (2026-11-30)

Sampled `depthSurfaceFrame` stills, six phases, Travel toward, Height 100%, Wavelength 50%. Artwork was horizontal color bands with a two-cell center stripe, plus a checker. Grids were 40×25 and 16×16. This is not a live preview and not an iPad session.

| Effect | What reads | Limit |
| --- | --- | --- |
| **Perspective floor** | A full-width plane. Bands squash toward the top edge and the center stripe stays vertical. Between phase 0 and 0.08, about 96% of a 40×25 frame changes ink. | Only 10 of 25 rows are unique on 40×25, so the horizon is stair-stepped. A 16×16 plane still reads, with fewer repeated rows (12 of 16). |
| **Curved road** | A widening band, about 44% of the screen left empty as roadside. The center stripe bends, and the near third changes more than the far third (74% vs 38% at the same step). Distinct from the floor. | On 16×16 the bend jumps by whole cells. Still recognizable. |
| **Tunnel flight** | Rings around a small center hole (about 1% empty on 40×25). A checker shows the ring; banded art shows the rings more clearly. A vertical stripe in the artwork becomes a spoke, because angle samples texture columns. | The hole is only a few cells. The middle of a busy picture looks noisy. |

Away travel reverses the texture step. Native export is still sampled frames, the same class as the 2026-11-17 table.

## Product decision

- **Keep** all three. Each has a different silhouette from the others and from Space warp.
- **Drawing note:** broad bands and a simple stripe read. A fine checker becomes noise inside the tunnel.
- **Still open:** readability on a physical iPad, and any native player beyond sampled frames. Do not block the menu on a procedural player unless a bounded design is written (`native-player-rewrite.md`).

## Related

- [animation-types-research.md](animation-types-research.md) — rank **A** depth review  
- [tests/depth-surfaces.spec.cjs](../tests/depth-surfaces.spec.cjs) — GIF/ZIP parity  
- [tests/depth-triage.spec.cjs](../tests/depth-triage.spec.cjs) — sparse vs dense + C64 analyze snapshot  