// C128 80-column shared-record player: the records in banks 1 and 0, and the assembled program played in
// py65 (tests/c128-emulate.py, display 'vdc'). Pictures are compared by character shape and ink.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {encodeVdcShared} from '../c128-vdc-shared.js';
import {animationCells} from '../animation-frames.js';
import {animationSource, exportFrameTimes, glyphBits as readGlyphBits, loadProject} from '../agents/petscii-preview/pgl-shared.mjs';
import {BANK1_START, BANK1_END, createC128VdcSharedDisk, createC128VdcSharedProgram, layoutVdcShared} from '../c64-reu-export.js';
import {vdcHardwareInk} from '../vdc-colors.js';

const glyphBits = readGlyphBits('c64');
const INK = 14;
const SCREEN_CELLS = 2000;
const BOTH_SETS = [1, 2, 65, 160, 193, 256 + 1, 256 + 65, 256 + 193];

const shapeOf = (glyph) => (glyph === '' ? Array(8).fill(0) : [...glyphBits.subarray(glyph * 8, glyph * 8 + 8)]).join(',');
const frame = (cells, ink, durationMs = 100) => ({cells, inks: Array.isArray(ink) ? ink : Array(cells.length).fill(ink), durationMs});

/** Pseudo-random pictures, the same on every run. */
function variedFrames(columns, rows, count, {durationMs = 100, glyphs = BOTH_SETS, inks = [0, 5, 10, 15]} = {}) {
  let seed = 11;
  const next = (limit) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return Math.floor(seed / 65536) % limit;
  };
  return Array.from({length: count}, () => frame(
    Array.from({length: columns * rows}, () => (next(4) ? glyphs[next(glyphs.length)] : '')),
    Array.from({length: columns * rows}, () => inks[next(inks.length)]), durationMs));
}

const program = (columns, rows, frames, options = {}) => createC128VdcSharedProgram({columns, rows, background: 6, ink: INK, glyphBits, frames, repetitions: 0, ...options});

function emulate(built, options = {}, files = built.files.slice(1)) {
  const run = spawnSync('python3', ['tests/c128-emulate.py'], {
    input: JSON.stringify({
      prg: [...built.bytes], files: Object.fromEntries(files.map((f) => [f.name, [...f.bytes]])),
      display: 'vdc', expectClears: 2, customCharacters: true, mode80: true, maxSteps: 60000000, ...options,
    }),
    encoding: 'utf8',
    maxBuffer: 1e9,
  });
  assert.equal(run.status, 0, run.stderr);
  return JSON.parse(run.stdout);
}

/** The whole 80 × 25 screen: the canvas as asked for, and blank cells around it. */
function expectPicture(shot, {cells, inks}, columns, rows, label) {
  assert.equal(shot.characterPointer >> 5, 1, `${label}: characters are read from $2000`);
  const left = Math.floor((80 - columns) / 2);
  const top = Math.floor((25 - rows) / 2);
  for (let at = 0; at < SCREEN_CELLS; at++) {
    const x = at % 80 - left;
    const y = Math.floor(at / 80) - top;
    const inside = x >= 0 && x < columns && y >= 0 && y < rows;
    const glyph = inside ? cells[y * columns + x] : '';
    const slot = shot.screen[at];
    assert.equal(shot.characters.slice(slot * 16, slot * 16 + 8).join(','), shapeOf(glyph), `${label}: shape at cell ${at}`);
    if (shapeOf(glyph) !== shapeOf('')) assert.equal(shot.colors[at], vdcHardwareInk(inks[y * columns + x]), `${label}: ink at cell ${at}`);
  }
}

function expectLoops(out, frames, columns, rows) {
  assert.ok(out.snapshots.length >= frames.length * 2, `two loops: ${out.snapshots.length} pictures`);
  out.snapshots.forEach((shot, k) => expectPicture(shot, frames[k % frames.length], columns, rows, `picture ${k}`));
}

/** Reads extra RAM the way the player does: an address and the bank its mask bit names. */
function extraRam(chunks) {
  const banks = {0: new Map(), 1: new Map()};
  for (const {bank, address, bytes} of chunks) bytes.forEach((byte, i) => banks[bank].set(address + i, byte));
  return (bank, address, length) => Array.from({length}, (_, i) => {
    assert.ok(banks[bank].has(address + i), `bank ${bank} has a byte at ${address + i}`);
    return banks[bank].get(address + i);
  });
}

