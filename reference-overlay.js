/**
 * Reference image → grid conversion ("Apply as import").
 *
 * The picture is placed on the canvas (Fit or Fill), shrunk by area averaging to one pixel per
 * glyph pixel, and its contrast is stretched. Each cell then gets the ink and glyph whose rendering
 * is closest to the picture there. One background is shared by the whole drawing, so the picture's
 * most common colors are each tried and the one with the least total error wins.
 * The result is an approximation: a PETSCII cell can show only one ink over the background.
 */

export const TRACE_FIT = 'fit';
export const TRACE_FILL = 'fill';
export const TRACE_FIT_MODES = Object.freeze([TRACE_FIT, TRACE_FILL]);

/** A cell whose picture area is covered less than this is left empty. */
export const REFERENCE_MIN_COVERAGE = 0.5;

const CELL = 8;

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

function linearToSrgb(value) {
  return 255 * (value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055);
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

/** Palette colors under this chroma are true greys. */
const NEUTRAL_CHROMA = 2;
/** Every other color counts as at least this colorful, so white paper never lands on a pale pink. */
const TINT_CHROMA = 30;

/** The palette as matched against: Lab, with pale tints made more distinct from grey and white. */
function paletteLabs(paletteHex) {
  const labs = new Float32Array(paletteHex.length * 3);
  paletteHex.forEach((hex, i) => {
    const [r, g, b] = hexToRgb(hex);
    const [l, a, bb] = rgbToLab(r, g, b);
    const chroma = Math.hypot(a, bb);
    const gain = chroma < NEUTRAL_CHROMA ? 1 : Math.max(1, TINT_CHROMA / chroma);
    labs.set([l, a * gain, bb * gain], i * 3);
  });
  return labs;
}

/** The palette colors most of the covered picture is nearest to, most common first. */
export function commonPaletteIndexes(lab, covered, palette) {
  const counts = new Uint32Array(palette.length / 3);
  for (let i = 0; i < covered.length; i++) {
    if (!covered[i]) continue;
    let best = 0;
    let dist = Infinity;
    for (let c = 0; c < counts.length; c++) {
      const d = colorDistance(lab, i * 3, palette, c * 3);
      if (d < dist) {
        dist = d;
        best = c;
      }
    }
    counts[best]++;
  }
  return [...counts.keys()].filter((c) => counts[c]).sort((left, right) => counts[right] - counts[left]);
}

/** Unique, non-empty glyph shapes: the set pixels and the number of ink edges inside the cell. */
function glyphShapes(candidateGlyphs, glyphRowsFor) {
  const seen = new Set();
  const shapes = [];
  for (const id of candidateGlyphs) {
    const rows = glyphRowsFor(id);
    if (!rows) continue;
    const bits = glyphPatternBits(rows);
    const key = bits.join('');
    if (seen.has(key)) continue;
    seen.add(key);
    const set = [];
    let edges = 0;
    for (let y = 0; y < CELL; y++) {
      for (let x = 0; x < CELL; x++) {
        const bit = bits[y * CELL + x];
        if (bit) set.push(y * CELL + x);
        if (x + 1 < CELL && bit !== bits[y * CELL + x + 1]) edges++;
        if (y + 1 < CELL && bit !== bits[(y + 1) * CELL + x]) edges++;
      }
    }
    if (set.length) shapes.push({id, set, edges});
  }
  return shapes;
}

/** Differences from the background up to this size are paper grain or uneven light, and cost nothing. */
const PAPER_TOLERANCE = 4;
/** Cost of each change between ink and background inside a glyph, so noise never earns a busy shape. */
const EDGE_COST = 1.5;
/** How much closer (summed over the cell) a glyph must be than an empty cell. */
const MIN_GAIN = 100;
/** How much a cell's own match may give way, over all four neighbors, for an ink its neighbors use. */
const COHERENCE_LIMIT = 200;
/** Cost per unit of color distance between a cell's ink and each neighbor's. */
const COHERENCE_WEIGHT = 1;
const COHERENCE_PASSES = 3;
/** Inks tried per cell. The best few by color cover it, even with the 121 colors of the Plus/4. */
const INKS_PER_CELL = 8;
/** Backgrounds tried for the whole picture: its most common colors. */
const BACKGROUNDS_TRIED = 4;
/** The darkest and lightest few percent of the picture may be stretched to black and white by this much. */
const LEVELS_PERCENTILE = 0.03;
const LEVELS_MAX_GAIN = 1.6;
/** The most the picture's highlights are brightened, in Lab lightness. */
const HIGHLIGHT_LIFT = 3;
/** Unless this much of the picture is one light tone, at least this light and this near its highlights: that is paper, and it goes to white. */
const PAPER_SHARE = 0.8;
const PAPER_MIN_LIGHTNESS = 75;
const PAPER_SPREAD = 4;
/** How much of a warm cast in the picture's light, near-grey areas is taken out. */
const CAST_REMOVED = 0.75;
const CAST_MIN_LIGHTNESS = 60;
const CAST_MAX_CHROMA = 25;

/** Charged for each filled cell when backgrounds are compared, so between equals the emptier drawing wins. */
const FILLED_CELL_COST = 30;
/** Photos are more muted than the machine palettes; this much more color keeps their hues from landing on grey. */
const CHROMA_GAIN = 1.75;
/** Warm tones up to the first chroma get none of it, or beige turns brown; from the second they get it all. */
const CHROMA_GAIN_FROM = 10;
const CHROMA_GAIN_FULL = 20;

/** Screen code of the checkerboard, the one glyph that reads as an even mix of ink and background. */
const CHECKER_CODE = 102;
/** Cost per pixel of mixing two colors, as a share of how far apart they are: a harsh mix reads as texture, not tone. */
const MIX_COST = 0.12;

/** Takes `shift` off a value of the same sign, stopping at zero. */
function towardNeutral(value, shift) {
  if (value * shift <= 0) return value;
  return Math.sign(value) * Math.max(0, Math.abs(value) - Math.abs(shift));
}

/** Shifts the picture away from the yellow tint of its light, near-grey areas (lamp light, aged paper), in place. A pale blue sky is left alone. */
export function removeWarmCast(lab, covered) {
  let a = 0;
  let b = 0;
  let count = 0;
  for (let i = 0; i < covered.length; i++) {
    if (!covered[i] || lab[i * 3] < CAST_MIN_LIGHTNESS || Math.hypot(lab[i * 3 + 1], lab[i * 3 + 2]) > CAST_MAX_CHROMA) continue;
    a += lab[i * 3 + 1];
    b += lab[i * 3 + 2];
    count++;
  }
  if (!count || b <= 0) return;
  for (let i = 0; i < covered.length; i++) {
    // Only as far as neutral: a blue or a black that the lamp did not tint must not turn bluer.
    lab[i * 3 + 1] = towardNeutral(lab[i * 3 + 1], CAST_REMOVED * a / count);
    lab[i * 3 + 2] = towardNeutral(lab[i * 3 + 2], CAST_REMOVED * b / count);
  }
}

/** Raises the color of everything that has a hue of its own, in place. */
export function raiseChroma(lab) {
  for (let i = 0; i < lab.length; i += 3) {
    const chroma = Math.hypot(lab[i + 1], lab[i + 2]);
    const beige = lab[i + 1] >= 0 && lab[i + 2] > 0;
    const share = beige ? Math.min(1, Math.max(0, (chroma - CHROMA_GAIN_FROM) / (CHROMA_GAIN_FULL - CHROMA_GAIN_FROM))) : 1;
    const gain = 1 + (CHROMA_GAIN - 1) * share;
    lab[i + 1] *= gain;
    lab[i + 2] *= gain;
  }
}

/** Stretches a flat photo's lightness toward the full range, in place. */
export function stretchLightness(lab, covered) {
  const histogram = new Uint32Array(101);
  let total = 0;
  for (let i = 0; i < covered.length; i++) {
    if (!covered[i]) continue;
    histogram[Math.min(100, Math.max(0, Math.round(lab[i * 3])))]++;
    total++;
  }
  const percentile = (share) => {
    let seen = 0;
    for (let l = 0; l <= 100; l++) {
      seen += histogram[l];
      if (seen > total * share) return l;
    }
    return 100;
  };
  const low = percentile(LEVELS_PERCENTILE);
  const high = percentile(1 - LEVELS_PERCENTILE);
  if (high <= low) return;
  // Highlights move little, so pale things keep a tone of their own instead of washing out to white.
  const mostlyAbove = percentile(1 - PAPER_SHARE);
  const isPaper = mostlyAbove >= PAPER_MIN_LIGHTNESS && high - mostlyAbove <= PAPER_SPREAD;
  const top = isPaper ? 100 : Math.min(100, high + HIGHLIGHT_LIFT);
  const gain = Math.min(LEVELS_MAX_GAIN, top / (high - low));
  for (let i = 0; i < covered.length; i++) {
    if (covered[i]) lab[i * 3] = Math.min(100, Math.max(0, top - (high - lab[i * 3]) * gain));
  }
}

/** Undoes shrinking's softening, so thin strokes keep their contrast: a 3 × 3 neighborhood. */
const STROKE_RADIUS = 1;
const STROKE_AMOUNT = 1;
/** Brings out soft shading, such as the features of a face, that differs little from its surroundings. */
const SHADING_RADIUS = 10;
const SHADING_AMOUNT = 0.5;
/** Brightening is held back more than darkening, or pale objects wash out to white. */
const BRIGHTEN_SHARE = 0.3;

/** Moves each pixel's lightness away from the mean of the square around it, in place. */
function raiseLocalContrast(lab, covered, width, radius, amount, brightenShare = 1) {
  const height = covered.length / width;
  // Running totals from the top-left corner make every square's mean four lookups, whatever its size.
  const stride = width + 1;
  const sums = new Float64Array(stride * (height + 1));
  const counts = new Uint32Array(stride * (height + 1));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const at = (y + 1) * stride + x + 1;
      sums[at] = sums[at - 1] + sums[at - stride] - sums[at - stride - 1] + (covered[i] ? lab[i * 3] : 0);
      counts[at] = counts[at - 1] + counts[at - stride] - counts[at - stride - 1] + covered[i];
    }
  }
  for (let y = 0; y < height; y++) {
    const top = Math.max(0, y - radius) * stride;
    const bottom = Math.min(height, y + radius + 1) * stride;
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (!covered[i]) continue;
      const left = Math.max(0, x - radius);
      const right = Math.min(width, x + radius + 1);
      const square = (totals) => totals[bottom + right] - totals[bottom + left] - totals[top + right] + totals[top + left];
      const mean = square(sums) / square(counts);
      const difference = lab[i * 3] - mean;
      const change = amount * difference * (difference > 0 ? brightenShare : 1);
      lab[i * 3] = Math.min(100, Math.max(0, lab[i * 3] + change));
    }
  }
}

