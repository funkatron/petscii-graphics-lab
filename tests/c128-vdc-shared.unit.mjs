// C128 80-column shared-record encoder. The decoder below is written from the byte format in
// c128-vdc-shared.js: it keeps a model of the VDC screen and color memory, draws the stored records
// into it, and compares the glyph shapes and inks on screen with the frames that were asked for.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {encodeVdcShared} from '../c128-vdc-shared.js';
import {animationCells} from '../animation-frames.js';
import {animationSource, exportFrameTimes, glyphBits as readGlyphBits, loadProject} from '../agents/petscii-preview/pgl-shared.mjs';

const glyphBits = readGlyphBits('c64');
const DEFAULT_INK = 15;
const SOLID = 160; // reversed space: every pixel set
const A = 1;
const B = 2;

const shapeOf = (glyph) => (glyph === '' ? Array(8).fill(0) : [...glyphBits.subarray(glyph * 8, glyph * 8 + 8)]).join(',');
const isBlank = (glyph) => shapeOf(glyph) === shapeOf('');
const frame = (cells, inks, durationMs = 100) => ({cells, inks: Array.isArray(inks) ? inks : Array(cells.length).fill(inks), durationMs});
const encode = (columns, rows, frames) => encodeVdcShared({columns, rows, frames, glyphBits, ink: DEFAULT_INK});
const rowsInMask = (mask, rows) => Array.from({length: rows}, (_, row) => row).filter((row) => mask[row >> 3] & (0x80 >> (row & 7)));

/** Draws one set of changed rows into the modelled screen and color memory; returns how many cells got a color write. */
function drawRows(encoded, {rowMask, recordIndexes}, columns, rows, screen, colors) {
  const changed = rowsInMask(rowMask, rows);
  assert.equal(changed.length, recordIndexes.length, 'one record for each changed row');
  let colorWrites = 0;
  changed.forEach((row, k) => {
    const record = encoded.records[recordIndexes[k]];
    let at = 0;
    for (let segments = record[at++]; segments > 0; segments--) {
      const writesColor = record[at] >= 0x80;
      let x = record[at++] & 0x7f;
      for (let tokens = record[at++]; tokens > 0; tokens--) {
        const symbol = encoded.tokenBytes === 1 ? record[at] & 15 : record[at];
        const length = encoded.tokenBytes === 1 ? (record[at] >> 4) + 1 : record[at + 1];
        at += encoded.tokenBytes;
        for (let i = 0; i < length; i++, x++) {
          assert.ok(x < columns, 'a segment stays inside the canvas');
          screen[row * columns + x] = encoded.symbols[symbol].slot;
          if (writesColor) {
            colors[row * columns + x] = encoded.symbols[symbol].ink;
            colorWrites++;
          }
        }
      }
    }
    assert.equal(at, record.length, 'the record has no bytes left over');
  });
  return colorWrites;
}

/** Plays the start picture and two loops, checking every frame. Returns the color writes of each frame shown. */
function assertPlaysExactly(encoded, columns, rows, frames) {
  const screen = Array(columns * rows).fill(0);
  const colors = Array(columns * rows).fill(DEFAULT_INK);
  const colorWrites = [];
  for (let shown = 0; shown < frames.length * 2; shown++) {
    const index = shown % frames.length;
    const drawing = shown === 0 ? encoded.start : encoded.frameTable[index];
    colorWrites.push(drawRows(encoded, drawing, columns, rows, screen, colors));
    frames[index].cells.forEach((glyph, i) => {
      const slot = screen[i];
      assert.equal([...encoded.characterBytes.subarray(slot * 16, slot * 16 + 8)].join(','), shapeOf(glyph), `shape: shown ${shown}, cell ${i}`);
      if (!isBlank(glyph)) assert.equal(colors[i], frames[index].inks[i], `ink: shown ${shown}, cell ${i}`);
    });
  }
  return colorWrites;
}

