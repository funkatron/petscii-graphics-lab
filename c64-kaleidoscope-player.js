/**
 * C64 Kaleidoscope player: keeps one copy of the drawing (plus its mirrored copies) and builds every frame by
 * copying rows out of it, instead of storing each frame. A full 40 × 25 Kaleidoscope then fits in about 13 KB,
 * where the sampled replay player needs more than the C64's 38,911 bytes.
 *
 * Every Kaleidoscope frame is the drawing shifted by whole cells (wrapping) inside one segment, with the other
 * segments mirrored (kaleidoscope.js). The player never recomputes the animation: it checks each exported frame
 * against "the drawing shifted by (sx, sy)" and refuses unless every frame matches exactly, so it cannot drift
 * from the editor. Frame times come from the exported frames too.
 *
 * Data, each H rows of 2W bytes so a row can start at any shift without wrapping:
 *   GP  glyphs, forward          (top-left segment)
 *   GX  glyphs mirrored left↔right, stored reversed (top-right)
 *   GY  glyphs mirrored top↔bottom, forward          (bottom-left)
 *   GXY glyphs mirrored both ways, stored reversed   (bottom-right)
 *   CF  inks, forward;  CR  inks, reversed
 * Per frame the player keeps three offsets: forward column start, reversed column start and source row start.
 * Destination rows are fixed, so the row setup is unrolled and the copy loops patch their own operands.
 */
import {assemble, basicSysStub, centeredScreenOffset, cumulativeJiffies} from './c64-player-asm.js';
import {mirrorGlyph} from './glyph-mirror.js';
import {KALEIDO_LAYOUTS} from './kaleidoscope.js';
import {MACHINE} from './machine-modes.js';

const ORIGIN = 0x0801;
const C64_MEMORY_LIMIT = 38911;
const SCREEN = 0x0400;
const COLOR = 0xd800;
const BLANK = 32;
const PAL_CYCLES_PER_JIFFY = 985248 / 60;
// Badlines take about 1,000 of a frame's 19,656 cycles; budget against the rest.
const CPU_SHARE = 0.95;
const DISPLAY_REGISTERS = [0xdd00, 0xdd02, 0xd011, 0xd016, 0xd018, 0xd020, 0xd021, 0x00cc, 0x0288];
const FULL_SCREEN_PASSES = [0x000, 0x100, 0x200, 0x2e8];

/** Worst-case cycles of the parts of drawFrame, page crossings included. */
export const KALEIDOSCOPE_CYCLES = {
  frame: 40,
  row: 10,
  source: 26,
  dest: 12,
  call: 14,
  pairIteration: 47,
  singleIteration: 27,
};

/** Thrown when the animation is not a plain Kaleidoscope this player can draw; callers keep the other players. */
export class KaleidoscopeIneligible extends Error {}

function geometry(columns, rows, layout) {
  const mirrorX = layout !== 'stack';
  const mirrorY = layout !== 'sides';
  const segW = mirrorX ? Math.ceil(columns / 2) : columns;
  const segH = mirrorY ? Math.ceil(rows / 2) : rows;
  const hasBottom = (y) => mirrorY && rows - 1 - y >= segH;
  // A one-column canvas has no mirrored right half; a loop over zero columns would run 256 times.
  const hasRight = mirrorX && columns > segW;
  return {mirrorX, mirrorY, segW, segH, hasBottom, hasRight};
}

const screenCode = (cell) => (cell === '' ? BLANK : cell);

/** The four glyph variants and the ink of every source cell, as the player stores them. */
function variants(grid, inks, tables) {
  const make = (flipX, flipY) => grid.map((cell) => screenCode(mirrorGlyph(cell, flipX, flipY, tables)));
  const sets = {plain: make(false, false), x: make(true, false), y: make(false, true), xy: make(true, true)};
  for (const values of Object.values(sets)) {
    if (values.some((value) => !Number.isInteger(value) || value < 0 || value > 255)) {
      throw new KaleidoscopeIneligible('Kaleidoscope player needs glyphs from one character set');
    }
  }
  return {...sets, inks: inks.map((ink) => ink & 15)};
}

