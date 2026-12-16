// REU export (C64): multi-file D64, raw-picture encoding, and the REU player under py65.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createD64Disk, createD64Files} from '../c64-export.js';
import {
  LAYOUT_CYCLES, REU_LOAD_ERROR_TEXT, REU_MISSING_TEXT, applyLayoutChanges, createC64ReuDisk, createC64ReuProgram, decodeLayouts,
  encodeLayoutChanges, encodeLayouts, encodeReuPictures, layoutCycleBudget, layoutFrameCycles, reuSizeFor,
} from '../c64-reu-export.js';

function frames(W, H, count, {durationMs = 100, glyph = (i, f) => (i + f) % 128} = {}) {
  return Array.from({length: count}, (_, f) => ({
    cells: Array.from({length: W * H}, (_, i) => ((i + f) % 17 === 0 ? '' : glyph(i, f))),
    inks: Array.from({length: W * H}, (_, i) => (i * 3 + f) % 16),
    durationMs,
  }));
}

function emulate(program, options) {
  const files = Object.fromEntries(program.files.slice(1).map((file) => [file.name, [...file.bytes]]));
  const run = spawnSync('python3', ['tests/c64-emulate.py'], {
    input: JSON.stringify({prg: [...program.bytes], files, ...options}),
    encoding: 'utf8',
    maxBuffer: 1e8,
  });
  assert.equal(run.status, 0, run.stderr);
  return JSON.parse(run.stdout);
}

function expectPicture(snapshot, frame, W, H, label) {
  const offset = Math.floor((25 - H) / 2) * 40 + Math.floor((40 - W) / 2);
  for (let i = 0; i < W * H; i++) {
    const at = offset + Math.floor(i / W) * 40 + (i % W);
    const glyph = frame.cells[i];
    assert.equal(snapshot.screen[at], glyph === '' ? 32 : glyph & 255, `${label} screen ${i}`);
    assert.equal(snapshot.colors[at], frame.inks[i], `${label} color ${i}`);
  }
}

// Independent D64 reader: directory entries and file chains.
function readD64(disk) {
  const offsets = [0];
  let offset = 0;
  for (let t = 1; t <= 35; t++) {
    offsets[t] = offset;
    offset += (t <= 17 ? 21 : t <= 24 ? 19 : t <= 30 ? 18 : 17) * 256;
  }
  const sector = (t, s) => disk.subarray(offsets[t] + s * 256, offsets[t] + s * 256 + 256);
  const dir = sector(18, 1);
  const files = [];
  for (let e = 0; e < 8; e++) {
    const entry = dir.subarray(e * 32 + 2, e * 32 + 32);
    if (entry[0] !== 0x82) continue;
    const name = String.fromCharCode(...entry.subarray(3, 19)).replace(/\xa0+$/, '');
    const bytes = [];
    let [t, s] = [entry[1], entry[2]];
    let blocks = 0;
    while (t) {
      const data = sector(t, s);
      blocks++;
      if (data[0]) bytes.push(...data.subarray(2, 256));
      else bytes.push(...data.subarray(2, data[1] + 1));
      [t, s] = [data[0], data[1]];
    }
    files.push({name, bytes: new Uint8Array(bytes), blocks, size: entry[28] + entry[29] * 256});
  }
  const bam = sector(18, 0);
  let free = 0;
  for (let t = 1; t <= 35; t++) if (t !== 18) free += bam[t * 4];
  return {files, free};
}

