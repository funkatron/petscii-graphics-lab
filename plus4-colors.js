/**
 * Commodore Plus/4 / TED palette (121 colors).
 *
 * TED encodes chroma (0–15) and luma (0–7). Black (chroma 0) stays black at
 * every luma. Indices here are: 0 = black, then chroma 1–15 × luma 0–7.
 *
 * RGB comes from measured TED (PAL) colour parameters: Pepto's "Colodore"
 * luma levels, hue angles and saturation, as used by VICE (src/plus4/ted-color.c,
 * converted like src/video/video-color.c with neutral brightness, contrast and
 * gamma). Used for Plus/4 drawing inks and TED-native color animation (see
 * docs/machine-modes.md and the maintainer reference).
 *
 * Plus/4 animation ramps either walk the full TED set, or expand a C64 ramp
 * by inserting TED luma steps that fill the gaps between discrete VIC colors
 * and the richer TED continuum.
 */

import {colorRGB} from './c64-colors.js';

export const CHROMA_NAMES = Object.freeze([
  'Black',
  'White',
  'Red',
  'Cyan',
  'Purple',
  'Green',
  'Blue',
  'Yellow',
  'Orange',
  'Brown',
  'Yellow-green',
  'Pink',
  'Blue-green',
  'Light blue',
  'Dark blue',
  'Light green',
]);

// Measured TED parameters (PAL). Luma on a 0–256 scale for luma steps 0–7; black is always 0.
const TED_LUMA = [32, 48, 64, 80, 120, 144, 192, 256];
// Chroma vector angle in degrees and direction per chroma 1–15 (direction 0 = grey, -1 = inverted).
const TED_HUES = [
  [157.5, 0], // White
  [112.5, 1], // Red
  [112.5, -1], // Cyan
  [-112.5, -1], // Purple
  [-112.5, 1], // Green
  [0, 1], // Blue
  [0, -1], // Yellow
  [-45, -1], // Orange
  [157.5, 1], // Brown
  [-157.5, 1], // Yellow-green
  [90, 1], // Pink
  [-90, 1], // Blue-green
  [-22.5, 1], // Light blue
  [22.5, 1], // Dark blue
  [-135, 1], // Light green
];
const TED_PHASE = -9.5;
const TED_SATURATION = 56 / 1.75;

/** C64 Pepto ramps mirrored from animation-frames.js / COLOR_CYCLES. */
export const C64_COLOR_RAMPS = Object.freeze({
  'color-cycle': Object.freeze([0, 11, 12, 15, 1, 7, 13, 5, 3, 14, 6, 4, 2, 10, 8, 9]),
  'color-wave': Object.freeze([2, 8, 7, 13, 3, 14, 6, 4]),
  'color-glow': Object.freeze([9, 8, 2, 10, 7, 1, 7, 10, 2, 8]),
  'raster-bars': Object.freeze([0, 6, 14, 3, 1, 3, 14, 6]),
  plasma: Object.freeze([6, 4, 2, 8, 7, 13, 3, 14]),
  bonfire: Object.freeze([9, 2, 10, 8, 7, 1]),
});

function clampByte(value) {
  return Math.max(0, Math.min(255, Math.round(value)));
}

