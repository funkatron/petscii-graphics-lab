/** VIC fine scroll for Scroll movement. GIF frames stay whole cells; the PRG glides 0–7 pixels between them. */

import {MACHINE} from './machine-modes.js';
import {assemble, basicSysStub, centeredScreenOffset, cumulativeJiffies} from './c64-player-asm.js';

const PAL_CYCLES_PER_JIFFY = 985248 / 60;

/** Eight waits that add up to `total` jiffies. Null when a pixel cannot have its own jiffy. */
export function splitPhaseTicks(total) {
  if (!Number.isInteger(total) || total < 8) return null;
  const base = Math.floor(total / 8);
  const extra = total % 8;
  const parts = [];
  for (let index = 0; index < 8; index++) {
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

function axisCost(horizontal, columns, rows) {
  const perCell = horizontal ? 45 : 80;
  return columns * rows * 2 * perCell + (horizontal ? 80 : 120);
}

/**
 * One step per sampled frame. The step's shift is the move into the next frame, wrapping to frame 0.
 * Negative axes hard-scroll after the first pixel wait. Positive axes hard-scroll after the eighth.
 */
export function planFineScroll({frames, columns, rows, direction}) {
  if (!Array.isArray(frames) || frames.length < 2) throw Error('Fine scroll: needs at least two frames');
  const wanted = hintVector(direction || 'left');
  const ticks = cumulativeJiffies(frames, 'Fine scroll');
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
    const parts = splitPhaseTicks(ticks[index]);
    if (!parts) throw Error('Fine scroll: frame shorter than 8 jiffies');
    steps.push({flags: flagsFor(shift), parts, shift});
  }
  let worst = 0;
  for (let index = 0; index < steps.length; index++) {
    const flags = steps[index].flags;
    let negative = 0;
    let positive = 0;
    if ((flags & 1) && (flags & 4)) negative += axisCost(true, columns, rows);
    if ((flags & 2) && (flags & 8)) negative += axisCost(false, columns, rows);
    if ((flags & 1) && !(flags & 4)) positive += axisCost(true, columns, rows);
    if ((flags & 2) && !(flags & 8)) positive += axisCost(false, columns, rows);
    if (negative > 0) worst = Math.max(worst, negative / (steps[index].parts[1] * PAL_CYCLES_PER_JIFFY));
    const nextParts = steps[(index + 1) % steps.length].parts;
    if (positive > 0) worst = Math.max(worst, positive / (nextParts[0] * PAL_CYCLES_PER_JIFFY));
  }
  return {steps, ticks, worstUpdateRatio: worst};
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

function emitFinePlayer({asm, c128, registers, vicMem, background, ink, repetitions, columns, rows, offset, steps, picture}) {
  const {emit, label, abs, branch, immLabel} = asm;
  for (let z = 0xfb; z <= 0xfe; z++) emit(0xa5, z, 0x48);
  for (const address of registers) {
    abs(0xad, address);
    emit(0x48);
  }
  emit(0xd8);
  if (c128) {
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
  emit(0xa5, 0xa2);
  abs(0x8d, 'lastTick');
  label('restart');
  immLabel(0xa9, 'tickTable');
  abs(0x8d, 'phaseLo');
  immLabel(0xa9, 'tickTable', true);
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
  abs(0x20, 'waitDelay');
  abs(0xad, 'phase');
  branch(0xd0, 'skipNeg');
  abs(0x20, 'shiftNegative');
  label('skipNeg');
  abs(0xee, 'phase');
  abs(0xad, 'phase');
  emit(0xc9, 8);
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
  for (const address of [...registers].reverse()) {
    emit(0x68);
    abs(0x8d, address);
  }
  for (let z = 0xfe; z >= 0xfb; z--) emit(0x68, 0x85, z);
  emit(0xa9, 147);
  abs(0x20, 0xffd2);
  emit(0x60);

  label('waitDelay');
  abs(0x20, 0xffe1);
  branch(0xd0, 'clock');
  // waitDelay is a subroutine. Drop its return address before the shared exit.
  emit(0x68, 0x68);
  abs(0x4c, 'exit');
  label('clock');
  emit(0xa5, 0xa2);
  abs(0xcd, 'lastTick');
  branch(0xf0, 'waitDelay');
  abs(0xee, 'lastTick');
  abs(0xad, 'delay');
  branch(0xd0, 'decrement');
  abs(0xce, 'delayHigh');
  label('decrement');
  abs(0xce, 'delay');
  abs(0xad, 'delay');
  abs(0x0d, 'delayHigh');
  branch(0xd0, 'waitDelay');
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
  emit(0xa9, 0x08);
  abs(0x8d, 0xd016);
  emit(0xa9, 0x18);
  abs(0x8d, 0xd011);
  emit(0x60);

  label('applyFine');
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
  emit(0xa9, 8);
  emit(0x38);
  abs(0xed, 'phase');
  abs(0x8d, 'xFine');
  branch(0xd0, 'fineY');
  label('fineXPos');
  abs(0xad, 'phase');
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
  emit(0xa9, 8);
  emit(0x38);
  abs(0xed, 'phase');
  abs(0x8d, 'yFine');
  branch(0xd0, 'fineStore');
  label('fineYPos');
  abs(0xad, 'phase');
  abs(0x8d, 'yFine');
  label('fineStore');
  emit(0xa9, 0x08);
  abs(0x0d, 'xFine');
  abs(0x8d, 0xd016);
  emit(0xa9, 0x18);
  abs(0x0d, 'yFine');
  abs(0x8d, 0xd011);
  emit(0x60);

  label('shiftNegative');
  abs(0xad, 'curFlags');
  emit(0x29, 0x05);
  emit(0xc9, 0x05);
  branch(0xd0, 'shiftNegY');
  abs(0x20, 'shiftLeftBoth');
  label('shiftNegY');
  abs(0xad, 'curFlags');
  emit(0x29, 0x0a);
  emit(0xc9, 0x0a);
  branch(0xd0, 'shiftNegDone');
  abs(0x20, 'shiftUpBoth');
  label('shiftNegDone');
  emit(0x60);

  label('shiftPositive');
  abs(0xad, 'curFlags');
  emit(0x29, 0x05);
  emit(0xc9, 0x01);
  branch(0xd0, 'shiftPosY');
  abs(0x20, 'shiftRightBoth');
  label('shiftPosY');
  abs(0xad, 'curFlags');
  emit(0x29, 0x0a);
  emit(0xc9, 0x02);
  branch(0xd0, 'shiftPosDone');
  abs(0x20, 'shiftDownBoth');
  label('shiftPosDone');
  emit(0x60);

  label('shiftLeftBoth');
  emit(0xa9, 0);
  abs(0x8d, 'plane');
  abs(0x20, 'shiftLeftPlane');
  emit(0xa9, 1);
  abs(0x8d, 'plane');
  abs(0x20, 'shiftLeftPlane');
  emit(0x60);
  label('shiftRightBoth');
  emit(0xa9, 0);
  abs(0x8d, 'plane');
  abs(0x20, 'shiftRightPlane');
  emit(0xa9, 1);
  abs(0x8d, 'plane');
  abs(0x20, 'shiftRightPlane');
  emit(0x60);
  label('shiftUpBoth');
  emit(0xa9, 0);
  abs(0x8d, 'plane');
  abs(0x20, 'shiftUpPlane');
  emit(0xa9, 1);
  abs(0x8d, 'plane');
  abs(0x20, 'shiftUpPlane');
  emit(0x60);
  label('shiftDownBoth');
  emit(0xa9, 0);
  abs(0x8d, 'plane');
  abs(0x20, 'shiftDownPlane');
  emit(0xa9, 1);
  abs(0x8d, 'plane');
  abs(0x20, 'shiftDownPlane');
  emit(0x60);

  label('shiftLeftPlane');
  abs(0x20, 'loadBase');
  abs(0xad, 'rows');
  abs(0x8d, 'rowsLeft');
  label('shiftLeftRow');
  abs(0x20, 'shiftRowLeft');
  abs(0x20, 'add40');
  abs(0xce, 'rowsLeft');
  branch(0xd0, 'shiftLeftRow');
  emit(0x60);
  label('shiftRightPlane');
  abs(0x20, 'loadBase');
  abs(0xad, 'rows');
  abs(0x8d, 'rowsLeft');
  label('shiftRightRow');
  abs(0x20, 'shiftRowRight');
  abs(0x20, 'add40');
  abs(0xce, 'rowsLeft');
  branch(0xd0, 'shiftRightRow');
  emit(0x60);

  label('shiftRowLeft');
  emit(0xa0, 0, 0xb1, 0xfb);
  abs(0x8d, 'wrap');
  abs(0xae, 'columns');
  emit(0xca);
  branch(0xf0, 'shiftRowLeftPlace');
  label('shiftRowLeftMove');
  emit(0xc8, 0xb1, 0xfb, 0x88, 0x91, 0xfb, 0xc8, 0xca);
  branch(0xd0, 'shiftRowLeftMove');
  label('shiftRowLeftPlace');
  abs(0xad, 'wrap');
  emit(0x91, 0xfb, 0x60);

  label('shiftRowRight');
  abs(0xac, 'columns');
  emit(0x88, 0xb1, 0xfb);
  abs(0x8d, 'wrap');
  emit(0xc0, 0);
  branch(0xf0, 'shiftRowRightPlace');
  label('shiftRowRightMove');
  emit(0x88, 0xb1, 0xfb, 0xc8, 0x91, 0xfb, 0x88);
  branch(0xd0, 'shiftRowRightMove');
  label('shiftRowRightPlace');
  abs(0xad, 'wrap');
  emit(0xa0, 0, 0x91, 0xfb, 0x60);

  label('add40');
  emit(0x18, 0xa5, 0xfb, 0x69, 40, 0x85, 0xfb, 0xa5, 0xfc, 0x69, 0, 0x85, 0xfc, 0x60);
  label('sub40');
  emit(0x38, 0xa5, 0xfb, 0xe9, 40, 0x85, 0xfb, 0xa5, 0xfc, 0xe9, 0, 0x85, 0xfc, 0x60);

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

  label('shiftUpPlane');
  emit(0xa9, 0);
  abs(0x8d, 'colIndex');
  label('shiftUpCol');
  abs(0x20, 'loadBase');
  emit(0x18, 0xa5, 0xfb);
  abs(0x6d, 'colIndex');
  emit(0x85, 0xfb, 0xa5, 0xfc, 0x69, 0, 0x85, 0xfc);
  emit(0xa0, 0, 0xb1, 0xfb);
  abs(0x8d, 'wrap');
  abs(0xad, 'rows');
  abs(0x8d, 'rowsLeft');
  label('shiftUpMove');
  abs(0xad, 'rowsLeft');
  emit(0xc9, 2);
  branch(0x90, 'shiftUpPlace');
  emit(0x18, 0xa5, 0xfb, 0x69, 40, 0x85, 0xfd, 0xa5, 0xfc, 0x69, 0, 0x85, 0xfe);
  emit(0xa0, 0, 0xb1, 0xfd, 0x91, 0xfb);
  emit(0xa5, 0xfd, 0x85, 0xfb, 0xa5, 0xfe, 0x85, 0xfc);
  abs(0xce, 'rowsLeft');
  branch(0xd0, 'shiftUpMove');
  label('shiftUpPlace');
  abs(0xad, 'wrap');
  emit(0xa0, 0, 0x91, 0xfb);
  abs(0xee, 'colIndex');
  abs(0xad, 'colIndex');
  abs(0xcd, 'columns');
  branch(0xd0, 'shiftUpCol');
  emit(0x60);

  label('shiftDownPlane');
  emit(0xa9, 0);
  abs(0x8d, 'colIndex');
  label('shiftDownCol');
  abs(0x20, 'loadBase');
  emit(0x18, 0xa5, 0xfb);
  abs(0x6d, 'colIndex');
  emit(0x85, 0xfb, 0xa5, 0xfc, 0x69, 0, 0x85, 0xfc);
  abs(0xad, 'rows');
  abs(0x8d, 'rowsLeft');
  label('shiftDownWalk');
  abs(0xad, 'rowsLeft');
  emit(0xc9, 1);
  branch(0xf0, 'shiftDownReady');
  abs(0x20, 'add40');
  abs(0xce, 'rowsLeft');
  branch(0xd0, 'shiftDownWalk');
  label('shiftDownReady');
  emit(0xa0, 0, 0xb1, 0xfb);
  abs(0x8d, 'wrap');
  abs(0xad, 'rows');
  abs(0x8d, 'rowsLeft');
  label('shiftDownMove');
  abs(0xad, 'rowsLeft');
  emit(0xc9, 2);
  branch(0x90, 'shiftDownPlace');
  emit(0x38, 0xa5, 0xfb, 0xe9, 40, 0x85, 0xfd, 0xa5, 0xfc, 0xe9, 0, 0x85, 0xfe);
  emit(0xa0, 0, 0xb1, 0xfd, 0x91, 0xfb);
  emit(0xa5, 0xfd, 0x85, 0xfb, 0xa5, 0xfe, 0x85, 0xfc);
  abs(0xce, 'rowsLeft');
  branch(0xd0, 'shiftDownMove');
  label('shiftDownPlace');
  abs(0xad, 'wrap');
  emit(0xa0, 0, 0x91, 0xfb);
  abs(0xee, 'colIndex');
  abs(0xad, 'colIndex');
  abs(0xcd, 'columns');
  branch(0xd0, 'shiftDownCol');
  emit(0x60);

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

  for (const name of ['remaining', 'lastTick', 'delay', 'delayHigh', 'phase', 'phaseLo', 'phaseHi', 'flagLo', 'flagHi', 'leftLo', 'leftHi', 'curFlags', 'plane', 'rowsLeft', 'colIndex', 'wrap', 'fill', 'xFine', 'yFine']) {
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
  label('tickTable');
  for (const step of steps) {
    for (const part of step.parts) emit(part & 255, part >> 8);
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
  if (c128) registers.push(0x00d8, 0x0a2c);
  const vicMem = charset ? 0x17 : 0x15;
  const offset = centeredScreenOffset(columns, rows);
  const program = assemble(entry, (asm) => emitFinePlayer({
    asm, c128, registers, vicMem, background, ink, repetitions, columns, rows, offset, steps: plan.steps, picture,
  }));
  const body = [...stub, ...program.bytes];
  const limit = c128 ? 58109 : 38911;
  return {
    bytes: Uint8Array.from([origin & 255, origin >> 8, ...body]),
    diagnostics: {
      machine,
      renderer: 'fine-scroll',
      programBytes: body.length,
      memoryLimit: limit,
      worstUpdateRatio: plan.worstUpdateRatio,
      playerBytes: body.length,
    },
    durationTicks: plan.ticks.reduce((sum, ticks) => sum + ticks, 0),
    frameCount: input.frames.length,
    debugSymbols: {entry, exit: program.labels.exit, hold: program.labels.hold},
  };
}
