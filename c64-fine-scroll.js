/** VIC fine scroll for Scroll movement. GIF frames stay whole cells. The PRG glides one pixel
 * when every cell has eight jiffies, or hops four pixels when a cell has at least two.
 * Every step in the loop stays up for the same number of television frames. PAL and NTSC
 * each have their own count, chosen from the KERNAL's PAL flag, so a 60 Hz jiffy wait cannot add a frame.
 * The cell move is prepared on a spare screen. The color move starts in the bottom border, where the
 * rest of the blank is long enough to finish it. Scroll-register writes also stay in the blank.
 */

import {C128_VIEWS} from './native-memory.js';
import {MACHINE} from './machine-modes.js';
import {assemble, basicSysStub, centeredScreenOffset, cumulativeJiffies} from './c64-player-asm.js';

const PAL_CYCLES_PER_JIFFY = 985248 / 60;
// $02A6 on a C128 is part of a KERNAL routine and reads 0 on both models.
const C64_PAL_FLAG = 0x02a6;
const C128_PAL_FLAG = 0x0a03;

/**
 * Display frames for one equal step.
 * The jiffy clock is 60 Hz and a PAL picture is 50 Hz, so a jiffy wait can
 * show an extra frame. Rounding onto one count keeps every step the same length.
 */
export function evenFrameHold(totalJiffies, stepCount, framesPerSecond) {
  const exact = totalJiffies * framesPerSecond / 60;
  let perStep = Math.round(exact / stepCount);
  if (perStep < 1) perStep = 1;
  if (perStep > 65535) perStep = 65535;
  return perStep;
}

/** One hold for every step in the loop, so a 5-jiffy cell and a 6-jiffy cell match. */
export function loopFrameHold(ticks, phaseCount, framesPerSecond) {
  let total = 0;
  for (const tick of ticks) total += tick;
  return evenFrameHold(total, ticks.length * phaseCount, framesPerSecond);
}

/** `count` waits that add up to `total` jiffies. Null when a step cannot have its own jiffy. */
export function splitPhaseTicks(total, count = 8) {
  if (!Number.isInteger(total) || !Number.isInteger(count) || count < 1 || total < count) return null;
  const base = Math.floor(total / count);
  const extra = total % count;
  const parts = [];
  for (let index = 0; index < count; index++) {
    parts.push(base + (index < extra ? 1 : 0));
  }
  return parts;
}

function hintVector(direction) {
  let dx = 0;
  if (String(direction).endsWith('right')) dx = 1;
  else if (String(direction).endsWith('left')) dx = -1;
  let dy = 0;
  if (String(direction).startsWith('down')) dy = 1;
  else if (String(direction).startsWith('up')) dy = -1;
  return {dx, dy};
}

function cellKey(frame, index) {
  const glyph = frame.cells[index] === '' ? 32 : frame.cells[index];
  return glyph + ':' + frame.inks[index];
}

function sameShift(prev, next, columns, rows, dx, dy) {
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const sx = (x - dx + columns) % columns;
      const sy = (y - dy + rows) % rows;
      if (cellKey(next, y * columns + x) !== cellKey(prev, sy * columns + sx)) return false;
    }
  }
  return true;
}

function signsAgree(shift, wanted) {
  if (wanted.dx === 0 && shift.dx !== 0) return false;
  if (wanted.dx !== 0 && shift.dx !== 0 && shift.dx !== wanted.dx) return false;
  if (wanted.dy === 0 && shift.dy !== 0) return false;
  if (wanted.dy !== 0 && shift.dy !== 0 && shift.dy !== wanted.dy) return false;
  return true;
}

function pickShift(candidates, wanted) {
  for (const shift of candidates) {
    if (shift.dx === wanted.dx && shift.dy === wanted.dy) return shift;
  }
  const signed = [];
  for (const shift of candidates) {
    if (shift.dx === 0 && shift.dy === 0) continue;
    if (signsAgree(shift, wanted)) signed.push(shift);
  }
  if (signed.length === 1) return signed[0];
  for (const shift of candidates) {
    if (shift.dx === 0 && shift.dy === 0) return shift;
  }
  if (candidates.length === 1) return candidates[0];
  return null;
}

function flagsFor(shift) {
  let flags = 0;
  if (shift.dx !== 0) flags |= 1;
  if (shift.dy !== 0) flags |= 2;
  if (shift.dx < 0) flags |= 4;
  if (shift.dy < 0) flags |= 8;
  return flags;
}

/** Unrolled character or color copy for one commit, plus a small call overhead. */
function updateCycles(columns, rows, flags) {
  const negative = commitVector(flags, true);
  const positive = commitVector(flags, false);
  const cycles = Math.max(
    borderShiftCycles(columns, rows, negative.dx, negative.dy),
    borderShiftCycles(columns, rows, positive.dx, positive.dy),
  );
  return cycles + 40;
}

