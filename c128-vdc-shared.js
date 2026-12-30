/**
 * Commodore 128 80-column (VDC) animation data as shared row changes.
 *
 * Each frame stores only the rows that differ from the frame before it (the last frame before the
 * first), and a row change that comes back is stored once. Cells are written as phrases: one byte names
 * a sequence of 1 to 16 neighboring cells, each a slot of the animation's own character set plus an ink.
 * Every different cell is a phrase, and the sequences that save the most bytes fill the rest of the 256.
 *
 * Row record:
 *   segment count, then for each segment
 *     start column on the canvas; bit 7 set = this segment also changes colors
 *     phrase count, then that many phrase numbers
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
const MAX_PHRASES = 256;
const MAX_PHRASE_CELLS = 16;
const PHRASE_ENTRY_BYTES = 3; // where its cells are, how many
const PHRASE_CELL_BYTES = 2; // slot, ink
const COLOR_CHANGES = 0x80;
const ROW_MASK_BYTES = 4;
const TICK_BYTES = 2;
const ADDRESS_BYTES = 2;
const SEGMENT_END = -1;

/** The animation is valid but uses more different cells than a phrase number can name; another player may hold it. */
export class VdcSharedIneligible extends Error {}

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
  if (symbols.length > MAX_PHRASES) {
    throw new VdcSharedIneligible(reason('tooManyCellPairs', {count: symbols.length, limit: MAX_PHRASES}));
  }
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

/** The neighboring pair of phrases that saves the most bytes as a phrase of its own, or null if none does. */
function bestPair(cells, end, lengths, counts) {
  counts.fill(0);
  let countedAt = -1;
  for (let i = 0; i + 1 < end; i++) {
    const first = cells[i];
    const second = cells[i + 1];
    if (first === SEGMENT_END || second === SEGMENT_END) continue;
    // In a run of one phrase, pairs may not overlap: three in a row hold one pair.
    if (first === second && countedAt === i - 1 && cells[i - 1] === first) continue;
    counts[first * MAX_PHRASES + second]++;
    countedAt = i;
  }
  let best = null;
  let bestSaving = 0;
  for (let pair = 0; pair < lengths.length * MAX_PHRASES; pair++) {
    if (counts[pair] <= bestSaving) continue;
    const first = Math.floor(pair / MAX_PHRASES);
    const second = pair % MAX_PHRASES;
    const length = lengths[first] + lengths[second];
    const saving = counts[pair] - PHRASE_ENTRY_BYTES - length * PHRASE_CELL_BYTES;
    if (length > MAX_PHRASE_CELLS || saving <= bestSaving) continue;
    best = {first, second};
    bestSaving = saving;
  }
  return best;
}

/**
 * Joins the most useful neighbors into phrases until 256 are in use or nothing more is saved.
 * Returns the phrases as symbol lists and each segment as phrase numbers.
 */
function buildPhrases(segments, symbolCount) {
  const phrases = Array.from({length: symbolCount}, (_, symbol) => [symbol]);
  const lengths = phrases.map(() => 1);
  const cells = Int16Array.from(segments.flatMap(({values}) => [...values, SEGMENT_END]));
  const counts = new Int32Array(MAX_PHRASES * MAX_PHRASES);
  let end = cells.length;
  while (phrases.length < MAX_PHRASES) {
    const pair = bestPair(cells, end, lengths, counts);
    if (!pair) break;
    const number = phrases.length;
    phrases.push([...phrases[pair.first], ...phrases[pair.second]]);
    lengths.push(phrases[number].length);
    let kept = 0;
    for (let i = 0; i < end; i++) {
      const joins = i + 1 < end && cells[i] === pair.first && cells[i + 1] === pair.second;
      cells[kept++] = joins ? number : cells[i];
      if (joins) i++;
    }
    end = kept;
  }
  const codes = [[]];
  for (const cell of cells.subarray(0, end)) {
    if (cell === SEGMENT_END) codes.push([]);
    else codes.at(-1).push(cell);
  }
  return {phrases, codes};
}