test('a one-file disk is unchanged, and several files extract byte for byte', () => {
  const prg = new Uint8Array(3000).map((_, i) => (i * 7 + 3) & 255);
  assert.deepEqual(createD64Files([{name: 'ANIMATION', bytes: prg}]), createD64Disk(prg, 'ANIMATION'));
  const files = [
    {name: 'ANIMATION', bytes: prg},
    {name: 'F00', bytes: new Uint8Array(37634).map((_, i) => (i * 13) & 255)},
    {name: 'F01', bytes: new Uint8Array(254).fill(9)},
    {name: 'F02', bytes: new Uint8Array(255).fill(4)},
  ];
  const read = readD64(createD64Files(files));
  assert.deepEqual(read.files.map((f) => f.name), files.map((f) => f.name));
  read.files.forEach((file, i) => {
    assert.deepEqual(file.bytes, files[i].bytes, file.name);
    assert.equal(file.size, Math.ceil(files[i].bytes.length / 254));
    assert.equal(file.blocks, file.size);
  });
  assert.equal(read.free, 664 - read.files.reduce((sum, f) => sum + f.blocks, 0));
  assert.throws(() => createD64Files([{name: 'A', bytes: prg}, {name: 'A', bytes: prg}]), /Duplicate/);
  assert.throws(() => createD64Files(Array.from({length: 9}, (_, i) => ({name: 'F' + i, bytes: prg}))), /1 to 8/);
  assert.throws(() => createD64Files([{name: 'BIG', bytes: new Uint8Array(254 * 600)}, {name: 'MORE', bytes: new Uint8Array(254 * 65)}]), /capacity/);
});

test('pictures are screen codes then color nibbles, stored once each', () => {
  const W = 3;
  const H = 2;
  const one = {cells: [1, '', 3, 4, 5, 6], inks: [1, 2, 3, 4, 5, 17], durationMs: 100};
  const two = {cells: [7, 7, 7, 7, 7, 7], inks: [0, 0, 0, 0, 0, 0], durationMs: 100};
  const encoded = encodeReuPictures({columns: W, rows: H, frames: [one, two, one, one]});
  assert.equal(encoded.pictureBytes, 12);
  assert.deepEqual(encoded.frameSlots, [0, 1, 0, 0]);
  assert.deepEqual([...encoded.pictures[0]], [1, 32, 3, 4, 5, 6, 1, 2, 3, 4, 5, 1]);
  assert.equal(encoded.charset, 0);
  const lower = encodeReuPictures({columns: 1, rows: 1, frames: [{cells: [257], inks: [1]}]});
  assert.equal(lower.charset, 1);
  assert.deepEqual([...lower.pictures[0]], [1, 1]);
  assert.throws(() => encodeReuPictures({columns: 2, rows: 1, frames: [{cells: [1, 257], inks: [1, 1]}]}), /character sets/);
  assert.throws(() => encodeReuPictures({columns: 41, rows: 1, frames: [{cells: [], inks: []}]}), /40 columns/);
});

test('REU size labels and disk diagnostics', () => {
  assert.equal(reuSizeFor(80000), 131072);
  assert.equal(reuSizeFor(131073), 262144);
  assert.equal(reuSizeFor(2 ** 25), null);
  const program = createC64ReuProgram({columns: 40, rows: 25, background: 0, frames: frames(40, 25, 40), layouts: false});
  const d = program.diagnostics;
  assert.equal(d.renderer, 'reu');
  assert.equal(d.reuBytes, 80000);
  assert.equal(d.reuSize, 131072);
  assert.equal(d.pictures, 40);
  assert.equal(d.chunks, program.files.length - 1);
  assert.ok(d.programBytes < 2000, `${d.programBytes}`);
  assert.equal(d.bufferStart % 256, 0);
  assert.ok(d.bufferStart >= 0x0801 + d.programBytes);
  assert.equal(program.files.slice(1).reduce((sum, f) => sum + f.bytes.length - 2, 0), 80000);
  const disk = createC64ReuDisk({columns: 40, rows: 25, background: 0, frames: frames(40, 25, 40), layouts: false});
  assert.deepEqual(readD64(disk.disk).files.map((f) => f.name), ['ANIMATION', 'F00', 'F01', 'F02']);
  assert.throws(() => createC64ReuProgram({columns: 40, rows: 25, background: 0, frames: frames(40, 25, 90), layouts: false}), /D64/);
});

