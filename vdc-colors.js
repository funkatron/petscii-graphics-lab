/**
 * VDC 8563/8568 RGBI drawing palette (16 colors).
 *
 * Attribute low nibble is the foreground color. Background is global.
 * Hex values follow a CGA-like RGBI presentation for the editor (not Pepto).
 *
 * The index 0–15 is the editor's own order (CGA: intensity, red, green, blue). The chip counts
 * red, green, blue, intensity. vdcHardwareInk() converts, and every native program goes through it.
 */

const VDC_COLOR_NAMES = Object.freeze([
  'Black',
  'Blue',
  'Green',
  'Cyan',
  'Red',
  'Magenta',
  'Brown',
  'Light gray',
  'Dark gray',
  'Light blue',
  'Light green',
  'Light cyan',
  'Light red',
  'Light magenta',
  'Yellow',
  'White',
]);

/** CGA-style RGBI swatches for editor drawing. */
export const VDC_COLORS = Object.freeze([
  '#000000',
  '#0000aa',
  '#00aa00',
  '#00aaaa',
  '#aa0000',
  '#aa00aa',
  '#aa5500',
  '#aaaaaa',
  '#555555',
  '#5555ff',
  '#55ff55',
  '#55ffff',
  '#ff5555',
  '#ff55ff',
  '#ffff55',
  '#ffffff',
].map((hex, index) => Object.freeze([VDC_COLOR_NAMES[index], hex])));

const vdcTable = (hexes) => Object.freeze(hexes.map((hex, index) => Object.freeze([VDC_COLOR_NAMES[index], hex])));
const VDC_HEXES = VDC_COLORS.map(([, hex]) => hex);

/** The monochrome signal has three levels: black (dark gray too), grey, and white for the bright colors. */
const VDC_MONO_HEXES = VDC_HEXES.map((_, index) => (index % 8 === 0 ? '#000000' : index < 8 ? '#a0a0a0' : '#ffffff'));

/** Green screen: each color's brightness (Y = 0.299 R + 0.587 G + 0.114 B) on a green phosphor. */
const GREEN_PHOSPHOR = [120, 255, 90];
const VDC_GREEN_HEXES = VDC_HEXES.map((hex) => {
  const [red, green, blue] = [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16));
  const brightness = (0.299 * red + 0.587 * green + 0.114 * blue) / 255;
  return `#${GREEN_PHOSPHOR.map((peak) => Math.round(peak * brightness).toString(16).padStart(2, '0')).join('')}`;
});

/**
 * How the 16 colors look on screen. Only the display changes: drawings and native programs keep the same numbers.
 * The first three follow the palettes VICE offers for the VDC (data/C128: vdc_deft, vdc_scart, vdc_comp).
 */
export const VDC_PALETTES = Object.freeze({
  brown: VDC_COLORS,
  yellow: vdcTable(VDC_HEXES.map((hex, index) => (index === 6 ? '#aaaa00' : hex))),
  mono: vdcTable(VDC_MONO_HEXES),
  green: vdcTable(VDC_GREEN_HEXES),
});
export const DEFAULT_VDC_PALETTE = 'brown';

export function isVdcPaletteId(value) {
  return typeof value === 'string' && Object.hasOwn(VDC_PALETTES, value);
}

export function vdcPaletteColors(paletteId) {
  return VDC_PALETTES[isVdcPaletteId(paletteId) ? paletteId : DEFAULT_VDC_PALETTE];
}

export function vdcHex(index, paletteId = DEFAULT_VDC_PALETTE) {
  const colors = vdcPaletteColors(paletteId);
  if (!Number.isInteger(index) || index < 0 || index > 15) {
    return colors[0][1];
  }
  return colors[index][1];
}

export function vdcName(index) {
  if (!Number.isInteger(index) || index < 0 || index > 15) {
    return VDC_COLOR_NAMES[0];
  }
  return VDC_COLOR_NAMES[index];
}

/**
 * Map a VIC ink (0–15) onto a cousin RGBI index for machine switches.
 * Pepto/VIC numbering is not RGBI; this is a chroma/brightness cousin, not identity.
 */
const VIC_TO_VDC = Object.freeze([
  0,  // black
  15, // white
  4,  // red
  3,  // cyan
  5,  // purple -> magenta
  2,  // green
  1,  // blue
  14, // yellow
  6,  // orange -> brown
  6,  // brown
  12, // light red
  8,  // dark gray
  7,  // gray -> light gray
  10, // light green
  9,  // light blue
  7,  // light gray
]);

/** Inverse cousin: RGBI → VIC (best-effort; not a perfect inverse of VIC_TO_VDC). */
const VDC_TO_VIC = Object.freeze([
  0,  // black
  6,  // blue
  5,  // green
  3,  // cyan
  2,  // red
  4,  // magenta -> purple
  9,  // brown
  12, // light gray -> gray
  11, // dark gray
  14, // light blue
  13, // light green
  3,  // light cyan -> cyan
  10, // light red
  4,  // light magenta -> purple
  7,  // yellow
  1,  // white
]);

export function vicInkToVdc(ink) {
  if (!Number.isInteger(ink) || ink <= 0) {
    return 0;
  }
  if (ink > 15) {
    return 15;
  }
  return VIC_TO_VDC[ink];
}

export function vdcInkToVic(ink) {
  if (!Number.isInteger(ink) || ink <= 0) {
    return 0;
  }
  if (ink > 15) {
    return 1;
  }
  return VDC_TO_VIC[ink];
}

/**
 * Pack atlas glyph ID into VDC screen code + attribute high bits.
 * bit7 = alternate charset (bank 1), bit6 = reverse (atlas code >= 128).
 * Blink/underline left clear for v1.
 */
export function atlasIdToVdcCell(glyphId) {
  if (!Number.isInteger(glyphId) || glyphId < 0 || glyphId > 511) {
    throw Error('Invalid atlas glyph ID');
  }
  const bank = glyphId > 255 ? 1 : 0;
  const code = glyphId & 255;
  const reverse = code >= 128 ? 1 : 0;
  const screen = reverse ? code - 128 : code;
  const attrHi = (bank << 7) | (reverse << 6);
  return {screen, attrHi};
}

/**
 * The VDC's own number for a drawing color: intensity moves from the highest bit to the lowest.
 * For example, Blue is 1 in a drawing and 2 on the chip, where 1 is dark gray.
 */
export function vdcHardwareInk(ink) {
  if (!Number.isInteger(ink) || ink < 0 || ink > 15) {
    throw Error('Invalid VDC ink');
  }
  return ((ink & 7) << 1) | (ink >> 3);
}

/** A native program's background, ink and frames with every color as the chip numbers it. */
export function withVdcHardwareInks({background, ink, frames}) {
  return {
    background: vdcHardwareInk(background),
    ink: vdcHardwareInk(ink),
    frames: frames.map((frame) => ({...frame, inks: frame.inks.map(vdcHardwareInk)})),
  };
}

/** Combine a hardware color number (vdcHardwareInk) with reverse/bank bits into a full attribute byte. */
export function vdcAttr(ink, attrHi = 0) {
  if (!Number.isInteger(ink) || ink < 0 || ink > 15) {
    throw Error('Invalid VDC ink');
  }
  return (attrHi & 0xc0) | (ink & 0x0f);
}
