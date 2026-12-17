/**
 * C64 Screen melt player: keeps one copy of each column of the drawing and builds every frame by copying
 * each column at its own vertical offset, instead of storing each frame. A dense full-screen melt then fits
 * a standard C64.
 *
 * Every Screen melt frame moves whole columns up or down by whole cells, with nothing wrapping
 * (screen-melt.js). The player never recomputes the animation: it checks each exported frame against "every
 * column shifted by s cells" and refuses unless every frame matches, so it cannot drift from the editor.
 * Frame times come from the exported frames too.
 *
 * What "matches" means: every screen code must be equal, and every ink must be equal except under a blank
 * cell (screen code 32, the space). A space shows only the background, so its ink cannot be seen; the
 * melt leaves the old ink in a cell a column moved out of, and the player leaves its own there.
 *
 * Data, per column, 3H bytes so a column can start at any shift from −H to +H without a bounds check:
 *   glyphs:  H spaces, the H glyphs of the column, H spaces
 *   inks:    H default inks, the H inks of the column, H default inks
 * Per frame and column the player keeps one index, H − shift; a column whose index has not changed since
 * the last frame is skipped. The copy for each column is unrolled, one `LDA buffer,Y` / `STA screen` pair
 * per cell and plane.
 */
import {assemble, basicSysStub, centeredScreenOffset, cumulativeJiffies, emitPlaybackShell} from './c64-player-asm.js';
import {MACHINE} from './machine-modes.js';

const ORIGIN = 0x0801;
const C64_MEMORY_LIMIT = 38911;
const SCREEN = 0x0400;
const COLOR = 0xd800;
const BLANK = 32;
const PAL_CYCLES_PER_JIFFY = 985248 / 60;
// Badlines take about 1,000 of a frame's 19,656 cycles; budget against the rest.
const CPU_SHARE = 0.95;
// Free zero page for user programs: this frame's and the last frame's column indexes.
const CURRENT = 0xfb;
const PREVIOUS = 0xfd;
// No column index reaches this, so the first frame draws every column.
const NOT_DRAWN = 0xff;

/** Worst-case cycles of the parts of drawFrame, page crossings and taken branches included. */
export const MELT_CYCLES = {
  frame: 50,
  skippedColumn: 19,
  drawnColumn: 20,
  cell: 18,
};

/** Thrown when the animation is not a plain Screen melt this player can draw; callers keep the other players. */
export class MeltIneligible extends Error {}

const screenCode = (cell) => (cell === '' ? BLANK : cell);

function columnMatches(frame, source, columns, rows, x, shift) {
  for (let y = 0; y < rows; y++) {
    const i = y * columns + x;
    const code = screenCode(frame.cells[i]);
    const from = y - shift;
    if (from < 0 || from >= rows) {
      if (code !== BLANK) return false;
      continue;
    }
    const expected = source.codes[from * columns + x];
    if (code !== expected) return false;
    if (code !== BLANK && (frame.inks[i] & 15) !== source.inks[from * columns + x]) return false;
  }
  return true;
}

/**
 * Each frame's shift for every column (−rows to +rows), or MeltIneligible if one column of one frame is not
 * the drawing's column moved by whole cells. Keeps a column's last shift when that still matches, so
 * unchanged columns are skipped.
 */
export function matchMeltShifts(frames, source, columns, rows) {
  const last = new Array(columns).fill(0);
  return frames.map((frame) => {
    if (frame.cells.length !== columns * rows || frame.inks.length !== columns * rows) {
      throw Error('Frame does not match the canvas');
    }
    return last.map((previous, x) => {
      const candidates = [previous, 0];
      for (let s = -rows; s <= rows; s++) candidates.push(s);
      const shift = candidates.find((s) => columnMatches(frame, source, columns, rows, x, s));
      if (shift === undefined) throw new MeltIneligible('A frame is not the drawing with its columns moved');
      last[x] = shift;
      return shift;
    });
  });
}

/** Cycles each frame's drawFrame takes during playback (frame 0 follows the last frame of the loop). */
export function meltFrameCycles(indexes, rows) {
  const c = MELT_CYCLES;
  return indexes.map((row, f) => {
    const before = indexes[(f - 1 + indexes.length) % indexes.length];
    return row.reduce((sum, value, x) => sum + (indexes.length > 1 && value === before[x]
      ? c.skippedColumn : c.drawnColumn + rows * c.cell), c.frame);
  });
}

function emitPlayer(asm, plan) {
  const {emit, label, abs, branch} = asm;
  const {columns, rows, offset} = plan;
  const sta = (target) => abs(0x8d, target);

  emitPlaybackShell(asm, {
    ...plan.shell,
    saved: [CURRENT, CURRENT + 1, PREVIOUS, PREVIOUS + 1],
    setup: () => {
      asm.immLabel(0xa9, 'notDrawn');
      emit(0x85, PREVIOUS);
      asm.immLabel(0xa9, 'notDrawn', true);
      emit(0x85, PREVIOUS + 1);
    },
  });

  label('drawFrame');
  abs(0xae, 'frameIndex');
  abs(0xbd, 'indexLo');
  emit(0x85, CURRENT);
  abs(0xbd, 'indexHi');
  emit(0x85, CURRENT + 1);
  for (let x = 0; x < columns; x++) {
    emit(0xa0, x);
    emit(0xb1, CURRENT);
    emit(0xd1, PREVIOUS);
    emit(0xd0, 3);
    abs(0x4c, 'column' + (x + 1));
    emit(0xa8);
    for (let y = 0; y < rows; y++) {
      const cell = offset + y * 40 + x;
      abs(0xb9, plan.glyphs + x * 3 * rows + y);
      sta(SCREEN + cell);
      abs(0xb9, plan.inks + x * 3 * rows + y);
      sta(COLOR + cell);
    }
    label('column' + (x + 1));
  }
  emit(0xa5, CURRENT);
  emit(0x85, PREVIOUS);
  emit(0xa5, CURRENT + 1);
  emit(0x85, PREVIOUS + 1);
  emit(0x60);

  for (const [name, values] of Object.entries(plan.tables)) {
    label(name);
    for (const value of values) emit(value);
  }
}

