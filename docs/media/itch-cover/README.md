# itch.io cover art

The cover image for the PETSCII Graphics Lab page on itch.io. It was drawn in the Lab as a Plus/4 project, 40 × 32 cells.

## Files

| File | What it is | Size |
|---|---|---|
| `cover-1280x1024.gif` | Animated cover at full size, 32 px per cell. This is the one uploaded to itch.io. | 1.8 MB |
| `cover-640x512.gif` | The same animation at half size. | 0.9 MB |
| `cover-bars-1280x1024.png` | Still: the first frame of the animation. | 11 KB |
| `cover-still-1280x1024.png` | Still: the plain blue background, no animation. | 10 KB |
| `cover.json` | The editable project. Open it in the Lab with **Commands → Open project**. | 9 KB |

## What is in the picture

- The title in white block letters, with a half-cell black drop shadow made from quarter- and half-block glyphs.
- The subtitle in light blue on a dark blue background, inside a two-cell light blue border.
- A rainbow band at the top and a diamond lattice at the bottom, in bright Plus/4 colors.

## The animation

The animation is the Lab's own backdrop, saved in `cover.json`:

| Setting | Value |
|---|---|
| Backdrop | Plus/4 field, raster bars |
| Direction | Down |
| Brightness | 75% |
| Loop | 2 seconds, 99 frames |

Solid cells cover the backdrop, so the border, the band and the diamonds stay still. The bars show behind the letters and through the gaps in the shadow glyphs.

## How the files were made

1. The GIFs and the plain still were exported by the Lab (through its agent tools) at scale 4 and 2.
2. `cover-bars-1280x1024.png` is frame 1 of the full-size GIF. The Lab's still export does not draw the backdrop.
3. Both GIFs were then re-saved with ImageMagick (`convert in.gif -layers Optimize out.gif`), which stores only the changed part of each frame. Every frame was compared with the Lab's export and is identical.

itch.io limits cover images to about 3 MB and recommends 630 × 500. The full-size GIF is under that limit; the art is 1.25∶1, so cropping to 1.26∶1 trims a sliver of border.
