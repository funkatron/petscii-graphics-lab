/**
 * REU export (C64): frames as raw pictures in a RAM Expansion Unit.
 *
 * The D64 holds a small player (`ANIMATION`) and frame-data files (`F00`, `F01`, …).
 * At RUN the player checks for an REU, loads each data file into a RAM buffer with
 * the KERNAL, and stashes it into REU RAM by DMA. During playback each frame is one
 * DMA fetch per canvas row into screen RAM and one into color RAM, so copy time does
 * not depend on how much changed. Timing, repetitions, RUN/STOP and the exit path
 * match the standard players. See docs/expanded-memory.md.
 */
import {assemble, basicSysStub, centeredScreenOffset, cumulativeJiffies} from './c64-player-asm.js';
import {createD64Files} from './c64-export.js';

const ORIGIN = 0x0801;
const BUFFER_END = 0xa000;
const REU = {command: 0xdf01, c64: 0xdf02, reu: 0xdf04, length: 0xdf07, control: 0xdf0a};
const STASH = 0x90;
const FETCH = 0x91;
const REGISTERS = [0xdd00, 0xdd02, 0xd011, 0xd016, 0xd018, 0xd020, 0xd021, 0x00cc, 0x0288];
/** Common REU sizes, smallest first, for the "needs at least" label. */
export const REU_SIZES = [128, 256, 512, 1024, 2048, 4096, 8192, 16384].map((kb) => kb * 1024);
export const REU_MISSING_TEXT = 'REU NOT FOUND';
export const REU_LOAD_ERROR_TEXT = 'LOAD ERROR';

/** Unique raw pictures (screen codes, then color nibbles) and each frame's picture slot. */
export function encodeReuPictures({columns, rows, frames}) {
  if (!Number.isInteger(columns) || columns < 1 || columns > 40 || !Number.isInteger(rows) || rows < 1 || rows > 25) {
    throw Error('REU programs support up to 40 columns × 25 rows. Resize the canvas first.');
  }
  if (!Array.isArray(frames) || !frames.length) throw Error('No REU frames to export');
  const cellCount = columns * rows;
  let charset = null;
  for (const frame of frames) {
    for (const glyph of frame.cells) {
      if (glyph === '') continue;
      if (!Number.isInteger(glyph) || glyph < 0 || glyph > 511) throw Error('Invalid unified glyph ID');
      const bank = glyph >> 8;
      if (charset === null) charset = bank;
      else if (charset !== bank) {
        throw Error('REU export does not support mixing the two character sets yet. Use glyphs from one set; the standard program supports mixed sets.');
      }
    }
  }
  const pictures = [];
  const slots = new Map();
  const frameSlots = frames.map((frame) => {
    if (frame.cells.length !== cellCount || frame.inks.length !== cellCount) throw Error('REU frame size does not match the canvas');
    const picture = new Uint8Array(cellCount * 2);
    for (let i = 0; i < cellCount; i++) {
      const glyph = frame.cells[i];
      picture[i] = glyph === '' ? 32 : glyph & 255;
      picture[cellCount + i] = frame.inks[i] & 15;
    }
    const key = picture.join(',');
    if (!slots.has(key)) {
      slots.set(key, pictures.length);
      pictures.push(picture);
    }
    return slots.get(key);
  });
  return {charset: charset ?? 0, pictureBytes: cellCount * 2, pictures, frameSlots};
}

/** Smallest common REU size that holds `bytes`, or null when none does. */
export function reuSizeFor(bytes) {
  return REU_SIZES.find((size) => size >= bytes) ?? null;
}

function chunkName(index) {
  return 'F' + String(index).padStart(2, '0');
}

/**
 * Build the player PRG and data files for `createD64Files()`.
 * Input matches createC64Program: {columns, rows, background, frames: [{cells, inks, durationMs}], repetitions}.
 */