/** Screen code and ink at (x, y) when the drawing is shifted by (sx, sy), exactly as kaleidoscope.js draws it. */
function cellAt(v, columns, rows, geo, sx, sy, x, y) {
  const flipX = x >= geo.segW;
  const flipY = y >= geo.segH;
  const localX = flipX ? columns - 1 - x : x;
  const localY = flipY ? rows - 1 - y : y;
  const from = ((localY - sy + rows) % rows) * columns + ((localX - sx + columns) % columns);
  const glyphs = flipX ? (flipY ? v.xy : v.x) : (flipY ? v.y : v.plain);
  return [glyphs[from], v.inks[from]];
}

function frameMatches(frame, v, columns, rows, geo, sx, sy) {
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const i = y * columns + x;
      const [glyph, ink] = cellAt(v, columns, rows, geo, sx, sy, x, y);
      if (screenCode(frame.cells[i]) !== glyph || (frame.inks[i] & 15) !== ink) return false;
    }
  }
  return true;
}

/** The shift of every frame, or KaleidoscopeIneligible if one frame is not a shifted copy of the drawing. */
export function matchKaleidoscopeShifts(frames, v, columns, rows, geo) {
  const shifts = [];
  let last = [0, 0];
  for (const frame of frames) {
    let found = null;
    // Neighbouring frames usually move by one cell, so start the search next to the last shift.
    search: for (let dy = 0; dy < rows; dy++) {
      for (let dx = 0; dx < columns; dx++) {
        const sx = (last[0] + dx) % columns;
        const sy = (last[1] + dy) % rows;
        if (frameMatches(frame, v, columns, rows, geo, sx, sy)) {
          found = [sx, sy];
          break search;
        }
      }
    }
    if (!found) throw new KaleidoscopeIneligible('A frame is not a shifted copy of the drawing');
    shifts.push(found);
    last = found;
  }
  return shifts;
}

function rowBuffer(values, columns, rows, reversed) {
  const out = [];
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < 2 * columns; k++) {
      const c = reversed ? (columns - 1 - (k % columns) + columns) % columns : k % columns;
      out.push(values[r * columns + c]);
    }
  }
  return out;
}

/** Cycles drawFrame takes, from the counts in KALEIDOSCOPE_CYCLES. Every frame costs the same. */
export function kaleidoscopeFrameCycles(columns, rows, layout) {
  const geo = geometry(columns, rows, layout);
  const c = KALEIDOSCOPE_CYCLES;
  let cycles = c.frame;
  for (let y = 0; y < geo.segH; y++) {
    const pair = geo.hasBottom(y);
    const halves = [geo.segW, ...(geo.hasRight ? [columns - geo.segW] : [])];
    cycles += c.row;
    for (const width of halves) {
      cycles += (pair ? 4 : 2) * (c.source + c.dest) + c.call + width * (pair ? c.pairIteration : c.singleIteration);
    }
  }
  return cycles;
}