/** Pseudo-random picture sequence with holes, short runs and color changes; the same on every run. */
function variedFrames(columns, rows, count, glyphs, inks) {
  let seed = 7;
  const next = (limit) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return Math.floor(seed / 65536) % limit;
  };
  return Array.from({length: count}, () => frame(
    Array.from({length: columns * rows}, () => (next(3) ? glyphs[next(glyphs.length)] : '')),
    Array.from({length: columns * rows}, () => inks[next(inks.length)]),
  ));
}

test('row records use the documented bytes', () => {
  const first = frame(Array(8).fill(A), 1);
  // Cells 2 and 4 change shape with one unchanged cell between them; cell 7 changes color only.
  const second = frame([A, A, B, A, B, A, A, A], [1, 1, 1, 1, 1, 1, 1, 2]);
  const encoded = encode(8, 1, [first, second]);
  const shape = (glyph) => encoded.symbols.map((s) => [...encoded.characterBytes.subarray(s.slot * 16, s.slot * 16 + 8)].join(',') === shapeOf(glyph));
  const symbol = (glyph, ink) => encoded.symbols.findIndex((s, i) => shape(glyph)[i] && s.ink === ink);
  const a1 = symbol(A, 1);
  const b1 = symbol(B, 1);
  const a2 = symbol(A, 2);
  const recordOf = (drawing) => [...encoded.records[drawing.recordIndexes[0]]];
  assert.equal(encoded.tokenBytes, 1);
  assert.deepEqual(recordOf(encoded.start), [1, 0x80, 1, 0x70 | a1]);
  assert.deepEqual(recordOf(encoded.frameTable[1]), [2, 2, 3, b1, a1, b1, 0x87, 1, a2]);
  assert.deepEqual(recordOf(encoded.frameTable[0]), [2, 2, 1, 0x20 | a1, 0x87, 1, a1]);
  assert.deepEqual([...encoded.frameTable[1].rowMask], [0x80, 0, 0, 0]);
  // 4 + 9 + 7 record bytes, 2 frames × (6 + 2), start 4 + 2, 3 symbols × 2.
  assert.equal(encoded.bytes, 20 + 16 + 6 + 6);
});

test('one frame is drawn once and then never changes', () => {
  const frames = variedFrames(80, 25, 1, [A, B, SOLID], [3, 14]);
  const encoded = encode(80, 25, frames);
  assertPlaysExactly(encoded, 80, 25, frames);
  assert.deepEqual(encoded.frameTable[0].recordIndexes, []);
});

test('an all-blank frame between pictures decodes, and blanks keep the color already on screen', () => {
  const picture = frame(Array(80).fill(A), Array.from({length: 80}, (_, x) => x % 4));
  // Blanks arrive with other inks, as empty cells and as the space glyph; none may cause a color write.
  const blank = frame(Array.from({length: 80}, (_, x) => (x % 2 ? '' : 32)), 9);
  const frames = [picture, blank];
  const writes = assertPlaysExactly(encode(80, 1, frames), 80, 1, frames);
  assert.ok(writes[0] > 0, 'the start picture sets the colors');
  assert.deepEqual(writes.slice(1), [0, 0, 0]);
});

test('a loop that starts blank carries colors around from its last frame', () => {
  const frames = [frame(['', ''], 9), frame([A, ''], 4), frame([A, B], 4), frame(['', B], 4)];
  const writes = assertPlaysExactly(encode(2, 1, frames), 2, 1, frames);
  assert.deepEqual(writes.slice(1), Array(7).fill(0));
});

test('frames that do not change store no rows but keep their time', () => {
  const still = frame(Array(40).fill(SOLID), 2, 50);
  const frames = [still, {...still}, {...still, durationMs: 100}];
  const encoded = encode(40, 1, frames);
  assertPlaysExactly(encoded, 40, 1, frames);
  assert.equal(encoded.uses, encoded.start.recordIndexes.length);
  assert.deepEqual(encoded.frameTable.map((entry) => entry.ticks), [3, 3, 6]);
});

