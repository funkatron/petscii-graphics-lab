/**
 * Page flip (Movement): rows or columns turn over like cards, one after another,
 * to show a back face, then turn back.
 *
 * One movement cycle:
 *   0.00–0.15  front    the drawing
 *   0.15–0.45  over     a wave of strips turns to the back
 *   0.45–0.65  back     every strip shows its back face
 *   0.65–0.95  return   the wave turns them back to the front
 *   0.95–1.00  front
 *
 * While a strip is edge-on it is drawn as a line across the strip: screen code 64 (─) for
 * rows, 93 (│) for columns, in the drawing's character set and the strip's most common ink.
 * A strip with no visible glyph on either face stays blank edge-on.
 *
 * Back face (`flipBack`):
 *   inverse  reverse video: each glyph swaps for its RVS partner (screen code XOR 128),
 *            so gaps become solid blocks (in the drawing's character set)
 *   mirror   the drawing reflected across the flip axis (strip order reversed; each glyph
 *            keeps its shape)
 *
 * Stagger (`waveAmplitude`) spreads the wave: 0% flips every strip together.
 * Every frame is a plain grid, so native PRG/D64 output plays the same sampled frames as the GIF.
 */

export const PAGE_FLIP_EFFECT = 'page-flip';
export const FLIP_AXES = ['rows', 'columns'];
export const FLIP_BACKS = ['inverse', 'mirror'];

const OVER_START = 0.15;
const OVER_END = 0.45;
const RETURN_START = 0.65;
const RETURN_END = 0.95;
/** Stagger 100% lets the last strip start this far into its segment. */
const MAX_STAGGER = 0.7;
/** Part of one strip's turn drawn edge-on. */
const EDGE_START = 0.3;
const EDGE_END = 0.7;
const LINE_ROW = 64;
const LINE_COLUMN = 93;
const BLANK = new Set([32, 96]);

const visible = (glyph) => glyph !== '' && !BLANK.has(glyph & 255);

/** Samples per cycle so every strip shows at least one edge-on frame. */
export function pageFlipSamples(source) {
  const strips = (source.flipAxis ?? 'rows') === 'columns' ? source.W : source.H;
  return Math.max(40, Math.ceil(strips * 2.5));
}

/** Reverse-video partner; an empty cell becomes the solid block of the drawing's character set. */
function inverseGlyph(glyph, bank) {
  const code = glyph === '' ? bank + 32 : glyph;
  return (code & 256) | ((code & 255) ^ 128);
}

/** The character set (0 or 1) most visible glyphs use, so edge lines match the drawing. */
function drawingBank(grid) {
  let high = 0;
  let count = 0;
  for (const glyph of grid) {
    if (!visible(glyph)) continue;
    count++;
    if (glyph >= 256) high++;
  }
  return high * 2 > count ? 1 : 0;
}

/** How far strip `k` of `n` has turned (0 front, 1 back) at a phase. */
export function pageFlipTurn(phase, k, n, stagger) {
  const p = ((phase % 1) + 1) % 1;
  const spread = MAX_STAGGER * stagger;
  const delay = n > 1 ? (k / (n - 1)) * spread : 0;
  const local = (t) => Math.min(1, Math.max(0, (t - delay) / (1 - spread)));
  if (p < OVER_START) return 0;
  if (p < OVER_END) return local((p - OVER_START) / (OVER_END - OVER_START));
  if (p < RETURN_START) return 1;
  if (p < RETURN_END) return 1 - local((p - RETURN_START) / (RETURN_END - RETURN_START));
  return 0;
}

export function pageFlipFrame(phase, source) {
  const {W, H, grid, inks} = source;
  const columns = (source.flipAxis ?? 'rows') === 'columns';
  const back = source.flipBack ?? 'inverse';
  const stagger = (source.waveAmplitude ?? 100) / 100;
  const bank = drawingBank(grid) * 256;
  const cells = grid.slice();
  const outInks = inks.slice();
  const n = columns ? W : H;
  const length = columns ? H : W;
  const at = (strip, i) => (columns ? i * W + strip : strip * W + i);
  for (let strip = 0; strip < n; strip++) {
    const turn = pageFlipTurn(phase, strip, n, stagger);
    if (turn === 0) continue;
    const mirrorStrip = n - 1 - strip;
    const backCell = (i) => {
      if (back === 'mirror') {
        const from = at(mirrorStrip, i);
        return {glyph: grid[from], ink: inks[from]};
      }
      const from = at(strip, i);
      return {glyph: inverseGlyph(grid[from], bank), ink: inks[from]};
    };
    if (turn >= EDGE_START && turn < EDGE_END) {
      // Edge-on: one line across the strip in its most common visible ink (front or back face).
      const votes = new Map();
      for (let i = 0; i < length; i++) {
        const front = at(strip, i);
        for (const face of [{glyph: grid[front], ink: inks[front]}, backCell(i)]) {
          if (visible(face.glyph)) votes.set(face.ink, (votes.get(face.ink) ?? 0) + 1);
        }
      }
      let ink = null;
      let best = 0;
      for (const [candidate, count] of votes) {
        if (count > best) {
          best = count;
          ink = candidate;
        }
      }
      for (let i = 0; i < length; i++) {
        const cell = at(strip, i);
        cells[cell] = ink === null ? '' : bank + (columns ? LINE_COLUMN : LINE_ROW);
        if (ink !== null) outInks[cell] = ink;
      }
      continue;
    }
    if (turn >= EDGE_END) {
      for (let i = 0; i < length; i++) {
        const cell = at(strip, i);
        const face = backCell(i);
        cells[cell] = face.glyph;
        outInks[cell] = face.ink;
      }
    }
  }
  return {cells, inks: outInks};
}
