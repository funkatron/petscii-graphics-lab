/**
 * Reference image → grid conversion ("Apply as import").
 *
 * The picture is placed on the canvas (Fit or Fill), shrunk by area averaging to one pixel per
 * glyph pixel, and each cell then gets the ink and glyph whose rendering is closest to the
 * picture there. One background is shared by the whole drawing, so it is found first.
 * The result is an approximation: a PETSCII cell can show only one ink over the background.
 */

export const TRACE_FIT = 'fit';
export const TRACE_FILL = 'fill';
export const TRACE_FIT_MODES = Object.freeze([TRACE_FIT, TRACE_FILL]);

/** A cell whose picture area is covered less than this is left empty. */
export const REFERENCE_MIN_COVERAGE = 0.5;

const CELL = 8;
const BLOCK = 2;
const BLOCKS_PER_SIDE = CELL / BLOCK;
/** Weight of the 2 × 2 block comparison against the per-pixel one (blocks stand for four pixels). */
const BLOCK_WEIGHT = 1;

/**
 * Where the picture sits on the canvas, as fractions of the canvas width and height.
 * Fit shows the whole picture with the canvas's shape kept; Fill covers the whole canvas and
 * crops what spills over. Both keep the picture's own shape.
 */
export function imagePlacement(imageWidth, imageHeight, canvasWidth, canvasHeight, mode = TRACE_FIT) {
  const imageAspect = imageWidth / imageHeight;
  const canvasAspect = canvasWidth / canvasHeight;
  const widerThanCanvas = imageAspect > canvasAspect;
  const matchWidth = mode === TRACE_FILL ? !widerThanCanvas : widerThanCanvas;
  const width = matchWidth ? 1 : imageAspect / canvasAspect;
  const height = matchWidth ? canvasAspect / imageAspect : 1;
  return {x0: (1 - width) / 2, y0: (1 - height) / 2, x1: (1 + width) / 2, y1: (1 + height) / 2};
}

