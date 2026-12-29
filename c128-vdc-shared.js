/**
 * Commodore 128 80-column (VDC) animation data as shared row changes.
 *
 * Each frame stores only the rows that differ from the frame before it (the last frame before the
 * first), and a row change that comes back is stored once. Shape and color travel together: a symbol
 * is one slot of the animation's own character set plus one ink.
 *
 * Row record:
 *   segment count, then for each segment
 *     start column on the canvas; bit 7 set = this segment also changes colors
 *     token count
 *     tokens: 1 byte (high 4 bits run length - 1, low 4 bits symbol) for up to 16 symbols,
 *             otherwise 2 bytes (symbol, run length)
 *
 * The player clears the screen to slot 0 in `ink`, draws `start` once (the whole first frame), and from
 * then on draws each frame's changes, including frame 0 whenever the loop comes round.
 *
 * Record numbers stay unresolved here: the whole set can be larger than the 64 KB a 2-byte address
 * reaches, so whoever places the records in memory turns numbers into addresses.
 */
import {prepareVdcFrames} from './c128-vdc-export.js';
import {cumulativeJiffies} from './c64-player-asm.js';
import {reason} from './i18n/catalog.js';

const MAX_COLUMNS = 80;
const MAX_ROWS = 25;
const BLANK_SLOT = 0; // prepareVdcFrames() gives the empty pattern slot 0.
const MAX_SMALL_SYMBOLS = 16;
const MAX_SYMBOLS = 256;
const MAX_SMALL_RUN = 16;
const COLOR_CHANGES = 0x80;
const ROW_MASK_BYTES = 4;
const TICK_BYTES = 2;
const ADDRESS_BYTES = 2;
const SYMBOL_BYTES = 2; // slot, ink

function validate({columns, rows, frames, glyphBits}) {
  if (!Number.isInteger(columns) || columns < 1 || columns > MAX_COLUMNS || !Number.isInteger(rows) || rows < 1 || rows > MAX_ROWS) {
    throw Error(reason('canvasTooLarge', {host: reason('vdcHost'), columns: MAX_COLUMNS, rows: MAX_ROWS}));
  }
  if (!Array.isArray(frames) || !frames.length) throw Error(reason('noFrames', {host: reason('vdcHost')}));
  for (const {cells, inks} of frames) {
    if (!Array.isArray(cells) || !Array.isArray(inks) || cells.length !== columns * rows || inks.length !== columns * rows) {
      throw Error('Invalid C128 80-column frame dimensions');
    }
  }
  // Without glyph data prepareVdcFrames() would map cells to the ROM character sets instead.
  if (!glyphBits) throw Error('Invalid unified VDC glyph data');
}

/** Inks as they stand in color memory: a blank cell shows no ink, so it keeps the one already there. */
function settledInks(pictures, defaultInk) {
  const settled = pictures.map(({attrs}) => [...attrs]);
  const cellCount = settled[0].length;
  for (let cell = 0; cell < cellCount; cell++) {
    // The last visible ink of the loop is what the first frame finds on screen.
    const lastVisible = pictures.findLast(({screens}) => screens[cell] !== BLANK_SLOT);
    let ink = lastVisible ? lastVisible.attrs[cell] : defaultInk;
    pictures.forEach(({screens}, i) => {
      if (screens[cell] === BLANK_SLOT) settled[i][cell] = ink;
      else ink = settled[i][cell];
    });
  }
  return settled;
}

/** Numbers each slot and ink pair in order of appearance, and maps every picture to symbol numbers. */
function assignSymbols(pictures, inks) {
  const symbols = [];
  const numbers = new Map();
  const numberOf = (slot, ink) => {
    const key = slot * 16 + ink;
    if (!numbers.has(key)) {
      numbers.set(key, symbols.length);
      symbols.push({slot, ink});
    }
    return numbers.get(key);
  };
  const pictureSymbols = pictures.map(({screens}, i) => screens.map((slot, cell) => numberOf(slot, inks[i][cell])));
  if (symbols.length > MAX_SYMBOLS) throw Error(`Too many VDC symbols: ${symbols.length} of ${MAX_SYMBOLS}`);
  return {symbols, pictureSymbols};
}