/**
 * Color-move cycles that must finish in the vertical blank.
 * Each cell is an unrolled LDA/STA (8 cycles) on color RAM only. A diagonal is one
 * walk of that window, the same order of size as a single axis, not two passes.
 * The spare screen is filled during the pixel wait, then revealed by a bank switch.
 * The color move starts at raster 251 or later. Worst case that is the last bottom-border
 * line, so only the top border remains: 51 lines × 65 NTSC cycles = 3315. The scroll-register
 * write needs the rest, so the color move stays under this limit.
 */
export const BORDER_SHIFT_LIMIT = 2800;

function greatestDivisor(a, b) {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const next = x % y;
    x = y;
    y = next;
  }
  return x;
}

function leastCommonMultiple(a, b) {
  if (a === 0 || b === 0) return 0;
  return Math.abs(a * b) / greatestDivisor(a, b);
}

/** The hard-scroll applied at this commit. Negative commits run after pixel 0; positive after pixel 7. */
export function commitVector(flags, negative) {
  let dx = 0;
  let dy = 0;
  if (negative) {
    if ((flags & 5) === 5) dx = -1;
    if ((flags & 0x0a) === 0x0a) dy = -1;
  } else {
    if ((flags & 5) === 1) dx = 1;
    if ((flags & 0x0a) === 2) dy = 1;
  }
  return {dx, dy};
}

export function borderShiftCycles(columns, rows, dx, dy) {
  if (dx === 0 && dy === 0) return 0;
  const cells = columns * rows;
  if (dx !== 0 && dy !== 0) {
    const across = columns / greatestDivisor(dx, columns);
    const down = rows / greatestDivisor(dy, rows);
    const cycleLength = leastCommonMultiple(across, down);
    const cycles = cells / cycleLength;
    // One saved byte per cycle, then a move for every cell.
    return (cells + cycles) * 8;
  }
  return cells * 8;
}

function uniqueCommits(steps, negative) {
  const map = new Map();
  for (const step of steps) {
    const vector = commitVector(step.flags, negative);
    if (vector.dx === 0 && vector.dy === 0) continue;
    map.set(vector.dx + ':' + vector.dy, vector);
  }
  return [...map.values()];
}

/**
 * One step per sampled frame. The step's shift is the move into the next frame, wrapping to frame 0.
 * Eight jiffies glide one pixel. Two to seven jiffies hop four pixels for the whole loop.
 * Every step in the loop is held for the same number of display frames.
 * Negative axes hard-scroll after the first pixel wait. Positive axes hard-scroll after the last.
 */
export function planFineScroll({frames, columns, rows, direction}) {
  if (!Array.isArray(frames) || frames.length < 2) throw Error('Fine scroll: needs at least two frames');
  const wanted = hintVector(direction || 'left');
  const ticks = cumulativeJiffies(frames, 'Fine scroll');
  let pixelStep = 1;
  for (const tick of ticks) {
    if (tick < 8) pixelStep = 4;
  }
  if (pixelStep === 4) {
    for (const tick of ticks) {
      if (tick < 2) throw Error('Fine scroll: frame shorter than 2 jiffies');
    }
  }
  let phaseCount = 8;
  if (pixelStep === 4) phaseCount = 2;
  const frameHold = {
    ntsc: loopFrameHold(ticks, phaseCount, 60),
    pal: loopFrameHold(ticks, phaseCount, 50),
  };
  const steps = [];
  for (let index = 0; index < frames.length; index++) {
    const next = frames[(index + 1) % frames.length];
    const candidates = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (sameShift(frames[index], next, columns, rows, dx, dy)) candidates.push({dx, dy});
      }
    }
    const shift = pickShift(candidates, wanted);
    if (!shift) throw Error('Fine scroll: frames are not a one-cell scroll');
    const parts = splitPhaseTicks(ticks[index], phaseCount);
    if (!parts) throw Error('Fine scroll: frame shorter than ' + phaseCount + ' jiffies');
    steps.push({flags: flagsFor(shift), parts, shift, frameHold});
  }
  let worst = 0;
  for (const step of steps) {
    const budget = Math.min(...step.parts);
    const ratio = updateCycles(columns, rows, step.flags) / (budget * PAL_CYCLES_PER_JIFFY);
    if (ratio > worst) worst = ratio;
  }
  for (const step of steps) {
    const negative = commitVector(step.flags, true);
    const positive = commitVector(step.flags, false);
    if (borderShiftCycles(columns, rows, negative.dx, negative.dy) > BORDER_SHIFT_LIMIT) {
      throw Error('Fine scroll: shift does not fit the vertical blank');
    }
    if (borderShiftCycles(columns, rows, positive.dx, positive.dy) > BORDER_SHIFT_LIMIT) {
      throw Error('Fine scroll: shift does not fit the vertical blank');
    }
  }
  return {steps, ticks, worstUpdateRatio: worst, pixelStep};
}