function emitPlayer(asm, plan) {
  const {emit, label, abs, branch} = asm;
  const {columns, rows, background, ink, charset, repetitions, frameCount, geo, offset, buffers} = plan;
  const lda = (value) => emit(0xa9, value & 255);
  const sta = (target) => abs(0x8d, target);

  for (const address of DISPLAY_REGISTERS) {
    abs(0xad, address);
    emit(0x48);
  }
  emit(0xd8);
  abs(0xad, 0xdd02);
  emit(0x09, 3);
  sta(0xdd02);
  abs(0xad, 0xdd00);
  emit(0x29, 3);
  sta(0xdd00);
  for (const [address, value] of [[0xd011, 0x1b], [0xd016, 8], [0xd018, charset ? 0x17 : 0x15],
    [0xd020, background], [0xd021, background], [0xcc, 1], [0x0288, 4]]) {
    lda(value);
    sta(address);
  }
  // Blank the whole screen once; drawFrame then rewrites every cell of the artwork each frame.
  emit(0xa2, 0);
  label('blank');
  lda(BLANK);
  for (const page of FULL_SCREEN_PASSES) abs(0x9d, SCREEN + page);
  lda(ink);
  for (const page of FULL_SCREEN_PASSES) abs(0x9d, COLOR + page);
  emit(0xe8);
  branch(0xd0, 'blank');
  lda(repetitions);
  sta('remaining');
  lda(0);
  sta('started');
  sta('frameIndex');
  abs(0x4c, 'frame');

  label('restart');
  lda(0);
  sta('frameIndex');
  label('frame');
  abs(0xae, 'frameIndex');
  abs(0xbd, 'tickLo');
  sta('delay');
  abs(0xbd, 'tickHi');
  sta('delayHigh');
  abs(0x20, 'drawFrame');
  label('frameReady');
  abs(0xad, 'started');
  branch(0xd0, 'wait');
  abs(0xee, 'started');
  emit(0xa5, 0xa2);
  sta('lastTick');
  label('wait');
  abs(0x20, 0xffe1);
  branch(0xd0, 'clock');
  abs(0x4c, 'exit');
  label('clock');
  emit(0xa5, 0xa2);
  abs(0xcd, 'lastTick');
  branch(0xf0, 'wait');
  abs(0xee, 'lastTick');
  abs(0xad, 'delay');
  branch(0xd0, 'decrement');
  abs(0xce, 'delayHigh');
  label('decrement');
  abs(0xce, 'delay');
  abs(0xad, 'delay');
  abs(0x0d, 'delayHigh');
  branch(0xd0, 'wait');
  // Advance only after the wait, so the last frame of a loop is shown for its full time too.
  abs(0xee, 'frameIndex');
  abs(0xad, 'frameIndex');
  emit(0xc9, frameCount & 255);
  branch(0xf0, 'loopEnd');
  abs(0x4c, 'frame');
  label('loopEnd');
  abs(0xad, 'remaining');
  branch(0xd0, 'counted');
  abs(0x4c, 'restart');
  label('counted');
  abs(0xce, 'remaining');
  branch(0xf0, 'hold');
  abs(0x4c, 'restart');
  label('hold');
  abs(0x20, 0xffe1);
  branch(0xd0, 'hold');
  label('exit');
  for (const address of [...DISPLAY_REGISTERS].reverse()) {
    emit(0x68);
    sta(address);
  }
  lda(147);
  abs(0x20, 0xffd2);
  emit(0x60);

  // A copy loop over one half of a row: top row only, or the top row and its mirrored bottom row together.
  // Each `lda`/`sta` operand is patched before the call (names: loop + slot).
  const copyLoop = (name, start, end, slots) => {
    label(name);
    emit(0xa0, start);
    label(name + 'Top');
    for (const slot of slots) {
      emit(0xb9);
      label(name + slot + 'Src');
      emit(0, 0);
      emit(0x99);
      label(name + slot + 'Dst');
      emit(0, 0);
    }
    emit(0xc8, 0xc0, end);
    branch(0xd0, name + 'Top');
    emit(0x60);
  };

  // Patch a source operand: buffer row table entry X plus this frame's column offset.
  const patchSource = (loop, slot, buffer, offsetVar) => {
    abs(0xbd, buffer + 'Lo');
    emit(0x18);
    abs(0x6d, offsetVar);
    sta(loop + slot + 'Src');
    abs(0xbd, buffer + 'Hi');
    emit(0x69, 0);
    abs(0x8d, loop + slot + 'SrcHi');
  };
  const patchDest = (loop, slot, address) => {
    lda(address & 255);
    sta(loop + slot + 'Dst');
    lda(address >> 8);
    abs(0x8d, loop + slot + 'DstHi');
  };

  label('drawFrame');
  abs(0xae, 'frameIndex');
  abs(0xbd, 'forwardTable');
  sta('forward');
  abs(0xbd, 'reversedTable');
  sta('reversed');
  abs(0xbd, 'rowTable');
  sta('rowStart');
  for (let y = 0; y < geo.segH; y++) {
    const pair = geo.hasBottom(y);
    const top = SCREEN + offset + y * 40;
    const bottom = SCREEN + offset + (rows - 1 - y) * 40;
    abs(0xad, 'rowStart');
    emit(0x18, 0x69, y, 0xaa);
    const halves = [['left', 'GP', 'GY', 'CF', 'forward'], ...(geo.hasRight ? [['right', 'GX', 'GXY', 'CR', 'reversed']] : [])];
    for (const [side, topGlyphs, bottomGlyphs, inks, offsetVar] of halves) {
      const loop = side + (pair ? 'Pair' : 'Single');
      patchSource(loop, 'A', topGlyphs, offsetVar);
      patchDest(loop, 'A', top);
      patchSource(loop, 'B', inks, offsetVar);
      patchDest(loop, 'B', top + COLOR - SCREEN);
      if (pair) {
        patchSource(loop, 'C', bottomGlyphs, offsetVar);
        patchDest(loop, 'C', bottom);
        patchSource(loop, 'D', inks, offsetVar);
        patchDest(loop, 'D', bottom + COLOR - SCREEN);
      }
      abs(0x20, loop);
    }
  }
  emit(0x60);

  copyLoop('leftSingle', 0, geo.segW, ['A', 'B']);
  if (geo.mirrorY) copyLoop('leftPair', 0, geo.segW, ['A', 'B', 'C', 'D']);
  if (geo.hasRight) {
    copyLoop('rightSingle', geo.segW, columns, ['A', 'B']);
    if (geo.mirrorY) copyLoop('rightPair', geo.segW, columns, ['A', 'B', 'C', 'D']);
  }

  for (const name of ['remaining', 'started', 'frameIndex', 'delay', 'delayHigh', 'lastTick', 'forward', 'reversed', 'rowStart']) {
    label(name);
    emit(0);
  }
  for (const [name, values] of Object.entries(plan.tables)) {
    label(name);
    for (const value of values) emit(value);
  }
  for (const [name, values] of Object.entries(buffers)) {
    label(name);
    for (const value of values) emit(value);
  }
}