test('the player loads every file, then plays each frame on time and loops', () => {
  const W = 12;
  const H = 6;
  const planned = frames(W, H, 6);
  const program = createC64ReuProgram({columns: W, rows: H, background: 6, frames: planned, layouts: false});
  const out = emulate(program, {reu: 131072, stopAfterTicks: 75});
  assert.deepEqual(out.loads.map((l) => [l.name, l.address]), [['F00', program.diagnostics.bufferStart]]);
  assert.ok(out.snapshots.length >= 12);
  out.snapshots.slice(0, 12).forEach((snapshot, k) => expectPicture(snapshot, planned[k % 6], W, H, `snapshot ${k}`));
  const gaps = out.snapshots.slice(1, 12).map((s, k) => s.tick - out.snapshots[k].tick);
  assert.deepEqual(gaps, Array(11).fill(6));
  assert.equal(out.printed, '');
});

test('a full 40 × 25 animation spans several data files', () => {
  const planned = frames(40, 25, 40, {durationMs: 50});
  const program = createC64ReuProgram({columns: 40, rows: 25, background: 0, frames: planned, layouts: false});
  const out = emulate(program, {reu: 131072, stopAfterTicks: 130, maxSteps: 20000000});
  assert.deepEqual(out.loads.map((l) => l.name), ['F00', 'F01', 'F02']);
  assert.ok(out.snapshots.length >= 40);
  out.snapshots.slice(0, 40).forEach((snapshot, k) => expectPicture(snapshot, planned[k], 40, 25, `frame ${k}`));
});

test('finite repetitions hold the last frame until RUN/STOP', () => {
  const W = 4;
  const H = 3;
  const planned = frames(W, H, 3);
  const program = createC64ReuProgram({columns: W, rows: H, background: 0, frames: planned, repetitions: 2, layouts: false});
  const out = emulate(program, {reu: 131072, stopAfterTicks: 120});
  assert.equal(out.snapshots.length, 6);
  out.snapshots.forEach((snapshot, k) => expectPicture(snapshot, planned[k % 3], W, H, `snapshot ${k}`));
  assert.ok(out.exitTick >= 120);
});

test('without an REU, or with a missing data file, the player says so and returns', () => {
  const program = createC64ReuProgram({columns: 4, rows: 3, background: 0, frames: frames(4, 3, 2), layouts: false});
  const none = emulate(program, {expectClears: 0});
  assert.equal(none.printed, REU_MISSING_TEXT + '\r');
  assert.equal(none.snapshots.length, 0);
  const missing = emulate({...program, files: [program.files[0]]}, {reu: 131072, expectClears: 0});
  assert.equal(missing.printed, REU_LOAD_ERROR_TEXT + '\r');
  assert.equal(missing.snapshots.length, 0);
});

// ---- Smaller frames: whole layouts and change records (docs/expanded-memory.md, phase 6).
function expectLayouts(decoded, source, label) {
  assert.equal(decoded.length, source.length, label + ' frame count');
  source.forEach((frame, index) => {
    assert.deepEqual([...decoded[index].glyphs], frame.cells.map((glyph) => (glyph === '' ? 32 : glyph & 255)), `${label} frame ${index} glyphs`);
    assert.deepEqual([...decoded[index].colors], frame.inks.map((ink) => ink & 15), `${label} frame ${index} colors`);
  });
}
const unlimited = () => Infinity;
/** A still picture with one cell changing per frame. */
function sparseFrames(W, H, count) {
  return Array.from({length: count}, (_, f) => ({
    cells: Array.from({length: W * H}, (_, i) => (i === f ? 81 : 160)),
    inks: Array.from({length: W * H}, (_, i) => (i === f ? 1 : 14)),
    durationMs: 100,
  }));
}

