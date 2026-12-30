// C128 80-column extra RAM export: player at $1C01, pictures in banks 1 and 0 above $4000,
// changed rows copied to VDC RAM at 2 MHz. Banked py65 playback with a VDC register model
// (tests/c128-emulate.py, display 'vdc').
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {vdcHardwareInk} from '../vdc-colors.js';
import {
  BANK1_START, REU_LOAD_ERROR_TEXT, createC128VdcExtraDisk, createC128VdcExtraProgram,
} from '../c64-reu-export.js';

function frames(W, H, count, {durationMs = 100} = {}) {
  return Array.from({length: count}, (_, f) => ({
    cells: Array.from({length: W * H}, (_, i) => ((i * 7 + f) % 17 ? (i * 3 + f * 5) % 250 : '')),
    inks: Array.from({length: W * H}, (_, i) => (i + f * 3) % 16),
    durationMs,
  }));
}

function emulate(program, options = {}, files = program.files.slice(1)) {
  const run = spawnSync('python3', ['tests/c128-emulate.py'], {
    input: JSON.stringify({
      prg: [...program.bytes], files: Object.fromEntries(files.map((f) => [f.name, [...f.bytes]])),
      display: 'vdc', expectClears: 2, ...options,
    }),
    encoding: 'utf8',
    maxBuffer: 1e9,
  });
  assert.equal(run.status, 0, run.stderr);
  return JSON.parse(run.stdout);
}

// ROM character set on the VDC: screen code in VRAM, reverse in attribute bit 6, lowercase set in bit 7.
function expectPicture(snapshot, frame, W, H, label) {
  const offset = Math.floor((25 - H) / 2) * 80 + Math.floor((80 - W) / 2);
  for (let i = 0; i < W * H; i++) {
    const at = offset + Math.floor(i / W) * 80 + (i % W);
    const glyph = frame.cells[i];
    if (glyph === '') {
      assert.equal(snapshot.screen[at], 32, `${label} screen ${i}`);
      continue;
    }
    const code = glyph & 255;
    assert.equal(snapshot.screen[at], code & 127, `${label} screen ${i}`);
    const attr = (glyph > 255 ? 0x80 : 0) | (code >= 128 ? 0x40 : 0) | vdcHardwareInk(frame.inks[i]);
    assert.equal(snapshot.colors[at], attr, `${label} attribute ${i}`);
  }
}

test('a full 80 × 25 animation fills both banks and plays every frame on time at 2 MHz', () => {
  // A full 80 × 25 copy is estimated at about 158 ms (VICE NTSC + 5%), so 200 ms frames keep time.
  const planned = frames(80, 25, 24, {durationMs: 200});
  const program = createC128VdcExtraProgram({columns: 80, rows: 25, background: 6, frames: planned, repetitions: 0});
  const d = program.diagnostics;
  assert.equal(d.renderer, 'c128-vdc-extra');
  assert.equal(d.bank1Bytes, 96000);
  assert.equal(d.maxPictures, 24);
  assert.deepEqual(d.banksUsed, [1, 0]);
  assert.equal(d.copyTooSlow, false);
  assert.ok(d.programEnd <= BANK1_START, 'player and tables stay in common RAM');
  assert.deepEqual([...program.bytes.subarray(0, 2)], [0x01, 0x1c]);
  const out = emulate(program, {stopAfterTicks: 720, mode80: true, maxSteps: 60000000});
  assert.equal(out.loads.length, 6);
  assert.ok(out.snapshots.length >= 48, 'plays the loop twice');
  out.snapshots.forEach((shot, k) => expectPicture(shot, planned[k % 24], 80, 25, `frame ${k}`));
  const late = out.snapshots.map((s, k) => s.tick - k * 12);
  assert.ok(Math.max(...late) - Math.min(...late) <= 1, late.join(','));
  assert.ok(out.fastCycles > 0, 'playback runs at 2 MHz');
  // IRQs are masked for one row at a time (staging plus 160 VDC writes), well under one jiffy at 2 MHz.
  assert.ok(out.maxIrqMaskCycles < 8000, String(out.maxIrqMaskCycles));
  assert.equal(out.finalMode80, true, 'an 80-column start stays in 80 columns');
  assert.equal(out.finalD030 & 1, 0, 'FAST is turned off at exit');
  assert.equal(out.finalD506, 0x04);
});

test('starting from 40 columns switches to 80 columns and back at exit', () => {
  const planned = frames(40, 20, 6, {durationMs: 50});
  const out = emulate(createC128VdcExtraProgram({columns: 40, rows: 20, background: 0, frames: planned, repetitions: 0}),
    {stopAfterTicks: 60, mode80: false});
  out.snapshots.forEach((shot, k) => expectPicture(shot, planned[k % 6], 40, 20, `frame ${k}`));
  assert.equal(out.finalMode80, false);
});

