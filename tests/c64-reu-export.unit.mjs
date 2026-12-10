// REU export (C64): multi-file D64, raw-picture encoding, and the REU player under py65.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createD64Disk, createD64Files} from '../c64-export.js';
import {
  REU_LOAD_ERROR_TEXT, REU_MISSING_TEXT, createC64ReuDisk, createC64ReuProgram, encodeReuPictures, reuSizeFor,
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
  const program = createC64ReuProgram({columns: 40, rows: 25, background: 0, frames: frames(40, 25, 40)});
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
  const disk = createC64ReuDisk({columns: 40, rows: 25, background: 0, frames: frames(40, 25, 40)});
  assert.deepEqual(readD64(disk.disk).files.map((f) => f.name), ['ANIMATION', 'F00', 'F01', 'F02']);
  assert.throws(() => createC64ReuProgram({columns: 40, rows: 25, background: 0, frames: frames(40, 25, 90)}), /D64/);
});

test('the player loads every file, then plays each frame on time and loops', () => {
  const W = 12;
  const H = 6;
  const planned = frames(W, H, 6);
  const program = createC64ReuProgram({columns: W, rows: H, background: 6, frames: planned});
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
  const program = createC64ReuProgram({columns: 40, rows: 25, background: 0, frames: planned});
  const out = emulate(program, {reu: 131072, stopAfterTicks: 130, maxSteps: 20000000});
  assert.deepEqual(out.loads.map((l) => l.name), ['F00', 'F01', 'F02']);
  assert.ok(out.snapshots.length >= 40);
  out.snapshots.slice(0, 40).forEach((snapshot, k) => expectPicture(snapshot, planned[k], 40, 25, `frame ${k}`));
});

test('finite repetitions hold the last frame until RUN/STOP', () => {
  const W = 4;
  const H = 3;
  const planned = frames(W, H, 3);
  const program = createC64ReuProgram({columns: W, rows: H, background: 0, frames: planned, repetitions: 2});
  const out = emulate(program, {reu: 131072, stopAfterTicks: 120});
  assert.equal(out.snapshots.length, 6);
  out.snapshots.forEach((snapshot, k) => expectPicture(snapshot, planned[k % 3], W, H, `snapshot ${k}`));
  assert.ok(out.exitTick >= 120);
});

test('without an REU, or with a missing data file, the player says so and returns', () => {
  const program = createC64ReuProgram({columns: 4, rows: 3, background: 0, frames: frames(4, 3, 2)});
  const none = emulate(program, {expectClears: 0});
  assert.equal(none.printed, REU_MISSING_TEXT + '\r');
  assert.equal(none.snapshots.length, 0);
  const missing = emulate({...program, files: [program.files[0]]}, {reu: 131072, expectClears: 0});
  assert.equal(missing.printed, REU_LOAD_ERROR_TEXT + '\r');
  assert.equal(missing.snapshots.length, 0);
});