export function glyphPatternBits(rows) {
  const bits = [];
  for (let row = 0; row < CELL; row++) {
    const byte = rows[row] ?? 0;
    for (let bit = 0; bit < CELL; bit++) bits.push(byte & (0x80 >> bit) ? 1 : 0);
  }
  return bits;
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function srgbToLinear(value) {
  const v = value / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

const LAB_WHITE = [0.95047, 1, 1.08883];

/** CIE Lab (D65) so that "near" means near to the eye, not to the RGB numbers. */
export function rgbToLab(r, g, b) {
  const lr = srgbToLinear(r);
  const lg = srgbToLinear(g);
  const lb = srgbToLinear(b);
  const x = (0.4124564 * lr + 0.3575761 * lg + 0.1804375 * lb) / LAB_WHITE[0];
  const y = 0.2126729 * lr + 0.7151522 * lg + 0.072175 * lb;
  const z = (0.0193339 * lr + 0.119192 * lg + 0.9503041 * lb) / LAB_WHITE[2];
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

export function nearestPaletteIndex(r, g, b, paletteHex) {
  const lab = rgbToLab(r, g, b);
  let best = 0;
  let dist = Infinity;
  for (let i = 0; i < paletteHex.length; i++) {
    const [pr, pg, pb] = hexToRgb(paletteHex[i]);
    const p = rgbToLab(pr, pg, pb);
    const d = (lab[0] - p[0]) ** 2 + (lab[1] - p[1]) ** 2 + (lab[2] - p[2]) ** 2;
    if (d < dist) {
      dist = d;
      best = i;
    }
  }
  return best;
}

/**
 * The picture as one Lab pixel per glyph pixel (columns × 8 by rows × 8), shrunk by area
 * averaging so thin strokes keep their weight. `covered` is 0 where the picture does not reach.
 */
export function resampleToGlyphPixels({data, width, height, columns, rows, placement}) {
  const outWidth = columns * CELL;
  const outHeight = rows * CELL;
  const lab = new Float32Array(outWidth * outHeight * 3);
  const covered = new Uint8Array(outWidth * outHeight);
  const spanX = width / ((placement.x1 - placement.x0) * outWidth);
  const spanY = height / ((placement.y1 - placement.y0) * outHeight);
  for (let py = 0; py < outHeight; py++) {
    const v0 = (py / outHeight - placement.y0) / (placement.y1 - placement.y0) * height;
    const sy0 = Math.max(0, v0);
    const sy1 = Math.min(height, v0 + spanY);
    for (let px = 0; px < outWidth; px++) {
      const u0 = (px / outWidth - placement.x0) / (placement.x1 - placement.x0) * width;
      const sx0 = Math.max(0, u0);
      const sx1 = Math.min(width, u0 + spanX);
      const insideShare = Math.max(0, sx1 - sx0) * Math.max(0, sy1 - sy0) / (spanX * spanY);
      if (insideShare < 0.5) continue;
      let r = 0;
      let g = 0;
      let b = 0;
      let weight = 0;
      const ix0 = Math.floor(sx0);
      const ix1 = Math.max(ix0 + 1, Math.ceil(sx1));
      const iy0 = Math.floor(sy0);
      const iy1 = Math.max(iy0 + 1, Math.ceil(sy1));
      for (let y = iy0; y < Math.min(iy1, height); y++) {
        const wy = Math.min(y + 1, sy1) - Math.max(y, sy0);
        for (let x = ix0; x < Math.min(ix1, width); x++) {
          const wx = Math.min(x + 1, sx1) - Math.max(x, sx0);
          const o = (y * width + x) * 4;
          const w = Math.max(wx * wy, 1e-6) * (data[o + 3] / 255);
          r += data[o] * w;
          g += data[o + 1] * w;
          b += data[o + 2] * w;
          weight += w;
        }
      }
      if (weight < 1e-6) continue;
      const i = py * outWidth + px;
      const [l, a, bb] = rgbToLab(r / weight, g / weight, b / weight);
      lab[i * 3] = l;
      lab[i * 3 + 1] = a;
      lab[i * 3 + 2] = bb;
      covered[i] = 1;
    }
  }
  return {lab, covered, outWidth, outHeight};
}

function labDistance(a, ai, b, bi) {
  const dl = a[ai] - b[bi];
  const da = a[ai + 1] - b[bi + 1];
  const db = a[ai + 2] - b[bi + 2];
  return dl * dl + da * da + db * db;
}

function paletteLabs(paletteHex) {
  const labs = new Float32Array(paletteHex.length * 3);
  paletteHex.forEach((hex, i) => {
    const [r, g, b] = hexToRgb(hex);
    labs.set(rgbToLab(r, g, b), i * 3);
  });
  return labs;
}

/** The palette color most of the covered picture is nearest to. */
export function dominantPaletteIndex(lab, covered, palette) {
  const counts = new Uint32Array(palette.length / 3);
  for (let i = 0; i < covered.length; i++) {
    if (!covered[i]) continue;
    let best = 0;
    let dist = Infinity;
    for (let c = 0; c < counts.length; c++) {
      const d = labDistance(lab, i * 3, palette, c * 3);
      if (d < dist) {
        dist = d;
        best = c;
      }
    }
    counts[best]++;
  }
  let top = 0;
  for (let c = 1; c < counts.length; c++) if (counts[c] > counts[top]) top = c;
  return top;
}

/** Unique glyph shapes: bit patterns and per-2 × 2 block counts. The first id with a shape wins. */
function glyphShapes(candidateGlyphs, glyphRowsFor) {
  const seen = new Set();
  const shapes = [];
  for (const id of candidateGlyphs) {
    const rows = glyphRowsFor(id);
    if (!rows) continue;
    const bits = Uint8Array.from(glyphPatternBits(rows));
    const key = bits.join('');
    if (seen.has(key)) continue;
    seen.add(key);
    const blockCounts = new Uint8Array(BLOCKS_PER_SIDE * BLOCKS_PER_SIDE);
    for (let y = 0; y < CELL; y++) {
      for (let x = 0; x < CELL; x++) {
        if (bits[y * CELL + x]) blockCounts[Math.floor(y / BLOCK) * BLOCKS_PER_SIDE + Math.floor(x / BLOCK)]++;
      }
    }
    shapes.push({id, bits, blockCounts, ones: bits.reduce((sum, bit) => sum + bit, 0)});
  }
  return shapes;
}

/** Squared Lab distance from the background below which a pixel counts as plain paper. */
const PAPER_DISTANCE_SQUARED = 20 * 20;
/** Pixels far from the background count for more when finding a cell's ink (power of the distance). */
const INK_EMPHASIS = 2;
const SHARPEN_LOW = 0.2;
const SHARPEN_HIGH = 0.8;
/** How much closer (in share units) a glyph must be than an empty cell. */
const MIN_GAIN = 4;

/** Pushes shares toward 0 and 1, so soft edges decide a shape instead of blurring into grey. */
function sharpen(value) {
  const t = Math.min(1, Math.max(0, (value - SHARPEN_LOW) / (SHARPEN_HIGH - SHARPEN_LOW)));
  return t * t * (3 - 2 * t);
}

/** The palette index nearest to a Lab color, skipping `exclude`. */
function nearestInk(lab, palette, exclude) {
  let best = -1;
  let dist = Infinity;
  for (let c = 0; c < palette.length / 3; c++) {
    if (c === exclude) continue;
    const d = labDistance(lab, 0, palette, c * 3);
    if (d < dist) {
      dist = d;
      best = c;
    }
  }
  return best;
}

/**
 * Best (glyph, ink) for one cell, or null when the paper alone is right.
 *
 * The ink is the palette color nearest to the cell's strongest marks, so black type stays black
 * where anti-aliasing greyed its edges. Every pixel then becomes a 0–1 share of the way from the
 * background to that ink, and the glyph is the shape whose pixels (and 2 × 2 blocks) follow those
 * shares most closely.
 */
function bestForCell({pixels, background, palette, shapes, blockWeight, backgroundIndex}) {
  const pixelCount = CELL * CELL;
  const distanceSquared = new Float32Array(pixelCount);
  let strongest = 0;
  for (let p = 0; p < pixelCount; p++) {
    distanceSquared[p] = labDistance(pixels, p * 3, background, 0);
    if (distanceSquared[p] > strongest) strongest = distanceSquared[p];
  }
  if (strongest < PAPER_DISTANCE_SQUARED) return null;

  const core = [0, 0, 0];
  let weightSum = 0;
  for (let p = 0; p < pixelCount; p++) {
    const weight = distanceSquared[p] ** INK_EMPHASIS;
    core[0] += pixels[p * 3] * weight;
    core[1] += pixels[p * 3 + 1] * weight;
    core[2] += pixels[p * 3 + 2] * weight;
    weightSum += weight;
  }
  const ink = nearestInk([core[0] / weightSum, core[1] / weightSum, core[2] / weightSum], palette, backgroundIndex);
  const axis = [palette[ink * 3] - background[0], palette[ink * 3 + 1] - background[1], palette[ink * 3 + 2] - background[2]];
  const axisSquared = axis[0] ** 2 + axis[1] ** 2 + axis[2] ** 2;
  if (axisSquared < 1) return null;

  const share = new Float32Array(pixelCount);
  for (let p = 0; p < pixelCount; p++) {
    const along = ((pixels[p * 3] - background[0]) * axis[0] + (pixels[p * 3 + 1] - background[1]) * axis[1] + (pixels[p * 3 + 2] - background[2]) * axis[2]) / axisSquared;
    share[p] = sharpen(Math.min(1, Math.max(0, along)));
  }
  const blockShare = new Float32Array(BLOCKS_PER_SIDE * BLOCKS_PER_SIDE);
  for (let p = 0; p < pixelCount; p++) {
    blockShare[Math.floor(Math.floor(p / CELL) / BLOCK) * BLOCKS_PER_SIDE + Math.floor((p % CELL) / BLOCK)] += share[p] / (BLOCK * BLOCK);
  }

  let best = null;
  let bestError = Infinity;
  let emptyError = 0;
  for (let p = 0; p < pixelCount; p++) emptyError += share[p];
  for (let k = 0; k < blockShare.length; k++) emptyError += blockWeight * blockShare[k];
  for (const shape of shapes) {
    let error = 0;
    for (let p = 0; p < pixelCount; p++) error += Math.abs(share[p] - shape.bits[p]);
    for (let k = 0; k < blockShare.length; k++) error += blockWeight * Math.abs(blockShare[k] - shape.blockCounts[k] / (BLOCK * BLOCK));
    if (error < bestError) {
      bestError = error;
      best = shape;
    }
  }
  // A shape must clearly beat leaving the cell bare, or grain and anti-aliasing become speckle.
  return best && best.ones && emptyError - bestError >= MIN_GAIN ? {glyph: best.id, ink} : null;
}

/**
 * @param {object} opts
 * @param {Uint8ClampedArray} opts.data - RGBA pixels
 * @param {number} opts.width
 * @param {number} opts.height
 * @param {number} opts.columns
 * @param {number} opts.rows
 * @param {string[]} opts.paletteHex - #rrggbb for every ink the machine offers
 * @param {number[]} opts.candidateGlyphs - glyph ids to choose from
 * @param {(id:number)=>ArrayLike<number>|null} opts.glyphRowsFor
 * @param {{x0:number,y0:number,x1:number,y1:number}} [opts.placement] - see imagePlacement
 * @param {number|null} [opts.background] - ink index to use as the background; null finds it
 * @returns {{cells: Array<number|''>, inks: number[], background: number}}
 */
export function convertImageToGrid(opts) {
  const {data, width, height, columns, rows, paletteHex, candidateGlyphs, glyphRowsFor} = opts;
  const placement = opts.placement ?? {x0: 0, y0: 0, x1: 1, y1: 1};
  const {lab, covered, outWidth} = resampleToGlyphPixels({data, width, height, columns, rows, placement});
  const palette = paletteLabs(paletteHex);
  const background = Number.isInteger(opts.background) ? opts.background : dominantPaletteIndex(lab, covered, palette);
  const backgroundLab = palette.subarray(background * 3, background * 3 + 3);
  const shapes = glyphShapes(candidateGlyphs, glyphRowsFor);
  const cells = Array(columns * rows).fill('');
  const inks = Array(columns * rows).fill(background === 1 ? 0 : 1);
  const pixels = new Float32Array(CELL * CELL * 3);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      let coveredCount = 0;
      for (let py = 0; py < CELL; py++) {
        for (let px = 0; px < CELL; px++) {
          const source = ((y * CELL + py) * outWidth + x * CELL + px);
          const target = (py * CELL + px) * 3;
          if (covered[source]) {
            coveredCount++;
            pixels[target] = lab[source * 3];
            pixels[target + 1] = lab[source * 3 + 1];
            pixels[target + 2] = lab[source * 3 + 2];
          } else {
            pixels.set(backgroundLab, target);
          }
        }
      }
      if (coveredCount / (CELL * CELL) < REFERENCE_MIN_COVERAGE) continue;
      const pick = bestForCell({pixels, background: backgroundLab, palette, shapes, blockWeight: BLOCK_WEIGHT, backgroundIndex: background});
      if (!pick) continue;
      cells[y * columns + x] = pick.glyph;
      inks[y * columns + x] = pick.ink;
    }
  }
  return {cells, inks, background};
}

/** Default graphics-first candidates, used before the glyph ROM is known. */
export const DEFAULT_REFERENCE_GLYPHS = [
  32, 160, 102, 111, 96, 97, 98, 99, 100, 101, 103, 104, 106,
  126, 127, 224, 225, 226, 227, 32 + 128, 160 + 128, 102 + 128,
];