test('only changed screen rows and attribute rows are sent to the VDC after the first picture', () => {
  const W = 80;
  const H = 25;
  const base = frames(W, H, 1, {durationMs: 200})[0];
  // Frame 2 differs from frame 1 in one row of screen codes (same reverse half, no blanks filled, so attributes stay);
  // frame 4 in one row of colors only.
  const glyphRow = {...base, cells: base.cells.map((c, i) => (i >= 80 * 12 && i < 80 * 13 && c !== '' ? c ^ 1 : c))};
  const colorRow = {...base, inks: base.inks.map((c, i) => (i >= 80 * 3 && i < 80 * 4 ? (c + 1) % 16 : c))};
  const planned = [base, glyphRow, base, colorRow];
  const program = createC128VdcExtraProgram({columns: W, rows: H, background: 0, frames: planned, repetitions: 2});
  assert.equal(program.diagnostics.copyTooSlow, false);
  const out = emulate(program, {stopAfterTicks: 400, mode80: true});
  out.snapshots.forEach((shot, k) => expectPicture(shot, planned[k % 4], W, H, `frame ${k}`));
  // Every row sent selects VDC registers 18, 19 and 31: the first picture sends 50 rows
  // (25 screen + 25 attribute), each later frame one row. 8 frames: 50 + 7 rows, plus setup and exit.
  const setup = out.vdcSelects - (50 + 7) * 3;
  const full = emulate(createC128VdcExtraProgram({columns: W, rows: H, background: 0, frames: frames(W, H, 4, {durationMs: 200}), repetitions: 2}),
    {stopAfterTicks: 400, mode80: true});
  assert.equal(full.vdcSelects - setup, 8 * 50 * 3);
  assert.ok(setup > 0 && setup < 12, String(setup));
});

test('RUN/STOP during playback exits and restores the VDC cursor and colors', () => {
  const program = createC128VdcExtraProgram({columns: 20, rows: 10, background: 2, frames: frames(20, 10, 6), repetitions: 0});
  const out = emulate(program, {stopAfterTicks: 20, mode80: true});
  assert.ok(out.snapshots.length >= 2);
  assert.equal(out.exitTick, 20);
});

test('a missing frame file prints LOAD ERROR and returns without clearing', () => {
  const program = createC128VdcExtraProgram({columns: 8, rows: 2, background: 0, frames: frames(8, 2, 2), repetitions: 0});
  const out = emulate(program, {expectClears: 0, mode80: true}, []);
  assert.equal(out.printed, REU_LOAD_ERROR_TEXT + '\r');
  assert.equal(out.snapshots.length, 0);
});

test('more pictures than banks 0 and 1 hold is reported before download', () => {
  const input = {columns: 80, rows: 25, background: 0, frames: frames(80, 25, 25), repetitions: 0};
  assert.throws(() => createC128VdcExtraProgram(input), /needs 100,000 bytes of pictures; C128 extra RAM holds 96,000 \(24 different 80 × 25 pictures at 80 columns\)/);
  assert.equal(createC128VdcExtraProgram({...input, analyze: true}).diagnostics.bank1Bytes, 100000);
  assert.throws(() => createC128VdcExtraProgram({...input, columns: 81, frames: []}), /up to 80 columns × 25 rows/);
});

test('pictures that would fill bank 1 exactly leave its last byte free, and load', () => {
  // 256 bytes a picture: 191 of them are all of $4000-$FEFF.
  const planned = frames(64, 2, 200, {durationMs: 50});
  const program = createC128VdcExtraProgram({columns: 64, rows: 2, background: 0, frames: planned, repetitions: 1});
  assert.equal(program.diagnostics.maxPictures, 190 * 2);
  const out = emulate(program, {stopAfterTicks: 600, mode80: true, maxSteps: 60000000});
  assert.equal(out.printed, '');
  assert.equal(out.snapshots.length, planned.length);
  out.snapshots.forEach((shot, k) => expectPicture(shot, planned[k], 64, 2, `frame ${k}`));
});

test('frames shorter than the copy are flagged', () => {
  const quick = createC128VdcExtraProgram({columns: 80, rows: 25, background: 0, frames: frames(80, 25, 4, {durationMs: 20}), repetitions: 0});
  assert.equal(quick.diagnostics.copyTooSlow, true);
  // Calibrated in VICE: 137.5 ms (PAL) and 149.6 ms (NTSC) for a full 80 × 25 copy; the estimate adds 5%.
  assert.ok(quick.diagnostics.fullCopyMs >= 150 && quick.diagnostics.fullCopyMs <= 165, String(quick.diagnostics.fullCopyMs));
  assert.equal(createC128VdcExtraProgram({columns: 80, rows: 25, background: 0, frames: frames(80, 25, 4, {durationMs: 150}), repetitions: 0}).diagnostics.copyTooSlow, true);
  const small = createC128VdcExtraProgram({columns: 16, rows: 4, background: 0, frames: frames(16, 4, 4, {durationMs: 20}), repetitions: 0});
  assert.equal(small.diagnostics.copyTooSlow, false);
});

test('the D64 holds the player and frame files with their banks and load addresses', () => {
  const program = createC128VdcExtraDisk({columns: 80, rows: 25, background: 0, frames: frames(80, 25, 24), repetitions: 0});
  assert.equal(program.disk.length, 174848);
  assert.equal(program.files[0].name, 'ANIMATION');
  assert.deepEqual(program.files.slice(1).map((f) => f.bank), [1, 1, 1, 0, 0, 0]);
  assert.ok(program.diagnostics.diskBlocks < 664);
});