test('layout change records rebuild the next layout, for every kind of difference', () => {
  const before = Uint8Array.from({length: 1000}, (_, i) => i % 7);
  const cases = {
    'nothing changed': before.slice(),
    'first and last cell': before.map((value, i) => (i === 0 || i === 999 ? 99 : value)),
    'everything changed': before.map((value) => value + 100),
    'changes more than 255 cells apart': before.map((value, i) => (i === 3 || i === 700 ? 99 : value)),
    'a changed run longer than 255': before.map((value, i) => (i >= 100 && i < 500 ? value + 100 : value)),
    'changes separated by short gaps': before.map((value, i) => (i % 3 === 0 ? value + 100 : value)),
  };
  for (const [label, now] of Object.entries(cases)) {
    const record = encodeLayoutChanges(now, before);
    assert.deepEqual(applyLayoutChanges(before.slice(), record), now, label);
  }
  assert.equal(encodeLayoutChanges(before, before).length, 0, 'no bytes when nothing changed');
  assert.equal(encodeLayoutChanges(cases['first and last cell'], before).length > 0, true);
});

test('a malformed change record is rejected, not applied past the layout', () => {
  assert.throws(() => applyLayoutChanges(new Uint8Array(4), Uint8Array.from([3, 2, 1, 1])), /Invalid layout change record/);
  assert.throws(() => applyLayoutChanges(new Uint8Array(4), Uint8Array.from([0, 3, 1])), /Invalid layout change record/);
});

test('encoded layouts decode to every frame, for odd and even canvases', () => {
  for (const [W, H] of [[40, 25], [7, 3], [1, 1]]) {
    const source = frames(W, H, 9);
    expectLayouts(decodeLayouts(encodeLayouts({columns: W, rows: H, frames: source})), source, `${W}x${H}`);
    expectLayouts(decodeLayouts(encodeLayouts({columns: W, rows: H, frames: source, cycleBudget: unlimited})), source, `${W}x${H} unlimited`);
  }
});

test('small changes are stored as changes; the first frame is always whole', () => {
  const source = sparseFrames(40, 25, 6);
  const encoded = encodeLayouts({columns: 40, rows: 25, frames: source});
  assert.deepEqual(Object.keys(encoded.frames[0].glyphs), ['whole']);
  assert.deepEqual(Object.keys(encoded.frames[0].colors), ['whole']);
  for (const frame of encoded.frames.slice(1)) {
    assert.ok(frame.glyphs.changes && frame.colors.changes, 'later frames store changes');
  }
  assert.equal(encoded.wholeBytes, 2000, 'one whole glyph layout and one whole color layout');
  assert.ok(encoded.changeBytes < 100, `five small change records, got ${encoded.changeBytes} bytes`);
  expectLayouts(decodeLayouts(encoded), source, 'sparse');
});

test('a frame that cannot be prepared in time is stored whole, costliest layout first', () => {
  const source = sparseFrames(40, 25, 4);
  const none = encodeLayouts({columns: 40, rows: 25, frames: source, cycleBudget: () => 0});
  for (const frame of none.frames) assert.ok('whole' in frame.glyphs && 'whole' in frame.colors, 'no budget: every layout whole');
  expectLayouts(decodeLayouts(none), source, 'no budget');

  // Glyphs change everywhere (costly); colors change in one cell (cheap).
  const mixed = Array.from({length: 3}, (_, f) => ({
    cells: Array.from({length: 1000}, (_, i) => (i + f) % 100),
    inks: Array.from({length: 1000}, (_, i) => (i === f ? 1 : 14)),
    durationMs: 100,
  }));
  const {wholeLayout} = layoutFrameCycles(40, 25);
  const tight = encodeLayouts({columns: 40, rows: 25, frames: mixed, cycleBudget: () => wholeLayout + 500});
  assert.ok('whole' in tight.frames[1].glyphs, 'the costly layout falls back to whole');
  assert.ok('changes' in tight.frames[1].colors, 'the cheap layout keeps its changes');
  assert.ok(tight.frames[1].cycles <= wholeLayout + 500);
  expectLayouts(decodeLayouts(tight), mixed, 'tight budget');
});

