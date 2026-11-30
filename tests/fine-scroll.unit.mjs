import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createC64AdaptiveProgram} from '../c64-export.js';
import {BORDER_SHIFT_LIMIT, borderShiftCycles, evenFrameHold, loopFrameHold, planFineScroll, splitPhaseTicks} from '../c64-fine-scroll.js';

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

function emulate(bytes, stopAfterTicks, extra) {
  const run = spawnSync('python3', ['tests/c64-emulate.py'], {
    input: JSON.stringify({prg: [...bytes], stopAfterTicks, maxSteps: 12000000, ...extra}),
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

test('phase waits add up and refuse a frame that is shorter than its steps', () => {
  assert.deepEqual(splitPhaseTicks(24), [3, 3, 3, 3, 3, 3, 3, 3]);
  assert.deepEqual(splitPhaseTicks(15), [2, 2, 2, 2, 2, 2, 2, 1]);
  assert.equal(splitPhaseTicks(7), null);
  assert.deepEqual(splitPhaseTicks(7, 2), [4, 3]);
  assert.equal(splitPhaseTicks(1, 2), null);
});

test('fine scroll glides one pixel when it can and hops four when the cell is shorter', () => {
  const frames = scrollFrames('left', 4, 1);
  const input = {columns: 4, rows: 1, background: 6, ink: 14, repetitions: 1, frames, charset: 0};
  const replay = createC64AdaptiveProgram(input);
  assert.notEqual(replay.diagnostics.renderer, 'fine-scroll');
  const gliding = createC64AdaptiveProgram({...input, fineScroll: {direction: 'left', effect: 'scroll-x'}});
  assert.equal(gliding.diagnostics.renderer, 'fine-scroll');
  assert.equal(gliding.diagnostics.scrollStep, 1);
  const fast = frames.map(frame => ({...frame, durationMs: 50}));
  const hopped = createC64AdaptiveProgram({...input, frames: fast, fineScroll: {direction: 'left'}});
  assert.equal(hopped.diagnostics.renderer, 'fine-scroll');
  assert.equal(hopped.diagnostics.scrollStep, 4);
  const tooFast = frames.map(frame => ({...frame, durationMs: 16}));
  const rushed = createC64AdaptiveProgram({...input, frames: tooFast, fineScroll: {direction: 'left'}});
  assert.notEqual(rushed.diagnostics.renderer, 'fine-scroll');
  const plan = planFineScroll({frames, columns: 4, rows: 1, direction: 'left'});
  assert.equal(plan.pixelStep, 1);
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

test('a short cell hops four pixels instead of a whole character', () => {
  for (const direction of ['left', 'right']) {
    const frames = scrollFrames(direction, 4, 1).map(frame => ({...frame, durationMs: 50}));
    const program = createC64AdaptiveProgram({
      columns: 4, rows: 1, background: 6, ink: 14, repetitions: 1, frames, charset: 0,
      fineScroll: {direction, effect: 'scroll-x'},
    });
    assert.equal(program.diagnostics.scrollStep, 4);
    const result = emulate(program.bytes, 4 * 8 + 8);
    const shots = result.snapshots;
    assert.ok(shots.length >= 2);
    assert.deepEqual(windowCells(shots[0], 4, 1), frames[0].cells);
    assert.equal(shots[0].registers[3] & 7, 0);
    assert.deepEqual(windowCells(shots[1], 4, 1), frames[1].cells);
    const gap = shots[1].tick - shots[0].tick;
    if (direction === 'left') {
      assert.equal(shots[1].registers[3] & 7, 4);
      assert.ok(gap < 4);
    } else {
      assert.equal(shots[1].registers[3] & 7, 0);
      assert.ok(gap >= 2);
    }
  }
});

test('the cell move starts in the bottom border and the scroll register follows in that blank', () => {
  const frames = scrollFrames('up', 8, 8).map(frame => ({...frame, durationMs: 500}));
  const program = createC64AdaptiveProgram({
    columns: 8, rows: 8, background: 0, ink: 5, repetitions: 1, frames, charset: 0,
    fineScroll: {direction: 'up', effect: 'scroll-y'},
  });
  assert.equal(program.diagnostics.renderer, 'fine-scroll');
  assert.equal(borderShiftCycles(8, 8, 0, -1), 512);
  assert.ok(borderShiftCycles(8, 8, 0, -1) <= BORDER_SHIFT_LIMIT);
  const result = emulate(program.bytes, 70, {
    observe: {
      blank: program.debugSymbols.blankNegative,
      fine: program.debugSymbols.applyFine,
      store: program.debugSymbols.fineStore,
    },
  });
  assert.ok(result.observations.blank.length >= 1);
  for (const hit of result.observations.blank) {
    const line = Math.floor(hit.cycles / 63) % 312;
    assert.ok(line >= 251, 'color move starts in the bottom border, saw line ' + line);
    const fine = result.observations.fine.find(item => item.cycles > hit.cycles);
    assert.ok(fine, 'scroll register is written after the color move');
    assert.ok(fine.cycles - hit.cycles < BORDER_SHIFT_LIMIT);
  }
  assert.ok(result.observations.store.length >= 8);
  for (const hit of result.observations.store) {
    const line = Math.floor(hit.cycles / 63) % 312;
    const inBlank = line >= 251 || line < 48;
    assert.ok(inBlank, 'scroll register changes in the vertical blank, saw line ' + line);
  }
  const shifted = result.snapshots.find(shot => shot.screen[8 * 40 + 16] !== frames[0].cells[0]);
  assert.ok(shifted);
  assert.equal(shifted.registers[2] & 7, 7);
});

test('a hard scroll that cannot finish in the blank stays on the whole-cell player', () => {
  const frames = scrollFrames('up', 20, 20).map(frame => ({...frame, durationMs: 600}));
  assert.ok(borderShiftCycles(20, 20, 0, -1) > BORDER_SHIFT_LIMIT);
  assert.throws(() => planFineScroll({frames, columns: 20, rows: 20, direction: 'up'}), /vertical blank/);
  const program = createC64AdaptiveProgram({
    columns: 20, rows: 20, background: 0, ink: 5, repetitions: 1, frames, charset: 0,
    fineScroll: {direction: 'up', effect: 'scroll-y'},
  });
  assert.notEqual(program.diagnostics.renderer, 'fine-scroll');
});

test('a 16 by 16 upward scroll starts its color move in the bottom border', () => {
  const frames = scrollFrames('up', 16, 16).map(frame => ({...frame, durationMs: 750}));
  const program = createC64AdaptiveProgram({
    columns: 16, rows: 16, background: 6, ink: 14, repetitions: 1, frames, charset: 0,
    fineScroll: {direction: 'up', effect: 'scroll-y'},
  });
  assert.equal(program.diagnostics.renderer, 'fine-scroll');
  assert.equal(borderShiftCycles(16, 16, 0, -1), 2048);
  const result = emulate(program.bytes, 150, {
    observe: {blank: program.debugSymbols.blankNegative, store: program.debugSymbols.fineStore},
  });
  assert.ok(result.observations.blank.length >= 2);
  for (const hit of result.observations.blank) {
    const line = Math.floor(hit.cycles / 63) % 312;
    assert.ok(line >= 251, 'color move starts in the bottom border, saw line ' + line);
    const store = result.observations.store.find(item => item.cycles > hit.cycles);
    assert.ok(store, 'scroll register follows the color move');
    assert.ok(store.cycles - hit.cycles < BORDER_SHIFT_LIMIT);
    const storeLine = Math.floor(store.cycles / 63) % 312;
    const storeInBlank = storeLine >= 251 || storeLine < 48;
    assert.ok(storeInBlank, 'scroll register stays in that blank, saw line ' + storeLine);
  }
});

function repeatScroll(direction, columns, rows, cycles, seconds) {
  const once = scrollFrames(direction, columns, rows);
  const frames = [];
  for (let cycle = 0; cycle < cycles; cycle++) {
    for (const frame of once) frames.push({cells: frame.cells, inks: frame.inks});
  }
  const durationMs = seconds * 1000 / frames.length;
  return frames.map(frame => ({...frame, durationMs}));
}

test('four trips of a 12 second scroll still glide one pixel', () => {
  const frames = repeatScroll('down', 16, 16, 4, 12);
  const plan = planFineScroll({frames, columns: 16, rows: 16, direction: 'down'});
  assert.equal(plan.pixelStep, 1);
  assert.ok(plan.worstUpdateRatio <= 1, 'copy fits the phase, ratio ' + plan.worstUpdateRatio);
  const program = createC64AdaptiveProgram({
    columns: 16, rows: 16, background: 6, ink: 14, repetitions: 1, frames, charset: 0,
    fineScroll: {direction: 'down', effect: 'scroll-y'},
  });
  assert.equal(program.diagnostics.renderer, 'fine-scroll');
  assert.equal(program.diagnostics.scrollStep, 1);
});

test('every step in one loop uses the same frame count', () => {
  const frames = repeatScroll('down', 16, 16, 8, 12);
  const plan = planFineScroll({frames, columns: 16, rows: 16, direction: 'down'});
  assert.equal(plan.pixelStep, 4);
  assert.ok(plan.ticks.includes(5));
  assert.ok(plan.ticks.includes(6));
  const pal = loopFrameHold(plan.ticks, 2, 50);
  const ntsc = loopFrameHold(plan.ticks, 2, 60);
  assert.equal(evenFrameHold(5, 2, 50), 2);
  assert.equal(evenFrameHold(6, 2, 50), 3);
  assert.ok(plan.steps.every(step => step.frameHold.pal === pal && step.frameHold.ntsc === ntsc));
  assert.equal(new Set(plan.steps.map(step => step.frameHold.pal)).size, 1);
});

test('one-pixel steps are held for the same number of television frames', () => {
  // 45 jiffies used to split as 6,6,6,6,6,5,5,5. Every step now gets one frame count.
  assert.equal(evenFrameHold(45, 8, 50), 5);
  assert.equal(evenFrameHold(45, 8, 60), 6);
  assert.equal(evenFrameHold(15, 8, 60), 2);
  const frames = scrollFrames('up', 8, 8).map(frame => ({...frame, durationMs: 750}));
  const plan = planFineScroll({frames, columns: 8, rows: 8, direction: 'up'});
  assert.equal(plan.pixelStep, 1);
  assert.ok(plan.steps.every(step => step.frameHold.ntsc === 6 && step.frameHold.pal === 5));
  const input = {
    columns: 8, rows: 8, background: 0, ink: 5, repetitions: 1, frames, charset: 0,
    fineScroll: {direction: 'up', effect: 'scroll-y'},
  };
  const program = createC64AdaptiveProgram(input);
  const frameCycles = 63 * 312;
  function gapsFor(result) {
    const stores = result.observations.store.slice(1, 8);
    const gaps = [];
    for (let index = 1; index < stores.length; index++) gaps.push(stores[index].cycles - stores[index - 1].cycles);
    return gaps;
  }
  const ntsc = emulate(program.bytes, 90, {observe: {store: program.debugSymbols.fineStore}});
  const ntscGaps = gapsFor(ntsc);
  assert.equal(ntscGaps.length, 6);
  const ntscSpread = Math.max(...ntscGaps) - Math.min(...ntscGaps);
  assert.ok(ntscSpread < 4000, 'NTSC steps differ by ' + ntscSpread + ' cycles');
  for (const gap of ntscGaps) {
    assert.ok(Math.abs(gap - 6 * frameCycles) < 4000, 'NTSC step was ' + gap + ' cycles');
  }
  const pal = emulate(program.bytes, 90, {ram: {0x02a6: 1}, observe: {store: program.debugSymbols.fineStore}});
  const palGaps = gapsFor(pal);
  assert.equal(palGaps.length, 6);
  const palSpread = Math.max(...palGaps) - Math.min(...palGaps);
  assert.ok(palSpread < 4000, 'PAL steps differ by ' + palSpread + ' cycles');
  for (const gap of palGaps) {
    assert.ok(Math.abs(gap - 5 * frameCycles) < 4000, 'PAL step was ' + gap + ' cycles');
  }
});

function windowColors(shot, columns, rows) {
  const offset = Math.floor((25 - rows) / 2) * 40 + Math.floor((40 - columns) / 2);
  const colors = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) colors.push(shot.colors[offset + y * 40 + x]);
  }
  return colors;
}

test('up-left and down-right copy color once, so a 16 by 16 picture still glides', () => {
  assert.equal(borderShiftCycles(16, 16, -1, -1), (256 + 16) * 8);
  assert.equal(borderShiftCycles(16, 16, 1, 1), (256 + 16) * 8);
  assert.ok(borderShiftCycles(16, 16, -1, -1) <= BORDER_SHIFT_LIMIT);
  assert.ok(borderShiftCycles(16, 16, 1, 1) <= BORDER_SHIFT_LIMIT);
  for (const direction of ['up-left', 'down-right']) {
    const frames = scrollFrames(direction, 16, 16).map(frame => ({...frame, durationMs: 750}));
    const plan = planFineScroll({frames, columns: 16, rows: 16, direction});
    assert.equal(plan.pixelStep, 1, direction);
    const program = createC64AdaptiveProgram({
      columns: 16, rows: 16, background: 6, ink: 14, repetitions: 1, frames, charset: 0,
      fineScroll: {direction, effect: 'scroll-diagonal'},
    });
    assert.equal(program.diagnostics.renderer, 'fine-scroll', direction);
    assert.equal(program.diagnostics.scrollStep, 1, direction);
  }
});

test('a diagonal commit moves glyphs and inks together', () => {
  for (const direction of ['up-left', 'down-right']) {
    const frames = scrollFrames(direction, 4, 4);
    const program = createC64AdaptiveProgram({
      columns: 4, rows: 4, background: 6, ink: 14, repetitions: 1, frames, charset: 0,
      fineScroll: {direction, effect: 'scroll-diagonal'},
    });
    assert.equal(program.diagnostics.renderer, 'fine-scroll');
    const result = emulate(program.bytes, 40);
    const shots = result.snapshots;
    assert.ok(shots.length >= 2, direction);
    assert.deepEqual(windowCells(shots[0], 4, 4), frames[0].cells);
    assert.deepEqual(windowColors(shots[0], 4, 4), frames[0].inks);
    assert.equal(shots[0].registers[3] & 7, 0);
    assert.equal(shots[0].registers[2] & 7, 0);
    assert.deepEqual(windowCells(shots[1], 4, 4), frames[1].cells, direction);
    assert.deepEqual(windowColors(shots[1], 4, 4), frames[1].inks, direction);
    if (direction === 'up-left') {
      assert.equal(shots[1].registers[3] & 7, 7);
      assert.equal(shots[1].registers[2] & 7, 7);
    } else {
      assert.equal(shots[1].registers[3] & 7, 0);
      assert.equal(shots[1].registers[2] & 7, 0);
    }
  }
});

test('a 16 by 16 up-left color move still starts in the bottom border', () => {
  const frames = scrollFrames('up-left', 16, 16).map(frame => ({...frame, durationMs: 750}));
  const program = createC64AdaptiveProgram({
    columns: 16, rows: 16, background: 6, ink: 14, repetitions: 1, frames, charset: 0,
    fineScroll: {direction: 'up-left', effect: 'scroll-diagonal'},
  });
  const result = emulate(program.bytes, 80, {
    observe: {blank: program.debugSymbols.blankNegative, store: program.debugSymbols.fineStore},
  });
  assert.ok(result.observations.blank.length >= 1);
  for (const hit of result.observations.blank) {
    const line = Math.floor(hit.cycles / 63) % 312;
    assert.ok(line >= 251, 'color move starts in the bottom border, saw line ' + line);
    const store = result.observations.store.find(item => item.cycles > hit.cycles);
    assert.ok(store, 'scroll register follows the color move');
    assert.ok(store.cycles - hit.cycles < BORDER_SHIFT_LIMIT);
    const storeLine = Math.floor(store.cycles / 63) % 312;
    const storeInBlank = storeLine >= 251 || storeLine < 48;
    assert.ok(storeInBlank, 'scroll register stays in that blank, saw line ' + storeLine);
  }
});

test('a 16 by 16 horizontal scroll still glides', () => {
  const frames = scrollFrames('left', 16, 16).map(frame => ({...frame, durationMs: 250}));
  const program = createC64AdaptiveProgram({
    columns: 16, rows: 16, background: 6, ink: 14, repetitions: 1, frames, charset: 0,
    fineScroll: {direction: 'left', effect: 'scroll-x'},
  });
  assert.equal(program.diagnostics.renderer, 'fine-scroll');
  assert.ok(borderShiftCycles(16, 16, -1, 0) <= BORDER_SHIFT_LIMIT);
});