function pictureOf(frame, columns, rows) {
  if (!frame || frame.cells.length !== columns * rows || frame.inks.length !== columns * rows) {
    throw Error('Fine scroll: invalid frame dimensions');
  }
  const glyphs = [];
  const colors = [];
  for (let index = 0; index < frame.cells.length; index++) {
    const glyph = frame.cells[index];
    if (glyph === '') glyphs.push(32);
    else if (!Number.isInteger(glyph) || glyph < 0 || glyph > 255) throw Error('Fine scroll: glyphs must be ROM screen codes');
    else glyphs.push(glyph);
    const ink = frame.inks[index];
    if (!Number.isInteger(ink) || ink < 0 || ink > 15) throw Error('Fine scroll: invalid cell colors');
    colors.push(ink);
  }
  return {glyphs, colors};
}

// The player reads its spare screen at $8400, which is under ROM when a C128 program starts. Programs end before it.
const C128_VIEW = C128_VIEWS[1];
function emitFinePlayer({asm, c128, registers, vicMem, background, ink, repetitions, columns, rows, offset, steps, picture, pixelStep}) {
  const {emit, label, abs, branch, immLabel} = asm;
  const lowScreen = 0x400 + offset;
  const highScreen = 0x8400 + offset;
  const colorBase = 0xd800 + offset;
  let phaseCount = 8;
  if (pixelStep === 4) phaseCount = 2;
  function emitScaleA() {
    if (pixelStep === 4) emit(0x0a, 0x0a);
  }

  function emitLoadAbs(address) {
    emit(0xad, address & 255, (address >> 8) & 255);
  }
  function emitStoreAbs(address) {
    emit(0x8d, address & 255, (address >> 8) & 255);
  }
  function emitLoadWrap() {
    abs(0xad, 'wrap');
  }
  function emitStoreWrap() {
    abs(0x8d, 'wrap');
  }
  function emitMatch(vector, negative, miss) {
    abs(0xad, 'curFlags');
    emit(0x29, 0x05);
    if (negative) {
      emit(0xc9, 0x05);
      if (vector.dx < 0) branch(0xd0, miss);
      else branch(0xf0, miss);
    } else {
      emit(0xc9, 0x01);
      if (vector.dx > 0) branch(0xd0, miss);
      else branch(0xf0, miss);
    }
    abs(0xad, 'curFlags');
    emit(0x29, 0x0a);
    if (negative) {
      emit(0xc9, 0x0a);
      if (vector.dy < 0) branch(0xd0, miss);
      else branch(0xf0, miss);
    } else {
      emit(0xc9, 0x02);
      if (vector.dy > 0) branch(0xd0, miss);
      else branch(0xf0, miss);
    }
  }
  function emitCopyShift(src, dst, dx, dy) {
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < columns; x++) {
        const sx = (x - dx + columns) % columns;
        const sy = (y - dy + rows) % rows;
        emitLoadAbs(src + sy * 40 + sx);
        emitStoreAbs(dst + y * 40 + x);
      }
    }
  }
  function emitInPlaceLeft(base) {
    for (let y = 0; y < rows; y++) {
      const row = base + y * 40;
      emitLoadAbs(row);
      emitStoreWrap();
      for (let x = 1; x < columns; x++) {
        emitLoadAbs(row + x);
        emitStoreAbs(row + x - 1);
      }
      emitLoadWrap();
      emitStoreAbs(row + columns - 1);
    }
  }
  function emitInPlaceRight(base) {
    for (let y = 0; y < rows; y++) {
      const row = base + y * 40;
      emitLoadAbs(row + columns - 1);
      emitStoreWrap();
      for (let x = columns - 2; x >= 0; x--) {
        emitLoadAbs(row + x);
        emitStoreAbs(row + x + 1);
      }
      emitLoadWrap();
      emitStoreAbs(row);
    }
  }
  function emitInPlaceUp(base) {
    for (let x = 0; x < columns; x++) {
      emitLoadAbs(base + x);
      emitStoreWrap();
      for (let y = 0; y < rows - 1; y++) {
        emitLoadAbs(base + (y + 1) * 40 + x);
        emitStoreAbs(base + y * 40 + x);
      }
      emitLoadWrap();
      emitStoreAbs(base + (rows - 1) * 40 + x);
    }
  }
  function emitInPlaceDown(base) {
    for (let x = 0; x < columns; x++) {
      emitLoadAbs(base + (rows - 1) * 40 + x);
      emitStoreWrap();
      for (let y = rows - 2; y >= 0; y--) {
        emitLoadAbs(base + y * 40 + x);
        emitStoreAbs(base + (y + 1) * 40 + x);
      }
      emitLoadWrap();
      emitStoreAbs(base + x);
    }
  }
  function emitColorDiagonal(dx, dy) {
    const visited = new Set();
    const key = (x, y) => y * columns + x;
    const addr = (x, y) => colorBase + y * 40 + x;
    for (let startY = 0; startY < rows; startY++) {
      for (let startX = 0; startX < columns; startX++) {
        if (visited.has(key(startX, startY))) continue;
        let x = startX;
        let y = startY;
        emitLoadAbs(addr(x, y));
        emitStoreWrap();
        visited.add(key(x, y));
        let guard = 0;
        while (guard < columns * rows) {
          guard += 1;
          const sx = (x - dx + columns) % columns;
          const sy = (y - dy + rows) % rows;
          if (sx === startX && sy === startY) break;
          emitLoadAbs(addr(sx, sy));
          emitStoreAbs(addr(x, y));
          visited.add(key(sx, sy));
          x = sx;
          y = sy;
        }
        emitLoadWrap();
        emitStoreAbs(addr(x, y));
      }
    }
  }
  function emitColorShift(vector) {
    if (vector.dx !== 0 && vector.dy !== 0) {
      emitColorDiagonal(vector.dx, vector.dy);
      return;
    }
    if (vector.dx < 0) emitInPlaceLeft(colorBase);
    if (vector.dx > 0) emitInPlaceRight(colorBase);
    if (vector.dy < 0) emitInPlaceUp(colorBase);
    if (vector.dy > 0) emitInPlaceDown(colorBase);
  }
  function emitBuild(name, vectors, negative) {
    label(name);
    if (vectors.length === 0) {
      emit(0x60);
      return;
    }
    for (let index = 0; index < vectors.length; index++) {
      const vector = vectors[index];
      const miss = index === vectors.length - 1 ? name + 'Done' : name + 'Next' + index;
      emitMatch(vector, negative, miss);
      abs(0xad, 'frontBank');
      branch(0xd0, name + 'High' + index);
      abs(0x20, name + 'LowBody' + index);
      emit(0x60);
      label(name + 'High' + index);
      abs(0x20, name + 'HighBody' + index);
      emit(0x60);
      if (index !== vectors.length - 1) label(miss);
    }
    label(name + 'Done');
    emit(0x60);
    for (let index = 0; index < vectors.length; index++) {
      const vector = vectors[index];
      label(name + 'LowBody' + index);
      emitCopyShift(lowScreen, highScreen, vector.dx, vector.dy);
      emit(0x60);
      label(name + 'HighBody' + index);
      emitCopyShift(highScreen, lowScreen, vector.dx, vector.dy);
      emit(0x60);
    }
  }
  function emitPaint(name, vectors, negative, blankLabel) {
    label(name);
    if (vectors.length === 0) {
      emit(0x60);
      return;
    }
    for (let index = 0; index < vectors.length; index++) {
      const vector = vectors[index];
      const miss = index === vectors.length - 1 ? name + 'Done' : name + 'Next' + index;
      emitMatch(vector, negative, miss);
      abs(0x20, 'waitBottom');
      if (index === 0) label(blankLabel);
      abs(0x20, name + 'Color' + index);
      abs(0x20, 'flipBank');
      emit(0x60);
      if (index !== vectors.length - 1) label(miss);
    }
    label(name + 'Done');
    emit(0x60);
    for (let index = 0; index < vectors.length; index++) {
      label(name + 'Color' + index);
      emitColorShift(vectors[index]);
      emit(0x60);
    }
  }
  for (let z = 0xfb; z <= 0xfe; z++) emit(0xa5, z, 0x48);
  for (const address of registers) {
    abs(0xad, address);
    emit(0x48);
  }
  emit(0xd8);
  if (c128) {
    C128_VIEW.enter({emit, abs});
    emit(0xa9, 255);
    abs(0x8d, 0xd8);
  }
  abs(0xad, 0xdd02);
  emit(0x09, 3);
  abs(0x8d, 0xdd02);
  abs(0xad, 0xdd00);
  emit(0x09, 3);
  abs(0x8d, 0xdd00);
  const writes = [[0xd011, 0x18], [0xd016, 8], [0xd018, vicMem], [0xd020, background], [0xd021, background], [0xcc, 1], [0x0288, 4]];
  if (c128) writes.push([0x0a2c, vicMem]);
  for (const [address, value] of writes) {
    emit(0xa9, value);
    abs(0x8d, address);
  }
  emit(0xa9, 0, 0x85, 0xfb, 0xa9, 0x04, 0x85, 0xfc, 0xa9, 32);
  abs(0x8d, 'fill');
  abs(0x20, 'clearPlane');
  emit(0xa9, 0, 0x85, 0xfb, 0xa9, 0xd8, 0x85, 0xfc, 0xa9, ink);
  abs(0x8d, 'fill');
  abs(0x20, 'clearPlane');
  immLabel(0xa9, 'glyphs');
  emit(0x85, 0xfd);
  immLabel(0xa9, 'glyphs', true);
  emit(0x85, 0xfe);
  emit(0xa9, 0);
  abs(0x8d, 'plane');
  abs(0x20, 'loadBase');
  abs(0x20, 'copyWindow');
  // Spare screen at $8400. A VIC bank switch reveals it; the program itself stays in low RAM.
  emit(0xa9, 0, 0x85, 0xfb, 0xa9, 0x84, 0x85, 0xfc, 0xa9, 32);
  abs(0x8d, 'fill');
  abs(0x20, 'clearPlane');
  immLabel(0xa9, 'glyphs');
  emit(0x85, 0xfd);
  immLabel(0xa9, 'glyphs', true);
  emit(0x85, 0xfe);
  emit(0xa9, (0x8400 + offset) & 255, 0x85, 0xfb);
  emit(0xa9, ((0x8400 + offset) >> 8) & 255, 0x85, 0xfc);
  abs(0x20, 'copyWindow');
  immLabel(0xa9, 'colors');
  emit(0x85, 0xfd);
  immLabel(0xa9, 'colors', true);
  emit(0x85, 0xfe);
  emit(0xa9, 1);
  abs(0x8d, 'plane');
  abs(0x20, 'loadBase');
  abs(0x20, 'copyWindow');
  emit(0xa9, repetitions);
  abs(0x8d, 'remaining');
  // The KERNAL's flag is 0 on NTSC. Each machine holds a step for its own even frame count.
  abs(0xad, c128 ? C128_PAL_FLAG : C64_PAL_FLAG);
  branch(0xf0, 'useNtsc');
  immLabel(0xa9, 'palTable');
  abs(0x8d, 'tableLo');
  immLabel(0xa9, 'palTable', true);
  abs(0x8d, 'tableHi');
  abs(0x4c, 'restart');
  label('useNtsc');
  immLabel(0xa9, 'ntscTable');
  abs(0x8d, 'tableLo');
  immLabel(0xa9, 'ntscTable', true);
  abs(0x8d, 'tableHi');
  label('restart');
  abs(0xad, 'tableLo');
  abs(0x8d, 'phaseLo');
  abs(0xad, 'tableHi');
  abs(0x8d, 'phaseHi');
  immLabel(0xa9, 'flagTable');
  abs(0x8d, 'flagLo');
  immLabel(0xa9, 'flagTable', true);
  abs(0x8d, 'flagHi');
  emit(0xa9, steps.length & 255);
  abs(0x8d, 'leftLo');
  emit(0xa9, steps.length >> 8);
  abs(0x8d, 'leftHi');
  label('cell');
  abs(0x20, 'loadFlag');
  emit(0xa9, 0);
  abs(0x8d, 'phase');
  label('phaseLoop');
  abs(0x20, 'applyFine');
  abs(0x20, 'readTicks');
  abs(0x20, 'maybeBuild');
  abs(0x20, 'waitDelay');
  abs(0xad, 'phase');
  branch(0xd0, 'skipNeg');
  abs(0x20, 'shiftNegative');
  label('skipNeg');
  abs(0xee, 'phase');
  abs(0xad, 'phase');
  emit(0xc9, phaseCount);
  branch(0xd0, 'phaseLoop');
  abs(0x20, 'shiftPositive');
  abs(0xad, 'leftLo');
  branch(0xd0, 'decLowOnly');
  abs(0xce, 'leftHi');
  label('decLowOnly');
  abs(0xce, 'leftLo');
  abs(0xad, 'leftLo');
  abs(0x0d, 'leftHi');
  branch(0xd0, 'cell');
  abs(0xad, 'remaining');
  branch(0xf0, 'restart');
  abs(0xce, 'remaining');
  branch(0xd0, 'restart');
  abs(0x20, 'settle');
  abs(0x4c, 'hold');
  label('hold');
  abs(0x20, 0xffe1);
  branch(0xd0, 'hold');
  label('exit');
  abs(0x20, 'showBankZero');
  for (const address of [...registers].reverse()) {
    emit(0x68);
    abs(0x8d, address);
  }
  for (let z = 0xfe; z >= 0xfb; z--) emit(0x68, 0x85, z);
  emit(0xa9, 147);
  abs(0x20, 0xffd2);
  emit(0x60);

  // Count displayed frames. Each count runs from the picture through the next bottom border.
  label('waitDelay');
  abs(0xad, 'delay');
  abs(0x0d, 'delayHigh');
  branch(0xf0, 'waitDone');
  label('waitFrame');
  abs(0x20, 'leavePicture');
  abs(0x20, 'reachBottom');
  abs(0xad, 'delay');
  branch(0xd0, 'waitDecLow');
  abs(0xce, 'delayHigh');
  label('waitDecLow');
  abs(0xce, 'delay');
  abs(0xad, 'delay');
  abs(0x0d, 'delayHigh');
  branch(0xd0, 'waitFrame');
  label('waitDone');
  emit(0x60);
  label('leavePicture');
  abs(0x20, 0xffe1);
  branch(0xd0, 'pictureClock');
  emit(0x68, 0x68, 0x68, 0x68);
  abs(0x4c, 'exit');
  label('pictureClock');
  abs(0xad, 0xd011);
  branch(0x30, 'leavePicture');
  abs(0xad, 0xd012);
  emit(0xc9, 51);
  branch(0x90, 'leavePicture');
  emit(0xc9, 251);
  branch(0xb0, 'leavePicture');
  emit(0x60);
  label('reachBottom');
  abs(0x20, 0xffe1);
  branch(0xd0, 'bottomClock');
  emit(0x68, 0x68, 0x68, 0x68);
  abs(0x4c, 'exit');
  label('bottomClock');
  abs(0xad, 0xd011);
  branch(0x30, 'bottomHit');
  abs(0xad, 0xd012);
  emit(0xc9, 251);
  branch(0x90, 'reachBottom');
  label('bottomHit');
  emit(0x60);

  label('readTicks');
  abs(0xad, 'phaseLo');
  emit(0x85, 0xfb);
  abs(0xad, 'phaseHi');
  emit(0x85, 0xfc);
  emit(0xa0, 0, 0xb1, 0xfb);
  abs(0x8d, 'delay');
  emit(0xc8, 0xb1, 0xfb);
  abs(0x8d, 'delayHigh');
  emit(0x18);
  abs(0xad, 'phaseLo');
  emit(0x69, 2);
  abs(0x8d, 'phaseLo');
  abs(0xad, 'phaseHi');
  emit(0x69, 0);
  abs(0x8d, 'phaseHi');
  emit(0x60);

  label('loadFlag');
  abs(0xad, 'flagLo');
  emit(0x85, 0xfb);
  abs(0xad, 'flagHi');
  emit(0x85, 0xfc);
  emit(0xa0, 0, 0xb1, 0xfb);
  abs(0x8d, 'curFlags');
  emit(0x18);
  abs(0xad, 'flagLo');
  emit(0x69, 1);
  abs(0x8d, 'flagLo');
  abs(0xad, 'flagHi');
  emit(0x69, 0);
  abs(0x8d, 'flagHi');
  emit(0x60);

  label('settle');
  abs(0x20, 'waitBorder');
  emit(0xa9, 0x08);
  abs(0x8d, 0xd016);
  emit(0xa9, 0x18);
  abs(0x8d, 0xd011);
  emit(0x60);

  label('applyFine');
  abs(0x20, 'waitBorder');
  emit(0xa9, 0);
  abs(0x8d, 'xFine');
  abs(0x8d, 'yFine');
  abs(0xad, 'curFlags');
  emit(0x29, 1);
  branch(0xf0, 'fineY');
  abs(0xad, 'curFlags');
  emit(0x29, 4);
  branch(0xf0, 'fineXPos');
  abs(0xad, 'phase');
  branch(0xf0, 'fineY');
  emitScaleA();
  abs(0x8d, 'xFine');
  emit(0xa9, 8);
  emit(0x38);
  abs(0xed, 'xFine');
  abs(0x8d, 'xFine');
  branch(0xd0, 'fineY');
  label('fineXPos');
  abs(0xad, 'phase');
  emitScaleA();
  abs(0x8d, 'xFine');
  label('fineY');
  abs(0xad, 'curFlags');
  emit(0x29, 2);
  branch(0xf0, 'fineStore');
  abs(0xad, 'curFlags');
  emit(0x29, 8);
  branch(0xf0, 'fineYPos');
  abs(0xad, 'phase');
  branch(0xf0, 'fineStore');
  emitScaleA();
  abs(0x8d, 'yFine');
  emit(0xa9, 8);
  emit(0x38);
  abs(0xed, 'yFine');
  abs(0x8d, 'yFine');
  branch(0xd0, 'fineStore');
  label('fineYPos');
  abs(0xad, 'phase');
  emitScaleA();
  abs(0x8d, 'yFine');
  label('fineStore');
  emit(0xa9, 0x08);
  abs(0x0d, 'xFine');
  abs(0x8d, 0xd016);
  emit(0xa9, 0x18);
  abs(0x0d, 'yFine');
  abs(0x8d, 0xd011);
  emit(0x60);

  label('maybeBuild');
  abs(0xad, 'phase');
  branch(0xd0, 'maybeBuildPos');
  abs(0x20, 'buildNegative');
  emit(0x60);
  label('maybeBuildPos');
  emit(0xc9, phaseCount - 1);
  branch(0xd0, 'maybeBuildDone');
  abs(0x20, 'buildPositive');
  label('maybeBuildDone');
  emit(0x60);

  // A register write is only a few dozen cycles. Raster 0–47 leaves those cycles in the
  // top border. Raster 48–250 waits for the bottom border instead of slipping into the picture.
  label('waitBorder');
  abs(0xad, 0xd011);
  branch(0x30, 'waitBorderDone');
  abs(0xad, 0xd012);
  emit(0xc9, 48);
  branch(0x90, 'waitBorderDone');
  emit(0xc9, 251);
  branch(0x90, 'waitBorder');
  label('waitBorderDone');
  emit(0x60);

  // The color move is hundreds of cycles, so it starts at raster 251 or later and uses the
  // rest of the bottom border plus the top border. Starting in the top border runs into the picture.
  label('waitBottom');
  abs(0xad, 0xd011);
  branch(0x30, 'waitBottomDone');
  abs(0xad, 0xd012);
  emit(0xc9, 251);
  branch(0x90, 'waitBottom');
  label('waitBottomDone');
  emit(0x60);

  // Bank 0 ($0400) and bank 2 ($8400) share one $D018 value. Toggle $DD00 bit 1.
  label('flipBank');
  abs(0xad, 0xdd00);
  emit(0x49, 0x02);
  abs(0x8d, 0xdd00);
  abs(0xad, 'frontBank');
  emit(0x49, 0x01);
  abs(0x8d, 'frontBank');
  emit(0x60);

  label('showBankZero');
  abs(0xad, 'frontBank');
  branch(0xf0, 'showBankDone');
  emit(0xa9, 0, 0x85, 0xfb, 0xa9, 0x04, 0x85, 0xfc);
  emit(0xa9, 0, 0x85, 0xfd, 0xa9, 0x84, 0x85, 0xfe);
  emit(0xa2, 3);
  label('showBankPage');
  emit(0xa0, 0);
  label('showBankByte');
  emit(0xb1, 0xfd, 0x91, 0xfb, 0xc8);
  branch(0xd0, 'showBankByte');
  emit(0xe6, 0xfc, 0xe6, 0xfe, 0xca);
  branch(0xd0, 'showBankPage');
  emit(0xa0, 0);
  label('showBankTail');
  emit(0xc0, 232);
  branch(0xf0, 'showBankDone');
  emit(0xb1, 0xfd, 0x91, 0xfb, 0xc8);
  branch(0xd0, 'showBankTail');
  label('showBankDone');
  emit(0x60);

  emitBuild('buildNegative', uniqueCommits(steps, true), true);
  emitBuild('buildPositive', uniqueCommits(steps, false), false);
  emitPaint('shiftNegative', uniqueCommits(steps, true), true, 'blankNegative');
  emitPaint('shiftPositive', uniqueCommits(steps, false), false, 'blankPositive');

  label('add40');
  emit(0x18, 0xa5, 0xfb, 0x69, 40, 0x85, 0xfb, 0xa5, 0xfc, 0x69, 0, 0x85, 0xfc, 0x60);
  label('loadBase');
  abs(0xad, 'plane');
  branch(0xd0, 'loadColor');
  emit(0x18, 0xa9, 0);
  abs(0x6d, 'offsetLo');
  emit(0x85, 0xfb, 0xa9, 0x04);
  abs(0x6d, 'offsetHi');
  emit(0x85, 0xfc, 0x60);
  label('loadColor');
  emit(0x18, 0xa9, 0);
  abs(0x6d, 'offsetLo');
  emit(0x85, 0xfb, 0xa9, 0xd8);
  abs(0x6d, 'offsetHi');
  emit(0x85, 0xfc, 0x60);

  label('copyWindow');
  abs(0xad, 'rows');
  abs(0x8d, 'rowsLeft');
  label('copyWindowRow');
  emit(0xa0, 0);
  label('copyWindowByte');
  emit(0xb1, 0xfd, 0x91, 0xfb, 0xc8);
  abs(0xcc, 'columns');
  branch(0xd0, 'copyWindowByte');
  emit(0x18, 0xa5, 0xfd);
  abs(0x6d, 'columns');
  emit(0x85, 0xfd, 0xa5, 0xfe, 0x69, 0, 0x85, 0xfe);
  abs(0x20, 'add40');
  abs(0xce, 'rowsLeft');
  branch(0xd0, 'copyWindowRow');
  emit(0x60);

  label('clearPlane');
  emit(0xa2, 3);
  label('clearPage');
  emit(0xa0, 0);
  label('clearByte');
  abs(0xad, 'fill');
  emit(0x91, 0xfb, 0xc8);
  branch(0xd0, 'clearByte');
  emit(0xe6, 0xfc, 0xca);
  branch(0xd0, 'clearPage');
  emit(0xa0, 0);
  label('clearTail');
  emit(0xc0, 232);
  branch(0xf0, 'clearDone');
  abs(0xad, 'fill');
  emit(0x91, 0xfb, 0xc8);
  branch(0xd0, 'clearTail');
  label('clearDone');
  emit(0x60);

  for (const name of ['remaining', 'delay', 'delayHigh', 'phase', 'phaseLo', 'phaseHi', 'tableLo', 'tableHi', 'flagLo', 'flagHi', 'leftLo', 'leftHi', 'curFlags', 'plane', 'rowsLeft', 'colIndex', 'wrap', 'fill', 'xFine', 'yFine', 'frontBank']) {
    label(name);
    emit(0);
  }
  label('columns');
  emit(columns);
  label('rows');
  emit(rows);
  label('offsetLo');
  emit(offset & 255);
  label('offsetHi');
  emit(offset >> 8);
  label('flagTable');
  emit(...steps.map(step => step.flags));
  label('ntscTable');
  for (const step of steps) {
    for (let index = 0; index < phaseCount; index++) emit(step.frameHold.ntsc & 255, step.frameHold.ntsc >> 8);
  }
  label('palTable');
  for (const step of steps) {
    for (let index = 0; index < phaseCount; index++) emit(step.frameHold.pal & 255, step.frameHold.pal >> 8);
  }
  label('glyphs');
  emit(...picture.glyphs);
  label('colors');
  emit(...picture.colors);
}

