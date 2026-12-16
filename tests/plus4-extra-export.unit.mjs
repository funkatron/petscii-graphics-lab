// Plus/4 extra-memory player (Hannes 256 KB expansion): layout, limits, and playback in py65
// with the banked memory model (tests/plus4-emulate.py).
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import test from 'node:test';
import {tedIndex, tedToAttr} from '../plus4-colors.js';
import {
  PLUS4_BANK_CYCLES, PLUS4_BANK_START, PLUS4_EXPANSION_MISSING_TEXT, PLUS4_EXTRA_BYTES, PLUS4_LOAD_ERROR_TEXT,
  createPlus4ExtraDisk, createPlus4ExtraProgram,
} from '../plus4-extra-export.js';

const BACKGROUND = tedIndex(1, 5);
const INK = 0;

// Deterministic frames: `changes` cells differ from one frame to the next (all of them when omitted).
function frames(columns, rows, count, {durationMs = 100, changes = columns * rows, glyphs = 200} = {}) {
  let seed = 11;
  const random = (limit) => {
    seed = (seed * 1103515245 + 12345) >>> 0;
    return (seed >>> 8) % limit;
  };
  const cells = Array.from({length: columns * rows}, () => random(glyphs));
  const inks = Array.from({length: columns * rows}, () => random(121));
  return Array.from({length: count}, () => {
    for (let n = 0; n < changes; n++) {
      const at = changes === columns * rows ? n : random(columns * rows);
      cells[at] = (cells[at] + 1 + random(glyphs - 1)) % glyphs;
      inks[at] = (inks[at] + 1 + random(120)) % 121;
    }
    return {cells: [...cells], inks: [...inks], durationMs};
  });
}

function emulate(program, options = {}, files = program.files.slice(1)) {
  const {frameStart: draw, frameReady: drawn} = program.debugSymbols;
  const run = spawnSync('python3', ['tests/plus4-emulate.py'], {
    input: JSON.stringify({prg: [...program.bytes], files: Object.fromEntries(files.map((f) => [f.name, [...f.bytes]])), marks: {draw, drawn}, ...options}),
    encoding: 'utf8',
    maxBuffer: 1e9,
  });
  assert.equal(run.status, 0, run.stderr);
  return JSON.parse(run.stdout);
}

function expectPicture(snapshot, frame, columns, rows, label, glyphOf = (glyph) => glyph) {
  const offset = Math.floor((25 - rows) / 2) * 40 + Math.floor((40 - columns) / 2);
  for (let i = 0; i < columns * rows; i++) {
    const at = offset + Math.floor(i / columns) * 40 + (i % columns);
    assert.equal(snapshot.screen[at], glyphOf(frame.cells[i]), `${label} screen ${i}`);
    assert.equal(snapshot.colors[at], tedToAttr(frame.inks[i]), `${label} color ${i}`);
  }
}

test('frames load into the expansion banks, one file per bank, and every frame plays on time', () => {
  // 60 whole-screen frames: more than the standard Plus/4 player's 60,671 bytes can hold.
  const planned = frames(40, 25, 60, {durationMs: 200});
  const program = createPlus4ExtraProgram({columns: 40, rows: 25, background: BACKGROUND, ink: INK, frames: planned});
  const d = program.diagnostics;
  assert.equal(program.problem, null);
  assert.equal(d.renderer, 'plus4-hannes');
  assert.ok(d.frameBytes > 60671, `${d.frameBytes} bytes of frames`);
  assert.deepEqual(d.banksUsed, [0, 1, 2]);
  assert.deepEqual(program.files.map((file) => file.name), ['ANIMATION', 'F00', 'F01', 'F02']);
  assert.ok(d.programEnd <= PLUS4_BANK_START, 'the player stays below the switched memory');

  const out = emulate(program, {stopAfterTicks: 12 * 61 + 6, maxSteps: 40000000});
  assert.deepEqual(out.loads.map((load) => [load.name, load.bank, load.address, load.device]), [['F00', 0, 0x4000, 8], ['F01', 1, 0x4000, 8], ['F02', 2, 0x4000, 8]]);
  assert.equal(out.printed, '');
  assert.equal(out.snapshots.length, 62, 'the whole loop, then its first two frames again');
  out.snapshots.forEach((shot, k) => expectPicture(shot, planned[k % 60], 40, 25, `frame ${k}`));
  // The clock starts when the first picture is complete. A whole picture takes about three jiffies to draw; nothing drifts.
  const start = out.snapshots[0].tick;
  out.snapshots.slice(1).forEach((shot, k) => {
    const late = shot.tick - start - (k + 1) * 12;
    assert.ok(late >= 0 && late <= 3, `frame ${k + 1} is ${late} jiffies late`);
  });
  assert.equal(out.snapshots[61].tick - out.snapshots[1].tick, 60 * 12, 'the second loop takes exactly as long as the first');
  // The bank is mapped for one run of at most 255 bytes at a time.
  assert.ok(out.maxIrqMaskCycles < 6000, `IRQs masked for ${out.maxIrqMaskCycles} cycles`);
});