function colorDistance(a, ai, b, bi) {
  const dl = a[ai] - b[bi];
  const da = a[ai + 1] - b[bi + 1];
  const db = a[ai + 2] - b[bi + 2];
  return Math.sqrt(dl * dl + da * da + db * db);
}

/** For each ink, the Lab color its checkerboard over the background gives from a distance, and that mix's cost. */
function checkerMixes(paletteHex, palette, background) {
  const paper = hexToRgb(paletteHex[background]);
  return paletteHex.map((hex, ink) => {
    const mixed = hexToRgb(hex).map((value, i) => linearToSrgb((srgbToLinear(value) + srgbToLinear(paper[i])) / 2));
    return {lab: rgbToLab(...mixed), cost: MIX_COST * colorDistance(palette, ink * 3, palette, background * 3)};
  });
}

/**
 * The (glyph, ink) choices for one cell whose error is within `slack` of its best, nearest first. A null glyph
 * means the background alone.
 *
 * Every ink is scored with every shape: a pixel costs its color distance to the ink where the shape
 * is set and to the background where it is not. Plain distance, not squared, keeps black type black
 * where anti-aliasing greyed its edges.
 */
function choicesForCell({pixels, background, backgroundIndex, palette, shapes, mixes, checkerGlyph, slack}) {
  const pixelCount = CELL * CELL;
  const paperCost = new Float32Array(pixelCount);
  let emptyError = 0;
  for (let p = 0; p < pixelCount; p++) {
    paperCost[p] = Math.max(0, colorDistance(pixels, p * 3, background, 0) - PAPER_TOLERANCE);
    emptyError += paperCost[p];
  }
  const empty = {glyph: null, ink: -1, error: emptyError};
  if (emptyError < MIN_GAIN) return [empty];

  // An ink's promise is what it would save if a glyph could follow the picture pixel by pixel.
  // Every other pixel in a checkerboard is enough to rank the inks.
  const ranked = [];
  for (let ink = 0; ink < palette.length / 3; ink++) {
    if (ink === backgroundIndex) continue;
    let promise = 0;
    for (let p = 0; p < pixelCount; p += 2) {
      const pixel = p + (Math.floor(p / CELL) % 2);
      promise += Math.min(0, colorDistance(pixels, pixel * 3, palette, ink * 3) - paperCost[pixel]);
    }
    if (promise < 0) ranked.push({ink, promise});
  }
  ranked.sort((left, right) => left.promise - right.promise);

  // The empty cell gets a head start, so grain and anti-aliasing do not become speckle.
  const choices = [{...empty, error: emptyError - MIN_GAIN}];
  let bestError = choices[0].error;
  const offer = (choice) => {
    if (choice.error > bestError + slack) return;
    choices.push(choice);
    bestError = Math.min(bestError, choice.error);
  };
  const change = new Float32Array(pixelCount);
  for (const {ink} of ranked.slice(0, INKS_PER_CELL)) {
    let promise = 0;
    for (let p = 0; p < pixelCount; p++) {
      change[p] = colorDistance(pixels, p * 3, palette, ink * 3) - paperCost[p];
      promise += Math.min(0, change[p]);
    }
    if (emptyError + promise > bestError + slack) continue;
    let bestShape = null;
    let shapeError = Infinity;
    for (const shape of shapes) {
      let error = emptyError + shape.edges * EDGE_COST;
      for (const p of shape.set) error += change[p];
      if (error < shapeError) {
        shapeError = error;
        bestShape = shape;
      }
    }
    if (bestShape) offer({glyph: bestShape.id, ink, error: shapeError});
  }
  for (let ink = 0; checkerGlyph !== null && ink < mixes.length; ink++) {
    if (ink === backgroundIndex) continue;
    const {lab: mix, cost} = mixes[ink];
    const limit = bestError + slack;
    let error = pixelCount * cost;
    for (let p = 0; p < pixelCount && error <= limit; p++) error += colorDistance(pixels, p * 3, mix, 0);
    offer({glyph: checkerGlyph, ink, error});
  }
  return choices.filter((choice) => choice.error <= bestError + slack).sort((left, right) => left.error - right.error);
}

