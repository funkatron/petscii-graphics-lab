/** VIC backdrop player. Border and background change in eight raster bands. The picture still uses sampled frames. */

import {animationCells, animationCount} from './animation-frames.js';
import {MACHINE} from './machine-modes.js';
import {C128_VIEWS, NO_ROM_VIEW, buildWithView} from './native-memory.js';
import {assemble, basicSysStub, centeredScreenOffset, cumulativeJiffies} from './c64-player-asm.js';

const PAL_CYCLES_PER_JIFFY = 985248 / 60;
const RASTERS = [50, 75, 100, 125, 150, 175, 200, 225];

function sampleBand(frame, columns, rows, band, fallback) {
  const matte = frame.backgroundMatte;
  const y = Math.min(rows - 1, Math.floor((band + 0.5) * rows / 8));
  const x = Math.min(columns - 1, Math.floor(columns / 2));
  if (!matte || matte.length !== columns * rows) return fallback & 15;
  const ink = matte[y * columns + x];
  if (!Number.isInteger(ink) || ink < 0 || ink > 15) return fallback & 15;
  return ink;
}

/** Eight paper and border colors per sampled frame, from the backdrop matte. */
export function backdropBandTable(source) {
  const columns = source.W;
  const rows = source.H;
  const lead = Number.isInteger(source.fieldLead) ? source.fieldLead : 1;
  const count = animationCount(source);
  const table = [];
  for (let index = 0; index < count; index++) {
    const frame = animationCells(index, source);
    const paper = [];
    const border = [];
    const paperFallback = frame.background ?? 0;
    const borderFallback = frame.border ?? paperFallback;
    for (let band = 0; band < 8; band++) {
      paper.push(sampleBand(frame, columns, rows, band, paperFallback));
      border.push(sampleBand(frame, columns, rows, (band + lead) % 8, borderFallback));
    }
    table.push({paper, border});
  }
  return table;
}

function pictureOf(frame, columns, rows) {
  if (!frame || frame.cells.length !== columns * rows || frame.inks.length !== columns * rows) {
    throw Error('Backdrop bands: invalid frame dimensions');
  }
  const glyphs = [];
  const colors = [];
  for (let index = 0; index < frame.cells.length; index++) {
    const glyph = frame.cells[index];
    if (glyph === '') glyphs.push(32);
    else if (!Number.isInteger(glyph) || glyph < 0 || glyph > 255) throw Error('Backdrop bands: glyphs must be ROM screen codes');
    else glyphs.push(glyph);
    const ink = frame.inks[index];
    if (!Number.isInteger(ink) || ink < 0 || ink > 15) throw Error('Backdrop bands: invalid cell colors');
    colors.push(ink);
  }
  return {glyphs, colors};
}

// KERNAL entries and interrupt sources.
const UDTIM = 0xffea; // counts a jiffy and reads the STOP key
const C128_IRQ_RETURN = 0xff33; // puts back the memory configuration and the registers
const RASTER_FLAG = 1;
const CIA1_FLAGS = 0xdc0d; // reading them answers the C64's 60 Hz timer interrupt