test('the timing estimate covers the cycles the player spends on each frame', () => {
  for (const changes of [12, 200, 1000]) {
    const planned = frames(40, 25, 6, {durationMs: 400, changes});
    const program = createPlus4ExtraProgram({columns: 40, rows: 25, background: BACKGROUND, ink: INK, frames: planned});
    const out = emulate(program, {stopAfterTicks: 24 * 6 + 6});
    // drawCycles[0] is the first picture, which is not timed. The estimate is a share of the frame's 24 jiffies.
    const measured = Math.max(...out.drawCycles.slice(1)) / (24 * 985248 / 60);
    const estimated = program.diagnostics.worstUpdateRatio;
    assert.ok(measured <= estimated && measured > estimated * 0.6, `${changes} changes: measured ${measured.toFixed(4)}, estimated ${estimated.toFixed(4)}`);
  }
  assert.ok(PLUS4_BANK_CYCLES.perRun > 0);
});

test('small changes play at 60 frames a second and repetitions end on the last frame', () => {
  // The same twelve cells change in every frame, so the step from the last frame back to the first is small too.
  const still = frames(40, 25, 1)[0];
  const planned = Array.from({length: 30}, (_, k) => {
    const frame = {cells: [...still.cells], inks: [...still.inks], durationMs: 1000 / 60};
    for (let n = 0; n < 12; n++) {
      frame.cells[n * 83] = (k * 7 + n) % 200;
      frame.inks[n * 83] = (k * 5 + n) % 121;
    }
    return frame;
  });
  const program = createPlus4ExtraProgram({columns: 40, rows: 25, background: BACKGROUND, ink: INK, frames: planned, repetitions: 2});
  assert.equal(program.problem, null);
  assert.ok(program.diagnostics.worstUpdateRatio < 1);
  const out = emulate(program, {stopAfterTicks: 90});
  assert.equal(out.snapshots.length, 60, 'two loops and no more');
  out.snapshots.forEach((shot, k) => {
    expectPicture(shot, planned[k % 30], 40, 25, `frame ${k}`);
    const late = shot.tick - out.snapshots[0].tick - k;
    assert.ok(late >= 0 && late <= 1, `frame ${k} is ${late} jiffies late`);
  });
  assert.ok(out.exitTick >= 90, 'the last frame is held until RUN/STOP');
});

test('a single frame is drawn once and held', () => {
  const planned = frames(10, 6, 1);
  const program = createPlus4ExtraProgram({columns: 10, rows: 6, background: BACKGROUND, ink: INK, frames: planned});
  const out = emulate(program, {stopAfterTicks: 40});
  assert.equal(out.snapshots.length, 1);
  expectPicture(out.snapshots[0], planned[0], 10, 6, 'still');
  // Cells outside the canvas are spaces in the ink color.
  assert.equal(out.snapshots[0].screen[0], 32);
  assert.equal(out.snapshots[0].colors[0], tedToAttr(INK));
});

