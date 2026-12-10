/**
 * Kaleidoscope (Movement): the artwork scrolls, wrapping, inside one segment of
 * the canvas, and the other segments show mirror images of it.
 *
 * Layouts (`kaleidoLayout`):
 *   four   top-left segment, mirrored left↔right and top↔bottom (default)
 *   sides  left half, mirrored left↔right
 *   stack  top half, mirrored top↔bottom
 *
 * Mirrored cells use the glyph whose pixels are the reflection of the original
 * (glyph-mirror.js tables for the machine's own glyph sheet, passed in as
 * `source.mirrorTables`). Glyphs without a partner, such as letters, keep their
 * orientation. Inks move with their glyphs. Every frame is a plain grid, so
 * native PRG/D64 output plays the same sampled frames as the GIF.
 */
import {mirrorGlyph} from './glyph-mirror.js';

export const KALEIDOSCOPE_EFFECT = 'kaleidoscope';
export const KALEIDO_LAYOUTS = ['four', 'sides', 'stack'];

function velocity(direction = 'left') {
  return {
    vx: direction.endsWith('left') ? -1 : direction.endsWith('right') ? 1 : 0,
    vy: direction.startsWith('up') ? -1 : direction.startsWith('down') ? 1 : 0,
  };
}

/** Samples per cycle: one cell per sample along the longest moving axis. */
export function kaleidoscopeSamples(source) {
  const {vx, vy} = velocity(source.scrollDirection);
  return Math.max(vx ? source.W : 0, vy ? source.H : 0, 1);
}

function mod(value, size) {
  return ((value % size) + size) % size;
}

export function kaleidoscopeFrame(phase, source) {
  const {W, H, grid, inks: sourceInks} = source;
  const layout = KALEIDO_LAYOUTS.includes(source.kaleidoLayout) ? source.kaleidoLayout : 'four';
  const mirrorX = layout !== 'stack';
  const mirrorY = layout !== 'sides';
  const segW = mirrorX ? Math.ceil(W / 2) : W;
  const segH = mirrorY ? Math.ceil(H / 2) : H;
  const p = phase - Math.floor(phase);
  const {vx, vy} = velocity(source.scrollDirection);
  const shiftX = vx * Math.round(p * W);
  const shiftY = vy * Math.round(p * H);
  const cells = Array(W * H).fill('');
  const inks = sourceInks.slice();
  for (let y = 0; y < H; y++) {
    const flipY = y >= segH;
    const localY = flipY ? H - 1 - y : y;
    const sampleY = mod(localY - shiftY, H);
    for (let x = 0; x < W; x++) {
      const flipX = x >= segW;
      const localX = flipX ? W - 1 - x : x;
      const from = sampleY * W + mod(localX - shiftX, W);
      const to = y * W + x;
      cells[to] = mirrorGlyph(grid[from], flipX, flipY, source.mirrorTables);
      inks[to] = sourceInks[from];
    }
  }
  return {cells, inks};
}