test('identical whole layouts are stored once', () => {
  const source = frames(8, 4, 2);
  const repeated = [source[0], source[1], source[0], source[1]];
  const encoded = encodeLayouts({columns: 8, rows: 4, frames: repeated, cycleBudget: () => 0});
  assert.equal(encoded.glyphLayouts.length, 2);
  assert.equal(encoded.colorLayouts.length, 2);
  assert.equal(encoded.wholeBytes, 4 * 32);
});

test('the default budget is the time the frame before is on screen, less the fixed costs', () => {
  const cyclesPerTick = 16000;
  const size = {columns: 40, rows: 25};
  const fixed = LAYOUT_CYCLES.loopMargin + layoutFrameCycles(40, 25).stashAndShow;
  const usable = cyclesPerTick - LAYOUT_CYCLES.irqPerTick;
  const budget = layoutCycleBudget([1, 3, 2], size, cyclesPerTick);
  assert.equal(budget(1), usable - fixed, 'after a one-jiffy frame');
  assert.equal(budget(2), 3 * usable - fixed);
  assert.equal(budget(0), 2 * usable - fixed, 'frame 0 follows the last frame');
  assert.ok(budget(1) >= 2 * layoutFrameCycles(40, 25).wholeLayout, 'two whole layouts always fit, even at one jiffy a frame');
});

test('layout encoding rejects mixed character sets, wrong sizes and empty input', () => {
  const source = frames(4, 2, 2);
  assert.throws(() => encodeLayouts({columns: 4, rows: 2, frames: [{...source[0], cells: [1, 300, 1, 1, 1, 1, 1, 1]}]}), /mixing the two character sets/);
  assert.throws(() => encodeLayouts({columns: 4, rows: 3, frames: source}), /does not match the canvas/);
  assert.throws(() => encodeLayouts({columns: 4, rows: 2, frames: []}), /No REU frames/);
  assert.throws(() => encodeLayouts({columns: 41, rows: 2, frames: source}), /up to 40 columns/);
});

// ---- Smaller-frames REU player (`layouts: true`): prepared one frame ahead, shown on time.
test('the smaller-frames player shows every frame on time and loops', () => {
  const W = 7;
  const H = 6;
  const planned = frames(W, H, 6);
  const program = createC64ReuProgram({columns: W, rows: H, background: 6, frames: planned, layouts: true});
  assert.equal(program.diagnostics.renderer, 'reu-layouts');
  const out = emulate(program, {reu: 131072, stopAfterTicks: 75});
  assert.ok(out.snapshots.length >= 12);
  out.snapshots.slice(0, 12).forEach((snapshot, k) => expectPicture(snapshot, planned[k % 6], W, H, `snapshot ${k}`));
  const gaps = out.snapshots.slice(1, 12).map((s, k) => s.tick - out.snapshots[k].tick);
  assert.deepEqual(gaps, Array(11).fill(6));
  assert.equal(out.printed, '');
});

test('the smaller-frames player applies change records: one cell moves across a still picture', () => {
  const W = 40;
  const H = 25;
  const planned = sparseFrames(W, H, 8);
  const program = createC64ReuProgram({columns: W, rows: H, background: 0, frames: planned, layouts: true});
  assert.equal(program.diagnostics.glyphLayouts, 1);
  assert.equal(program.diagnostics.colorLayouts, 1);
  assert.ok(program.diagnostics.reuBytes < 2 * 2000 + 200, 'one whole picture, small changes and the scratch picture');
  const out = emulate(program, {reu: 131072, stopAfterTicks: 100, maxSteps: 20000000});
  assert.ok(out.snapshots.length >= 16);
  out.snapshots.slice(0, 16).forEach((snapshot, k) => expectPicture(snapshot, planned[k % 8], W, H, `snapshot ${k}`));
  const gaps = out.snapshots.slice(1, 16).map((s, k) => s.tick - out.snapshots[k].tick);
  assert.deepEqual(gaps, Array(15).fill(6));
});