/**
 * Settles near-ties by the neighbors: each cell may trade a little of its own match for an ink the
 * cells around it use, so an even area does not break into patches. Empty neighbors have no say.
 */
export function settleWithNeighbors(choices, columns, rows, palette) {
  const picks = choices.map((list) => list[0]);
  for (let pass = 0; pass < COHERENCE_PASSES; pass++) {
    for (let i = 0; i < picks.length; i++) {
      if (choices[i].length < 2) continue;
      const x = i % columns;
      const neighbors = [
        x > 0 ? picks[i - 1] : null,
        x + 1 < columns ? picks[i + 1] : null,
        i >= columns ? picks[i - columns] : null,
        i + columns < columns * rows ? picks[i + columns] : null,
      ].filter((pick) => pick && pick.glyph !== null);
      let bestTotal = Infinity;
      for (const choice of choices[i]) {
        let total = choice.error;
        if (choice.glyph !== null) {
          for (const {ink} of neighbors) {
            total += Math.min(COHERENCE_LIMIT / 4, COHERENCE_WEIGHT * colorDistance(palette, choice.ink * 3, palette, ink * 3));
          }
        }
        if (total < bestTotal) {
          bestTotal = total;
          picks[i] = choice;
        }
      }
    }
  }
  return picks;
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
  removeWarmCast(lab, covered);
  stretchLightness(lab, covered);
  raiseChroma(lab);
  raiseLocalContrast(lab, covered, outWidth, SHADING_RADIUS, SHADING_AMOUNT, BRIGHTEN_SHARE);
  raiseLocalContrast(lab, covered, outWidth, STROKE_RADIUS, STROKE_AMOUNT);
  const palette = paletteLabs(paletteHex);
  const shapes = glyphShapes(candidateGlyphs, glyphRowsFor);
  const checkerGlyph = candidateGlyphs.includes(CHECKER_CODE) ? CHECKER_CODE : null;
  const backgrounds = Number.isInteger(opts.background)
    ? [opts.background]
    : commonPaletteIndexes(lab, covered, palette).slice(0, BACKGROUNDS_TRIED);
  const convertOver = (background, slack) =>
    convertWithBackground({lab, covered, outWidth, columns, rows, paletteHex, palette, shapes, checkerGlyph, background, slack});
  // Comparing backgrounds needs only each cell's best match; the near-ties are gathered for the winner alone.
  let best = null;
  for (const background of backgrounds.length ? backgrounds : [0]) {
    const result = convertOver(background, 0);
    if (!best || result.error < best.error) best = result;
  }
  const picks = settleWithNeighbors(convertOver(best.background, COHERENCE_LIMIT).choices, columns, rows, palette);
  const unusedInk = best.background === 1 ? 0 : 1;
  return {
    cells: picks.map(({glyph}) => glyph ?? ''),
    inks: picks.map(({glyph, ink}) => (glyph === null ? unusedInk : ink)),
    background: best.background,
  };
}