/** Changed cells one unchanged cell apart share a segment. Returns [first, last] columns. */
function changedSegments(isChanged, columns) {
  const segments = [];
  for (let x = 0; x < columns; x++) {
    if (!isChanged(x)) continue;
    const open = segments.at(-1);
    if (open && x - open[1] <= 2) open[1] = x;
    else segments.push([x, x]);
  }
  return segments;
}

function encodeTokens(values, tokenBytes) {
  const maxRun = tokenBytes === 1 ? MAX_SMALL_RUN : MAX_COLUMNS;
  const runs = [];
  for (const symbol of values) {
    const open = runs.at(-1);
    if (open && open.symbol === symbol && open.length < maxRun) open.length++;
    else runs.push({symbol, length: 1});
  }
  const bytes = runs.flatMap(({symbol, length}) => (tokenBytes === 1 ? [(length - 1) << 4 | symbol] : [symbol, length]));
  return [runs.length, ...bytes];
}

/**
 * Encodes an animation for the C128 80-column shared-record player.
 *
 * `frames` are `{cells, inks, durationMs}`, `glyphBits` the 4096-byte glyph sheet, and `ink` the color
 * the player clears the screen to. Returns:
 *   characterBytes  the 4096-byte VDC character set
 *   symbols         [{slot, ink}], at most 256
 *   tokenBytes      1 or 2, the token form used
 *   records         the different row records, each a Uint8Array
 *   start           {rowMask, recordIndexes}: the whole first frame, drawn on the cleared screen
 *   frameTable      [{ticks, rowMask, recordIndexes}]: the changes that lead to each frame.
 *                   rowMask is 4 bytes, top row in bit 7 of the first; recordIndexes follow its set bits
 *   bytes           stored size of all of this except characterBytes, with 2 bytes for each record address
 *   sharedRecords   how many different records there are, for `uses` row changes
 */
export function encodeVdcShared({columns, rows, frames, glyphBits, ink}) {
  validate({columns, rows, frames, glyphBits});
  const ticks = cumulativeJiffies(frames, reason('vdcHost'));
  const {frames: pictures, characterBytes} = prepareVdcFrames(frames, glyphBits, ink);
  const {symbols, pictureSymbols} = assignSymbols(pictures, settledInks(pictures, ink));
  const tokenBytes = symbols.length <= MAX_SMALL_SYMBOLS ? 1 : 2;

  const records = [];
  const recordNumbers = new Map();
  const shareRecord = (record) => {
    const key = record.join(',');
    if (!recordNumbers.has(key)) {
      recordNumbers.set(key, records.length);
      records.push(Uint8Array.from(record));
    }
    return recordNumbers.get(key);
  };

  const changesBetween = (before, after) => {
    const rowMask = new Uint8Array(ROW_MASK_BYTES);
    const recordIndexes = [];
    for (let row = 0; row < rows; row++) {
      const at = row * columns;
      const segments = changedSegments((x) => !sameSymbol(before(at + x), symbols[after[at + x]]), columns);
      if (!segments.length) continue;
      const record = [segments.length];
      for (const [first, last] of segments) {
        const values = after.slice(at + first, at + last + 1);
        const changesColor = values.some((symbol, i) => symbols[symbol].ink !== before(at + first + i).ink);
        record.push(first | (changesColor ? COLOR_CHANGES : 0), ...encodeTokens(values, tokenBytes));
      }
      rowMask[row >> 3] |= 0x80 >> (row & 7);
      recordIndexes.push(shareRecord(record));
    }
    return {rowMask, recordIndexes};
  };

  const cleared = {slot: BLANK_SLOT, ink};
  const start = changesBetween(() => cleared, pictureSymbols[0]);
  const frameTable = pictureSymbols.map((picture, i) => {
    const previous = pictureSymbols.at(i - 1);
    return {ticks: ticks[i], ...changesBetween((cell) => symbols[previous[cell]], picture)};
  });

  const uses = [start, ...frameTable].reduce((sum, {recordIndexes}) => sum + recordIndexes.length, 0);
  const bytes = records.reduce((sum, record) => sum + record.length, 0)
    + symbols.length * SYMBOL_BYTES
    + frameTable.length * (TICK_BYTES + ROW_MASK_BYTES)
    + ROW_MASK_BYTES
    + uses * ADDRESS_BYTES;
  return {characterBytes, symbols, tokenBytes, records, start, frameTable, bytes, sharedRecords: records.length, uses};
}

function sameSymbol(a, b) {
  return a.slot === b.slot && a.ink === b.ink;
}
