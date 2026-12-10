// C128 extra RAM export: player at $1C01, frame files loaded into bank 1 and bank 0 above $4000,
// banked py65 playback (tests/c128-emulate.py).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {
  BANK1_BYTES, BANK1_START, REU_LOAD_ERROR_TEXT, createC128Bank1Disk, createC128Bank1Program,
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
  const program = createC128Bank1Program({columns: 40, rows: 25, background: 6, frames: planned, repetitions: 0});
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
  const input = {columns: 40, rows: 25, background: 0, frames: frames(40, 25, 49), repetitions: 0};
  assert.throws(() => createC128Bank1Program(input), /needs 98,000 bytes of pictures; C128 extra RAM holds 96,000 \(48 different 40 × 25 pictures\)/);
  const analysis = createC128Bank1Program({...input, analyze: true}).diagnostics;
  assert.equal(analysis.bank1Bytes, 98000);
  assert.equal(BANK1_BYTES, 97792);
  // Small pictures pack both banks almost completely.
  assert.equal(createC128Bank1Program({...input, columns: 1, rows: 1, frames: frames(1, 1, 3), analyze: true}).diagnostics.bank1Limit, 97792);
  assert.throws(() => createC128Bank1Program({...input, frames: [{cells: [1, 257], inks: [1, 1], durationMs: 100}], columns: 2, rows: 1}), /mixing the two character sets/);
});

test('frames shorter than the copy are flagged', () => {
  const quick = createC128Bank1Program({columns: 40, rows: 25, background: 0, frames: frames(40, 25, 4, {durationMs: 20}), repetitions: 0});
  assert.equal(quick.diagnostics.copyTooSlow, true);
  assert.ok(quick.diagnostics.copyMs > 40 && quick.diagnostics.copyMs < 60, String(quick.diagnostics.copyMs));
  const small = createC128Bank1Program({columns: 16, rows: 8, background: 0, frames: frames(16, 8, 4, {durationMs: 20}), repetitions: 0});
  assert.equal(small.diagnostics.copyTooSlow, false);
});

test('the D64 holds the player and bank-1 files with their load addresses', () => {
  const program = createC128Bank1Disk({columns: 40, rows: 25, background: 0, frames: frames(40, 25, 48), repetitions: 0});
  assert.equal(program.disk.length, 174848);
  assert.deepEqual(program.files.map((f) => f.name), ['ANIMATION', 'F00', 'F01', 'F02', 'F03', 'F04', 'F05']);
  assert.deepEqual(program.files.slice(1).map((f) => [f.bank, f.bytes[0] + f.bytes[1] * 256]),
    [[1, 0x4000], [1, 0x8000], [1, 0xc000], [0, 0x4000], [0, 0x8000], [0, 0xc000]]);
  assert.ok(program.diagnostics.diskBlocks < 664);
  // The C64 REU player source is shared; its unit tests pin its output separately.
  assert.ok(readFileSync('c64-reu-export.js', 'utf8').includes('createC128Bank1Program'));
});