test('16 symbols use one-byte tokens and 17 use two-byte tokens', () => {
  for (const [count, tokenBytes] of [[16, 1], [17, 2]]) {
    // Each symbol is a run of 4 or more cells, so both token forms carry real lengths.
    const cells = Array.from({length: 80}, (_, x) => [A, B][Math.floor(x / 4) % count < 16 ? 0 : 1]);
    const inks = Array.from({length: 80}, (_, x) => (Math.floor(x / 4) % count) % 16);
    const frames = [frame(cells, inks), frame([...cells].reverse(), [...inks].reverse())];
    const encoded = encode(80, 1, frames);
    assert.equal(encoded.symbols.length, count);
    assert.equal(encoded.tokenBytes, tokenBytes);
    assertPlaysExactly(encoded, 80, 1, frames);
  }
});

test('a full 80-cell run decodes in both token forms', () => {
  const manyInks = Array.from({length: 80}, (_, x) => x % 16);
  const oneByte = [frame(Array(80).fill(A), 1), frame(Array(80).fill(B), 1)];
  const twoByte = [...oneByte, frame(Array(80).fill(SOLID), manyInks)];
  for (const [frames, tokenBytes] of [[oneByte, 1], [twoByte, 2]]) {
    const encoded = encode(80, 1, frames);
    assert.equal(encoded.tokenBytes, tokenBytes);
    assertPlaysExactly(encoded, 80, 1, frames);
  }
});

test('a narrow canvas and a full one with both character sets mixed decode exactly', () => {
  const bothSets = [A, B, SOLID, 65, 193, 256 + 1, 256 + 65, 256 + 193];
  for (const [columns, rows] of [[7, 5], [1, 1], [80, 25]]) {
    const frames = variedFrames(columns, rows, 6, bothSets, [0, 5, 10, 15]);
    assertPlaysExactly(encode(columns, rows, frames), columns, rows, frames);
  }
});

test('the same row change is stored once, wherever it appears', () => {
  const on = frame(Array(80 * 25).fill(A), 1);
  const off = frame(Array(80 * 25).fill(B), 1);
  const encoded = encode(80, 25, [on, off, on, off]);
  // The start rows (with color), A to B, and B to A.
  assert.equal(encoded.sharedRecords, 3);
  assert.equal(encoded.records.length, 3);
  assert.equal(encoded.uses, 5 * 25);
});

test('input the format cannot hold is refused', () => {
  const picture = frame([A], 1);
  assert.throws(() => encode(81, 1, [frame(Array(81).fill(A), 1)]), /80/);
  assert.throws(() => encode(1, 1, []));
  assert.throws(() => encode(2, 1, [picture]), /dimensions/);
  assert.throws(() => encodeVdcShared({columns: 1, rows: 1, frames: [picture], ink: DEFAULT_INK}), /glyph data/);
  // 17 shapes in 16 inks: 272 symbols, and a two-byte token holds 256.
  const cells = Array.from({length: 272}, (_, i) => 1 + Math.floor(i / 16));
  const inks = Array.from({length: 272}, (_, i) => i % 16);
  assert.throws(() => encode(68, 4, [frame(cells, inks)]), /symbols/);
});

test('the 80-column fern decodes exactly from under 80,000 bytes at the editor rate', () => {
  const project = loadProject(fileURLToPath(new URL('../assets/examples/gentle-fern.json', import.meta.url)));
  const source = animationSource(project.data ?? project, {});
  const frames = exportFrameTimes(source).map(({index, durationMs}) => ({...animationCells(index, source), durationMs}));
  const encoded = encode(source.W, source.H, frames);
  assertPlaysExactly(encoded, source.W, source.H, frames);
  assert.ok(encoded.bytes < 80000, String(encoded.bytes));
});