/** One TED colour: U/V from the hue angle, scaled to Cb/Cr, then BT.601 to RGB (0–255). */
function tedHex(chroma, luma) {
  const [angle, direction] = TED_HUES[chroma - 1];
  const radians = ((angle + TED_PHASE) * Math.PI) / 180;
  let cb = (TED_SATURATION * Math.cos(radians)) / 0.493111;
  let cr = (TED_SATURATION * Math.sin(radians)) / 0.877283;
  if (direction === 0) {
    cb = 0;
    cr = 0;
  } else if (direction < 0) {
    cb = -cb;
    cr = -cr;
  }
  const y = TED_LUMA[luma];
  const r = y + 1.402 * cr;
  const g = y - 0.344136 * cb - 0.714136 * cr;
  const b = y + 1.772 * cb;
  const hex = (n) => clampByte(n).toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

/** TED index: black=0, else 1 + (chroma-1)*8 + luma */
export function tedIndex(chroma, luma) {
  if (chroma <= 0) {
    return 0;
  }
  return 1 + (chroma - 1) * 8 + luma;
}

const toHex = (channels) => `#${channels.map((n) => clampByte(n).toString(16).padStart(2, '0')).join('')}`;

// How the YAPE emulator shows the TED: one grey per brightness step, and a red, green and blue offset per hue
// (chroma 2-15). Worked out from its colors as listed in VICE (data/PLUS4/yape-pal.vpl and yape-ntsc.vpl); every
// color comes out within 1 of 255. NTSC differs in three hues: 8 orange, 9 brown and 14 dark blue.
const YAPE_LUMA = [39, 55, 67, 85, 121, 169, 199, 250];
const YAPE_PAL_HUES = [
  [57, -24, -23], [-56, 24, 23], [46, -36, 62], [-51, 36, -50], [-13, -13, 101], [13, 13, -101], [44, -9, -68],
  [32, 1, -87], [-15, 27, -100], [58, -32, 13], [-58, 31, -9], [-35, 2, 83], [1, -20, 104], [-31, 33, -87],
];
const YAPE_NTSC_HUES = YAPE_PAL_HUES.map((hue, i) => ({6: [49, -14, -56], 7: [31, 2, -88], 12: [23, -30, 95]}[i] ?? hue));
const yapeHex = (hues) => (chroma, luma) => toHex((hues[chroma - 2] ?? [0, 0, 0]).map((offset) => YAPE_LUMA[luma] + offset));

/** Black and white: a TED color's brightness is its luma step, so every hue of a step is the same grey. */
const tedGreyHex = (chroma, luma) => toHex([TED_LUMA[luma], TED_LUMA[luma], TED_LUMA[luma]]);

function buildPlus4Colors(hexOf = tedHex) {
  const colors = [['Black', '#000000']];
  for (let chroma = 1; chroma <= 15; chroma++) {
    for (let luma = 0; luma < 8; luma++) {
      const name = `${CHROMA_NAMES[chroma]} L${luma}`;
      colors.push([name, hexOf(chroma, luma)]);
    }
  }
  return colors;
}

export const PLUS4_COLORS = buildPlus4Colors();

/** Plus/4 fire, coolest to hottest (TED chroma 2 red, 8 orange, 7 yellow, 1 white). */
export const PLUS4_BONFIRE_RAMP = Object.freeze([
  tedIndex(2, 0), tedIndex(2, 1), tedIndex(2, 2), tedIndex(2, 3),
  tedIndex(8, 3), tedIndex(8, 4), tedIndex(8, 5), tedIndex(8, 6),
  tedIndex(7, 7), tedIndex(8, 7), tedIndex(1, 7),
]);

/** How the 121 colors look on screen. Only the display changes: drawings and programs keep the same numbers. */
export const TED_PALETTES = Object.freeze({
  colodore: PLUS4_COLORS,
  'yape-pal': buildPlus4Colors(yapeHex(YAPE_PAL_HUES)),
  'yape-ntsc': buildPlus4Colors(yapeHex(YAPE_NTSC_HUES)),
  mono: buildPlus4Colors(tedGreyHex),
});
export const DEFAULT_TED_PALETTE = 'colodore';

export function isTedPaletteId(value) {
  return typeof value === 'string' && Object.hasOwn(TED_PALETTES, value);
}

export function tedPaletteColors(paletteId) {
  return TED_PALETTES[isTedPaletteId(paletteId) ? paletteId : DEFAULT_TED_PALETTE];
}

export function plus4Hex(index, paletteId = DEFAULT_TED_PALETTE) {
  return tedPaletteColors(paletteId)[index][1];
}

export function plus4RGB(index) {
  return colorRGB(plus4Hex(index));
}

/** Map a C64 ink (0–15) onto a mid-luma TED cousin for ramp starts. */
export function c64InkToTed(ink, luma = 4) {
  if (!Number.isInteger(ink) || ink <= 0) {
    return 0;
  }
  if (ink > 15) {
    return tedIndex(1, luma);
  }
  return tedIndex(ink, luma);
}

/** Collapse a TED index to its VIC chroma cousin (luma discarded). */
export function tedInkToC64(tedInk) {
  if (!Number.isInteger(tedInk) || tedInk <= 0) {
    return 0;
  }
  if (tedInk > 120) {
    return 1;
  }
  const chroma = Math.floor((tedInk - 1) / 8) + 1;
  return Math.max(0, Math.min(15, chroma));
}

/**
 * Pack a project TED index into a TED attribute / $FF15 / $FF19 byte.
 * bit7 flash unused (0); bits6–4 luma; bits3–0 chroma.
 */
export function tedToAttr(ted) {
  if (!Number.isInteger(ted) || ted <= 0) {
    return 0;
  }
  if (ted > 120) {
    throw Error('Invalid TED color index');
  }
  const chroma = Math.floor((ted - 1) / 8) + 1;
  const luma = (ted - 1) % 8;
  return ((luma & 7) << 4) | (chroma & 0x0f);
}

/** Unpack a TED attribute byte back to a project TED index. */
export function attrToTed(attr) {
  if (!Number.isInteger(attr) || attr < 0 || attr > 255) {
    throw Error('Invalid TED attribute byte');
  }
  const chroma = attr & 0x0f;
  const luma = (attr >> 4) & 7;
  return tedIndex(chroma, luma);
}

/** Full TED set: black, then chroma 1–15 × luma 0–7. */
export function fullTedPaletteRamp() {
  const ramp = [0];
  for (let chroma = 1; chroma <= 15; chroma++) {
    for (let luma = 0; luma < 8; luma++) {
      ramp.push(tedIndex(chroma, luma));
    }
  }
  return ramp;
}

/**
 * Expand a C64 ramp into TED colors by inserting luma steps for each stop.
 * That fills the visual gaps between discrete VIC colors and TED’s continuum
 * without abandoning the original ramp’s hue path (e.g. raster bars).
 *
 * @param {readonly number[]} c64Ramp C64 palette indices
 * @param {object} [options]
 * @param {number[]} [options.lumas] luma sequence for each non-black stop
 * @param {'up'|'down'|'up-down'} [options.lumaTravel] direction through lumas
 */
export function expandC64RampFillingTedGaps(c64Ramp, options = {}) {
  const travel = options.lumaTravel || 'up';
  let lumas = options.lumas;
  if (!lumas) {
    if (travel === 'down') {
      lumas = [7, 6, 5, 4, 3, 2, 1, 0];
    } else if (travel === 'up-down') {
      lumas = [0, 1, 2, 3, 4, 5, 6, 7, 6, 5, 4, 3, 2, 1];
    } else {
      lumas = [0, 1, 2, 3, 4, 5, 6, 7];
    }
  }

  const out = [];
  for (const ink of c64Ramp) {
    if (ink === 0) {
      out.push(0);
      continue;
    }
    for (const luma of lumas) {
      out.push(tedIndex(ink, luma));
    }
  }
  return out;
}

/**
 * Unique TED colors touched by expanding a C64 ramp (for coverage checks).
 */
export function tedCoverageFromC64Ramp(c64Ramp, options) {
  return [...new Set(expandC64RampFillingTedGaps(c64Ramp, options))];
}

export const PLUS4_COLOR_EFFECTS = Object.freeze([
  'plus4-cycle',
  'plus4-wave',
  'plus4-glow',
  'plus4-raster',
  'plus4-plasma',
  'plus4-bonfire',
  'plus4-field',
]);

export function isPlus4ColorEffect(effect) {
  return PLUS4_COLOR_EFFECTS.includes(effect);
}

/**
 * TED ramps for Plus/4 twins of the C64 color animations.
 * - cycle: entire 121-color TED set
 * - others: C64 ramp path with TED luma gap-fills
 */
export const PLUS4_COLOR_CYCLES = Object.freeze({
  'plus4-cycle': Object.freeze(fullTedPaletteRamp()),
  'plus4-wave': Object.freeze(
    expandC64RampFillingTedGaps(C64_COLOR_RAMPS['color-wave'], {lumaTravel: 'up'}),
  ),
  'plus4-glow': Object.freeze(
    expandC64RampFillingTedGaps(C64_COLOR_RAMPS['color-glow'], {
      // Warm glow: keep mid→bright emphasis, still fill luma gaps.
      lumas: [1, 2, 3, 4, 5, 6, 7],
    }),
  ),
  'plus4-raster': Object.freeze(
    expandC64RampFillingTedGaps(C64_COLOR_RAMPS['raster-bars'], {
      // Classic bar path with smooth TED luma bridges between VIC stops.
      lumaTravel: 'up-down',
    }),
  ),
  'plus4-plasma': Object.freeze(
    expandC64RampFillingTedGaps(C64_COLOR_RAMPS.plasma, {lumaTravel: 'up'}),
  ),
  // Hand-built fire using TED's luma steps (the generic C64 expansion turned light red into
  // yellow-green and white into a gray ladder): dark red L0-L3, orange L3-L6, bright yellow,
  // pale yellow, white.
  'plus4-bonfire': PLUS4_BONFIRE_RAMP,
});