/**
 * Build the PRG. Input: {machine, columns, rows, background, ink, frames, repetitions, charset,
 * melt: {grid, inks}}. Throws MeltIneligible when another player must be used.
 */
export function createC64MeltProgram(input) {
  const {columns, rows, frames, melt} = input;
  if ((input.machine ?? MACHINE.C64) !== MACHINE.C64) throw new MeltIneligible('Screen melt player is C64 only');
  if (!melt) throw new MeltIneligible('Not a Screen melt');
  if (input.glyphBits !== undefined) throw new MeltIneligible('Screen melt player uses the built-in characters');
  if (!Number.isInteger(columns) || columns < 1 || columns > 40 || !Number.isInteger(rows) || rows < 1 || rows > 25) {
    throw Error('Invalid canvas size');
  }
  if (!Array.isArray(frames) || frames.length < 1 || frames.length > 255) throw new MeltIneligible('Screen melt player holds 1 to 255 frames');
  const cells = columns * rows;
  if (melt.grid.length !== cells || melt.inks.length !== cells) throw Error('Screen melt source does not match the canvas');
  const codes = melt.grid.map(screenCode);
  if (codes.some((code) => !Number.isInteger(code) || code < 0 || code > 255)) {
    throw new MeltIneligible('Screen melt player needs glyphs from one character set');
  }
  const source = {codes, inks: melt.inks.map((ink) => ink & 15)};

  const shifts = matchMeltShifts(frames, source, columns, rows);
  const indexes = shifts.map((row) => row.map((shift) => rows - shift));
  const ticks = cumulativeJiffies(frames, 'Screen melt');

  const glyphBuffer = [];
  const inkBuffer = [];
  for (let x = 0; x < columns; x++) {
    for (let k = 0; k < 3 * rows; k++) {
      const inside = k >= rows && k < 2 * rows;
      glyphBuffer.push(inside ? codes[(k - rows) * columns + x] : BLANK);
      inkBuffer.push(inside ? source.inks[(k - rows) * columns + x] : input.ink & 15);
    }
  }

  const stub = basicSysStub(ORIGIN);
  const shell = {
    background: input.background, ink: input.ink, charset: input.charset ?? 0,
    repetitions: input.repetitions ?? 0, frameCount: frames.length,
  };
  // Assemble twice: the copy instructions and the index table addresses depend on where the data lands.
  const build = (addresses) => assemble(stub.entry, (asm) => {
    const rowAddress = (f) => (addresses.indexTable ?? 0) + f * columns;
    emitPlayer(asm, {
      columns, rows, offset: centeredScreenOffset(columns, rows), shell,
      glyphs: addresses.glyphBuffer ?? 0, inks: addresses.inkBuffer ?? 0,
      tables: {
        tickLo: ticks.map((t) => t & 255),
        tickHi: ticks.map((t) => t >> 8),
        indexLo: indexes.map((_, f) => rowAddress(f) & 255),
        indexHi: indexes.map((_, f) => rowAddress(f) >> 8),
        notDrawn: new Array(columns).fill(NOT_DRAWN),
        indexTable: indexes.flat(),
        glyphBuffer,
        inkBuffer,
      },
    });
  });
  const first = build({});
  const program = build({
    indexTable: first.labels.indexTable, glyphBuffer: first.labels.glyphBuffer, inkBuffer: first.labels.inkBuffer,
  });
  if (program.labels.indexTable !== first.labels.indexTable || program.labels.inkBuffer !== first.labels.inkBuffer) {
    throw Error('Screen melt player layout moved between passes');
  }

  const prg = new Uint8Array([ORIGIN & 255, ORIGIN >> 8, ...stub.stub, ...program.bytes]);
  const costs = meltFrameCycles(indexes, rows);
  const ratios = costs.map((cycles, f) => cycles / (ticks[f] * PAL_CYCLES_PER_JIFFY * CPU_SHARE));
  return {
    bytes: prg,
    frameCount: frames.length,
    durationTicks: ticks.reduce((a, b) => a + b, 0),
    diagnostics: {
      machine: MACHINE.C64,
      renderer: 'c64-melt',
      programBytes: prg.length - 2,
      memoryLimit: C64_MEMORY_LIMIT,
      worstUpdateRatio: frames.length > 1 ? Math.max(...ratios) : 0,
      frameCycles: Math.max(...costs),
      frames: frames.length,
      sourceBytes: glyphBuffer.length + inkBuffer.length,
    },
    debugSymbols: {
      entry: stub.entry, frameStart: program.labels.drawFrame, frameReady: program.labels.frameReady,
      hold: program.labels.hold, exit: program.labels.exit,
    },
  };
}
