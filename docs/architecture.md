# Architecture overview

This page maps how [PETSCII Graphics Lab](https://app.petsciigraphicslab.com/) is put together. For behavioral contracts, see [agents/project.md](../agents/project.md) and the [maintainer reference](maintainer-reference.md).

## Deployment model

The editor is a **static site**: `index.html`, ES modules, `assets/c64-glyphs.svg`, and vendored encoders. Cloudflare serves it with no backend at app.petsciigraphicslab.com ([hosting](cloudflare-app-hosting.md)). The old GitHub Pages address shows a page that says it has moved. Autosave uses `localStorage` (`petscii-graphics-project-v3`).

## Module map

```mermaid
flowchart TB
  subgraph shell["index.html"]
    UI[DOM, CSS, workspace]
    Canvas[Canvas render + input wiring]
    Export[Download dialog orchestration]
  end
  subgraph core["Shared logic"]
    PV[project-validation.js]
    AF[animation-frames.js]
    PS[pointer-stroke.js]
  end
  subgraph effects["Movement modules"]
    BF[bonfire.js]
    SW[space-warp.js]
    DS[depth-surfaces.js]
    SM[solid-motion.js]
  end
  subgraph native["C64 & media"]
    C64[c64-export.js + c64-native-rows.js]
    VID[video-export.js]
    VEN[vendor gifenc / fflate / mediabunny]
  end
  Glyphs[assets/c64-glyphs.svg]
  Glyphs --> Canvas
  PV --> shell
  AF --> effects
  AF --> shell
  PS --> Canvas
  shell --> C64
  shell --> VID
  shell --> VEN
```

| Module | Responsibility |
| --- | --- |
| `index.html` | UI, grid state, undo, project I/O glue, canvas redraw, lazy export loading |
| `project-validation.js` | v3 JSON validation and shared animation enumerations |
| `animation-frames.js` | Frame plan, sampling budget, and per-frame cell/ink computation |
| [animation-types-research.md](animation-types-research.md) | Roadmap research: external demoscene refs and candidate next effects |
| [algorithmic-vic-feasibility.md](algorithmic-vic-feasibility.md) | Hardware VIC tricks vs grid editor / export feasibility |
| [petscii-editors-landscape.md](petscii-editors-landscape.md) | Survey of other PETSCII editors (external) vs Graphics Lab |
| [editor-borrowings.md](editor-borrowings.md) | Roadmap **#3**: features and naming to adopt from other editors |
| [tier-a-ooda-plans.md](tier-a-ooda-plans.md) | OODA review plans before each Tier A implementation |
| `pointer-stroke.js` | Cell picking from pointer events and symmetric brush strokes |
| `c64-colors.js` | Shared Pepto palette metadata |
| `typed-text.js` | Text-tool glyph mapping and layout |
| `glyph-families.js` | Palette browsing families and catalog |
| `text-grid.js` | PETSCII-GLYPHS text import and export |
| `c64-export.js` | PRG/D64 generation, timing diagnostics, adaptive program sizing |
| `bonfire.js`, `space-warp.js`, `depth-surfaces.js`, `solid-motion.js` | Individual movement effect math |
| `video-export.js` | WebCodecs video packaging via mediabunny |

## Data flow while drawing

1. SVG glyphs load into an in-memory bitmap table (`rom`).
2. Pointer events map to grid cells (`pointer-stroke.js`).
3. Each changed cell updates `grid`, `cellColors`, and optional `drawingReplay`.
4. `remember()` pushes an undo snapshot; `autosave` debounces to `localStorage`.

## Animation and export

1. `animationSettings()` reads the Animation sidebar.
2. `animationPlan()` / `animationCells()` in `animation-frames.js` produce frames for preview and downloads.
3. Preview is **read-only**; the source grid is restored when you choose **Return to drawing**.
4. GIF, frame ZIP, video, and C64 exports snapshot artwork first, then load encoders asynchronously.

## Testing

Playwright drives Chromium and two iPad WebKit profiles. Unit tests (`*.unit.mjs`) cover pure projection/validation without a browser. Optional `npm run test:vice` exercises C64 PRGs under VICE. `npm run test:vice:hosts` is the Plus/4 and C128 80-col smoke.

## Incremental modularization

Recent extractions (`project-validation.js`, `animation-frames.js`, `pointer-stroke.js`) keep `index.html` as the integration shell while moving testable logic into imports. Further splits should preserve static hosting (no bundler required for the main app).

**Style:** code in new modules is written in expanded, idiomatic JavaScript (named helpers, early returns, ordinary spacing). The large inline script in `index.html` is still compact for historical reasons; prefer readable formatting when touching extracted modules or adding new ones.
