# Design inventory (0.52.6)

This page records every key in the workspace's regions, measured in each interface theme at three sizes. It closes the inventory step of the [design system pass](roadmap.md).

## How to run it again

1. Start a local server in the repository folder: `python3 -m http.server 8765 --bind 127.0.0.1`.
2. Run `node scripts/design-inventory.cjs`.
3. Read the results in `artifacts/design-inventory/` (not committed, to keep the repository small):

| File | Holds |
| --- | --- |
| `summary.md` | One row per theme, size and region: key counts and any key that breaks a rule |
| `inventory.json` | Every key: name, nearest-neighbour gap, size, picture, toggle state |
| `*.png` | One screenshot per theme, size and region (96 in all) |

Sizes: 1180 × 820 (iPad landscape), 820 × 1180 (iPad portrait) and 390 × 844 (phone). Themes: Commodore 64, Commodore 128, Plus/4 and Dark neutral.

## What it found

**Themes do not change geometry.** Every gap and key size is the same in all four themes. Themes change only colors, so spacing checks for one theme hold for all.

### Top strip, tool rail and brush dock (1180 × 820)

These follow the [spacing rule](../styles/README.md#spacing-between-targets) as of 0.52.6.

| Region | Keys | With a picture | Closer than 8 px |
| --- | --- | --- | --- |
| Top strip | 10 | 8 | Animation and Play (a joined pair, 2 px) |
| Tool rail | 10 | 10 | Undo and Redo (a joined pair, 2 px) |
| Brush dock | 14 | 12 | Brush keys and the ink grid (joined groups, 2 px or less) |

Words alone, by design: none in the strip, rail or dock after 0.52.4.

### Trays, the selection bar and the Commands sheet (1180 × 820)

These are outside the current spacing rule. The gaps are recorded here as follow-ups.

| Region | Keys | Gap between separate keys | Note |
| --- | --- | --- | --- |
| Glyph tray | 204 (192 glyph cells) | Tabs 4 px; Pin, Favorite and Close 6 px | Glyph cells are a joined grid |
| Animation tray | 16 | Tabs and choices 4 px | Words are buttons by design |
| Selection bar | 4 | 4 px | Move, Duplicate, Delete, Deselect |
| Commands sheet | 50 | Rows 2 px apart; help keys 6 px | Rows are a list, text-only by design |
| Motion monitor | 0 | — | Hold-to-enlarge surface; no keys measured |

### Below 44 px

| Key | Size | Touch area |
| --- | --- | --- |
| Help (?) keys in the strip and panels | 28 × 28 | 40 × 40 through a padded hit area (`.help-trigger::after`) |

### Phones (390 × 844)

- The top strip packs its keys 4 px apart.
- The rail's tool row scrolls sideways under Undo and Redo. This is how the phone rail already worked before the spacing change.

## Follow-ups

These are recorded, not scheduled:

1. Decide whether trays and the selection bar adopt the 8 px gap.
2. Decide whether help (?) keys grow their touch area from 40 px to 44 px.
3. Decide whether the phone strip can afford 8 px gaps.