export function createFineScrollProgram(input) {
  const machine = input.machine === MACHINE.C128 ? MACHINE.C128 : MACHINE.C64;
  if (input.machine && input.machine !== MACHINE.C64 && input.machine !== MACHINE.C128) {
    throw Error('Fine scroll: VIC machines only');
  }
  if (input.glyphBits !== undefined) throw Error('Fine scroll: ROM glyphs only');
  const columns = input.columns;
  const rows = input.rows;
  if (!Number.isInteger(columns) || !Number.isInteger(rows) || columns < 1 || rows < 1 || columns > 40 || rows > 25) {
    throw Error('Fine scroll: canvas must fit a 40 by 25 screen');
  }
  const background = input.background;
  const ink = input.ink;
  if (![background, ink].every(color => Number.isInteger(color) && color >= 0 && color < 16)) {
    throw Error('Fine scroll: invalid display settings');
  }
  const repetitions = input.repetitions ?? 0;
  if (!Number.isInteger(repetitions) || repetitions < 0 || repetitions > 100) throw Error('Fine scroll: invalid repetitions');
  const charset = input.charset ?? 0;
  if (charset !== 0 && charset !== 1) throw Error('Fine scroll: invalid character set');
  const direction = input.fineScroll && input.fineScroll.direction ? input.fineScroll.direction : 'left';
  const plan = planFineScroll({frames: input.frames, columns, rows, direction});
  const picture = pictureOf(input.frames[0], columns, rows);
  const c128 = machine === MACHINE.C128;
  const origin = c128 ? 0x1c01 : 0x0801;
  const {stub, entry} = basicSysStub(origin);
  const registers = [0xdd00, 0xdd02, 0xd011, 0xd016, 0xd018, 0xd020, 0xd021, 0x00cc, 0x0288];
  if (c128) registers.push(0x00d8, 0x0a2c, ...C128_VIEW.saved);
  const vicMem = charset ? 0x17 : 0x15;
  const offset = centeredScreenOffset(columns, rows);
  const program = assemble(entry, (asm) => emitFinePlayer({
    asm, c128, registers, vicMem, background, ink, repetitions, columns, rows, offset,
    steps: plan.steps, picture, pixelStep: plan.pixelStep,
  }));
  const body = [...stub, ...program.bytes];
  const programEnd = origin + body.length;
  if (origin < 0x87e8 && programEnd > 0x8400) throw Error('Fine scroll: program overlaps the spare screen');
  const limit = c128 ? 58109 : 38911;
  return {
    bytes: Uint8Array.from([origin & 255, origin >> 8, ...body]),
    diagnostics: {
      machine,
      renderer: 'fine-scroll',
      programBytes: body.length,
      memoryLimit: limit,
      worstUpdateRatio: plan.worstUpdateRatio,
      scrollStep: plan.pixelStep,
      playerBytes: body.length,
    },
    durationTicks: plan.ticks.reduce((sum, ticks) => sum + ticks, 0),
    frameCount: input.frames.length,
    debugSymbols: {
      entry,
      exit: program.labels.exit,
      hold: program.labels.hold,
      applyFine: program.labels.applyFine,
      fineStore: program.labels.fineStore,
      blankNegative: program.labels.blankNegative,
      blankPositive: program.labels.blankPositive,
    },
  };
}