function convertWithBackground({lab, covered, outWidth, columns, rows, paletteHex, palette, shapes, checkerGlyph, background, slack}) {
  const mixes = checkerMixes(paletteHex, palette, background);
  const backgroundLab = palette.subarray(background * 3, background * 3 + 3);
  const choices = [];
  const blank = [{glyph: null, ink: -1, error: 0}];
  const pixels = new Float32Array(CELL * CELL * 3);
  let error = 0;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      let coveredCount = 0;
      for (let py = 0; py < CELL; py++) {
        for (let px = 0; px < CELL; px++) {
          const source = (y * CELL + py) * outWidth + x * CELL + px;
          const target = (py * CELL + px) * 3;
          if (covered[source]) {
            coveredCount++;
            pixels.set(lab.subarray(source * 3, source * 3 + 3), target);
          } else {
            pixels.set(backgroundLab, target);
          }
        }
      }
      if (coveredCount / (CELL * CELL) < REFERENCE_MIN_COVERAGE) {
        choices.push(blank);
        continue;
      }
      const list = choicesForCell({pixels, background: backgroundLab, backgroundIndex: background, palette, shapes, mixes, checkerGlyph, slack});
      choices.push(list);
      error += list[0].error + (list[0].glyph === null ? 0 : FILLED_CELL_COST);
    }
  }
  return {choices, background, error};
}

/** Screen codes of punctuation: they read as text, so tracing leaves them out like letters and digits. */
const PUNCTUATION_CODES = new Set([0, 27, 28, 29, 30, 31, ...Array.from({length: 15}, (_, i) => 33 + i), 58, 59, 60, 61, 62, 63]);

/** Little pictures (card suits, and the check mark of the lowercase set) look like stray marks in a photo. */
const SUIT_CODES = new Set([65, 83, 88, 90]);
const CHECK_MARK_ID = 256 + 122;

/** Whether a graphics glyph may be used when tracing. */
export function traceableGlyph(id) {
  const code = id % 128;
  return !PUNCTUATION_CODES.has(code) && !SUIT_CODES.has(code) && id !== CHECK_MARK_ID && id !== CHECK_MARK_ID + 128;
}

/** Default graphics-first candidates, used before the glyph ROM is known. */
export const DEFAULT_REFERENCE_GLYPHS = [
  32, 160, 102, 111, 96, 97, 98, 99, 100, 101, 103, 104, 106,
  126, 127, 224, 225, 226, 227, 32 + 128, 160 + 128, 102 + 128,
];