function emitBandPlayer({asm, c128, view, registers, vicMem, background, ink, repetitions, columns, rows, offset, packed, ticks}) {
  const {emit, label, abs, branch, immLabel, refByte} = asm;
  const readData = () => view.readByte(() => emit(0xb1, 0xfd), {emit, abs});
  for (let z = 0xfb; z <= 0xfe; z++) emit(0xa5, z, 0x48);
  for (const address of registers) {
    abs(0xad, address);
    emit(0x48);
  }
  emit(0xd8);
  view.enter({emit, abs});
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
  const writes = [[0xd011, 0x1b], [0xd016, 8], [0xd018, vicMem], [0xd020, background], [0xd021, background], [0xcc, 1], [0x0288, 4]];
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
  abs(0x20, 'installIrq');
  emit(0xa9, repetitions);
  abs(0x8d, 'remaining');
  emit(0xa9, 0);
  abs(0x8d, 'started');
  label('restart');
  emit(0xa9, 0);
  abs(0x8d, 'frameIndex');
  label('frameLoop');
  abs(0xae, 'frameIndex');
  abs(0xbd, 'ptrLo');
  emit(0x85, 0xfd);
  abs(0xbd, 'ptrHi');
  emit(0x85, 0xfe);
  emit(0xa9, 0);
  abs(0x8d, 'plane');
  abs(0x20, 'loadBase');
  abs(0x20, 'copyWindow');
  emit(0xa9, 1);
  abs(0x8d, 'plane');
  abs(0x20, 'loadBase');
  abs(0x20, 'copyWindow');
  abs(0x20, 'copyBands');
  label('frameReady');
  // The clock starts with the first picture. Each later wait goes on from the one before, so drawing time does not add up.
  abs(0xad, 'started');
  branch(0xd0, 'clockRuns');
  abs(0xee, 'started');
  emit(0xa5, 0xa2);
  abs(0x8d, 'lastTick');
  label('clockRuns');
  abs(0xae, 'frameIndex');
  abs(0xbd, 'tickLo');
  abs(0x8d, 'delay');
  abs(0xbd, 'tickHi');
  abs(0x8d, 'delayHigh');
  abs(0x20, 'waitDelay');
  abs(0xee, 'frameIndex');
  abs(0xad, 'frameIndex');
  abs(0xcd, 'frameCount');
  branch(0xd0, 'frameLoop');
  abs(0xad, 'remaining');
  branch(0xf0, 'restart');
  abs(0xce, 'remaining');
  branch(0xd0, 'restart');
  abs(0x4c, 'hold');
  label('hold');
  abs(0x20, 0xffe1);
  branch(0xd0, 'hold');
  label('exit');
  emit(0x78);
  abs(0xad, 'savedLo');
  abs(0x8d, 0x0314);
  abs(0xad, 'savedHi');
  abs(0x8d, 0x0315);
  abs(0xad, 'saved01a');
  abs(0x8d, 0xd01a);
  emit(0x58);
  for (const address of [...registers].reverse()) {
    emit(0x68);
    abs(0x8d, address);
  }
  for (let z = 0xfe; z >= 0xfb; z--) emit(0x68, 0x85, z);
  emit(0xa9, 147);
  abs(0x20, 0xffd2);
  emit(0x60);

  label('waitDelay');
  label('waitLoop');
  abs(0x20, 0xffe1);
  branch(0xd0, 'clock');
  // waitDelay is a subroutine. Drop its return address before the shared exit.
  emit(0x68, 0x68);
  abs(0x4c, 'exit');
  label('clock');
  emit(0xa5, 0xa2);
  abs(0xcd, 'lastTick');
  branch(0xf0, 'waitLoop');
  abs(0xee, 'lastTick');
  abs(0xad, 'delay');
  branch(0xd0, 'decrement');
  abs(0xce, 'delayHigh');
  label('decrement');
  abs(0xce, 'delay');
  abs(0xad, 'delay');
  abs(0x0d, 'delayHigh');
  branch(0xd0, 'waitLoop');
  emit(0x60);

  label('installIrq');
  emit(0x78);
  abs(0xad, 0x0314);
  abs(0x8d, 'savedLo');
  abs(0xad, 0x0315);
  abs(0x8d, 'savedHi');
  abs(0xad, 0xd01a);
  abs(0x8d, 'saved01a');
  immLabel(0xa9, 'irq');
  abs(0x8d, 0x0314);
  immLabel(0xa9, 'irq', true);
  abs(0x8d, 0x0315);
  emit(0xa9, 1);
  abs(0x8d, 0xd01a);
  emit(0x60);

  label('copyBands');
  emit(0x78, 0xa0, 0);
  label('copyPaper');
  readData();
  abs(0x99, 'paper0');
  emit(0xc8, 0xc0, 8);
  branch(0xd0, 'copyPaper');
  emit(0x18, 0xa5, 0xfd, 0x69, 8, 0x85, 0xfd, 0xa5, 0xfe, 0x69, 0, 0x85, 0xfe, 0xa0, 0);
  label('copyBorder');
  readData();
  abs(0x99, 'border0');
  emit(0xc8, 0xc0, 8);
  branch(0xd0, 'copyBorder');
  abs(0xad, 'paper0');
  abs(0x8d, 0xd021);
  abs(0xad, 'border0');
  abs(0x8d, 0xd020);
  emit(0xa9, 0);
  abs(0x8d, 'band');
  abs(0xad, 'raster0');
  abs(0x8d, 0xd012);
  abs(0xad, 0xd011);
  emit(0x29, 0x7f);
  abs(0x8d, 0xd011);
  emit(0x58, 0x60);

  // The KERNAL has saved A, X and Y and jumps here through $0314.
  label('irq');
  abs(0xad, 0xd019);
  emit(0x29, RASTER_FLAG);
  branch(0xf0, 'timer');
  abs(0x8d, 0xd019);
  abs(0xae, 'band');
  abs(0xbd, 'paper0');
  abs(0x8d, 0xd021);
  abs(0xbd, 'border0');
  abs(0x8d, 0xd020);
  emit(0xe8, 0xe0, 8);
  branch(0xd0, 'irqStore');
  // The C128 has no timer interrupt: its KERNAL counts jiffies once a screen, and UDTIM corrects for PAL.
  if (c128) abs(0x20, UDTIM);
  emit(0xa2, 0);
  label('irqStore');
  abs(0x8e, 'band');
  abs(0xbd, 'raster0');
  abs(0x8d, 0xd012);
  abs(0xad, 0xd011);
  emit(0x29, 0x7f);
  abs(0x8d, 0xd011);
  abs(0x4c, 'irqReturn');
  // C64: only the clock and the STOP key. The KERNAL's own routine would hold up the next band.
  label('timer');
  if (!c128) {
    abs(0xad, CIA1_FLAGS);
    abs(0x20, UDTIM);
  }
  label('irqReturn');
  if (c128) abs(0x4c, C128_IRQ_RETURN);
  else emit(0x68, 0xa8, 0x68, 0xaa, 0x68, 0x40);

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
  readData();
  emit(0x91, 0xfb, 0xc8);
  abs(0xcc, 'columns');
  branch(0xd0, 'copyWindowByte');
  emit(0x18, 0xa5, 0xfd);
  abs(0x6d, 'columns');
  emit(0x85, 0xfd, 0xa5, 0xfe, 0x69, 0, 0x85, 0xfe);
  emit(0x18, 0xa5, 0xfb, 0x69, 40, 0x85, 0xfb, 0xa5, 0xfc, 0x69, 0, 0x85, 0xfc);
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

  for (const name of ['remaining', 'lastTick', 'delay', 'delayHigh', 'frameIndex', 'band', 'savedLo', 'savedHi', 'saved01a', 'plane', 'rowsLeft', 'fill', 'started']) {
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
  label('frameCount');
  emit(packed.length);
  label('paper0');
  emit(0, 0, 0, 0, 0, 0, 0, 0);
  label('border0');
  emit(0, 0, 0, 0, 0, 0, 0, 0);
  label('raster0');
  emit(...RASTERS);
  label('tickLo');
  for (const tick of ticks) emit(tick & 255);
  label('tickHi');
  for (const tick of ticks) emit(tick >> 8);
  label('ptrLo');
  for (let index = 0; index < packed.length; index++) refByte('frame' + index, false);
  label('ptrHi');
  for (let index = 0; index < packed.length; index++) refByte('frame' + index, true);
  packed.forEach((frame, index) => {
    label('frame' + index);
    emit(...frame.glyphs, ...frame.colors, ...frame.paper, ...frame.border);
  });
}

export function createBackdropBandProgram(input) {
  const machine = input.machine === MACHINE.C128 ? MACHINE.C128 : MACHINE.C64;
  if (input.machine && input.machine !== MACHINE.C64 && input.machine !== MACHINE.C128) {
    throw Error('Backdrop bands: VIC machines only');
  }
  if (input.glyphBits !== undefined) throw Error('Backdrop bands: ROM glyphs only');
  const columns = input.columns;
  const rows = input.rows;
  if (!Number.isInteger(columns) || !Number.isInteger(rows) || columns < 1 || rows < 1 || columns > 40 || rows > 25) {
    throw Error('Backdrop bands: canvas must fit a 40 by 25 screen');
  }
  const frames = input.frames;
  const bands = input.backdropBands;
  if (!Array.isArray(frames) || frames.length < 1 || frames.length > 255) throw Error('Backdrop bands: unsupported frame count');
  if (!Array.isArray(bands) || bands.length !== frames.length) throw Error('Backdrop bands: frame count mismatch');
  const packed = frames.map((frame, index) => {
    const band = bands[index];
    if (!band || !Array.isArray(band.paper) || !Array.isArray(band.border) || band.paper.length !== 8 || band.border.length !== 8) {
      throw Error('Backdrop bands: need eight paper and border colors');
    }
    for (const color of [...band.paper, ...band.border]) {
      if (!Number.isInteger(color) || color < 0 || color > 15) throw Error('Backdrop bands: color out of range');
    }
    return {...pictureOf(frame, columns, rows), paper: band.paper, border: band.border};
  });
  const background = input.background;
  const ink = input.ink;
  if (![background, ink].every(color => Number.isInteger(color) && color >= 0 && color < 16)) {
    throw Error('Backdrop bands: invalid display settings');
  }
  const repetitions = input.repetitions ?? 0;
  if (!Number.isInteger(repetitions) || repetitions < 0 || repetitions > 100) throw Error('Backdrop bands: invalid repetitions');
  const charset = input.charset ?? 0;
  if (charset !== 0 && charset !== 1) throw Error('Backdrop bands: invalid character set');
  const c128 = machine === MACHINE.C128;
  const limit = c128 ? 58109 : 38911;
  const estimate = 1400 + frames.length * (columns * rows * 2 + 16 + 4);
  if (estimate > limit) throw Error('Backdrop bands: picture does not fit');
  const ticks = cumulativeJiffies(frames, 'Backdrop bands');
  const copyCost = columns * rows * 2 * 40 + 500;
  let worst = 0;
  for (const tick of ticks) worst = Math.max(worst, copyCost / (tick * PAL_CYCLES_PER_JIFFY));
  const origin = c128 ? 0x1c01 : 0x0801;
  const {stub, entry} = basicSysStub(origin);
  const registers = [0xdd00, 0xdd02, 0xd011, 0xd016, 0xd018, 0xd020, 0xd021, 0x00cc, 0x0288];
  if (c128) registers.push(0x00d8, 0x0a2c);
  const offset = centeredScreenOffset(columns, rows);
  const build = (view) => {
    const program = assemble(entry, (asm) => emitBandPlayer({
      asm, c128, view, registers: [...registers, ...view.saved], vicMem: charset ? 0x17 : 0x15, background, ink, repetitions, columns, rows, offset, packed, ticks,
    }));
    return {...program, diagnostics: {programBytes: stub.length + program.bytes.length}};
  };
  const program = c128 ? buildWithView(C128_VIEWS, build, origin) : build(NO_ROM_VIEW);
  const body = [...stub, ...program.bytes];
  return {
    bytes: Uint8Array.from([origin & 255, origin >> 8, ...body]),
    diagnostics: {
      machine,
      renderer: 'backdrop-bands',
      programBytes: body.length,
      memoryLimit: limit,
      worstUpdateRatio: worst,
      playerBytes: body.length,
      bands: bands.map(band => ({paper: band.paper.slice(), border: band.border.slice()})),
      rasters: RASTERS.slice(),
    },
    durationTicks: ticks.reduce((sum, tick) => sum + tick, 0),
    frameCount: frames.length,
    debugSymbols: {
      entry,
      exit: program.labels.exit,
      frameReady: program.labels.frameReady,
      hold: program.labels.hold,
      irq: program.labels.irq,
      bandShown: program.labels.irqStore,
      paper: program.labels.paper0,
      border: program.labels.border0,
      band: program.labels.band,
    },
  };
}