/**
 * Build the PRG. Input: {machine, columns, rows, background, ink, frames, repetitions, charset,
 * kaleidoscope: {grid, inks, layout, mirrorTables}}. Throws KaleidoscopeIneligible when another player must be used.
 */
export function createC64KaleidoscopeProgram(input) {
  const {columns, rows, frames, kaleidoscope} = input;
  if ((input.machine ?? MACHINE.C64) !== MACHINE.C64) throw new KaleidoscopeIneligible('Kaleidoscope player is C64 only');
  if (!kaleidoscope || !KALEIDO_LAYOUTS.includes(kaleidoscope.layout)) throw new KaleidoscopeIneligible('Not a Kaleidoscope');
  if (input.glyphBits !== undefined) throw new KaleidoscopeIneligible('Kaleidoscope player uses the built-in characters');
  if (!Number.isInteger(columns) || columns < 1 || columns > 40 || !Number.isInteger(rows) || rows < 1 || rows > 25) {
    throw Error('Invalid canvas size');
  }
  if (!Array.isArray(frames) || frames.length < 1 || frames.length > 255) throw new KaleidoscopeIneligible('Kaleidoscope player holds 1 to 255 frames');
  const cells = columns * rows;
  if (kaleidoscope.grid.length !== cells || kaleidoscope.inks.length !== cells) throw Error('Kaleidoscope source does not match the canvas');

  const geo = geometry(columns, rows, kaleidoscope.layout);
  const v = variants(kaleidoscope.grid, kaleidoscope.inks, kaleidoscope.mirrorTables);
  const shifts = matchKaleidoscopeShifts(frames, v, columns, rows, geo);
  const ticks = cumulativeJiffies(frames, 'Kaleidoscope');

  const buffers = {
    GP: rowBuffer(v.plain, columns, rows, false),
    CF: rowBuffer(v.inks, columns, rows, false),
    ...(geo.hasRight ? {GX: rowBuffer(v.x, columns, rows, true), CR: rowBuffer(v.inks, columns, rows, true)} : {}),
    ...(geo.mirrorY ? {GY: rowBuffer(v.y, columns, rows, false)} : {}),
    ...(geo.hasRight && geo.mirrorY ? {GXY: rowBuffer(v.xy, columns, rows, true)} : {}),
  };
  const tables = {
    tickLo: ticks.map((t) => t & 255),
    tickHi: ticks.map((t) => t >> 8),
    forwardTable: shifts.map(([sx]) => (columns - sx) % columns),
    reversedTable: shifts.map(([sx]) => sx),
    rowTable: shifts.map(([, sy]) => (rows - sy) % rows),
  };

  const stub = basicSysStub(ORIGIN);
  // Assemble twice: the row tables hold buffer addresses, which are known only after the first pass.
  const build = (bufferAddresses) => {
    const rowTables = {};
    for (const name of Object.keys(buffers)) {
      const base = bufferAddresses[name] ?? 0;
      const addresses = Array.from({length: 2 * rows}, (_, k) => base + (k % rows) * 2 * columns);
      rowTables[name + 'Lo'] = addresses.map((a) => a & 255);
      rowTables[name + 'Hi'] = addresses.map((a) => a >> 8);
    }
    return assemble(stub.entry, (asm) => {
      const labelled = {...asm, abs: (op, target) => {
        // `xSrcHi` / `xDstHi` name the high byte of a patched operand: one past its low-byte label.
        if (typeof target === 'string' && /(Src|Dst)Hi$/.test(target)) {
          asm.emit(op);
          pending.push({at: asm.here(), target: target.slice(0, -2)});
          asm.emit(0, 0);
          return;
        }
        asm.abs(op, target);
      }};
      emitPlayer(labelled, {
        columns, rows, background: input.background, ink: input.ink, charset: input.charset ?? 0,
        repetitions: input.repetitions ?? 0, frameCount: frames.length, geo, offset: centeredScreenOffset(columns, rows),
        buffers, tables: {...tables, ...rowTables},
      });
    });
  };
  let pending = [];
  let program = build({});
  const resolve = (result) => {
    for (const fix of pending) {
      const address = result.labels[fix.target] + 1;
      const at = fix.at - stub.entry;
      result.bytes[at] = address & 255;
      result.bytes[at + 1] = address >> 8;
    }
  };
  const addresses = Object.fromEntries(Object.keys(buffers).map((name) => [name, program.labels[name]]));
  pending = [];
  program = build(addresses);
  resolve(program);

  const prg = new Uint8Array([ORIGIN & 255, ORIGIN >> 8, ...stub.stub, ...program.bytes]);
  const frameCycles = kaleidoscopeFrameCycles(columns, rows, kaleidoscope.layout);
  const budget = Math.min(...ticks) * PAL_CYCLES_PER_JIFFY * CPU_SHARE;
  return {
    bytes: prg,
    frameCount: frames.length,
    durationTicks: ticks.reduce((a, b) => a + b, 0),
    diagnostics: {
      machine: MACHINE.C64,
      renderer: 'c64-kaleidoscope',
      programBytes: prg.length - 2,
      memoryLimit: C64_MEMORY_LIMIT,
      worstUpdateRatio: frames.length > 1 ? frameCycles / budget : 0,
      frameCycles,
      frames: frames.length,
      sourceBytes: Object.values(buffers).reduce((sum, b) => sum + b.length, 0),
    },
    debugSymbols: {
      entry: stub.entry, frameStart: program.labels.drawFrame, frameReady: program.labels.frameReady,
      hold: program.labels.hold, exit: program.labels.exit,
    },
  };
}