test('mixed character sets use a RAM charset below the switched memory', () => {
  const glyphBits = Uint8Array.from({length: 4096}, (_, i) => (i * 37 + (i >> 3)) & 255);
  const planned = frames(16, 10, 5, {glyphs: 400}).map((frame) => ({...frame, cells: frame.cells.map((glyph) => glyph % 300)}));
  const program = createPlus4ExtraProgram({columns: 16, rows: 10, background: BACKGROUND, ink: INK, frames: planned, glyphBits});
  assert.equal(program.problem, null);
  assert.equal(program.diagnostics.customCharset, true);
  assert.ok(program.diagnostics.programEnd <= 0x3800, 'the player ends before the charset');
  const out = emulate(program, {stopAfterTicks: 40});
  // Every cell shows the pattern of its glyph, through whichever charset slot it was given.
  const offset = Math.floor((25 - 10) / 2) * 40 + Math.floor((40 - 16) / 2);
  planned.slice(0, out.snapshots.length).forEach((frame, k) => frame.cells.forEach((glyph, i) => {
    const slot = out.snapshots[k].screen[offset + Math.floor(i / 16) * 40 + (i % 16)];
    assert.deepEqual(out.charset.slice(slot * 8, slot * 8 + 8), [...glyphBits.subarray(glyph * 8, glyph * 8 + 8)], `frame ${k} cell ${i}`);
  }));
  assert.ok(out.snapshots.length >= 5);
});

test('without the expansion the player says so and returns to BASIC', () => {
  const program = createPlus4ExtraProgram({columns: 10, rows: 6, background: BACKGROUND, ink: INK, frames: frames(10, 6, 3)});
  const out = emulate(program, {expansion: false, expectClears: 0});
  assert.equal(out.printed, `\r${PLUS4_EXPANSION_MISSING_TEXT}\r`);
  assert.deepEqual(out.loads, []);
  assert.equal(out.snapshots.length, 0);
});

test('a missing data file reports a load error and returns to BASIC', () => {
  const program = createPlus4ExtraProgram({columns: 10, rows: 6, background: BACKGROUND, ink: INK, frames: frames(10, 6, 3)});
  const out = emulate(program, {expectClears: 0}, []);
  assert.equal(out.printed, `\r${PLUS4_LOAD_ERROR_TEXT}\r`);
  assert.equal(out.snapshots.length, 0);
});

test('the player loads from the drive the program was loaded from', () => {
  const program = createPlus4ExtraProgram({columns: 10, rows: 6, background: BACKGROUND, ink: INK, frames: frames(10, 6, 2)});
  assert.deepEqual(emulate(program, {device: 9, stopAfterTicks: 10}).loads.map((load) => load.device), [9]);
});

test('an animation that is too long or too busy is reported, not exported', () => {
  const long = createPlus4ExtraProgram({columns: 40, rows: 25, background: BACKGROUND, ink: INK, frames: frames(40, 25, 110, {durationMs: 200})});
  assert.ok(long.diagnostics.frameBytes > PLUS4_EXTRA_BYTES || long.diagnostics.diskBlocks > 664);
  assert.match(long.problem, /Use a shorter loop or a smaller canvas\./);
  assert.throws(() => createPlus4ExtraDisk({columns: 40, rows: 25, background: BACKGROUND, ink: INK, frames: frames(40, 25, 110, {durationMs: 200})}), /shorter loop/);

  const busy = createPlus4ExtraProgram({columns: 40, rows: 25, background: BACKGROUND, ink: INK, frames: frames(40, 25, 6, {durationMs: 1000 / 60})});
  assert.ok(busy.diagnostics.worstUpdateRatio > 1);
  assert.match(busy.problem, /changes too much for this Plus\/4 playback speed/);
});

test('the disk holds the player first, then the data files, within 664 blocks', () => {
  const result = createPlus4ExtraDisk({columns: 40, rows: 25, background: BACKGROUND, ink: INK, frames: frames(40, 25, 60, {durationMs: 200})});
  assert.equal(result.disk.length, 174848);
  assert.ok(result.diagnostics.diskBlocks <= 664);
  assert.equal(result.bytes[0] + (result.bytes[1] << 8), 0x1001);
  for (const file of result.files.slice(1)) assert.equal(file.bytes[0] + (file.bytes[1] << 8), 0x4000);
});

test('invalid input is rejected like the standard Plus/4 player', () => {
  const one = frames(4, 4, 1);
  assert.throws(() => createPlus4ExtraProgram({columns: 41, rows: 4, background: BACKGROUND, ink: INK, frames: one}), /up to 40 columns/);
  assert.throws(() => createPlus4ExtraProgram({columns: 4, rows: 4, background: BACKGROUND, ink: INK, frames: []}), /No Plus\/4 frames/);
  assert.throws(() => createPlus4ExtraProgram({columns: 4, rows: 4, background: BACKGROUND, ink: INK, frames: one, repetitions: 101}), /repetitions/);
});