test('the smaller-frames player handles dense changes, long runs and one-jiffy frames', () => {
  const W = 40;
  const H = 25;
  // Every cell changes every frame, 300-cell blocks change on alternate frames, and frames last one jiffy.
  const planned = Array.from({length: 10}, (_, f) => ({
    cells: Array.from({length: W * H}, (_, i) => (f % 2 ? (i + f) % 128 : (i < 300 ? f : 160))),
    inks: Array.from({length: W * H}, (_, i) => (i >= 500 && i < 800 ? f % 16 : 3)),
    durationMs: 1000 / 60,
  }));
  const program = createC64ReuProgram({columns: W, rows: H, background: 0, frames: planned, layouts: true});
  const out = emulate(program, {reu: 131072, stopAfterTicks: 40, maxSteps: 30000000,
    observe: {prepare: program.debugSymbols.prepare, prepared: program.debugSymbols.prepared, copy: program.debugSymbols.copy, drawn: program.debugSymbols.drawn}});
  assert.ok(out.snapshots.length >= 20);
  out.snapshots.slice(0, 20).forEach((snapshot, k) => expectPicture(snapshot, planned[k % 10], W, H, `snapshot ${k}`));
  // Frame k is due k jiffies after the clock starts, just before the first copy. It must be complete within the
  // time one copy takes after that. (Snapshots are taken at RUN/STOP polls, so they cannot time the first frames.)
  const cyclesPerTick = 985248 / 60;
  const copyCycles = out.observations.drawn[0].cycles - out.observations.copy[0].cycles;
  const clockStart = out.observations.copy[0].cycles;
  out.observations.drawn.slice(0, 20).forEach((drawn, k) => {
    const late = drawn.cycles - clockStart - k * cyclesPerTick - copyCycles;
    assert.ok(late <= 500, `frame ${k} complete ${Math.round(late)} cycles after it was due`);
  });
});

test('the smaller-frames player holds the last frame after finite repetitions', () => {
  const W = 4;
  const H = 3;
  const planned = frames(W, H, 3);
  const program = createC64ReuProgram({columns: W, rows: H, background: 0, frames: planned, repetitions: 2, layouts: true});
  const out = emulate(program, {reu: 131072, stopAfterTicks: 120});
  assert.equal(out.snapshots.length, 6);
  out.snapshots.forEach((snapshot, k) => expectPicture(snapshot, planned[k % 3], W, H, `snapshot ${k}`));
  assert.ok(out.exitTick >= 120);
});

test('the exporter picks whichever player needs fewer disk blocks', () => {
  // One cell moves across a still picture: changes are tiny, whole pictures are not.
  const sparse = createC64ReuProgram({columns: 40, rows: 25, background: 0, frames: sparseFrames(40, 25, 8)});
  assert.equal(sparse.diagnostics.renderer, 'reu-layouts');
  const asPictures = createC64ReuProgram({columns: 40, rows: 25, background: 0, frames: sparseFrames(40, 25, 8), layouts: false});
  assert.ok(sparse.diagnostics.diskBlocks < asPictures.diagnostics.diskBlocks);

  // A single frame: whole pictures need no working copy or extra player code, so they are no larger.
  const still = createC64ReuProgram({columns: 40, rows: 25, background: 0, frames: frames(40, 25, 1)});
  assert.equal(still.diagnostics.renderer, 'reu');
});

test('an animation too big for one disk is refused, whichever player was picked', () => {
  const huge = {columns: 40, rows: 25, background: 0, frames: frames(40, 25, 200)};
  assert.throws(() => createC64ReuProgram(huge), /does not fit on one D64 disk|more data files/);
  assert.throws(() => createC64ReuProgram({...huge, layouts: true}), /does not fit on one D64 disk|more data files/);
});