/**
 * Encodes an animation for the C128 80-column shared-record player.
 *
 * `frames` are `{cells, inks, durationMs}`, `glyphBits` the 4096-byte glyph sheet, and `ink` the color
 * the player clears the screen to. Returns:
 *   characterBytes  the 4096-byte VDC character set
 *   phrases         [{slots, inks}], at most 256: the cells each phrase number stands for
 *   records         the different row records, each a Uint8Array
 *   start           {rowMask, recordIndexes}: the whole first frame, drawn on the cleared screen
 *   frameTable      [{ticks, rowMask, recordIndexes}]: the changes that lead to each frame.
 *                   rowMask is 4 bytes, top row in bit 7 of the first; recordIndexes follow its set bits
 *   bytes           stored size of all of this except characterBytes, with 2 bytes for each record address
 *                   and 3 for each phrase's place and length
 *   sharedRecords   how many different records there are, for `uses` row changes
 */
export function encodeVdcShared({columns, rows, frames, glyphBits, ink}) {
  validate({columns, rows, frames, glyphBits});
  const ticks = cumulativeJiffies(frames, reason('vdcHost'));
  const {frames: pictures, characterBytes} = prepareVdcFrames(frames, glyphBits, ink);
  const {symbols, pictureSymbols} = assignSymbols(pictures, settledInks(pictures, ink));

  const rowChanges = [];
  const recordNumbers = new Map();
  const shareRowChange = (segments) => {
    const key = segments.map(({start, values}) => `${start}:${values}`).join(' ');
    if (!recordNumbers.has(key)) {
      recordNumbers.set(key, rowChanges.length);
      rowChanges.push(segments);
    }
    return recordNumbers.get(key);
  };

  const changesBetween = (before, after) => {
    const rowMask = new Uint8Array(ROW_MASK_BYTES);
    const recordIndexes = [];
    for (let row = 0; row < rows; row++) {
      const at = row * columns;
      const changed = changedSegments((x) => !sameSymbol(before(at + x), symbols[after[at + x]]), columns);
      if (!changed.length) continue;
      const segments = changed.map(([first, last]) => {
        const values = after.slice(at + first, at + last + 1);
        const changesColor = values.some((symbol, i) => symbols[symbol].ink !== before(at + first + i).ink);
        return {start: first | (changesColor ? COLOR_CHANGES : 0), values};
      });
      rowMask[row >> 3] |= 0x80 >> (row & 7);
      recordIndexes.push(shareRowChange(segments));
    }
    return {rowMask, recordIndexes};
  };

  const cleared = {slot: BLANK_SLOT, ink};
  const start = changesBetween(() => cleared, pictureSymbols[0]);
  const frameTable = pictureSymbols.map((picture, i) => {
    const previous = pictureSymbols.at(i - 1);
    return {ticks: ticks[i], ...changesBetween((cell) => symbols[previous[cell]], picture)};
  });

  const {phrases, codes} = buildPhrases(rowChanges.flat(), symbols.length);
  let segmentNumber = 0;
  const records = rowChanges.map((segments) => Uint8Array.from([segments.length, ...segments.flatMap((segment) => {
    const phraseNumbers = codes[segmentNumber++];
    return [segment.start, phraseNumbers.length, ...phraseNumbers];
  })]));

  const uses = [start, ...frameTable].reduce((sum, {recordIndexes}) => sum + recordIndexes.length, 0);
  const bytes = records.reduce((sum, record) => sum + record.length, 0)
    + phrases.reduce((sum, phrase) => sum + PHRASE_ENTRY_BYTES + phrase.length * PHRASE_CELL_BYTES, 0)
    + frameTable.length * (TICK_BYTES + ROW_MASK_BYTES)
    + ROW_MASK_BYTES
    + uses * ADDRESS_BYTES;
  return {
    characterBytes,
    phrases: phrases.map((phrase) => ({
      slots: Uint8Array.from(phrase, (symbol) => symbols[symbol].slot),
      inks: Uint8Array.from(phrase, (symbol) => symbols[symbol].ink),
    })),
    records, start, frameTable, bytes, sharedRecords: records.length, uses,
  };
}

function sameSymbol(a, b) {
  return a.slot === b.slot && a.ink === b.ink;
}
