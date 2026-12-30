// C128 extra RAM export: player at $1C01, frame files loaded into bank 1 and bank 0 above $4000,
// banked py65 playback (tests/c128-emulate.py).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {
  BANK1_BYTES, BANK1_END, BANK1_LAYOUT_CYCLES, BANK1_START, REU_LOAD_ERROR_TEXT, createC128Bank1Disk, createC128Bank1Program,
} from '../c64-reu-export.js';

function frames(W, H, count, {durationMs = 100} = {}) {
  return Array.from({length: count}, (_, f) => ({
    cells: Array.from({length: W * H}, (_, i) => ((i * 7 + f) % 17 ? (i + f) % 250 : '')),
    inks: Array.from({length: W * H}, (_, i) => (i + f) % 16),
    durationMs,
  }));
}

function emulate(program, options = {}, files = program.files.slice(1)) {
  const run = spawnSync('python3', ['tests/c128-emulate.py'], {
    input: JSON.stringify({prg: [...program.bytes], files: Object.fromEntries(files.map((f) => [f.name, [...f.bytes]])), ...options}),
    encoding: 'utf8',
    maxBuffer: 1e9,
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

test('a full 40 × 25 animation fills bank 1, continues in bank 0, and plays every frame on time', () => {
  const planned = frames(40, 25, 30);
  const program = createC128Bank1Program({columns: 40, rows: 25, background: 6, frames: planned, repetitions: 0, layouts: false});
  const d = program.diagnostics;
  assert.equal(d.renderer, 'c128-bank1');
  assert.equal(d.bank1Bytes, 60000);
  assert.equal(d.maxPictures, 48);
  assert.equal(d.bank1Limit, 96000);
  assert.deepEqual(d.banksUsed, [1, 0]);
  assert.equal(d.chunks, 4);
  assert.equal(d.copyTooSlow, false);
  assert.ok(d.programEnd <= BANK1_START, 'player and tables stay in common RAM');
  assert.deepEqual([...program.bytes.subarray(0, 2)], [0x01, 0x1c]);
  const out = emulate(program, {stopAfterTicks: 400});
  // 24 pictures (48,000 bytes) fit in bank 1; the rest go to bank 0 above $4000.
  assert.deepEqual(out.loads.map((l) => [l.name, l.address, l.length, l.bank]),
    [['F00', 0x4000, 16384, 1], ['F01', 0x8000, 16384, 1], ['F02', 0xc000, 15232, 1], ['F03', 0x4000, 12000, 0]]);
  assert.ok(out.snapshots.length >= 60, 'plays the loop twice');
  out.snapshots.forEach((shot, k) => expectPicture(shot, planned[k % 30], 40, 25, `frame ${k}`));
  // Six jiffies per 100 ms frame from the clock start, steady across the loop seam. Each copy ends
  // 2-4 jiffies after its frame starts (about 50 ms at 1 MHz), so allow one jiffy of rounding.
  const late = out.snapshots.map((s, k) => s.tick - k * 6);
  assert.ok(Math.max(...late) - Math.min(...late) <= 1, late.join(','));
  assert.ok(Math.max(...late) <= 4, late.join(','));
  // IRQs are masked only for one row at a time (well under one 60 Hz tick).
  assert.ok(out.maxIrqMaskCycles < 1000, String(out.maxIrqMaskCycles));
});

test('repeated pictures are stored once, and finite repetitions hold the last frame', () => {
  const base = frames(12, 3, 3);
  const planned = [base[0], base[1], base[0], base[2]];
  const program = createC128Bank1Program({columns: 12, rows: 3, background: 0, frames: planned, repetitions: 2});
  assert.equal(program.diagnostics.pictures, 3);
  assert.equal(program.files[1].bytes.length, 3 * 72 + 2);
  const out = emulate(program, {stopAfterTicks: 90});
  assert.equal(out.snapshots.length, 8);
  out.snapshots.forEach((shot, k) => expectPicture(shot, planned[k % 4], 12, 3, `frame ${k}`));
  assert.equal(out.exitTick, 90);
});

test('RUN/STOP during playback exits and restores the machine', () => {
  const program = createC128Bank1Program({columns: 20, rows: 10, background: 2, frames: frames(20, 10, 6), repetitions: 0});
  const out = emulate(program, {stopAfterTicks: 20});
  assert.ok(out.snapshots.length >= 2);
  assert.equal(out.exitTick, 20);
});

test('a missing frame file prints LOAD ERROR and returns without clearing', () => {
  const program = createC128Bank1Program({columns: 8, rows: 2, background: 0, frames: frames(8, 2, 2), repetitions: 0});
  const out = emulate(program, {expectClears: 0}, []);
  assert.equal(out.printed, REU_LOAD_ERROR_TEXT + '\r');
  assert.equal(out.snapshots.length, 0);
});

test('more pictures than banks 0 and 1 hold is reported before download', () => {
  const input = {columns: 40, rows: 25, background: 0, frames: frames(40, 25, 49), repetitions: 0, layouts: false};
  assert.throws(() => createC128Bank1Program(input), /needs 98,000 bytes of pictures; C128 extra RAM holds 96,000 \(48 different 40 × 25 pictures\)/);
  const analysis = createC128Bank1Program({...input, analyze: true}).diagnostics;
  assert.equal(analysis.bank1Bytes, 98000);
  assert.equal(BANK1_BYTES, 97790);
  // Small pictures pack both banks almost completely: 24,447 of 2 bytes in each.
  assert.equal(createC128Bank1Program({...input, columns: 1, rows: 1, frames: frames(1, 1, 3), analyze: true}).diagnostics.bank1Limit, 97788);
  assert.throws(() => createC128Bank1Program({...input, frames: [{cells: [1, 257], inks: [1, 1], durationMs: 100}], columns: 2, rows: 1}), /mixing the two character sets/);
});

test('frames shorter than the copy are flagged', () => {
  const quick = createC128Bank1Program({columns: 40, rows: 25, background: 0, frames: frames(40, 25, 4, {durationMs: 20}), repetitions: 0, layouts: false});
  assert.equal(quick.diagnostics.copyTooSlow, true);
  assert.ok(quick.diagnostics.copyMs > 40 && quick.diagnostics.copyMs < 60, String(quick.diagnostics.copyMs));
  const small = createC128Bank1Program({columns: 16, rows: 8, background: 0, frames: frames(16, 8, 4, {durationMs: 20}), repetitions: 0});
  assert.equal(small.diagnostics.copyTooSlow, false);
});

test('the D64 holds the player and bank-1 files with their load addresses', () => {
  const program = createC128Bank1Disk({columns: 40, rows: 25, background: 0, frames: frames(40, 25, 48), repetitions: 0, layouts: false});
  assert.equal(program.disk.length, 174848);
  assert.deepEqual(program.files.map((f) => f.name), ['ANIMATION', 'F00', 'F01', 'F02', 'F03', 'F04', 'F05']);
  assert.deepEqual(program.files.slice(1).map((f) => [f.bank, f.bytes[0] + f.bytes[1] * 256]),
    [[1, 0x4000], [1, 0x8000], [1, 0xc000], [0, 0x4000], [0, 0x8000], [0, 0xc000]]);
  assert.ok(program.diagnostics.diskBlocks < 664);
  // The C64 REU player source is shared; its unit tests pin its output separately.
  assert.ok(readFileSync('c64-reu-export.js', 'utf8').includes('createC128Bank1Program'));
});

// Smaller frames (docs/expanded-memory.md, phase 6 step 4).

// A still picture where a few cells change glyph and a color band moves, as a color effect does.
function sparseFrames(W, H, count, {durationMs = 100} = {}) {
  return Array.from({length: count}, (_, f) => ({
    cells: Array.from({length: W * H}, (_, i) => (i % 53 === f % 53 ? 81 : (i * 3) % 200)),
    inks: Array.from({length: W * H}, (_, i) => (Math.floor(i / W) === f % H ? 1 : 14)),
    durationMs,
  }));
}

function emulateWithDraws(program, options) {
  const {copy, drawn} = program.debugSymbols;
  return emulate(program, {...options, marks: {copy, drawn}});
}

test('smaller frames: every changed cell is redrawn in place and the loop keeps time', () => {
  const planned = sparseFrames(40, 25, 12);
  const program = createC128Bank1Program({columns: 40, rows: 25, background: 6, frames: planned, repetitions: 0, layouts: true});
  const d = program.diagnostics;
  assert.equal(d.renderer, 'c128-bank1-layouts');
  assert.equal(d.glyphLayouts, 1);
  assert.equal(d.colorLayouts, 1);
  assert.ok(d.changeBytes > 0 && d.bank1Bytes < 2 * 2000, `stores one picture and its changes, ${d.bank1Bytes} bytes`);
  const out = emulateWithDraws(program, {stopAfterTicks: 200});
  assert.ok(out.snapshots.length >= 24, 'plays the loop twice');
  out.snapshots.forEach((shot, k) => expectPicture(shot, planned[k % 12], 40, 25, `frame ${k}`));
  // Jiffies from a frame's due time to the picture being complete. The whole first frame of each loop takes
  // as long as a whole picture; frames stored as changes are ready within a jiffy, and nothing drifts.
  const late = out.snapshots.map((s, k) => s.tick - k * 6);
  late.forEach((jiffies, k) => assert.ok(jiffies >= 0 && jiffies <= (k % 12 ? 1 : 4), late.join(',')));
  // Changed frames draw far faster than a whole picture; the first frame of each loop is whole.
  assert.ok(Math.max(...out.drawCycles.slice(1, 12)) < 10000, out.drawCycles.join(','));
  assert.ok(out.maxIrqMaskCycles < 5000, String(out.maxIrqMaskCycles));
});

test('smaller frames: a narrow canvas is padded to the screen width and its surround stays clear', () => {
  const planned = sparseFrames(12, 3, 5);
  const program = createC128Bank1Program({columns: 12, rows: 3, background: 3, frames: planned, repetitions: 2, layouts: true});
  const out = emulate(program, {stopAfterTicks: 90});
  assert.equal(out.snapshots.length, 10);
  out.snapshots.forEach((shot, k) => {
    expectPicture(shot, planned[k % 5], 12, 3, `frame ${k}`);
    const row = 11 * 40;
    for (const at of [row, row + 13, row + 26, row + 39]) {
      assert.equal(shot.screen[at], 32, `surround glyph ${at}`);
      assert.equal(shot.colors[at], 3, `surround color ${at}`);
    }
  });
  assert.equal(out.exitTick, 90);
});

test('smaller frames: frames that change everywhere fall back to whole layouts and still match', () => {
  const planned = frames(40, 25, 6);
  const program = createC128Bank1Program({columns: 40, rows: 25, background: 0, frames: planned, repetitions: 0, layouts: true});
  assert.equal(program.diagnostics.glyphLayouts, 6);
  assert.equal(program.diagnostics.changeBytes, 0);
  const out = emulateWithDraws(program, {stopAfterTicks: 80});
  out.snapshots.forEach((shot, k) => expectPicture(shot, planned[k % 6], 40, 25, `frame ${k}`));
  // The cost model must not be optimistic: no draw takes longer than the exporter planned for.
  assert.ok(Math.max(...out.drawCycles) <= program.diagnostics.copyCycles, `${Math.max(...out.drawCycles)} > ${program.diagnostics.copyCycles}`);
  // Whole layouts are no slower than whole pictures.
  const pictures = createC128Bank1Program({columns: 40, rows: 25, background: 0, frames: planned, repetitions: 0, layouts: false});
  assert.ok(program.diagnostics.copyCycles <= pictures.diagnostics.copyCycles);
});

test('smaller frames: the planned draw time covers change records too', () => {
  const planned = sparseFrames(40, 25, 8);
  const program = createC128Bank1Program({columns: 40, rows: 25, background: 0, frames: planned, repetitions: 0, layouts: true});
  const out = emulateWithDraws(program, {stopAfterTicks: 60});
  const perByte = BANK1_LAYOUT_CYCLES.fetchPerByte;
  assert.ok(perByte >= 16);
  // Frame 1 changes a few cells; its real cost stays under a quarter of a whole draw.
  assert.ok(out.drawCycles[1] < program.diagnostics.copyCycles / 4, out.drawCycles.join(','));
});

test('the exporter uses smaller frames when whole pictures do not fit, and whole pictures when those are quicker', () => {
  // 49 full-screen pictures need 98,000 bytes as pictures; as layouts the 16 color layouts are stored once.
  const big = createC128Bank1Program({columns: 40, rows: 25, background: 0, frames: frames(40, 25, 49), repetitions: 0});
  assert.equal(big.diagnostics.renderer, 'c128-bank1-layouts');
  assert.equal(big.diagnostics.colorLayouts, 16);
  // A still picture with a moving color band: far smaller as changes.
  const sparse = createC128Bank1Program({columns: 40, rows: 25, background: 0, frames: sparseFrames(40, 25, 12), repetitions: 0});
  assert.equal(sparse.diagnostics.renderer, 'c128-bank1-layouts');
  // A narrow canvas that changes everywhere: padded whole layouts would draw slower than whole pictures.
  const narrow = createC128Bank1Program({columns: 12, rows: 10, background: 0, frames: frames(12, 10, 6), repetitions: 0});
  assert.equal(narrow.diagnostics.renderer, 'c128-bank1');
});

test('an animation too big for either player is reported before download', () => {
  const input = {columns: 40, rows: 25, background: 0, frames: frames(40, 25, 120), repetitions: 0};
  assert.throws(() => createC128Bank1Program(input), /C128 extra RAM holds/);
  assert.ok(createC128Bank1Program({...input, analyze: true}).diagnostics.bank1Bytes > BANK1_BYTES);
});

// Every file must end below $FF00: the KERNAL's LOAD fails at that address, and the emulator does the same.
function expectLoadsAndPlays(program, planned, W, H) {
  for (const {bytes} of program.files.slice(1)) assert.ok(bytes[0] + bytes[1] * 256 + bytes.length - 2 < BANK1_END);
  assert.deepEqual(program.diagnostics.banksUsed, [1, 0]);
  const ticks = planned.reduce((sum, {durationMs}) => sum + durationMs, 0) * 60 / 1000;
  const out = emulate(program, {stopAfterTicks: ticks, maxSteps: 60000000});
  assert.doesNotMatch(out.printed, /LOAD ERROR/);
  assert.ok(out.snapshots.length >= planned.length);
  out.snapshots.slice(0, planned.length).forEach((shot, k) => expectPicture(shot, planned[k], W, H, `frame ${k}`));
}

test('whole pictures that would fill bank 1 exactly leave its last byte free, and load', () => {
  // 256 bytes a picture: 191 of them are all of $4000-$FEFF.
  const planned = frames(32, 4, 200, {durationMs: 50});
  const program = createC128Bank1Program({columns: 32, rows: 4, background: 0, frames: planned, repetitions: 1, layouts: false});
  assert.equal(program.diagnostics.maxPictures, 190 * 2);
  expectLoadsAndPlays(program, planned, 32, 4);
});

test('smaller frames whose short records would fill bank 1 exactly leave its last byte free, and load', () => {
  let seed = 7919;
  const next = (limit) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return Math.floor(seed / 65536) % limit;
  };
  const inks = Array(1000).fill(1);
  let cells = Array(1000).fill(1);
  // Busy frames nearly fill the bank; then frames of one to three changed cells fill the gap that is left.
  const planned = Array.from({length: 400}, (_, f) => {
    cells = [...cells];
    for (let change = 0; change < (f < 330 ? 90 : 1 + f % 3); change++) cells[next(1000)] = 1 + next(200);
    return {cells, inks, durationMs: 100};
  });
  const program = createC128Bank1Program({columns: 40, rows: 25, background: 0, frames: planned, repetitions: 1, layouts: true});
  for (const {bytes} of program.files.slice(1)) assert.ok(bytes[0] + bytes[1] * 256 + bytes.length - 2 < BANK1_END);
  assert.doesNotMatch(emulate(program, {stopAfterTicks: 30}).printed, /LOAD ERROR/);
});