export function createC64ReuProgram(input) {
  const {columns, rows, background, frames, repetitions = 0} = input;
  if (!Number.isInteger(background) || background < 0 || background > 15) throw Error('Invalid REU display settings');
  if (!Number.isInteger(repetitions) || repetitions < 0 || repetitions > 100) {
    throw Error('REU repetitions must be a whole number from 0 to 100 (0 loops continuously)');
  }
  const encoded = encodeReuPictures({columns, rows, frames});
  const ticks = cumulativeJiffies(frames, 'REU');
  const data = new Uint8Array(encoded.pictures.length * encoded.pictureBytes);
  encoded.pictures.forEach((picture, slot) => data.set(picture, slot * encoded.pictureBytes));
  const reuBytes = data.length;
  if (reuBytes > 0xffffff) throw Error('This animation needs more than 16 MB of REU memory.');
  const screenOffset = centeredScreenOffset(columns, rows);
  const cellCount = columns * rows;
  const frameCount = frames.length;

  // The player and its tables come first; the load buffer starts on the next page.
  // Assemble twice: the first pass measures the program, the second uses the real buffer.
  let program;
  let bufferStart = 0;
  let chunkSize = 0;
  let chunks = [];
  for (let pass = 0; pass < 3; pass++) {
    const planned = bufferStart || 0x2000;
    chunkSize = BUFFER_END - planned;
    chunks = [];
    for (let at = 0; at < reuBytes; at += chunkSize) chunks.push({offset: at, length: Math.min(chunkSize, reuBytes - at)});
    const stub = basicSysStub(ORIGIN);
    program = assemble(stub.entry, (asm) => emitPlayer(asm, {
      background, charset: encoded.charset, repetitions, chunks, buffer: planned, columns, rows,
      screenOffset, cellCount, frameCount, ticks, frameSlots: encoded.frameSlots, pictureBytes: encoded.pictureBytes,
    }));
    program.stub = stub;
    const end = stub.entry + program.bytes.length;
    const needed = (end + 255) & ~255;
    if (needed === planned) {
      bufferStart = planned;
      break;
    }
    bufferStart = needed;
  }
  if (bufferStart + 256 > BUFFER_END) throw Error('This animation has too many frames for the REU player tables.');
  const prg = new Uint8Array([ORIGIN & 255, ORIGIN >> 8, ...program.stub.stub, ...program.bytes]);
  const files = [{name: 'ANIMATION', bytes: prg}, ...chunks.map((chunk, index) => {
    const bytes = new Uint8Array(chunk.length + 2);
    bytes[0] = bufferStart & 255;
    bytes[1] = bufferStart >> 8;
    bytes.set(data.subarray(chunk.offset, chunk.offset + chunk.length), 2);
    return {name: chunkName(index), bytes};
  })];
  if (files.length > 8) throw Error('This animation needs more data files than one REU disk directory holds.');
  const diskBlocks = files.reduce((sum, file) => sum + Math.ceil(file.bytes.length / 254), 0);
  const diagnostics = {
    renderer: 'reu',
    programBytes: prg.length - 2,
    reuBytes,
    reuSize: reuSizeFor(reuBytes),
    pictures: encoded.pictures.length,
    frames: frameCount,
    chunks: chunks.length,
    bufferStart,
    diskBlocks,
    diskLimit: 664,
    charset: encoded.charset,
  };
  if (!input.analyze && diskBlocks > 664) throw Error('This animation does not fit on one D64 disk. Use a shorter loop or a smaller canvas.');
  return {bytes: prg, files, diagnostics};
}

/** D64 with the REU player and its data files. */
export function createC64ReuDisk(input) {
  const program = createC64ReuProgram(input);
  return {...program, disk: createD64Files(program.files)};
}