test('every record reads back from the chunks through its address and bank bit', () => {
  const frames = variedFrames(80, 25, 34);
  const encoded = encodeVdcShared({columns: 80, rows: 25, frames, glyphBits, ink: INK});
  const layout = layoutVdcShared(encoded);
  assert.equal(layout.fits, true);
  assert.deepEqual(layout.banksUsed, [1, 0]);
  const read = extraRam(layout.chunks);
  const {frameTable, start, records} = encoded;
  let at = layout.startAddress;
  assert.equal(at, BANK1_START);
  [{...start, ticks: frameTable[0].ticks}, ...frameTable.slice(1), frameTable[0]].forEach((drawing, position) => {
    if (position === 1) assert.equal(at, layout.loopAddress, 'the loop goes back to frame 1');
    const head = read(1, at, 10);
    assert.equal(head[0] + head[1] * 256, drawing.ticks);
    assert.deepEqual(head.slice(2, 6), [...drawing.rowMask]);
    const changed = Array.from({length: 25}, (_, row) => row).filter((row) => head[2 + (row >> 3)] & (0x80 >> (row & 7)));
    changed.forEach((row, k) => {
      const [low, high] = read(1, at + 10 + k * 2, 2);
      const address = low + high * 256;
      const record = records[drawing.recordIndexes[k]];
      const bank = head[6 + (row >> 3)] & (0x80 >> (row & 7)) ? 0 : 1;
      // The first byte is the record's length; the rest is the encoder's.
      assert.deepEqual(read(bank, address, record.length), [record.length, ...record.subarray(1)]);
    });
    at += 10 + changed.length * 2;
  });
  assert.equal(at, layout.endAddress);
  assert.equal(layout.usedBytes, layout.chunks.reduce((sum, {bytes}) => sum + bytes.length, 0));
});

test('a full bank stops one byte short of $FF00, where the KERNAL would refuse the file', () => {
  const changes = (recordIndexes) => ({rowMask: Uint8Array.of(recordIndexes.length ? 0x80 : 0, 0, 0, 0), recordIndexes});
  // 22 bytes of frame records and 3,491 row records of 14 would fill bank 1 to its last byte.
  const records = Array.from({length: 3600}, () => new Uint8Array(14));
  const layout = layoutVdcShared({records, start: changes([0]), frameTable: [{ticks: 1, ...changes([])}]});
  assert.equal(BANK1_END - BANK1_START, 22 + 3491 * 14);
  assert.deepEqual(layout.banksUsed, [1, 0]);
  for (const {address, bytes} of layout.chunks) assert.ok(address + bytes.length < BANK1_END, `ends at ${address + bytes.length}`);
});

test('records in both banks play every frame of two loops on time at 2 MHz', () => {
  const frames = variedFrames(80, 25, 34, {durationMs: 200});
  const built = program(80, 25, frames);
  const {diagnostics} = built;
  assert.equal(diagnostics.renderer, 'c128-vdc-shared');
  assert.deepEqual(diagnostics.banksUsed, [1, 0]);
  assert.ok(diagnostics.programEnd <= BANK1_START);
  const out = emulate(built, {stopAfterTicks: 69 * 12});
  expectLoops(out, frames, 80, 25);
  const late = out.snapshots.map(({tick}, k) => tick - k * 12);
  assert.ok(Math.max(...late) - Math.min(...late) <= 1, late.join(','));
  assert.ok(out.fastCycles > 0, 'playback runs at 2 MHz');
  assert.ok(out.maxIrqMaskCycles < 8000, String(out.maxIrqMaskCycles));
  assert.equal(out.finalMode80, true);
  assert.equal(out.finalD030 & 1, 0, 'FAST is turned off at exit');
  assert.equal(out.finalD506, 0x04);
});

test('one frame stays on screen', () => {
  const frames = variedFrames(80, 25, 1);
  const out = emulate(program(80, 25, frames), {stopAfterTicks: 60});
  assert.equal(out.snapshots.length, 1);
  expectPicture(out.snapshots[0], frames[0], 80, 25, 'only frame');
});

test('an animation with nothing drawn shows a blank screen', () => {
  const blank = frame(Array(80 * 25).fill(''), 3);
  const out = emulate(program(80, 25, [blank]), {stopAfterTicks: 30});
  assert.equal(out.snapshots.length, 1);
  expectPicture(out.snapshots[0], blank, 80, 25, 'blank');
});

test('a loop with a blank first frame brings its colors back', () => {
  const frames = [frame(Array(40).fill(''), 9), frame(Array(40).fill(65), 4), frame(Array(40).fill(2), 7)];
  expectLoops(emulate(program(40, 1, frames), {stopAfterTicks: 60}), frames, 40, 1);
});

