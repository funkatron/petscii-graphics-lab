import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createC64AdaptiveProgram} from '../c64-export.js';
import {planFineScroll, splitPhaseTicks} from '../c64-fine-scroll.js';

function scrollFrames(direction, columns, rows) {
  const cells = Array.from({length: columns * rows}, (_, index) => (index % 3 === 1 ? 32 : 160));
  const inks = Array.from({length: columns * rows}, (_, index) => (index + 2) % 16);
  const count = Math.max(columns, rows);
  const frames = [];
  for (let frame = 0; frame < count; frame++) {
    const nextCells = Array(columns * rows);
    const nextInks = Array(columns * rows);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < columns; x++) {
        let sx = x;
        let sy = y;
        if (direction.includes('-')) {
          const xStep = Math.floor(frame / count * columns) * (direction.endsWith('right') ? -1 : 1);
          const yStep = Math.floor(frame / count * rows) * (direction.startsWith('down') ? -1 : 1);
          sx = (x + xStep + columns) % columns;
          sy = (y + yStep + rows) % rows;
        } else if (direction === 'left' || direction === 'right') {
          const step = frame * (direction === 'right' ? -1 : 1);
          sx = (x + step + columns * 8) % columns;
        } else {
          const step = frame * (direction === 'down' ? -1 : 1);
          sy = (y + step + rows * 8) % rows;
        }
        const source = sy * columns + sx;
        nextCells[y * columns + x] = cells[source];
        nextInks[y * columns + x] = inks[source];
      }
    }
    frames.push({cells: nextCells, inks: nextInks, durationMs: 400});
  }
  return frames;
}

function emulate(bytes, stopAfterTicks) {
  const run = spawnSync('python3', ['tests/c64-emulate.py'], {
    input: JSON.stringify({prg: [...bytes], stopAfterTicks, maxSteps: 12000000}),
    encoding: 'utf8',
    maxBuffer: 8e6,
  });
  assert.equal(run.status, 0, run.stderr);
  return JSON.parse(run.stdout);
}

function windowCells(shot, columns, rows) {
  const offset = Math.floor((25 - rows) / 2) * 40 + Math.floor((40 - columns) / 2);
  const cells = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) cells.push(shot.screen[offset + y * 40 + x]);
  }
  return cells;
}

test('phase waits add up and refuse a frame that is shorter than eight jiffies', () => {
  assert.deepEqual(splitPhaseTicks(24), [3, 3, 3, 3, 3, 3, 3, 3]);
  assert.deepEqual(splitPhaseTicks(15), [2, 2, 2, 2, 2, 2, 2, 1]);
  assert.equal(splitPhaseTicks(7), null);
});

test('fine scroll is selected only when asked and each cell has eight jiffies', () => {
  const frames = scrollFrames('left', 4, 1);
  const input = {columns: 4, rows: 1, background: 6, ink: 14, repetitions: 1, frames, charset: 0};
  const replay = createC64AdaptiveProgram(input);
  assert.notEqual(replay.diagnostics.renderer, 'fine-scroll');
  const gliding = createC64AdaptiveProgram({...input, fineScroll: {direction: 'left', effect: 'scroll-x'}});
  assert.equal(gliding.diagnostics.renderer, 'fine-scroll');
  const fast = frames.map(frame => ({...frame, durationMs: 50}));
  const rushed = createC64AdaptiveProgram({...input, frames: fast, fineScroll: {direction: 'left'}});
  assert.notEqual(rushed.diagnostics.renderer, 'fine-scroll');
  const plan = planFineScroll({frames, columns: 4, rows: 1, direction: 'left'});
  assert.equal(plan.steps.length, 4);
  assert.ok(plan.steps.every(step => step.shift.dx === -1 && step.shift.dy === 0));
});

test('RUN/STOP during a glide still restores the machine', () => {
  const frames = scrollFrames('left', 4, 1).map(frame => ({...frame, durationMs: 500}));
  const program = createC64AdaptiveProgram({
    columns: 4, rows: 1, background: 6, ink: 14, repetitions: 0, frames, charset: 0,
    fineScroll: {direction: 'left', effect: 'scroll-x'},
  });
  const result = emulate(program.bytes, 40);
  assert.ok(result.exitTick >= 40);
  assert.ok(result.exitTick < 80);
  assert.equal(result.snapshots[0].registers[3] & 7, 0);
});

test('left scroll glides in the scroll register and right scroll waits for the cell', () => {
  for (const direction of ['left', 'right']) {
    const frames = scrollFrames(direction, 4, 1);
    const program = createC64AdaptiveProgram({
      columns: 4, rows: 1, background: 6, ink: 14, repetitions: 1, frames, charset: 0,
      fineScroll: {direction, effect: 'scroll-x'},
    });
    const result = emulate(program.bytes, 4 * 24 + 12);
    const shots = result.snapshots;
    assert.ok(shots.length >= 2);
    assert.deepEqual(windowCells(shots[0], 4, 1), frames[0].cells);
    assert.equal(shots[0].registers[3] & 7, 0);
    assert.deepEqual(windowCells(shots[1], 4, 1), frames[1].cells);
    const gap = shots[1].tick - shots[0].tick;
    if (direction === 'left') {
      assert.equal(shots[1].registers[3] & 7, 7);
      assert.ok(gap < 8);
    } else {
      assert.equal(shots[1].registers[3] & 7, 0);
      assert.ok(gap > 8);
    }
  }
});