function emitPlayer({emit, label, abs, branch, immLabel}, plan) {
  const {background, charset, repetitions, chunks, buffer, columns, rows, screenOffset, cellCount, frameCount, ticks, frameSlots, pictureBytes} = plan;
  const lda = (v) => emit(0xa9, v & 255);
  const sta = (a) => abs(0x8d, a);
  // Branch anywhere: the opposite branch skips a JMP (BNE↔BEQ, BCC↔BCS differ in bit 5).
  const far = (op, target) => {
    emit(op ^ 0x20, 3);
    abs(0x4c, target);
  };

  // Save scratch zero page and display registers, as the standard players do.
  for (let z = 0xfb; z <= 0xfe; z++) emit(0xa5, z, 0x48);
  for (const address of REGISTERS) {
    abs(0xad, address);
    emit(0x48);
  }
  emit(0xd8);
  // Detect: the REU's C64-address registers hold what was written; open I/O reads differ.
  for (const [address, value] of [[0xdf02, 0x55], [0xdf03, 0xaa], [0xdf02, 0xaa], [0xdf03, 0x55]]) {
    lda(value);
    sta(address);
  }
  abs(0xad, 0xdf02);
  emit(0xc9, 0xaa);
  far(0xd0, 'noReu');
  abs(0xad, 0xdf03);
  emit(0xc9, 0x55);
  far(0xd0, 'noReu');

  // Load each data file into the buffer and stash it in REU RAM.
  chunks.forEach((chunk, index) => {
    lda(1);
    emit(0xa6, 0xba);
    branch(0xd0, `dev${index}`);
    emit(0xa2, 8);
    label(`dev${index}`);
    emit(0xa0, 0);
    abs(0x20, 0xffba);
    lda(3);
    immLabel(0xa2, `name${index}`);
    immLabel(0xa0, `name${index}`, true);
    abs(0x20, 0xffbd);
    lda(0);
    emit(0xa2, buffer & 255, 0xa0, buffer >> 8);
    abs(0x20, 0xffd5);
    branch(0x90, `loaded${index}`);
    abs(0x4c, 'loadError');
    label(`loaded${index}`);
    for (const [address, value] of [
      [0xdf02, buffer & 255], [0xdf03, buffer >> 8],
      [0xdf04, chunk.offset & 255], [0xdf05, (chunk.offset >> 8) & 255], [0xdf06, chunk.offset >> 16],
      [0xdf07, chunk.length & 255], [0xdf08, chunk.length >> 8], [REU.control, 0], [REU.command, STASH],
    ]) {
      lda(value);
      sta(address);
    }
  });

  // Display setup: VIC bank 0, ROM character set, canvas surround cleared.
  abs(0xad, 0xdd02);
  emit(0x09, 3);
  sta(0xdd02);
  abs(0xad, 0xdd00);
  emit(0x29, 0xfc);
  emit(0x09, 3);
  sta(0xdd00);
  for (const [address, value] of [
    [0xd011, 0x1b], [0xd016, 8], [0xd018, charset ? 0x17 : 0x15],
    [0xd020, background], [0xd021, background], [0xcc, 1], [0x0288, 4],
  ]) {
    lda(value);
    sta(address);
  }
  emit(0xa2, 0);
  label('clear');
  for (const page of [0x0400, 0x04fa, 0x05f4, 0x06ee]) {
    lda(32);
    abs(0x9d, page);
    lda(background);
    abs(0x9d, page + 0xd400);
  }
  emit(0xe8);
  emit(0xe0, 250);
  branch(0xd0, 'clear');

  lda(repetitions);
  sta('remaining');
  lda(0);
  sta('started');
  abs(0x4c, 'restart');

  // Frame records: ticks low/high, then the picture's REU address low/middle/high.
  // $FB/$FC (saved above) points at the current frame record.
  label('restart');
  immLabel(0xa9, 'records');
  emit(0x85, 0xfb);
  immLabel(0xa9, 'records', true);
  emit(0x85, 0xfc);
  lda(frameCount & 255);
  sta('left');
  lda(frameCount >> 8);
  sta('leftHigh');

  label('frame');
  emit(0xa0, 0);
  for (const target of ['delay', 'delayHigh', 'source', 'sourceMid', 'sourceHigh']) {
    emit(0xb1, 0xfb);
    sta(target);
    emit(0xc8);
  }
  abs(0x20, 'drawFrame');
  emit(0x18, 0xa5, 0xfb, 0x69, 5, 0x85, 0xfb);
  branch(0x90, 'recordSame');
  emit(0xe6, 0xfc);
  label('recordSame');
  // Count down frames.
  abs(0xad, 'left');
  branch(0xd0, 'leftLow');
  abs(0xce, 'leftHigh');
  label('leftLow');
  abs(0xce, 'left');
  abs(0xad, 'left');
  abs(0x0d, 'leftHigh');
  branch(0xd0, 'frameReady');
  abs(0x20, 'waitDelay');
  abs(0xad, 'remaining');
  branch(0xf0, 'again');
  abs(0xce, 'remaining');
  branch(0xd0, 'again');
  abs(0x4c, 'hold');
  label('again');
  abs(0x4c, 'restart');

  label('frameReady');
  abs(0x20, 'waitDelay');
  abs(0x4c, 'frame');

  // Wait `delay` jiffies, polling RUN/STOP. Exits from inside, so drop our return address first.
  label('waitDelay');
  abs(0xad, 'started');
  branch(0xd0, 'wait');
  abs(0xee, 'started');
  emit(0xa5, 0xa2);
  sta('lastTick');
  label('wait');
  abs(0x20, 0xffe1);
  branch(0xd0, 'clock');
  emit(0x68, 0x68);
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
  emit(0x60);

  label('hold');
  abs(0x20, 0xffe1);
  branch(0xd0, 'hold');
  abs(0x4c, 'exit');

  label('noReu');
  emit(0xa2, 0);
  label('noReuText');
  abs(0xbd, 'missingText');
  branch(0xf0, 'exitNoReset');
  abs(0x20, 0xffd2);
  emit(0xe8);
  branch(0xd0, 'noReuText');
  label('loadError');
  emit(0xa2, 0);
  label('loadErrorText');
  abs(0xbd, 'loadErrorMessage');
  branch(0xf0, 'exitNoReset');
  abs(0x20, 0xffd2);
  emit(0xe8);
  branch(0xd0, 'loadErrorText');

  label('exitNoReset');
  // Nothing on screen was changed; restore and return without clearing so the message stays.
  for (const address of [...REGISTERS].reverse()) {
    emit(0x68);
    sta(address);
  }
  for (let z = 0xfe; z >= 0xfb; z--) emit(0x68, 0x85, z);
  emit(0x60);

  label('exit');
  for (const address of [...REGISTERS].reverse()) {
    emit(0x68);
    sta(address);
  }
  for (let z = 0xfe; z >= 0xfb; z--) emit(0x68, 0x85, z);
  lda(147);
  abs(0x20, 0xffd2);
  emit(0x60);

  // Copy one picture: per row, one DMA into screen RAM and one into color RAM.
  label('drawFrame');
  for (const [part, base, extra] of [['screen', 0x0400, 0], ['color', 0xd800, cellCount]]) {
    // destination = base + screenOffset; source = picture + extra
    lda((base + screenOffset) & 255);
    sta('dest');
    lda((base + screenOffset) >> 8);
    sta('destHigh');
    emit(0x18);
    abs(0xad, 'source');
    emit(0x69, extra & 255);
    sta('from');
    abs(0xad, 'sourceMid');
    emit(0x69, (extra >> 8) & 255);
    sta('fromMid');
    abs(0xad, 'sourceHigh');
    emit(0x69, 0);
    sta('fromHigh');
    emit(0xa2, rows);
    label(`${part}Row`);
    for (const [from, to] of [['dest', 0xdf02], ['destHigh', 0xdf03], ['from', 0xdf04], ['fromMid', 0xdf05], ['fromHigh', 0xdf06]]) {
      abs(0xad, from);
      sta(to);
    }
    lda(columns);
    sta(0xdf07);
    lda(0);
    sta(0xdf08);
    sta(REU.control);
    lda(FETCH);
    sta(REU.command);
    emit(0x18);
    abs(0xad, 'dest');
    emit(0x69, 40);
    sta('dest');
    branch(0x90, `${part}DestSame`);
    abs(0xee, 'destHigh');
    label(`${part}DestSame`);
    emit(0x18);
    abs(0xad, 'from');
    emit(0x69, columns);
    sta('from');
    branch(0x90, `${part}FromSame`);
    abs(0xee, 'fromMid');
    branch(0xd0, `${part}FromSame`);
    abs(0xee, 'fromHigh');
    label(`${part}FromSame`);
    emit(0xca);
    branch(0xd0, `${part}Row`);
  }
  emit(0x60);

  // Variables.
  for (const name of ['remaining', 'started', 'lastTick', 'delay', 'delayHigh', 'source', 'sourceMid', 'sourceHigh',
    'dest', 'destHigh', 'from', 'fromMid', 'fromHigh', 'left', 'leftHigh']) {
    label(name);
    emit(0);
  }
  label('missingText');
  for (const c of REU_MISSING_TEXT) emit(c.charCodeAt(0));
  emit(13, 0);
  label('loadErrorMessage');
  for (const c of REU_LOAD_ERROR_TEXT) emit(c.charCodeAt(0));
  emit(13, 0);
  chunks.forEach((_, index) => {
    label(`name${index}`);
    for (const c of chunkName(index)) emit(c.charCodeAt(0));
  });
  label('records');
  frameSlots.forEach((slot, i) => {
    const address = slot * pictureBytes;
    emit(ticks[i] & 255, ticks[i] >> 8, address & 255, (address >> 8) & 255, address >> 16);
  });
}
