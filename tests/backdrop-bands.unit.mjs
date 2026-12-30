import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createC64AdaptiveProgram} from '../c64-export.js';
import {backdropBandTable, createBackdropBandProgram} from '../c64-backdrop-bands.js';

function fieldSource() {
  return {
    W: 4, H: 2,
    grid: [160, '', '', '', '', '', '', 160],
    inks: [2, 2, 2, 2, 2, 2, 2, 2],
    colors: {ink: 2, background: 6},
    machine: 'c64',
    effect: 'none',
    colorEffect: 'none',
    backgroundEffect: 'field',
    fieldRamp: 'raster-bars',
    fieldDirection: 'forward',
    fieldLead: 1,
    seconds: 2,
    motionCycles: 1,
    colorCycles: 1,
    backgroundCycles: 1,
  };
}

test('band colors follow the backdrop matte down the screen', () => {
  const table = backdropBandTable(fieldSource());
  assert.ok(table.length >= 2);
  for (const frame of table) {
    assert.equal(frame.paper.length, 8);
    assert.equal(frame.border.length, 8);
    assert.ok(frame.paper.every(color => color >= 0 && color <= 15));
    assert.notDeepEqual(frame.paper, frame.border);
  }
  assert.notDeepEqual(table[0].paper, table[1].paper);
});

test('a fitting backdrop uses the band player and an oversized picture stays on replay', () => {
  const source = fieldSource();
  const table = backdropBandTable(source);
  const frames = table.map((band, index) => ({
    cells: [160, 32, 32, index === 0 ? 32 : 81, 32, 32, 32, 160],
    inks: [2, 14, 14, 14, 14, 14, 14, 2],
    durationMs: Math.round(2000 / table.length),
  }));
  const selected = createC64AdaptiveProgram({
    columns: 4, rows: 2, background: 6, ink: 2, repetitions: 1, frames, backdropBands: table, charset: 0,
  });
  assert.equal(selected.diagnostics.renderer, 'backdrop-bands');
  const oversized = Array.from({length: 2}, () => ({
    cells: [160],
    inks: [2],
    durationMs: 500,
  }));
  const refused = createC64AdaptiveProgram({
    columns: 1, rows: 1, background: 6, ink: 2, repetitions: 1, frames: oversized,
    backdropBands: [{paper: Array(8).fill(1), border: Array(8).fill(2)}],
    charset: 0,
  });
  assert.notEqual(refused.diagnostics.renderer, 'backdrop-bands');
  assert.throws(
    () => createBackdropBandProgram({
      columns: 40, rows: 25, background: 6, ink: 2, repetitions: 1,
      frames: Array.from({length: 40}, () => ({cells: Array(1000).fill(160), inks: Array(1000).fill(2), durationMs: 200})),
      backdropBands: Array.from({length: 40}, () => ({paper: Array(8).fill(2), border: Array(8).fill(6)})),
    }),
    /does not fit/,
  );
});

test('RUN/STOP during backdrop playback restores the machine', () => {
  const table = [{paper: [1, 2, 3, 4, 5, 6, 7, 8], border: [9, 10, 11, 12, 13, 14, 15, 0]}];
  const program = createBackdropBandProgram({
    columns: 4, rows: 1, background: 6, ink: 2, repetitions: 0,
    frames: [{cells: [160, 32, 32, 32], inks: [2, 14, 14, 14], durationMs: 500}],
    backdropBands: table,
  });
  const run = spawnSync('python3', ['tests/c64-emulate.py'], {
    input: JSON.stringify({prg: [...program.bytes], stopAfterTicks: 20, maxSteps: 4000000}),
    encoding: 'utf8',
  });
  assert.equal(run.status, 0, run.stderr);
  const result = JSON.parse(run.stdout);
  assert.equal(result.snapshots[0].registers[6], 1);
  assert.equal(result.snapshots[0].registers[5], 9);
});

test('the raster routine writes one band and advances', () => {
  const table = [{paper: [1, 2, 3, 4, 5, 6, 7, 8], border: [9, 10, 11, 12, 13, 14, 15, 0]}];
  const program = createBackdropBandProgram({
    columns: 1, rows: 1, background: 6, ink: 2, repetitions: 1,
    frames: [{cells: [160], inks: [2], durationMs: 500}],
    backdropBands: table,
  });
  const run = spawnSync('python3', ['-c', `
import json, sys
from py65.devices.mpu6502 import MPU
p=json.load(sys.stdin)
m=MPU(); mem=m.memory
b=p['prg']; origin=b[0]+b[1]*256; mem[origin:origin+len(b)-2]=b[2:]
paper=p['paper']; border=p['border']
for i,c in enumerate(p['colors']):
    mem[paper+i]=c
for i,c in enumerate(p['borders']):
    mem[border+i]=c
mem[p['band']]=0
# The KERNAL has pushed A, X and Y on top of the interrupt's own three bytes, and the raster raised the interrupt.
m.sp=0xf9
mem[0x1fd]=0
mem[0x1fe]=0x00
mem[0x1ff]=0x02
mem[0xd019]=0x81
m.pc=p['irq']
for _ in range(80):
    if m.pc==0x200: break
    m.step()
else:
    raise SystemExit('IRQ did not return')
assert m.sp==0xff, 'the stack is balanced'
print(json.dumps({'d021':mem[0xd021],'d020':mem[0xd020],'band':mem[p['band']],'d012':mem[0xd012]}))
`], {
    input: JSON.stringify({
      prg: [...program.bytes],
      paper: program.debugSymbols.paper,
      border: program.debugSymbols.border,
      band: program.debugSymbols.band,
      irq: program.debugSymbols.irq,
      colors: table[0].paper,
      borders: table[0].border,
    }),
    encoding: 'utf8',
  });
  assert.equal(run.status, 0, run.stderr);
  const irq = JSON.parse(run.stdout);
  assert.equal(irq.d021, 1);
  assert.equal(irq.d020, 9);
  assert.equal(irq.band, 1);
  assert.equal(irq.d012, 75);
});