test('a narrow canvas is centered, and a 40-column start is put back at exit', () => {
  const frames = variedFrames(7, 5, 5);
  const out = emulate(program(7, 5, frames), {stopAfterTicks: 90, mode80: false});
  expectLoops(out, frames, 7, 5);
  assert.equal(out.finalMode80, false);
});

test('a limited number of repetitions ends on the last frame', () => {
  const frames = variedFrames(20, 10, 4, {durationMs: 50});
  const out = emulate(program(20, 10, frames, {repetitions: 2}), {stopAfterTicks: 90});
  assert.equal(out.snapshots.length, 8);
  expectLoops(out, frames, 20, 10);
});

test('RUN/STOP leaves in the middle of a loop', () => {
  const frames = variedFrames(20, 10, 9);
  const out = emulate(program(20, 10, frames), {stopAfterTicks: 20});
  assert.ok(out.snapshots.length < frames.length, String(out.snapshots.length));
  out.snapshots.forEach((shot, k) => expectPicture(shot, frames[k], 20, 10, `picture ${k}`));
  // Leaving blanks the picture first, which takes a jiffy or two.
  assert.ok(out.exitTick >= 20 && out.exitTick <= 23, String(out.exitTick));
});

test('a missing data file prints LOAD ERROR and changes nothing', () => {
  const out = emulate(program(8, 2, variedFrames(8, 2, 2)), {expectClears: 0}, []);
  assert.match(out.printed, /^LOAD ERROR/);
  assert.equal(out.snapshots.length, 0);
});

test('256 character shapes fit the player', () => {
  const shapes = new Map(Array.from({length: 512}, (_, glyph) => [shapeOf(glyph), glyph]));
  shapes.delete(shapeOf(''));
  const glyphs = [...shapes.values()].slice(0, 255);
  const frames = [frame(['', ...glyphs], 1), frame([...glyphs, ''], 1)];
  expectLoops(emulate(program(64, 4, frames), {stopAfterTicks: 40}), frames, 64, 4);
});

test('too much data and too many frames are reported before download', () => {
  const big = {columns: 80, rows: 25, background: 0, glyphBits, frames: variedFrames(80, 25, 70)};
  assert.throws(() => createC128VdcSharedProgram(big), /C128 extra RAM holds 97,790/);
  const {diagnostics} = createC128VdcSharedProgram({...big, analyze: true});
  assert.ok(diagnostics.bank1Bytes > diagnostics.bank1Limit);
  assert.ok(diagnostics.problem);
  // Frame records alone fill bank 1: 5,000 frames of 10 bytes or more.
  const still = frame([1], 1, 50);
  assert.throws(() => createC128VdcSharedProgram({...big, columns: 1, rows: 1, frames: Array(5000).fill(still)}), /too many frames/);
  assert.throws(() => createC128VdcSharedProgram({...big, columns: 81, frames: []}), /80/);
});

test('the estimated draw time follows what changes', () => {
  // One full-screen picture in two colors, then a single changed cell and back.
  const still = frame(Array(2000).fill(1), 3);
  const dot = {...still, cells: still.cells.map((glyph, i) => (i === 1000 ? 2 : glyph))};
  const {diagnostics} = program(80, 25, [still, dot]);
  // VICE NTSC: 125 ms and 135 ms for flat full screens, cells and colors.
  assert.ok(diagnostics.copyMs >= 120 && diagnostics.copyMs <= 160, String(diagnostics.copyMs));
  assert.ok(diagnostics.averageCopyMs <= 1, String(diagnostics.averageCopyMs));
});

test('the 80-column fern is on one disk and plays every frame at 15 a second', () => {
  const fern = loadProject(fileURLToPath(new URL('../assets/examples/gentle-fern.json', import.meta.url)));
  const source = {...animationSource(fern, {}), minFrameMs: 1000 / 15};
  const times = exportFrameTimes(source);
  const frames = times.map(({index, durationMs}) => ({...animationCells(index, source), durationMs}));
  const built = createC128VdcSharedDisk({columns: source.W, rows: source.H, background: 0, ink: INK, glyphBits, frames});
  assert.equal(built.disk.length, 174848);
  assert.ok(built.diagnostics.diskBlocks <= built.diagnostics.diskLimit);
  const ticks = Math.round(times.reduce((sum, {durationMs}) => sum + durationMs, 0) * 60 / 1000);
  const out = emulate(built, {stopAfterTicks: ticks * 2 + 30});
  expectLoops(out, frames, source.W, source.H);
});
