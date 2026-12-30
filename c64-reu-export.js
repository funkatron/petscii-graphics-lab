/**
 * REU export (C64): frames as raw pictures in a RAM Expansion Unit.
 *
 * The D64 holds a small player (`ANIMATION`) and frame-data files (`F00`, `F01`, …).
 * At RUN the player checks for an REU, loads each data file into a RAM buffer with
 * the KERNAL, and stashes it into REU RAM by DMA. During playback each frame is one
 * DMA fetch per canvas row into screen RAM and one into color RAM, so copy time does
 * not depend on how much changed. Timing, repetitions, RUN/STOP and the exit path
 * match the standard players. See docs/expanded-memory.md.
 *
 * The same player also targets the C128's own extra RAM (`createC128Bank1Disk`): BASIC 7
 * stub at `$1C01`, frame files loaded by the KERNAL (`SETBNK`) into bank 1 and into the
 * bank-0 RAM under the ROMs ($4000-$FEFE of each, 97,790 bytes), and a CPU copier that maps
 * the picture's bank in (all RAM, no ROM or I/O) only while copying one row with IRQs masked.
 * The bottom 16 KB is made common RAM so the player and screen stay visible in every bank.
 *
 * The C128 80-column variant (`createC128VdcExtraDisk`) keeps the same storage and loading but
 * draws on the VDC: each changed row is staged from bank 0/1 into common-RAM buffers, then written
 * to VDC screen ($0000) and attribute ($0800) RAM through $D600/$D601 with IRQs masked. Frame
 * records carry a changed-row mask so unchanged rows are skipped; playback runs in FAST (2 MHz).
 *
 * `createC128VdcSharedDisk` is the smaller 80-column format: the row changes of c128-vdc-shared.js, with
 * a character set of the animation's own in VDC RAM. Nothing in the app chooses it yet.
 */
import {assemble, basicSysStub, centeredScreenOffset, cumulativeJiffies} from './c64-player-asm.js';
import {createD64Files, nativeMemoryLimit} from './c64-export.js';
import {MACHINE} from './machine-modes.js';
import {prepareVdcFrames} from './c128-vdc-export.js';
import {VdcSharedIneligible, encodeVdcShared} from './c128-vdc-shared.js';
import {withVdcHardwareInks} from './vdc-colors.js';
import {reason} from './i18n/catalog.js';

const ORIGIN = 0x0801;
const BUFFER_END = 0xa000;
const REU = {command: 0xdf01, c64: 0xdf02, reu: 0xdf04, length: 0xdf07, control: 0xdf0a};
const STASH = 0x90;
const FETCH = 0x91;
const REGISTERS = [0xdd00, 0xdd02, 0xd011, 0xd016, 0xd018, 0xd020, 0xd021, 0x00cc, 0x0288];
// C128: editor VIC shadow and IRQ-editor switch (as the standard player), plus the RAM configuration register.
const C128_REGISTERS = [...REGISTERS, 0x00d8, 0x0a2c, 0xd506];
const C128_ORIGIN = 0x1c01;
/** C128 RAM the player uses in each bank: above 16 KB of common RAM, below the MMU registers at $FF00. */
export const BANK1_START = 0x4000;
export const BANK1_END = 0xff00;
// One byte of each bank stays free: the KERNAL refuses a file whose end address is $FF00 (CMP #$FF at $F388).
const REGION_BYTES = BANK1_END - BANK1_START - 1;
// $FF00 values that map one bank as all RAM, including $D000-$DFFF (I/O would hide frame data there).
// Bank 1 first (no expansion needed), then bank 0 under the BASIC/KERNAL ROMs.
const C128_REGIONS = [{bank: 1, mmu: 0x7f}, {bank: 0, mmu: 0x3f}];
export const BANK1_BYTES = REGION_BYTES * C128_REGIONS.length;
const SETBNK = 0xff68;
// Copy cost: screen rows ~15 cycles/byte + ~90/row; color rows go through a common-RAM
// buffer (bank 1 read with I/O off, then written to color RAM with I/O on), ~29 cycles/byte + ~110/row.
const PAL_CYCLES_PER_TICK = 985248 / 60;
export function bank1CopyCycles(columns, rows) {
  return rows * (44 * columns + 200) + 200;
}
// Smaller frames on the C128 (phase 6, step 4). A layout is one screen-width strip (rows × 40) so changes apply
// straight to the screen. `fetch` copies banked bytes to common RAM with the processor (16 cycles a byte);
// whole colors and every change record pass through a common-RAM buffer. Counted from the emitted loops, with
// the setup figures rounded up; tests/c128-bank1-export.unit.mjs checks them against the py65 run.
export const BANK1_LAYOUT_CYCLES = {fetchPerByte: 16, fetchPerChunk: 70, fetchSetup: 120, colorWritePerByte: 14, colorWriteSetup: 40, frameSetup: 80};
const SCREEN_COLUMNS = 40;
function bank1FetchCycles(bytes) {
  return BANK1_LAYOUT_CYCLES.fetchSetup + Math.ceil(bytes / 256) * BANK1_LAYOUT_CYCLES.fetchPerChunk + bytes * BANK1_LAYOUT_CYCLES.fetchPerByte;
}
/** Cost model for `encodeLayouts` on the C128 extra RAM player, for a strip of `cells` bytes. */
export function bank1LayoutCosts(cells) {
  return {
    whole: (kind) => bank1FetchCycles(cells) + (kind === 'colors' ? BANK1_LAYOUT_CYCLES.colorWriteSetup + cells * BANK1_LAYOUT_CYCLES.colorWritePerByte : 0),
    changes: (record) => (record.length ? bank1FetchCycles(record.length) + changeCycles(record) : 0),
  };
}
// Test-only breakpoint addresses (host metadata; no program bytes), as in c64-export.js debugSymbols.
function debugSymbols(entry, labels) {
  return {entry, copy: labels.copy, drawn: labels.drawn, hold: labels.hold, exit: labels.exit, loadError: labels.loadError, noReu: labels.noReu};
}
const REU_HOST = {kind: 'reu', origin: ORIGIN, registers: REGISTERS, c128: false};
// C64 + REU, smaller frames: whole layouts and change records, prepared one frame ahead (phase 6).
const LAYOUT_HOST = {kind: 'layouts', origin: ORIGIN, registers: REGISTERS, c128: false};
const BANK1_HOST = {kind: 'bank1', origin: C128_ORIGIN, registers: C128_REGISTERS, c128: true};
// C128 80-column: only the RAM configuration and the speed register change; the VDC registers the
// player touches (cursor 10, colors 26) are saved separately and the 40/80 mode is put back on exit.
const VDC_HOST = {kind: 'vdc', origin: C128_ORIGIN, registers: [0xd506, 0xd030], c128: true};
// The same display with smaller frames: shared row changes and the animation's own characters.
const VDC_SHARED_HOST = {...VDC_HOST, kind: 'vdc-shared'};
const SWAPPER = 0xff5f;
const DLCHR = 0xff62; // KERNAL: copies the ROM character sets to VDC $2000-$3FFF. Needs IRQs masked.
const MODE = 0xd7;
const VDC_SCREEN = 0x0000;
const VDC_ATTRS = 0x0800;
const VDC_CHARACTERS = 0x2000;
const VDC_CHARACTER_POINTER = 0x20; // register 28 bits 7-5 for $2000
const VDC_COLUMNS = 80;
const VDC_ROWS = 25;
/** Changed-row mask bytes per frame record (25 rows). */
const VDC_MASK_BYTES = 8; // 4 screen-row mask bytes, then 4 attribute-row mask bytes
// Shared row changes, one frame record: ticks (2), changed rows (4), their banks (4), then one address for each changed row.
const SHARED_ROW_MASK_AT = 2;
const SHARED_BANK_MASK_AT = 6;
const SHARED_ADDRESSES_AT = 10;
const SHARED_FRAME_BYTES = SHARED_ADDRESSES_AT + VDC_ROWS * 2; // the longest one
const SHARED_ROW_BYTES = 135; // the longest row record encodeVdcShared() makes
/** Common REU sizes, smallest first, for the "needs at least" label. */
export const REU_SIZES = [128, 256, 512, 1024, 2048, 4096, 8192, 16384].map((kb) => kb * 1024);
export const REU_MISSING_TEXT = 'REU NOT FOUND';
export const REU_LOAD_ERROR_TEXT = 'LOAD ERROR';

/** Checks the canvas and frames, and returns the one character set (0 or 1) the frames use. */
function reuCharset({columns, rows, frames}) {
  if (!Number.isInteger(columns) || columns < 1 || columns > 40 || !Number.isInteger(rows) || rows < 1 || rows > 25) {
    throw Error(reason('canvasTooLarge', {host: 'REU', columns: 40, rows: 25}));
  }
  if (!Array.isArray(frames) || !frames.length) throw Error(reason('noFrames', {host: 'REU'}));
  let charset = null;
  for (const frame of frames) {
    for (const glyph of frame.cells) {
      if (glyph === '') continue;
      if (!Number.isInteger(glyph) || glyph < 0 || glyph > 511) throw Error('Invalid unified glyph ID');
      const bank = glyph >> 8;
      if (charset === null) charset = bank;
      else if (charset !== bank) {
        throw Error(reason('reuCharsets'));
      }
    }
  }
  return charset ?? 0;
}

/** Unique raw pictures (screen codes, then color nibbles) and each frame's picture slot. */
export function encodeReuPictures({columns, rows, frames}) {
  const charset = reuCharset({columns, rows, frames});
  const cellCount = columns * rows;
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
  return {charset, pictureBytes: cellCount * 2, pictures, frameSlots};
}

/*
 * Smaller frames (docs/expanded-memory.md, phase 6). A frame has two layouts: glyphs (screen codes)
 * and colors. Each is stored either whole, once however many frames use it, or as the changes from
 * the frame before. The rule: a frame is never later than with whole pictures, so changes are used
 * only when they are smaller and can be applied in the time available.
 */
const LAYOUT_KINDS = ['glyphs', 'colors'];
const MAX_RUN = 255;
const RUN_HEADER_BYTES = 2; // [cells to skip][bytes that follow]
// Unchanged cells this short inside a run of changes are stored as literals: a new run header costs as much.
const SHORT_GAP = RUN_HEADER_BYTES;
// Player costs in CPU cycles, measured from the assembled C64 REU player in the py65 harness on 2026-12-16
// (REU transfers counted at a cycle a byte). `irqPerTick` and `loopMargin` are allowances, not measurements:
// the harness does not run the KERNAL's jiffy interrupt.
export const LAYOUT_CYCLES = {perRecord: 120, perRun: 126, perChangedByte: 20, wholeSetup: 50, prepareSetup: 120, showPerRow: 224, showSetup: 100,
  irqPerTick: 1200, loopMargin: 600};
/** Cycles to bring one layout up to date from a whole copy, and to stash and show a prepared frame. */
export function layoutFrameCycles(columns, rows) {
  const cellCount = columns * rows;
  return {
    wholeLayout: cellCount + LAYOUT_CYCLES.wholeSetup,
    stashAndShow: LAYOUT_CYCLES.prepareSetup + cellCount * 2 + rows * (LAYOUT_CYCLES.showPerRow + columns * 2) + LAYOUT_CYCLES.showSetup,
  };
}

/** Changes that turn `before` into `now`: runs of [skip][count][count bytes]. Unchanged cells at the end are left out. */
export function encodeLayoutChanges(now, before) {
  const out = [];
  let position = 0;
  let lastChange = now.length - 1;
  while (lastChange >= 0 && now[lastChange] === before[lastChange]) lastChange--;
  while (position <= lastChange) {
    let skip = 0;
    while (position <= lastChange && now[position] === before[position] && skip < MAX_RUN) {
      position++;
      skip++;
    }
    const start = position;
    while (position <= lastChange && position - start < MAX_RUN) {
      let gap = 0;
      while (gap <= SHORT_GAP && now[position + gap] === before[position + gap]) gap++;
      if (gap > SHORT_GAP) break;
      position++;
    }
    out.push(skip, position - start, ...now.slice(start, position));
  }
  return Uint8Array.from(out);
}

/** Applies a change record to `layout` in place. The reference for the players and the tests. */
export function applyLayoutChanges(layout, record) {
  let position = 0;
  for (let at = 0; at < record.length;) {
    position += record[at];
    const count = record[at + 1];
    if (at + RUN_HEADER_BYTES + count > record.length || position + count > layout.length) throw Error('Invalid layout change record');
    layout.set(record.subarray(at + RUN_HEADER_BYTES, at + RUN_HEADER_BYTES + count), position);
    position += count;
    at += RUN_HEADER_BYTES + count;
  }
  return layout;
}

function changeCycles(record) {
  let runs = 0;
  for (let at = 0; at < record.length; at += RUN_HEADER_BYTES + record[at + 1]) runs++;
  const changed = record.length - runs * RUN_HEADER_BYTES;
  return LAYOUT_CYCLES.perRecord + runs * LAYOUT_CYCLES.perRun + changed * LAYOUT_CYCLES.perChangedByte;
}

/**
 * Cycles available to bring both layouts of frame `index` up to date: the time the frame before it is on screen,
 * less the interrupt's share and the fixed cost of stashing and showing a frame.
 */
export function layoutCycleBudget(ticks, {columns, rows}, cyclesPerTick = PAL_CYCLES_PER_TICK) {
  const {stashAndShow} = layoutFrameCycles(columns, rows);
  return (index) => {
    const held = ticks[(index + ticks.length - 1) % ticks.length];
    return held * (cyclesPerTick - LAYOUT_CYCLES.irqPerTick) - LAYOUT_CYCLES.loopMargin - stashAndShow;
  };
}

/**
 * Encodes frames as whole layouts and change records.
 * `cycleBudget(frameIndex)` gives the cycles available to prepare that frame; by default it comes from the frame durations.
 * Returns, per frame and per kind, either `{whole: slot}` or `{changes: Uint8Array}`. Frame 0 is always whole,
 * so playback can start from nothing and the loop can restart from any state.
 * `costs` ({whole(kind), changes(record, kind)}, in cycles) describes another player; by default the C64 REU player's.
 */
export function encodeLayouts({columns, rows, frames, cycleBudget, costs}) {
  const charset = reuCharset({columns, rows, frames});
  const cellCount = columns * rows;
  const budgetFor = cycleBudget ?? layoutCycleBudget(cumulativeJiffies(frames, 'REU'), {columns, rows});
  const {wholeLayout} = layoutFrameCycles(columns, rows);
  const cost = costs ?? {whole: () => wholeLayout, changes: changeCycles};
  const planes = frames.map((frame) => {
    if (frame.cells.length !== cellCount || frame.inks.length !== cellCount) throw Error('REU frame size does not match the canvas');
    return {
      glyphs: Uint8Array.from(frame.cells, (glyph) => (glyph === '' ? 32 : glyph & 255)),
      colors: Uint8Array.from(frame.inks, (ink) => ink & 15),
    };
  });
  const whole = {glyphs: [], colors: []};
  const slots = {glyphs: new Map(), colors: new Map()};
  const slotFor = (kind, layout) => {
    const key = layout.join(',');
    if (!slots[kind].has(key)) {
      slots[kind].set(key, whole[kind].length);
      whole[kind].push(layout);
    }
    return slots[kind].get(key);
  };
  let changeBytes = 0;
  const encodedFrames = planes.map((plane, index) => {
    const records = {};
    if (index > 0) {
      for (const kind of LAYOUT_KINDS) {
        const record = encodeLayoutChanges(plane[kind], planes[index - 1][kind]);
        if (record.length < cellCount) records[kind] = {bytes: record, cycles: cost.changes(record, kind)};
      }
    }
    const frameCost = () => LAYOUT_KINDS.reduce((total, kind) => total + (records[kind]?.cycles ?? cost.whole(kind)), 0);
    const budget = budgetFor(index);
    while (frameCost() > budget && Object.keys(records).length) {
      // Too slow: store the costliest changed layout whole instead.
      const slowest = Object.keys(records).sort((a, b) => records[b].cycles - records[a].cycles)[0];
      delete records[slowest];
    }
    const encoded = {cycles: frameCost()};
    for (const kind of LAYOUT_KINDS) {
      if (records[kind]) {
        encoded[kind] = {changes: records[kind].bytes};
        changeBytes += records[kind].bytes.length;
      } else {
        encoded[kind] = {whole: slotFor(kind, plane[kind])};
      }
    }
    return encoded;
  });
  const wholeBytes = (whole.glyphs.length + whole.colors.length) * cellCount;
  return {charset, cellCount, glyphLayouts: whole.glyphs, colorLayouts: whole.colors, frames: encodedFrames, wholeBytes, changeBytes};
}

/** Rebuilds every frame's layouts from `encodeLayouts` output, in playback order. */
export function decodeLayouts(encoded) {
  const current = {glyphs: new Uint8Array(encoded.cellCount), colors: new Uint8Array(encoded.cellCount)};
  const wholeOf = {glyphs: encoded.glyphLayouts, colors: encoded.colorLayouts};
  return encoded.frames.map((frame) => {
    for (const kind of LAYOUT_KINDS) {
      if (frame[kind].changes) applyLayoutChanges(current[kind], frame[kind].changes);
      else current[kind].set(wholeOf[kind][frame[kind].whole]);
    }
    return {glyphs: current.glyphs.slice(), colors: current.colors.slice()};
  });
}

/** Smallest common REU size that holds `bytes`, or null when none does. */
export function reuSizeFor(bytes) {
  return REU_SIZES.find((size) => size >= bytes) ?? null;
}

function chunkName(index) {
  return 'F' + String(index).padStart(2, '0');
}

// Pictures of main memory the smaller-frames player keeps in the load buffer: the working copy, and half of one for a change record.
const LAYOUT_WORK_PICTURES = 1.5;
const LAYOUT_DESCRIPTOR = ['Changes', 'Addr', 'AddrMid', 'AddrHigh', 'Len', 'LenHigh'];

/**
 * REU image for `encodeLayouts` output: whole glyph layouts, whole color layouts, then the change records.
 * Each frame record waits for the frame before it (the last frame, for frame 0), then names where each layout comes from.
 */
function placeLayouts(encoded, ticks) {
  const {cellCount, glyphLayouts, colorLayouts, frames} = encoded;
  const wholeBase = {glyphs: 0, colors: glyphLayouts.length * cellCount};
  const data = new Uint8Array(encoded.wholeBytes + encoded.changeBytes);
  glyphLayouts.forEach((layout, slot) => data.set(layout, wholeBase.glyphs + slot * cellCount));
  colorLayouts.forEach((layout, slot) => data.set(layout, wholeBase.colors + slot * cellCount));
  let next = encoded.wholeBytes;
  const records = frames.map((frame, index) => {
    const record = {wait: ticks[(index + ticks.length - 1) % ticks.length]};
    for (const kind of LAYOUT_KINDS) {
      if (frame[kind].changes) {
        record[kind] = {changes: 1, address: next, length: frame[kind].changes.length};
        data.set(frame[kind].changes, next);
        next += frame[kind].changes.length;
      } else {
        record[kind] = {changes: 0, address: wholeBase[kind] + frame[kind].whole * cellCount, length: cellCount};
      }
    }
    return record;
  });
  return {charset: encoded.charset, data, records, scratch: data.length, lastTicks: ticks[ticks.length - 1],
    glyphLayouts: glyphLayouts.length, colorLayouts: colorLayouts.length, changeBytes: encoded.changeBytes};
}

/**
 * Build the player PRG and data files for `createD64Files()`.
 * Input matches createC64Program: {columns, rows, background, frames: [{cells, inks, durationMs}], repetitions}.
 */
export function createC64ReuProgram(input) {
  const program = input.layouts === undefined ? smallestReuProgram(input) : buildC64ReuProgram(input, Boolean(input.layouts));
  if (!input.analyze && program.diagnostics.diskBlocks > program.diagnostics.diskLimit) {
    throw Error(reason('oneDisk'));
  }
  return program;
}

/**
 * Both players show every frame on time, so the one that needs fewer disk blocks is used.
 * `layouts: true` or `false` in the input picks one player instead (tests and measurements).
 */
function smallestReuProgram(input) {
  const attempt = (useLayouts) => {
    try {
      return {program: buildC64ReuProgram(input, useLayouts)};
    } catch (error) {
      return {error};
    }
  };
  const pictures = attempt(false);
  const layouts = attempt(true);
  if (!layouts.program) {
    if (pictures.error) throw pictures.error;
    return pictures.program;
  }
  if (!pictures.program) return layouts.program;
  return layouts.program.diagnostics.diskBlocks < pictures.program.diagnostics.diskBlocks ? layouts.program : pictures.program;
}

function buildC64ReuProgram(input, useLayouts) {
  const {columns, rows, background, frames, repetitions = 0} = input;
  if (!Number.isInteger(background) || background < 0 || background > 15) throw Error('Invalid REU display settings');
  if (!Number.isInteger(repetitions) || repetitions < 0 || repetitions > 100) {
    throw Error(reason('repetitions', {host: 'REU'}));
  }
  const ticks = cumulativeJiffies(frames, 'REU');
  const cellCount = columns * rows;
  const layouts = useLayouts ? placeLayouts(encodeLayouts({columns, rows, frames}), ticks) : null;
  const encoded = layouts ? {charset: layouts.charset, pictures: [], pictureBytes: cellCount * 2, frameSlots: []} : encodeReuPictures({columns, rows, frames});
  const data = layouts ? layouts.data : new Uint8Array(encoded.pictures.length * encoded.pictureBytes);
  encoded.pictures.forEach((picture, slot) => data.set(picture, slot * encoded.pictureBytes));
  // The prepared frame is stashed after the data, so the REU needs room for one more picture.
  const reuBytes = data.length + (layouts ? cellCount * 2 : 0);
  if (reuBytes > 0xffffff) throw Error(reason('reuTooLarge'));
  const screenOffset = centeredScreenOffset(columns, rows);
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
    for (let at = 0; at < data.length; at += chunkSize) chunks.push({offset: at, length: Math.min(chunkSize, data.length - at)});
    const stub = basicSysStub(ORIGIN);
    program = assemble(stub.entry, (asm) => emitPlayer(asm, {
      host: layouts ? LAYOUT_HOST : REU_HOST, background, charset: encoded.charset, repetitions, chunks, buffer: planned, columns, rows,
      screenOffset, cellCount, frameCount, ticks, frameSlots: encoded.frameSlots, pictureBytes: encoded.pictureBytes, layouts,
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
  if (bufferStart + Math.max(256, layouts ? LAYOUT_WORK_PICTURES * cellCount * 2 : 0) > BUFFER_END) throw Error(reason('reuTables'));
  const prg = new Uint8Array([ORIGIN & 255, ORIGIN >> 8, ...program.stub.stub, ...program.bytes]);
  const files = [{name: 'ANIMATION', bytes: prg}, ...chunks.map((chunk, index) => {
    const bytes = new Uint8Array(chunk.length + 2);
    bytes[0] = bufferStart & 255;
    bytes[1] = bufferStart >> 8;
    bytes.set(data.subarray(chunk.offset, chunk.offset + chunk.length), 2);
    return {name: chunkName(index), bytes};
  })];
  if (files.length > 8) throw Error(reason('reuDirectory'));
  const diskBlocks = files.reduce((sum, file) => sum + Math.ceil(file.bytes.length / 254), 0);
  const diagnostics = {
    renderer: layouts ? 'reu-layouts' : 'reu',
    programBytes: prg.length - 2,
    reuBytes,
    reuSize: reuSizeFor(reuBytes),
    pictures: encoded.pictures.length,
    ...(layouts ? {glyphLayouts: layouts.glyphLayouts, colorLayouts: layouts.colorLayouts, changeBytes: layouts.changeBytes} : {}),
    frames: frameCount,
    chunks: chunks.length,
    bufferStart,
    diskBlocks,
    diskLimit: 664,
    charset: encoded.charset,
  };
  return {bytes: prg, files, diagnostics, debugSymbols: {...debugSymbols(program.stub.entry, program.labels), ...(layouts ? {prepare: program.labels.prepare, prepared: program.labels.prepared} : {})}};
}

/** D64 with the REU player and its data files. */
export function createC64ReuDisk(input) {
  const program = createC64ReuProgram(input);
  return {...program, disk: createD64Files(program.files)};
}

function emitPlayer(asm, plan) {
  const {emit, label, abs, branch, immLabel} = asm;
  const {host, background, charset, repetitions, chunks, buffer, columns, rows, screenOffset, cellCount, frameCount, ticks, frameSlots, pictureBytes, layouts, shared} = plan;
  const layoutNames = layouts ? LAYOUT_KINDS.flatMap((kind) => LAYOUT_DESCRIPTOR.map((part) => kind + part)) : [];
  const lda = (v) => emit(0xa9, v & 255);
  const sta = (a) => abs(0x8d, a);
  // Branch anywhere: the opposite branch skips a JMP (BNE↔BEQ, BCC↔BCS differ in bit 5).
  const far = (op, target) => {
    emit(op ^ 0x20, 3);
    abs(0x4c, target);
  };

  const setRecordPointer = (address) => {
    lda(address & 255);
    emit(0x85, 0xfb);
    lda(address >> 8);
    emit(0x85, 0xfc);
  };

  // Save scratch zero page and display registers, as the standard players do.
  for (let z = 0xfb; z <= 0xfe; z++) emit(0xa5, z, 0x48);
  for (const address of host.registers) {
    abs(0xad, address);
    emit(0x48);
  }
  emit(0xd8);
  const vdc = host.kind === 'vdc' || host.kind === 'vdc-shared';
  const banked = host.kind === 'bank1' || vdc;
  // C64 + REU prepares each frame off screen, a frame ahead. The C128 applies layouts straight to the screen when the frame is due.
  const ahead = Boolean(layouts) && !banked;
  if (banked) {
    abs(0xad, 0xff00);
    sta('mmu');
    abs(0x4c, 'loadFiles');
  }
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

  // Load each data file into the buffer and stash it in REU RAM (C128: straight into bank 1).
  label('loadFiles');
  chunks.forEach((chunk, index) => {
    if (banked) {
      lda(chunk.bank);
      emit(0xa2, 0);
      abs(0x20, SETBNK);
    }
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
    const target = banked ? chunk.address : buffer;
    emit(0xa2, target & 255, 0xa0, target >> 8);
    abs(0x20, 0xffd5);
    branch(0x90, `loaded${index}`);
    abs(0x4c, 'loadError');
    label(`loaded${index}`);
    if (banked) return;
    for (const [address, value] of [
      [0xdf02, buffer & 255], [0xdf03, buffer >> 8],
      [0xdf04, chunk.offset & 255], [0xdf05, (chunk.offset >> 8) & 255], [0xdf06, chunk.offset >> 16],
      [0xdf07, chunk.length & 255], [0xdf08, chunk.length >> 8], [REU.control, 0], [REU.command, STASH],
    ]) {
      lda(value);
      sta(address);
    }
  });

  if (banked) {
    // Loads done: default load bank again, then share the bottom 16 KB (player, screen) with bank 1.
    lda(0);
    emit(0xaa);
    abs(0x20, SETBNK);
    abs(0xad, 0xd506);
    emit(0x09, 0x07);
    sta(0xd506);
  }
  if (vdc) {
    emitVdcSetup({emit, label, abs, branch}, plan, {lda, sta});
    if (shared) {
      emitVdcSharedSetup(asm, plan, {lda, sta});
    } else {
      lda(1);
      sta('fullDraw');
    }
  } else {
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
    ...(host.c128 ? [[0x00d8, 255], [0x0a2c, charset ? 0x17 : 0x15]] : []),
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
  }

  if (ahead) {
    // Every frame is shown from the same place: the prepared picture stashed after the data.
    for (const [name, value] of [['source', layouts.scratch & 255], ['sourceMid', (layouts.scratch >> 8) & 255], ['sourceHigh', layouts.scratch >> 16]]) {
      lda(value);
      sta(name);
    }
  }
  lda(repetitions);
  sta('remaining');
  lda(0);
  sta('started');
  // Shared row changes: the pointer runs on through the loop, so it is set once, to the start picture.
  if (shared) setRecordPointer(shared.startAddress);
  abs(0x4c, 'restart');

  // Frame records: ticks low/high, then the picture's REU address low/middle/high.
  // $FB/$FC (saved above) points at the current frame record.
  label('restart');
  if (!shared) {
    immLabel(0xa9, 'records');
    emit(0x85, 0xfb);
    immLabel(0xa9, 'records', true);
    emit(0x85, 0xfc);
  }
  lda(frameCount & 255);
  sta('left');
  lda(frameCount >> 8);
  sta('leftHigh');

  label('frame');
  if (shared) emitSharedFrameRead(asm, plan, {sta});
  else emit(0xa0, 0);
  const recordTargets = layouts ? ['delay', 'delayHigh', ...layoutNames] : ['delay', 'delayHigh', 'source', 'sourceMid', 'sourceHigh'];
  if (host.kind === 'vdc') {
    for (let m = 0; m < VDC_MASK_BYTES; m++) recordTargets.push(`mask${m}`);
  }
  for (const target of shared ? [] : recordTargets) {
    emit(0xb1, 0xfb);
    sta(target);
    emit(0xc8);
  }
  if (banked) {
    // The CPU copy takes a few jiffies: start the clock before the first picture, not after it.
    abs(0xad, 'started');
    branch(0xd0, 'clockRunning');
    abs(0xee, 'started');
    emit(0xa5, 0xa2);
    sta('lastTick');
    label('clockRunning');
  }
  if (ahead) {
    // Prepare this frame off screen, then wait out the frame before it. Nothing is on screen before the first frame.
    abs(0x20, 'prepare');
    abs(0xad, 'started');
    branch(0xd0, 'layoutWait');
    abs(0xee, 'started');
    emit(0xa5, 0xa2);
    sta('lastTick');
    abs(0x4c, 'copy');
    label('layoutWait');
    abs(0x20, 'waitDelay');
  }
  label('copy'); // test-only breakpoint: picture copy starts
  abs(0x20, 'drawFrame');
  label('drawn'); // test-only breakpoint: one picture fully copied
  emit(0x18, 0xa5, 0xfb);
  if (shared) abs(0x6d, 'addressAt'); // drawFrame left it at the end of this record
  else emit(0x69, recordTargets.length);
  emit(0x85, 0xfb);
  branch(0x90, 'recordSame');
  emit(0xe6, 0xfc);
  label('recordSame');
  if (shared) {
    // The loop comes round after frame 0, which is stored last.
    emit(0xc9, shared.endAddress & 255);
    branch(0xd0, 'loopSame');
    emit(0xa5, 0xfc, 0xc9, shared.endAddress >> 8);
    branch(0xd0, 'loopSame');
    setRecordPointer(shared.loopAddress);
    label('loopSame');
  }
  // Count down frames.
  abs(0xad, 'left');
  branch(0xd0, 'leftLow');
  abs(0xce, 'leftHigh');
  label('leftLow');
  abs(0xce, 'left');
  abs(0xad, 'left');
  abs(0x0d, 'leftHigh');
  branch(0xd0, 'frameReady');
  if (!ahead) abs(0x20, 'waitDelay');
  abs(0xad, 'remaining');
  branch(0xf0, 'again');
  abs(0xce, 'remaining');
  branch(0xd0, 'again');
  if (ahead) {
    // The wait normally happens before the next frame; there is none, so wait out the last frame here.
    lda(layouts.lastTicks & 255);
    sta('delay');
    lda(layouts.lastTicks >> 8);
    sta('delayHigh');
    abs(0x20, 'waitDelay');
  }
  abs(0x4c, 'hold');
  label('again');
  abs(0x4c, 'restart');

  label('frameReady');
  if (!ahead) abs(0x20, 'waitDelay');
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
  if (banked) {
    lda(0);
    emit(0xaa);
    abs(0x20, SETBNK);
  }
  emit(0xa2, 0);
  label('loadErrorText');
  abs(0xbd, 'loadErrorMessage');
  branch(0xf0, 'exitNoReset');
  abs(0x20, 0xffd2);
  emit(0xe8);
  branch(0xd0, 'loadErrorText');

  label('exitNoReset');
  // Nothing on screen was changed; restore and return without clearing so the message stays.
  for (const address of [...host.registers].reverse()) {
    emit(0x68);
    sta(address);
  }
  for (let z = 0xfe; z >= 0xfb; z--) emit(0x68, 0x85, z);
  emit(0x60);

  label('exit');
  if (vdc) {
    // Put back the VDC cursor and colors before the registers (FAST off, common RAM back).
    emit(0x78);
    abs(0xad, 'savedCursor');
    emit(0xa2, 10);
    abs(0x20, 'vdcWrite');
    abs(0xad, 'savedColors');
    emit(0xa2, 26);
    abs(0x20, 'vdcWrite');
    emit(0x58);
    if (shared) emitVdcSharedExit(asm, plan, {lda});
  }
  for (const address of [...host.registers].reverse()) {
    emit(0x68);
    sta(address);
  }
  for (let z = 0xfe; z >= 0xfb; z--) emit(0x68, 0x85, z);
  lda(147);
  abs(0x20, 0xffd2);
  if (vdc) {
    // Back to 40 columns only if the user started there.
    emit(0xa5, MODE, 0x29, 0x80);
    abs(0xcd, 'savedMode');
    branch(0xf0, 'modeRestored');
    abs(0x20, SWAPPER);
    label('modeRestored');
  }
  emit(0x60);

  label('drawFrame');
  if (host.kind === 'bank1' && layouts) emitBank1Layouts({emit, label, abs, branch}, plan, {lda, sta, far});
  else if (host.kind === 'bank1') emitBank1Copy({emit, label, abs, branch}, plan, {lda, sta});
  else if (shared) emitVdcShared(asm, plan, {lda, sta});
  else if (vdc) emitVdcCopy({emit, label, abs, branch}, plan, {lda, sta});
  else emitReuCopy({emit, label, abs, branch}, plan, {lda, sta});
  if (ahead) emitLayoutPrepare({emit, label, abs, branch}, plan, {lda, sta, far});
  if (layouts) emitApplyRecord({emit, label, abs, branch});

  // Variables.
  for (const name of ['remaining', 'started', 'lastTick', 'delay', 'delayHigh', 'source', 'sourceMid', 'sourceHigh',
    'dest', 'destHigh', 'from', 'fromMid', 'fromHigh', 'left', 'leftHigh', ...(banked ? ['mmu'] : []),
    ...(layouts ? [...layoutNames, 'remain', 'remainHigh', 'run'] : []),
    ...(layouts && banked ? ['fetchLen', 'fetchLenHigh', 'fetchMmu'] : []),
    ...(host.kind === 'vdc' ? ['savedMode', 'savedCursor', 'savedColors', 'fullDraw', 'rowIndex', 'maskBits', 'attrBits', 'rowFlags',
      'vdcScreen', 'vdcScreenHigh', 'vdcAttr', 'vdcAttrHigh', ...Array.from({length: VDC_MASK_BYTES}, (_, m) => `mask${m}`)] : []),
    ...(shared ? ['savedMode', 'savedCursor', 'savedColors', 'savedCharacters', 'rowIndex', 'maskBits', 'bankBits', 'rowMmu',
      'vdcScreen', 'vdcScreenHigh', 'addressAt', 'rowEnd', 'planeLow', 'planeHigh',
      'fillValue', 'fillRows', 'fillAddress', 'fillAddressHigh', 'charactersLeft', 'characterAt', 'characterAtHigh'] : [])]) {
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
  if (shared) emitSharedTables(asm, plan);
  label('records');
  for (const record of layouts?.records ?? []) {
    emit(record.wait & 255, record.wait >> 8);
    for (const kind of LAYOUT_KINDS) {
      const {changes, address, length} = record[kind];
      emit(changes, address & 255, (address >> 8) & 255, address >> 16, length & 255, length >> 8);
    }
  }
  frameSlots.forEach((slot, i) => {
    if (banked) {
      // C128: picture address, then the $FF00 value that maps its bank (80-col: then the changed-row mask).
      const {address, mmu} = plan.places[slot];
      emit(ticks[i] & 255, ticks[i] >> 8, address & 255, address >> 8, mmu);
      if (host.kind === 'vdc') emit(...plan.rowMasks[i]);
      return;
    }
    const address = slot * pictureBytes;
    emit(ticks[i] & 255, ticks[i] >> 8, address & 255, (address >> 8) & 255, address >> 16);
  });
}

// Smaller frames: bring the working copy (glyphs, then colors, in the load buffer) up to the next frame, off screen,
// then stash it after the data in the REU, where drawFrame shows it from. A whole layout is one REU fetch; a change
// record is fetched to the buffer behind the working copy and applied by the processor.
function emitLayoutPrepare({emit, label, abs, branch}, plan, {lda, sta, far}) {
  const {buffer, cellCount, layouts} = plan;
  const recordBuffer = buffer + cellCount * 2;
  const constant = (value) => () => lda(value);
  const variable = (name) => () => abs(0xad, name);
  // One REU transfer: every register is set each time, because a transfer leaves them advanced.
  const transfer = (command, c64, reuAddress, length) => {
    const registers = [[0xdf02, constant(c64)], [0xdf03, constant(c64 >> 8)], ...reuAddress.map((load, i) => [0xdf04 + i, load]),
      [0xdf07, length[0]], [0xdf08, length[1]], [REU.control, constant(0)], [REU.command, constant(command)]];
    for (const [register, load] of registers) {
      load();
      sta(register);
    }
  };

  label('prepare'); // test-only breakpoint: preparation starts
  emit(0xa5, 0xfb, 0x48, 0xa5, 0xfc, 0x48); // the frame-record pointer is borrowed to read the change record
  LAYOUT_KINDS.forEach((kind, index) => {
    const work = buffer + index * cellCount;
    const address = ['Addr', 'AddrMid', 'AddrHigh'].map((part) => variable(kind + part));
    abs(0xad, kind + 'Changes');
    branch(0xd0, kind + 'Record');
    transfer(FETCH, work, address, [constant(cellCount), constant(cellCount >> 8)]);
    abs(0x4c, kind + 'Ready');
    label(kind + 'Record');
    abs(0xad, kind + 'Len');
    abs(0x0d, kind + 'LenHigh');
    far(0xf0, kind + 'Ready'); // nothing changed in this layout
    transfer(FETCH, recordBuffer, address, [variable(kind + 'Len'), variable(kind + 'LenHigh')]);
    for (const [zeroPage, value] of [[0xfb, recordBuffer & 255], [0xfc, recordBuffer >> 8], [0xfd, work & 255], [0xfe, work >> 8]]) {
      lda(value);
      emit(0x85, zeroPage);
    }
    for (const [name, from] of [['remain', kind + 'Len'], ['remainHigh', kind + 'LenHigh']]) {
      abs(0xad, from);
      sta(name);
    }
    abs(0x20, 'applyRecord');
    label(kind + 'Ready');
  });
  transfer(STASH, buffer, [layouts.scratch & 255, (layouts.scratch >> 8) & 255, layouts.scratch >> 16].map(constant),
    [constant(cellCount * 2), constant((cellCount * 2) >> 8)]);
  emit(0x68, 0x85, 0xfc, 0x68, 0x85, 0xfb);
  label('prepared'); // test-only breakpoint: the next frame is ready to show
  emit(0x60);
}

// Applies a change record: $FB/$FC reads it, $FD/$FE writes the layout, `remain` holds its length.
function emitApplyRecord({emit, label, abs, branch}) {
  const sta = (a) => abs(0x8d, a);
  // 16-bit add or subtract, in place, on a zero-page or absolute low/high pair.
  let site = 0;
  const adjust = (subtract, low, high, operand, zeroPage) => {
    const name = `layoutCarry${site++}`;
    emit(subtract ? 0x38 : 0x18);
    if (zeroPage) emit(0xa5, low); else abs(0xad, low);
    operand(subtract ? 0xe9 : 0x69, subtract ? 0xed : 0x6d);
    if (zeroPage) emit(0x85, low); else sta(low);
    branch(subtract ? 0xb0 : 0x90, name);
    if (zeroPage) emit(subtract ? 0xc6 : 0xe6, high); else abs(subtract ? 0xce : 0xee, high);
    label(name);
  };
  const by = (value) => (immediate) => emit(immediate, value);
  const byRun = (immediate, absolute) => abs(absolute, 'run');

  // Runs of [skip][count][count bytes]: $FB/$FC reads the record, $FD/$FE writes the working copy.
  label('applyRecord');
  abs(0xad, 'remain');
  abs(0x0d, 'remainHigh');
  branch(0xd0, 'applyRun');
  emit(0x60);
  label('applyRun');
  emit(0xa0, 0, 0x18, 0xb1, 0xfb, 0x65, 0xfd, 0x85, 0xfd); // skip
  branch(0x90, 'applySkipped');
  emit(0xe6, 0xfe);
  label('applySkipped');
  emit(0xc8, 0xb1, 0xfb);
  sta('run');
  adjust(false, 0xfb, 0xfc, by(RUN_HEADER_BYTES), true);
  adjust(true, 'remain', 'remainHigh', by(RUN_HEADER_BYTES), false);
  abs(0xae, 'run');
  branch(0xf0, 'applyRecord');
  emit(0xa0, 0);
  label('applyByte');
  emit(0xb1, 0xfb, 0x91, 0xfd, 0xc8, 0xca);
  branch(0xd0, 'applyByte');
  adjust(false, 0xfb, 0xfc, byRun, true);
  adjust(false, 0xfd, 0xfe, byRun, true);
  adjust(true, 'remain', 'remainHigh', byRun, false);
  abs(0x4c, 'applyRecord');
}

// C128 smaller frames: bring the screen strip (rows × 40 from the canvas's first row) up to this frame.
// Whole glyphs are fetched from their bank straight to screen RAM, which is common. Color RAM is I/O, hidden
// while a RAM bank is mapped, so whole colors and every change record are fetched to a common-RAM buffer first.
function emitBank1Layouts({emit, label, abs, branch}, plan, {lda, sta, far}) {
  const {cellCount, screenOffset, recordBuffer} = plan;
  const operand = (name) => {
    label(name);
    emit(0);
    label(name + 'High');
    emit(0);
  };
  const setWord = (name, value) => {
    lda(value & 255);
    sta(name);
    lda(value >> 8);
    sta(name + 'High');
  };
  emit(0xa5, 0xfb, 0x48, 0xa5, 0xfc, 0x48); // the frame-record pointer is borrowed to read change records
  LAYOUT_KINDS.forEach((kind, index) => {
    const dest = (index ? 0xd800 : 0x0400) + screenOffset;
    abs(0xad, kind + 'Len');
    abs(0x0d, kind + 'LenHigh');
    far(0xf0, kind + 'Done'); // nothing changed in this layout
    for (const [from, to] of [['Addr', 'fetchFrom'], ['AddrMid', 'fetchFromHigh'], ['AddrHigh', 'fetchMmu'], ['Len', 'fetchLen'], ['LenHigh', 'fetchLenHigh']]) {
      abs(0xad, kind + from);
      sta(to);
    }
    abs(0xad, kind + 'Changes');
    branch(0xd0, kind + 'Record');
    setWord('fetchTo', index ? recordBuffer : dest);
    abs(0x20, 'fetch');
    if (index) {
      // Buffer to color RAM: whole pages together, then the rest.
      const pages = cellCount >> 8;
      const rest = cellCount & 255;
      emit(0xa2, 0);
      if (pages) {
        label('colorPages');
        for (let page = 0; page < pages; page++) {
          abs(0xbd, recordBuffer + page * 256);
          abs(0x9d, dest + page * 256);
        }
        emit(0xe8);
        branch(0xd0, 'colorPages');
      }
      if (rest) {
        label('colorRest');
        abs(0xbd, recordBuffer + pages * 256);
        abs(0x9d, dest + pages * 256);
        emit(0xe8, 0xe0, rest);
        branch(0xd0, 'colorRest');
      }
    }
    abs(0x4c, kind + 'Done');
    label(kind + 'Record');
    setWord('fetchTo', recordBuffer);
    abs(0x20, 'fetch');
    for (const [zeroPage, value] of [[0xfb, recordBuffer & 255], [0xfc, recordBuffer >> 8], [0xfd, dest & 255], [0xfe, dest >> 8]]) {
      lda(value);
      emit(0x85, zeroPage);
    }
    for (const [name, from] of [['remain', kind + 'Len'], ['remainHigh', kind + 'LenHigh']]) {
      abs(0xad, from);
      sta(name);
    }
    abs(0x20, 'applyRecord');
    label(kind + 'Done');
  });
  emit(0x68, 0x85, 0xfc, 0x68, 0x85, 0xfb);
  emit(0x60);

  // Copy fetchLen bytes from the bank `fetchMmu` maps to common RAM, a page at a time with IRQs masked.
  label('fetch');
  abs(0xad, 'fetchLenHigh');
  branch(0xf0, 'fetchLast');
  emit(0xa2, 0);
  abs(0x20, 'fetchChunk');
  abs(0xee, 'fetchFromHigh');
  abs(0xee, 'fetchToHigh');
  abs(0xce, 'fetchLenHigh');
  abs(0x4c, 'fetch');
  label('fetchLast');
  abs(0xae, 'fetchLen');
  branch(0xd0, 'fetchChunk');
  emit(0x60);
  label('fetchChunk'); // X bytes (0 means 256)
  emit(0x78);
  abs(0xad, 'fetchMmu');
  sta(0xff00);
  emit(0xa0, 0);
  label('fetchByte');
  emit(0xb9);
  operand('fetchFrom');
  emit(0x99);
  operand('fetchTo');
  emit(0xc8, 0xca);
  branch(0xd0, 'fetchByte');
  abs(0xad, 'mmu');
  sta(0xff00);
  emit(0x58);
  emit(0x60);
}

// C128 banks 0/1: per row, map the picture's bank (all RAM; record byte 5 holds its $FF00 value) with IRQs masked and copy with LDA abs,Y / STA abs,Y
// (operands patched in place; the code is in common RAM), then restore the caller's MMU setup.
// Screen RAM ($0400) is common, so screen rows copy directly. Color RAM is I/O, so a color row is
// read into a common-RAM buffer first and written to $D800 after the caller's setup is back.
function emitBank1Copy({emit, label, abs, branch}, plan, {lda, sta}) {
  const {columns, rows, screenOffset, cellCount} = plan;
  const operand = (name) => {
    label(name);
    emit(0);
    label(name + 'High');
    emit(0);
  };
  for (const [part, base, extra] of [['screen', 0x0400, 0], ['color', 0xd800, cellCount]]) {
    lda((base + screenOffset) & 255);
    sta(`${part}To`);
    lda((base + screenOffset) >> 8);
    sta(`${part}ToHigh`);
    emit(0x18);
    abs(0xad, 'source');
    emit(0x69, extra & 255);
    sta(`${part}From`);
    abs(0xad, 'sourceMid');
    emit(0x69, (extra >> 8) & 255);
    sta(`${part}FromHigh`);
    emit(0xa2, rows);
    label(`${part}Row`);
    emit(0x78);
    abs(0xad, 'sourceHigh');
    sta(0xff00);
    emit(0xa0, columns - 1);
    label(`${part}Byte`);
    emit(0xb9);
    operand(`${part}From`);
    if (part === 'screen') {
      emit(0x99);
      operand(`${part}To`);
    } else {
      abs(0x99, 'rowBuffer');
    }
    emit(0x88);
    branch(0x10, `${part}Byte`);
    abs(0xad, 'mmu');
    sta(0xff00);
    emit(0x58);
    if (part === 'color') {
      emit(0xa0, columns - 1);
      label('colorWrite');
      abs(0xb9, 'rowBuffer');
      emit(0x99);
      operand('colorTo');
      emit(0x88);
      branch(0x10, 'colorWrite');
    }
    emit(0x18);
    abs(0xad, `${part}To`);
    emit(0x69, 40);
    sta(`${part}To`);
    branch(0x90, `${part}ToSame`);
    abs(0xee, `${part}ToHigh`);
    label(`${part}ToSame`);
    emit(0x18);
    abs(0xad, `${part}From`);
    emit(0x69, columns);
    sta(`${part}From`);
    branch(0x90, `${part}FromSame`);
    abs(0xee, `${part}FromHigh`);
    label(`${part}FromSame`);
    emit(0xca);
    branch(0xd0, `${part}Row`);
  }
  emit(0x60);
  label('rowBuffer');
  for (let i = 0; i < 40; i++) emit(0);
}

// C128 80-column setup: switch to 80 columns if needed (SWAPPER), clear the screen, hide the VDC
// cursor (reg 10 bits 6-5 = %01), set the VDC background (reg 26 low nibble), then FAST (2 MHz).
function emitVdcSetup({emit, label, abs, branch}, plan, {lda, sta}) {
  emit(0xa5, MODE, 0x29, 0x80);
  sta('savedMode');
  branch(0xd0, 'wide');
  abs(0x20, SWAPPER);
  label('wide');
  lda(147);
  abs(0x20, 0xffd2);
  emit(0x78);
  emit(0xa2, 10);
  abs(0x20, 'vdcRead');
  sta('savedCursor');
  emit(0x29, 0x1f, 0x09, 0x20);
  emit(0xa2, 10);
  abs(0x20, 'vdcWrite');
  emit(0xa2, 26);
  abs(0x20, 'vdcRead');
  sta('savedColors');
  emit(0x29, 0xf0, 0x09, plan.background & 0x0f);
  emit(0xa2, 26);
  abs(0x20, 'vdcWrite');
  emit(0x58);
  abs(0xad, 0xd030);
  emit(0x09, 0x01);
  sta(0xd030);
}

// C128 80-column copy. Per row whose mask bit is set (every row on the first picture):
//   1. IRQs masked, the picture's bank mapped as all RAM (record byte 5), the screen and attribute
//      rows copied into common-RAM buffers with self-modified LDA abs,Y; caller's setup restored.
//   2. Still masked (the screen editor's IRQ also selects VDC registers 18/19/31): set the VDC
//      update address (reg 18 high, reg 19 low), select reg 31 once, then write each byte after
//      the ready bit (bit 7 of $D600). Same for the attribute row at $0800 + offset. IRQs back on.
// Mask bits are read MSB first from mask0..mask3, one bit per canvas row.
function emitVdcCopy({emit, label, abs, branch}, plan, {lda, sta}) {
  const {columns, rows, screenOffset, cellCount} = plan;
  const operand = (name) => {
    label(name);
    emit(0);
    label(name + 'High');
    emit(0);
  };
  lda((VDC_SCREEN + screenOffset) & 255);
  sta('vdcScreen');
  lda((VDC_SCREEN + screenOffset) >> 8);
  sta('vdcScreenHigh');
  lda((VDC_ATTRS + screenOffset) & 255);
  sta('vdcAttr');
  lda((VDC_ATTRS + screenOffset) >> 8);
  sta('vdcAttrHigh');
  abs(0xad, 'source');
  sta('screenFrom');
  emit(0x18);
  emit(0x69, cellCount & 255);
  sta('attrFrom');
  abs(0xad, 'sourceMid');
  sta('screenFromHigh');
  emit(0x69, (cellCount >> 8) & 255);
  sta('attrFromHigh');
  lda(0);
  sta('rowIndex');

  label('vdcRow');
  // Next screen and attribute mask bytes every eight rows.
  abs(0xad, 'rowIndex');
  emit(0x29, 0x07);
  branch(0xd0, 'vdcMaskReady');
  abs(0xad, 'rowIndex');
  emit(0x4a, 0x4a, 0x4a, 0xaa);
  abs(0xbd, 'mask0');
  sta('maskBits');
  abs(0xbd, 'mask4');
  sta('attrBits');
  label('vdcMaskReady');
  // rowFlags bit 1 = copy the screen row, bit 0 = copy the attribute row.
  lda(0);
  sta('rowFlags');
  abs(0x0e, 'maskBits');
  abs(0x2e, 'rowFlags');
  abs(0x0e, 'attrBits');
  abs(0x2e, 'rowFlags');
  abs(0xad, 'fullDraw');
  branch(0xf0, 'vdcPartial');
  lda(3);
  sta('rowFlags');
  label('vdcPartial');
  abs(0xad, 'rowFlags');
  branch(0xd0, 'vdcDraw');
  abs(0x4c, 'vdcNext');

  label('vdcDraw');
  emit(0x78);
  abs(0xad, 'sourceHigh');
  sta(0xff00);
  emit(0xa0, columns - 1);
  label('vdcStage');
  emit(0xb9);
  operand('screenFrom');
  abs(0x99, 'screenRow');
  emit(0xb9);
  operand('attrFrom');
  abs(0x99, 'attrRow');
  emit(0x88);
  branch(0x10, 'vdcStage');
  abs(0xad, 'mmu');
  sta(0xff00);
  for (const [address, buffer, flag] of [['vdcScreen', 'screenRow', 2], ['vdcAttr', 'attrRow', 1]]) {
    abs(0xad, 'rowFlags');
    emit(0x29, flag);
    branch(0xf0, buffer + 'Skip');
    abs(0xad, address + 'High');
    emit(0xa2, 18);
    abs(0x20, 'vdcWrite');
    abs(0xad, address);
    emit(0xa2, 19);
    abs(0x20, 'vdcWrite');
    emit(0xa2, 31);
    abs(0x8e, 0xd600);
    emit(0xa0, 0);
    label(buffer + 'Put');
    abs(0xb9, buffer);
    label(buffer + 'Wait');
    abs(0x2c, 0xd600);
    branch(0x10, buffer + 'Wait');
    abs(0x8d, 0xd601);
    emit(0xc8);
    emit(0xc0, columns);
    branch(0xd0, buffer + 'Put');
    label(buffer + 'Skip');
  }
  emit(0x58);

  label('vdcNext');
  for (const [name, step] of [['screenFrom', columns], ['attrFrom', columns], ['vdcScreen', 80], ['vdcAttr', 80]]) {
    emit(0x18);
    abs(0xad, name);
    emit(0x69, step);
    sta(name);
    branch(0x90, name + 'Same');
    abs(0xee, name + 'High');
    label(name + 'Same');
  }
  abs(0xee, 'rowIndex');
  abs(0xad, 'rowIndex');
  emit(0xc9, rows);
  branch(0xf0, 'vdcDone');
  abs(0x4c, 'vdcRow');
  label('vdcDone');
  lda(0);
  sta('fullDraw');
  emit(0x60);
  emitVdcAccess({emit, label, abs, branch});
  label('screenRow');
  for (let i = 0; i < 80; i++) emit(0);
  label('attrRow');
  for (let i = 0; i < 80; i++) emit(0);
}

// VDC register access. The caller masks IRQs: the screen editor's IRQ also selects VDC registers.
function emitVdcAccess({emit, label, abs, branch}) {
  // X = register, A = value. Ready bit 7 of $D600 before the data access.
  label('vdcWrite');
  abs(0x8e, 0xd600);
  label('vdcWriteWait');
  abs(0x2c, 0xd600);
  branch(0x10, 'vdcWriteWait');
  abs(0x8d, 0xd601);
  emit(0x60);
  // X = register -> A = value.
  label('vdcRead');
  abs(0x8e, 0xd600);
  label('vdcReadWait');
  abs(0x2c, 0xd600);
  branch(0x10, 'vdcReadWait');
  abs(0xad, 0xd601);
  emit(0x60);
}

// Shared row changes, setup: install the animation's characters and clear to blank cells in the start color.
// The text screen still shows the old characters, so it is painted in the background color while they change.
function emitVdcSharedSetup({emit, label, abs, branch, immLabel}, plan, {lda, sta}) {
  const {background, ink, characters} = plan.shared;
  const fill = (value, address) => {
    lda(value);
    emit(0xa2, address & 255, 0xa0, address >> 8);
    abs(0x20, 'vdcFill');
  };
  fill(background, VDC_ATTRS);
  lda(VDC_CHARACTERS & 255);
  sta('characterAt');
  lda(VDC_CHARACTERS >> 8);
  sta('characterAtHigh');
  immLabel(0xa9, 'characters');
  sta('characterFrom');
  immLabel(0xa9, 'characters', true);
  sta('characterFromHigh');
  lda(characters.length); // 256 becomes 0, which the countdown reads as 256
  sta('charactersLeft');
  label('nextCharacter');
  emit(0x78);
  abs(0xad, 'characterAtHigh');
  emit(0xa2, 18);
  abs(0x20, 'vdcWrite');
  abs(0xad, 'characterAt');
  emit(0xa2, 19);
  abs(0x20, 'vdcWrite');
  emit(0xa2, 31, 0xa0, 0);
  label('characterByte');
  emit(0xb9);
  label('characterFrom');
  emit(0);
  label('characterFromHigh');
  emit(0);
  abs(0x20, 'vdcWrite');
  emit(0xc8, 0xc0, 8);
  branch(0xd0, 'characterByte');
  label('characterPadding');
  lda(0);
  abs(0x20, 'vdcWrite');
  emit(0xc8, 0xc0, 16);
  branch(0xd0, 'characterPadding');
  emit(0x58);
  for (const [name, step] of [['characterAt', 16], ['characterFrom', 8]]) {
    emit(0x18);
    abs(0xad, name);
    emit(0x69, step);
    sta(name);
    branch(0x90, name + 'Same');
    abs(0xee, name + 'High');
    label(name + 'Same');
  }
  abs(0xce, 'charactersLeft');
  branch(0xd0, 'nextCharacter');
  emit(0x78, 0xa2, 28);
  abs(0x20, 'vdcRead');
  sta('savedCharacters');
  emit(0x29, 0x1f, 0x09, VDC_CHARACTER_POINTER, 0xa2, 28);
  abs(0x20, 'vdcWrite');
  emit(0x58);
  fill(0, VDC_SCREEN); // encodeVdcShared() draws on blank cells: slot 0, in `ink`
  fill(ink, VDC_ATTRS);
}

// Shared row changes, exit: hide the picture, then put back the character pointer and the ROM characters.
function emitVdcSharedExit({emit, abs}, plan, {lda}) {
  lda(plan.shared.background);
  emit(0xa2, VDC_ATTRS & 255, 0xa0, VDC_ATTRS >> 8);
  abs(0x20, 'vdcFill');
  emit(0x78);
  abs(0xad, 'savedCharacters');
  emit(0xa2, 28);
  abs(0x20, 'vdcWrite');
  abs(0x20, DLCHR);
  emit(0x58);
}

// Copy the frame record at $FB/$FC out of the bank that holds them. Always the longest size: its own length follows from its rows.
function emitSharedFrameRead({emit, abs, label, branch}, plan, {sta}) {
  emit(0x78, 0xa9, plan.shared.frameMmu);
  sta(0xff00);
  emit(0xa0, SHARED_FRAME_BYTES - 1);
  label('frameByte');
  emit(0xb1, 0xfb);
  abs(0x99, 'frameRecord');
  emit(0x88);
  branch(0x10, 'frameByte');
  abs(0xad, 'mmu');
  sta(0xff00);
  emit(0x58);
  for (const name of ['delay', 'delayHigh']) {
    abs(0xad, `record_${name}`);
    sta(name);
  }
}

// Shared row changes, one frame. For each row whose mask bit is set, copy its record out of the bank its other
// mask bit names, then write all its cells, then the colors of the segments that change them. The VDC is busy for
// some 40 cycles after each byte; phrase and segment lookups run in that time, which is why this loop is unrolled
// for the two planes and keeps its operands in the code.
// IRQs are masked for one copy or one plane of one row at a time.
function emitVdcShared({emit, label, abs, branch}, plan, {lda, sta}) {
  const {rows, screenOffset} = plan;
  const operand = (name) => {
    label(name);
    emit(0);
    label(name + 'High');
    emit(0);
  };
  lda((VDC_SCREEN + screenOffset) & 255);
  sta('vdcScreen');
  lda((VDC_SCREEN + screenOffset) >> 8);
  sta('vdcScreenHigh');
  lda(SHARED_ADDRESSES_AT);
  sta('addressAt');
  lda(0);
  sta('rowIndex');

  label('sharedRow');
  abs(0xad, 'rowIndex');
  emit(0x29, 0x07);
  branch(0xd0, 'sharedMaskReady');
  abs(0xad, 'rowIndex');
  emit(0x4a, 0x4a, 0x4a, 0xaa);
  abs(0xbd, 'record_rowMask');
  sta('maskBits');
  abs(0xbd, 'record_bankMask');
  sta('bankBits');
  label('sharedMaskReady');
  emit(0xa2, C128_REGIONS[0].mmu);
  abs(0x0e, 'bankBits');
  branch(0x90, 'sharedBank');
  emit(0xa2, C128_REGIONS[1].mmu);
  label('sharedBank');
  abs(0x8e, 'rowMmu');
  abs(0x0e, 'maskBits');
  branch(0xb0, 'sharedDraw');
  abs(0x4c, 'sharedNext');

  label('sharedDraw');
  abs(0xae, 'addressAt');
  abs(0xbd, 'frameRecord');
  sta('lengthFrom');
  sta('rowFrom');
  emit(0xe8);
  abs(0xbd, 'frameRecord');
  sta('lengthFromHigh');
  sta('rowFromHigh');
  emit(0xe8);
  abs(0x8e, 'addressAt');
  emit(0x78);
  abs(0xad, 'rowMmu');
  sta(0xff00);
  emit(0xac); // LDY: the record's first byte is its length
  operand('lengthFrom');
  abs(0x8c, 'rowEnd');
  label('sharedStage');
  emit(0xb9);
  operand('rowFrom');
  abs(0x99, 'rowRecord');
  emit(0x88);
  branch(0xd0, 'sharedStage');
  abs(0xad, 'mmu');
  sta(0xff00);
  emit(0x58);

  // Write A to VDC register `register`, then leave that register selected. X is the place in the row record.
  const writeRegister = (register, name) => {
    emit(0xa0, register);
    abs(0x8c, 0xd600);
    label(name);
    abs(0x2c, 0xd600);
    branch(0x10, name);
    sta(0xd601);
  };
  for (const [plane, base] of [['cells', VDC_SCREEN], ['colors', VDC_ATTRS]]) {
    abs(0xad, 'vdcScreenHigh');
    emit(0x18, 0x69, base >> 8);
    sta('planeHigh');
    emit(0xa2, 1, 0x78);
    writeRegister(18, plane + 'HighWait');
    label(plane + 'Segment');
    abs(0xbd, 'rowRecord');
    if (plane === 'colors') {
      branch(0x30, 'colorsChange');
      emit(0x8a, 0x18);
      abs(0x7d, 'rowPhraseCounts');
      emit(0x69, 2, 0xaa);
      branch(0xd0, 'colorsSegmentDone'); // always: X is at least 3
      label('colorsChange');
    }
    emit(0x29, 0x7f, 0x18);
    abs(0x6d, 'vdcScreen');
    branch(0x90, plane + 'SamePage');
    // Past a page boundary the high byte is one more. The VDC counts up by itself only within a segment.
    sta('planeLow');
    abs(0xad, 'planeHigh');
    emit(0x69, 0); // carry is set
    writeRegister(18, plane + 'PageWait');
    abs(0xad, 'planeLow');
    label(plane + 'SamePage');
    writeRegister(19, plane + 'LowWait');
    emit(0xa0, 31);
    abs(0x8c, 0xd600);
    emit(0x8a, 0x18);
    abs(0x7d, 'rowPhraseCounts');
    emit(0x69, 2);
    sta(plane + 'SegmentEnd');
    emit(0xe8, 0xe8);
    label(plane + 'Phrase');
    abs(0xbc, 'rowRecord');
    abs(0xb9, plane + 'Low');
    sta(plane + 'From');
    abs(0xb9, plane + 'High');
    sta(plane + 'FromHigh');
    abs(0xb9, 'phraseLast');
    emit(0xa8);
    label(plane + 'Put');
    emit(0xb9);
    operand(plane + 'From');
    label(plane + 'Wait');
    abs(0x2c, 0xd600);
    branch(0x10, plane + 'Wait');
    sta(0xd601);
    emit(0x88);
    branch(0x10, plane + 'Put');
    emit(0xe8, 0xe0);
    label(plane + 'SegmentEnd');
    emit(0);
    branch(0xd0, plane + 'Phrase');
    label(plane + 'SegmentDone');
    abs(0xec, 'rowEnd');
    branch(0xd0, plane + 'Segment');
    emit(0x58);
  }

  label('sharedNext');
  emit(0x18);
  abs(0xad, 'vdcScreen');
  emit(0x69, VDC_COLUMNS);
  sta('vdcScreen');
  branch(0x90, 'vdcScreenSame');
  abs(0xee, 'vdcScreenHigh');
  label('vdcScreenSame');
  abs(0xee, 'rowIndex');
  abs(0xad, 'rowIndex');
  emit(0xc9, rows);
  branch(0xf0, 'sharedDone');
  abs(0x4c, 'sharedRow');
  label('sharedDone');
  emit(0x60);

  // Fill the 2,000 cells of a plane, a row at a time. A = value, X/Y = VDC address low/high.
  label('vdcFill');
  sta('fillValue');
  abs(0x8e, 'fillAddress');
  abs(0x8c, 'fillAddressHigh');
  lda(VDC_ROWS);
  sta('fillRows');
  label('fillRow');
  emit(0x78);
  abs(0xad, 'fillAddressHigh');
  emit(0xa2, 18);
  abs(0x20, 'vdcWrite');
  abs(0xad, 'fillAddress');
  emit(0xa2, 19);
  abs(0x20, 'vdcWrite');
  emit(0xa2, 31, 0xa0, VDC_COLUMNS);
  label('fillCell');
  abs(0xad, 'fillValue');
  abs(0x20, 'vdcWrite');
  emit(0x88);
  branch(0xd0, 'fillCell');
  emit(0x58, 0x18);
  abs(0xad, 'fillAddress');
  emit(0x69, VDC_COLUMNS);
  sta('fillAddress');
  branch(0x90, 'fillSame');
  abs(0xee, 'fillAddressHigh');
  label('fillSame');
  abs(0xce, 'fillRows');
  branch(0xd0, 'fillRow');
  emit(0x60);
  emitVdcAccess({emit, label, abs, branch});
}

// Buffers for one frame record and one row record, the phrases, and the characters in use.
function emitSharedTables({emit, label, refByte}, {shared}) {
  const {phrases, characters} = shared;
  label('frameRecord');
  const parts = {0: 'delay', 1: 'delayHigh', [SHARED_ROW_MASK_AT]: 'rowMask', [SHARED_BANK_MASK_AT]: 'bankMask'};
  for (let at = 0; at < SHARED_FRAME_BYTES; at++) {
    if (parts[at]) label(`record_${parts[at]}`);
    emit(0);
  }
  // `rowPhraseCounts` is the same buffer one byte on: a segment is its start, then its phrase count.
  label('rowRecord');
  emit(0);
  label('rowPhraseCounts');
  for (let i = 1; i <= SHARED_ROW_BYTES; i++) emit(0); // the copy loop reads one byte past the record
  // Phrases are stored last cell first: the player counts down from `phraseLast` to 0.
  label('phraseLast');
  for (const {slots} of phrases) emit(slots.length - 1);
  for (const [plane, part] of [['cells', 'slots'], ['colors', 'inks']]) {
    label(plane + 'Low');
    phrases.forEach((_, number) => refByte(`${part}${number}`));
    label(plane + 'High');
    phrases.forEach((_, number) => refByte(`${part}${number}`, true));
    phrases.forEach((phrase, number) => {
      label(`${part}${number}`);
      emit(...phrase[part].toReversed());
    });
  }
  label('characters');
  for (const bytes of characters) emit(...bytes);
}

// Copy one picture: per row, one DMA into screen RAM and one into color RAM.
function emitReuCopy({emit, label, abs, branch}, plan, {lda, sta}) {
  const {columns, rows, screenOffset, cellCount} = plan;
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
}

/**
 * C128 (40-col) extra RAM: player PRG at $1C01 plus frame data files that load into bank 1 and
 * into bank-0 RAM above $4000. Same input as createC64ReuProgram. Needs no expansion; holds
 * BANK1_BYTES (97,790) of pictures. A picture never straddles the two banks.
 */
export function createC128Bank1Program(input) {
  const {background, repetitions = 0} = input;
  if (!Number.isInteger(background) || background < 0 || background > 15) throw Error('Invalid C128 extra RAM display settings');
  if (!Number.isInteger(repetitions) || repetitions < 0 || repetitions > 100) {
    throw Error(reason('repetitions', {host: reason('extraName')}));
  }
  const built = input.layouts === undefined ? bestBank1Program(input) : input.layouts ? buildC128Bank1Layouts(input) : buildC128Bank1Pictures(input);
  const {problem, ...program} = built;
  if (problem && !input.analyze) throw Error(problem);
  return program;
}

/**
 * Whole pictures unless smaller frames are needed or better. Smaller frames win when whole pictures do not fit,
 * when they keep time and whole pictures do not, or when they are smaller on disk and no frame takes longer to draw.
 * `layouts: true` or `false` in the input picks one player instead (tests and measurements).
 */
function bestBank1Program(input) {
  const pictures = buildC128Bank1Pictures(input);
  let layouts;
  try {
    layouts = buildC128Bank1Layouts(input);
  } catch {
    return pictures;
  }
  if (layouts.problem) return pictures;
  if (pictures.problem) return layouts;
  const [whole, smaller] = [pictures.diagnostics, layouts.diagnostics];
  if (whole.copyTooSlow !== smaller.copyTooSlow) return smaller.copyTooSlow ? pictures : layouts;
  return smaller.copyCycles <= whole.copyCycles && smaller.diskBlocks < whole.diskBlocks ? layouts : pictures;
}

function bank1Files(prg, chunks) {
  return [{name: 'ANIMATION', bytes: prg}, ...chunks.map((chunk, index) => {
    const bytes = new Uint8Array(chunk.bytes.length + 2);
    bytes[0] = chunk.address & 255;
    bytes[1] = chunk.address >> 8;
    bytes.set(chunk.bytes, 2);
    return {name: chunkName(index), bytes, bank: chunk.bank};
  })];
}

// 16 KB data files: at most three per bank, so the disk directory (8 entries) always has room.
function bank1Chunks(regions) {
  const chunks = [];
  for (const region of regions) {
    for (let at = 0; at < region.used; at += 0x4000) {
      chunks.push({bank: region.bank, address: BANK1_START + at, bytes: region.bytes.subarray(at, Math.min(at + 0x4000, region.used))});
    }
  }
  return chunks;
}

/** C128 smaller frames: layouts as screen-width strips, whole or as changes, in banks 1 and 0. Nothing straddles the banks. */
function buildC128Bank1Layouts(input) {
  const {columns, rows, background, frames, repetitions = 0} = input;
  reuCharset({columns, rows, frames});
  const ticks = cumulativeJiffies(frames, reason('extraName'));
  const offset = centeredScreenOffset(columns, rows);
  const left = offset % SCREEN_COLUMNS;
  const cells = rows * SCREEN_COLUMNS;
  // Pad every row to the screen's width, so a layout is one unbroken strip of screen or color memory.
  const strips = frames.map((frame) => {
    if (frame.cells.length !== columns * rows || frame.inks.length !== columns * rows) throw Error('REU frame size does not match the canvas');
    const strip = {cells: Array(cells).fill(''), inks: Array(cells).fill(background), durationMs: frame.durationMs};
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        strip.cells[row * SCREEN_COLUMNS + left + column] = frame.cells[row * columns + column];
        strip.inks[row * SCREEN_COLUMNS + left + column] = frame.inks[row * columns + column];
      }
    }
    return strip;
  });
  const costs = bank1LayoutCosts(cells);
  // A frame may take as long as whole pictures take today, and never longer than two whole layouts.
  const ceiling = Math.max(bank1CopyCycles(columns, rows), costs.whole('glyphs') + costs.whole('colors'));
  const encoded = encodeLayouts({columns: SCREEN_COLUMNS, rows, frames: strips, costs, cycleBudget: () => ceiling});

  const regions = C128_REGIONS.map((region) => ({...region, bytes: new Uint8Array(REGION_BYTES), used: 0}));
  let fits = true;
  const place = (bytes) => {
    const region = regions.find((candidate) => candidate.used + bytes.length <= REGION_BYTES);
    if (!region) {
      fits = false;
      return 0;
    }
    const address = BANK1_START + region.used;
    region.bytes.set(bytes, region.used);
    region.used += bytes.length;
    return (region.mmu << 16) | address;
  };
  const wholeAt = {glyphs: encoded.glyphLayouts.map(place), colors: encoded.colorLayouts.map(place)};
  const records = encoded.frames.map((frame, index) => {
    const record = {wait: ticks[index]};
    for (const kind of LAYOUT_KINDS) {
      record[kind] = frame[kind].changes
        ? {changes: 1, address: frame[kind].changes.length ? place(frame[kind].changes) : 0, length: frame[kind].changes.length}
        : {changes: 0, address: wholeAt[kind][frame[kind].whole], length: cells};
    }
    return record;
  });
  const chunks = bank1Chunks(regions);
  const recordBuffer = BANK1_START - cells;
  const stub = basicSysStub(C128_ORIGIN);
  const program = assemble(stub.entry, (asm) => emitPlayer(asm, {
    host: BANK1_HOST, background, charset: encoded.charset, repetitions, chunks, buffer: BANK1_START, columns: SCREEN_COLUMNS, rows,
    screenOffset: offset - left, cellCount: cells, frameCount: frames.length, ticks, frameSlots: [], pictureBytes: cells * 2,
    layouts: {records}, recordBuffer,
  }));
  const end = stub.entry + program.bytes.length;
  const prg = new Uint8Array([C128_ORIGIN & 255, C128_ORIGIN >> 8, ...stub.stub, ...program.bytes]);
  const files = bank1Files(prg, chunks);
  const bank1Bytes = encoded.wholeBytes + encoded.changeBytes;
  const frameCycles = encoded.frames.map((frame) => frame.cycles + BANK1_LAYOUT_CYCLES.frameSetup);
  const copyCycles = Math.max(...frameCycles);
  const diagnostics = {
    renderer: 'c128-bank1-layouts',
    programBytes: prg.length - 2,
    programEnd: end,
    bank1Bytes,
    bank1Limit: BANK1_BYTES,
    banksUsed: regions.filter((region) => region.used).map((region) => region.bank),
    pictures: 0,
    glyphLayouts: encoded.glyphLayouts.length,
    colorLayouts: encoded.colorLayouts.length,
    changeBytes: encoded.changeBytes,
    frames: frames.length,
    chunks: chunks.length,
    diskBlocks: files.reduce((sum, file) => sum + Math.ceil(file.bytes.length / 254), 0),
    diskLimit: 664,
    charset: encoded.charset,
    copyCycles,
    copyMs: Math.round(copyCycles / 985.248),
    // A frame that takes longer to draw than it is shown for makes the next one late.
    copyTooSlow: frameCycles.some((cycles, index) => cycles > ticks[index] * PAL_CYCLES_PER_TICK),
  };
  const problem = !fits
    ? reason('extraFrames', {bytes: bank1Bytes, limit: BANK1_BYTES})
    : end > recordBuffer ? reason('extraTables') : null;
  diagnostics.problem = problem;
  return {bytes: prg, files, diagnostics, debugSymbols: debugSymbols(stub.entry, program.labels), problem};
}

function buildC128Bank1Pictures(input) {
  const {columns, rows, background, frames, repetitions = 0} = input;
  if (!Number.isInteger(background) || background < 0 || background > 15) throw Error('Invalid C128 extra RAM display settings');
  if (!Number.isInteger(repetitions) || repetitions < 0 || repetitions > 100) {
    throw Error(reason('repetitions', {host: reason('extraName')}));
  }
  const encoded = encodeReuPictures({columns, rows, frames});
  const ticks = cumulativeJiffies(frames, reason('extraName'));
  const size = encoded.pictureBytes;
  const perRegion = Math.floor(REGION_BYTES / size);
  const maxPictures = perRegion * C128_REGIONS.length;
  const bank1Bytes = encoded.pictures.length * size;
  const fits = encoded.pictures.length <= maxPictures;
  const regions = C128_REGIONS.map((region) => ({...region, data: [], used: 0}));
  const places = encoded.pictures.map((picture, slot) => {
    const region = regions[Math.floor(slot / perRegion)];
    if (!region) return {address: 0, mmu: 0};
    const address = BANK1_START + region.used;
    region.data.push(picture);
    region.used += size;
    return {address, mmu: region.mmu};
  });
  // 16 KB data files: at most three per bank, so the disk directory (8 entries) always has room.
  const chunks = [];
  for (const region of regions) {
    const data = new Uint8Array(region.used);
    region.data.forEach((picture, i) => data.set(picture, i * size));
    for (let at = 0; at < data.length; at += 0x4000) {
      chunks.push({bank: region.bank, address: BANK1_START + at, bytes: data.subarray(at, Math.min(at + 0x4000, data.length))});
    }
  }
  const stub = basicSysStub(C128_ORIGIN);
  const program = assemble(stub.entry, (asm) => emitPlayer(asm, {
    host: BANK1_HOST, background, charset: encoded.charset, repetitions, chunks, buffer: BANK1_START, columns, rows,
    screenOffset: centeredScreenOffset(columns, rows), cellCount: columns * rows, frameCount: frames.length, ticks,
    frameSlots: encoded.frameSlots, pictureBytes: size, places,
  }));
  const end = stub.entry + program.bytes.length;
  const prg = new Uint8Array([C128_ORIGIN & 255, C128_ORIGIN >> 8, ...stub.stub, ...program.bytes]);
  const files = [{name: 'ANIMATION', bytes: prg}, ...chunks.map((chunk, index) => {
    const bytes = new Uint8Array(chunk.bytes.length + 2);
    bytes[0] = chunk.address & 255;
    bytes[1] = chunk.address >> 8;
    bytes.set(chunk.bytes, 2);
    return {name: chunkName(index), bytes, bank: chunk.bank};
  })];
  const diskBlocks = files.reduce((sum, file) => sum + Math.ceil(file.bytes.length / 254), 0);
  const copyCycles = bank1CopyCycles(columns, rows);
  const shortestTicks = Math.min(...ticks);
  const diagnostics = {
    renderer: 'c128-bank1',
    programBytes: prg.length - 2,
    programEnd: end,
    bank1Bytes,
    bank1Limit: maxPictures * size,
    banksUsed: regions.filter((region) => region.used).map((region) => region.bank),
    pictures: encoded.pictures.length,
    maxPictures,
    frames: frames.length,
    chunks: chunks.length,
    diskBlocks,
    diskLimit: 664,
    charset: encoded.charset,
    copyCycles,
    copyMs: Math.round(copyCycles / 985.248),
    // The jiffy clock catches up after a long copy, but frames shorter than the copy play late.
    copyTooSlow: copyCycles > shortestTicks * PAL_CYCLES_PER_TICK,
  };
  const problem = !fits
    ? reason('extraPictures', {bytes: bank1Bytes, limit: diagnostics.bank1Limit, pictures: maxPictures, columns, rows})
    : end > BANK1_START ? reason('extraTables') : null;
  diagnostics.problem = problem;
  return {bytes: prg, files, diagnostics, debugSymbols: debugSymbols(stub.entry, program.labels), problem};
}

/** D64 with the C128 extra RAM player and its data files. */
export function createC128Bank1Disk(input) {
  const program = createC128Bank1Program(input);
  return {...program, disk: createD64Files(program.files.map(({name, bytes}) => ({name, bytes})))};
}

// Banks 1 and 0 above $4000 for C128 pictures; a picture never straddles the two banks.
function layoutC128Pictures(pictures, size) {
  const perRegion = Math.floor(REGION_BYTES / size);
  const maxPictures = perRegion * C128_REGIONS.length;
  const regions = C128_REGIONS.map((region) => ({...region, data: [], used: 0}));
  const places = pictures.map((picture, slot) => {
    const region = regions[Math.floor(slot / perRegion)];
    if (!region) return {address: 0, mmu: 0};
    const address = BANK1_START + region.used;
    region.data.push(picture);
    region.used += size;
    return {address, mmu: region.mmu};
  });
  const chunks = [];
  for (const region of regions) {
    const data = new Uint8Array(region.used);
    region.data.forEach((picture, i) => data.set(picture, i * size));
    for (let at = 0; at < data.length; at += 0x4000) {
      chunks.push({bank: region.bank, address: BANK1_START + at, bytes: data.subarray(at, Math.min(at + 0x4000, data.length))});
    }
  }
  return {places, chunks, maxPictures, banksUsed: regions.filter((region) => region.used).map((region) => region.bank)};
}

/**
 * Places encodeVdcShared() output in the C128's extra RAM.
 *
 * Frame records come first, together, in bank 1: the start picture, frames 1 to the last, then frame 0.
 * After frame 0 the player goes back to `loopAddress`. Row records follow, in bank 1 and then bank 0; none
 * crosses banks. A row record starts with its own length in place of the encoder's segment count, so the
 * player copies no more than it needs and stops there.
 */
export function layoutVdcShared({records, start, frameTable}, available = C128_REGIONS) {
  const drawings = [{...start, ticks: frameTable[0].ticks}, ...frameTable.slice(1), frameTable[0]];
  const recordBytes = ({recordIndexes}) => SHARED_ADDRESSES_AT + recordIndexes.length * 2;
  const frameBytes = drawings.reduce((sum, drawing) => sum + recordBytes(drawing), 0);
  const usedBytes = frameBytes + records.reduce((sum, record) => sum + record.length, 0);
  const startAddress = BANK1_START;
  const addresses = {startAddress, loopAddress: startAddress + recordBytes(drawings[0]), endAddress: startAddress + frameBytes};
  const framesFit = frameBytes <= REGION_BYTES;
  const regions = available.map((region) => ({...region, bytes: new Uint8Array(REGION_BYTES), used: 0}));
  regions[0].used = Math.min(frameBytes, REGION_BYTES);
  const places = framesFit ? records.map((record) => {
    const region = regions.find(({used}) => used + record.length <= REGION_BYTES);
    if (!region) return null;
    const address = BANK1_START + region.used;
    region.bytes.set(record, region.used);
    region.bytes[region.used] = record.length;
    region.used += record.length;
    return {address, bank: region.bank};
  }) : [];
  if (!framesFit || places.includes(null)) return {chunks: [], ...addresses, banksUsed: [], usedBytes, framesFit, fits: false};

  let at = 0;
  for (const drawing of drawings) {
    const record = regions[0].bytes.subarray(at, at + recordBytes(drawing));
    record.set([drawing.ticks & 255, drawing.ticks >> 8, ...drawing.rowMask]);
    let next = 0;
    for (let row = 0; row < VDC_ROWS; row++) {
      const bit = 0x80 >> (row & 7);
      if (!(drawing.rowMask[row >> 3] & bit)) continue;
      const {address, bank} = places[drawing.recordIndexes[next]];
      if (bank === 0) record[SHARED_BANK_MASK_AT + (row >> 3)] |= bit;
      record.set([address & 255, address >> 8], SHARED_ADDRESSES_AT + next * 2);
      next++;
    }
    at += record.length;
  }
  return {
    chunks: bank1Chunks(regions), frameMmu: available[0].mmu, ...addresses,
    banksUsed: regions.filter(({used}) => used).map(({bank}) => bank), usedBytes, framesFit, fits: true,
  };
}

// Copy time in milliseconds, calibrated in VICE 3.7.1 x128 (80 columns, FAST) with 40 copies per size:
//   size      PAL       NTSC
//   80 × 25   137.5 ms  149.6 ms
//   40 × 25    72.1 ms   81.3 ms
//   80 × 10    55.8 ms   62.1 ms
// The CPU spends most of each byte waiting on the VDC ready bit. The model fits the slower NTSC
// figures (staging 0.012 ms a cell, 0.0282 ms a byte written, 0.517 ms a row) plus 5% margin, so
// one estimate keeps time on both. Physical C128 timing is not yet measured.
export function vdcCopyMs(columns, touched, screenRows, attrRows, rows) {
  return 1.05 * (touched * (0.012 * columns + 0.517) + (screenRows + attrRows) * 0.02817 * columns + rows * 0.02);
}

// Draw time of shared row changes in milliseconds, calibrated in VICE 3.7.1 x128 (80 columns, FAST) with the CIA 2
// timers over 1,972 draws in each video standard: the fern at four frame rates and nine test patterns. The model fits
// the slower NTSC figures within 7 ms for any one draw, which depends on where the beam is, plus 5% margin.
// Cells and colors are written separately, so a phrase or segment that writes both counts twice.
// Physical C128 timing is not yet measured.
const VDC_SHARED_MARGIN = 1.05;
export function vdcSharedMs({bytesWritten, phrases, segments, rows}) {
  return VDC_SHARED_MARGIN * (bytesWritten * 0.02694 + phrases * 0.02007 + segments * 0.06385 + rows * 0.2518);
}

// Owner decision, 29 December 2026: a frame may appear up to 0.15 s late if the animation catches up.
const VDC_MOST_LATE_MS = 150;
const JIFFY_MS = 1000 / 60;

/**
 * The most any frame of the first two loops starts late, in milliseconds. A frame starts at its time or when the
 * frame before it is drawn, whichever is later. `startMs` draws the first picture on the cleared screen and
 * `loopMs[i]` the changes to frame i. A frame that draws nothing cannot be seen to be late.
 */
function mostLateMs(startMs, loopMs, ticks) {
  let due = 0;
  let free = 0;
  let most = 0;
  [startMs, ...loopMs.slice(1), ...loopMs].forEach((ms, i) => {
    const begin = Math.max(due, free);
    if (ms > 0) most = Math.max(most, begin - due);
    free = begin + ms;
    due += ticks[i % ticks.length] * JIFFY_MS;
  });
  return most;
}

const averageOf = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;

/** What one picture of encodeVdcShared() output writes, as vdcSharedMs() counts it. */
function sharedDrawWork({records, phrases: phraseTable}, {recordIndexes}) {
  const work = {bytesWritten: 0, phrases: 0, segments: 0, rows: recordIndexes.length};
  for (const index of recordIndexes) {
    const record = records[index];
    for (let at = 1; at < record.length;) {
      const planes = record[at] & 0x80 ? 2 : 1; // bit 7: colors too
      const numbers = record.subarray(at + 2, at + 2 + record[at + 1]);
      work.segments += planes;
      work.phrases += planes * numbers.length;
      for (const number of numbers) work.bytesWritten += planes * phraseTable[number].slots.length;
      at += 2 + numbers.length;
    }
  }
  return work;
}

function validateVdcInput({columns, rows, background, ink, frames, repetitions}) {
  if (!Number.isInteger(columns) || columns < 1 || columns > 80 || !Number.isInteger(rows) || rows < 1 || rows > 25) {
    throw Error(reason('canvasTooLarge', {host: reason('vdcHost'), columns: 80, rows: 25}));
  }
  if (![background, ink].every((c) => Number.isInteger(c) && c >= 0 && c <= 15)) {
    throw Error('Invalid C128 80-column display colors');
  }
  if (!Number.isInteger(repetitions) || repetitions < 0 || repetitions > 100) {
    throw Error(reason('repetitions', {host: reason('extraName')}));
  }
  if (!Array.isArray(frames) || !frames.length) throw Error(reason('noFrames', {host: reason('vdcHost')}));
  for (const frame of frames) {
    if (!Array.isArray(frame.cells) || !Array.isArray(frame.inks) || frame.cells.length !== columns * rows || frame.inks.length !== columns * rows) {
      throw Error('Invalid C128 80-column frame dimensions');
    }
    if (frame.inks.some((c) => !Number.isInteger(c) || c < 0 || c > 15)) throw Error('Invalid C128 80-column cell colors');
  }
}

/**
 * C128 80-column (VDC) extra RAM: player PRG at $1C01 plus frame data files that load into bank 1
 * and bank-0 RAM above $4000, as createC128Bank1Program. Cells use the same mapping as the standard
 * 80-column player (prepareVdcFrames: screen code + attribute, one character set). Each picture is
 * W×H screen bytes then W×H attribute bytes. Each frame record carries a changed-row mask relative to
 * the frame before it in the loop, so only changed rows are copied after the first picture.
 */
function createC128VdcPicturesProgram(input) {
  const {columns, rows, repetitions = 0} = input;
  validateVdcInput({ink: 15, repetitions, ...input});
  const {background, ink, frames} = withVdcHardwareInks({ink: 15, ...input});
  const prepared = prepareVdcFrames(frames, undefined, ink);
  const ticks = cumulativeJiffies(frames, reason('extraName'));
  const cellCount = columns * rows;
  const size = cellCount * 2;
  const pictureOf = (frame) => Uint8Array.from([...frame.screens, ...frame.attrs]);
  const pictures = [];
  const slotByKey = new Map();
  const frameSlots = prepared.frames.map((frame) => {
    const picture = pictureOf(frame);
    const key = picture.join(',');
    if (!slotByKey.has(key)) {
      slotByKey.set(key, pictures.length);
      pictures.push(picture);
    }
    return slotByKey.get(key);
  });
  // Changed rows relative to the frame shown before (the last frame before the first, for loops).
  // Changed screen rows (mask bytes 0-3) and attribute rows (bytes 4-7) relative to the frame shown
  // before (the last frame before the first, for loops). The first picture is always drawn in full.
  const rowMasks = frameSlots.map((slot, i) => {
    const before = pictures[frameSlots[(i + frameSlots.length - 1) % frameSlots.length]];
    const now = pictures[slot];
    const mask = new Uint8Array(VDC_MASK_BYTES);
    for (let row = 0; row < rows; row++) {
      for (const [base, from] of [[0, 0], [4, cellCount]]) {
        let changed = false;
        for (let x = 0; x < columns && !changed; x++) changed = now[from + row * columns + x] !== before[from + row * columns + x];
        if (changed) mask[base + (row >> 3)] |= 0x80 >> (row & 7);
      }
    }
    return [...mask];
  });
  const layout = layoutC128Pictures(pictures, size);
  const fits = pictures.length <= layout.maxPictures;
  const stub = basicSysStub(C128_ORIGIN);
  const program = assemble(stub.entry, (asm) => emitPlayer(asm, {
    host: VDC_HOST, background, charset: prepared.charset, repetitions, chunks: layout.chunks, buffer: BANK1_START,
    columns, rows, screenOffset: Math.floor((25 - rows) / 2) * 80 + Math.floor((80 - columns) / 2), cellCount,
    frameCount: frames.length, ticks, frameSlots, pictureBytes: size, places: layout.places, rowMasks,
  }));
  const end = stub.entry + program.bytes.length;
  const prg = new Uint8Array([C128_ORIGIN & 255, C128_ORIGIN >> 8, ...stub.stub, ...program.bytes]);
  const files = [{name: 'ANIMATION', bytes: prg}, ...layout.chunks.map((chunk, index) => {
    const bytes = new Uint8Array(chunk.bytes.length + 2);
    bytes[0] = chunk.address & 255;
    bytes[1] = chunk.address >> 8;
    bytes.set(chunk.bytes, 2);
    return {name: chunkName(index), bytes, bank: chunk.bank};
  })];
  const diskBlocks = files.reduce((sum, file) => sum + Math.ceil(file.bytes.length / 254), 0);
  // Worst frame: its changed rows (all rows for the first picture) against its own duration.
  const bits = (bytes) => bytes.reduce((sum, byte) => sum + byte.toString(2).split('1').length - 1, 0);
  const touchedRows = (mask) => {
    let count = 0;
    for (let row = 0; row < rows; row++) {
      const bit = 0x80 >> (row & 7);
      if ((mask[row >> 3] | mask[4 + (row >> 3)]) & bit) count++;
    }
    return count;
  };
  const frameMs = rowMasks.map((mask, i) => (i === 0
    ? vdcCopyMs(columns, rows, rows, rows, rows)
    : vdcCopyMs(columns, touchedRows(mask), bits(mask.slice(0, 4)), bits(mask.slice(4)), rows)));
  const worst = Math.max(...frameMs);
  const copyTooSlow = frameMs.some((ms, i) => ms > ticks[i] * JIFFY_MS);
  const [bank1Bytes, bank1Limit] = [pictures.length * size, layout.maxPictures * size];
  const problem = !fits
    ? reason('extraPicturesVdc', {bytes: bank1Bytes, limit: bank1Limit, pictures: layout.maxPictures, columns, rows})
    : end > BANK1_START ? reason('extraTables') : null;
  if (problem && !input.analyze) throw Error(problem);
  const diagnostics = {
    renderer: 'c128-vdc-extra',
    programBytes: prg.length - 2,
    programEnd: end,
    bank1Bytes,
    bank1Limit,
    banksUsed: layout.banksUsed,
    pictures: pictures.length,
    maxPictures: layout.maxPictures,
    frames: frames.length,
    chunks: layout.chunks.length,
    diskBlocks,
    diskLimit: 664,
    charset: prepared.charset,
    copyMs: Math.round(worst),
    fullCopyMs: Math.round(vdcCopyMs(columns, rows, rows, rows, rows)),
    averageCopyMs: Math.round(averageOf(frameMs)),
    copyTooSlow,
    problem,
  };
  return {bytes: prg, files, diagnostics, debugSymbols: debugSymbols(stub.entry, program.labels)};
}

/**
 * C128 80-column extra RAM. Without `glyphBits` this is the whole-picture player. With it (the 4096-byte glyph
 * sheet), the player that fits and keeps time: whole pictures, or shared row changes (createC128VdcSharedProgram).
 * If both do, the one with fewer disk blocks. If neither keeps time, the one that draws faster on average.
 */
export function createC128VdcExtraProgram(input) {
  if (input.glyphBits === undefined) return createC128VdcPicturesProgram(input);
  validateVdcInput({ink: 15, repetitions: 0, ...input});
  const chosen = bestVdcProgram(vdcCandidates(input));
  const {problem} = chosen.diagnostics;
  if (problem && !input.analyze) throw Error(problem);
  return chosen;
}

function vdcCandidates(input) {
  const candidates = [];
  const uses = (inSet) => input.frames.some(({cells}) => cells.some((glyph) => glyph !== '' && inSet(glyph)));
  const mixed = uses((glyph) => glyph > 255) && uses((glyph) => glyph <= 255);
  // Whole pictures use the ROM characters, one set for the whole animation.
  if (!mixed) candidates.push(createC128VdcPicturesProgram({...input, analyze: true}));
  try {
    candidates.push(createC128VdcSharedProgram({...input, analyze: true}));
  } catch (error) {
    if (mixed || !(error instanceof VdcSharedIneligible)) throw error;
  }
  return candidates;
}

function bestVdcProgram(candidates) {
  const lowest = (programs, field) => programs.reduce((best, program) => (
    program.diagnostics[field] < best.diagnostics[field] ? program : best));
  const fitting = candidates.filter(({diagnostics}) => !diagnostics.problem);
  if (!fitting.length) return lowest(candidates, 'bank1Bytes');
  const onTime = fitting.filter(({diagnostics}) => !diagnostics.copyTooSlow);
  return onTime.length ? lowest(onTime, 'diskBlocks') : lowest(fitting, 'averageCopyMs');
}

/** D64 with the C128 80-column extra RAM player and its data files. */
export function createC128VdcExtraDisk(input) {
  const program = createC128VdcExtraProgram(input);
  return {...program, disk: createD64Files(program.files.map(({name, bytes}) => ({name, bytes})))};
}

/**
 * C128 80-column extra RAM with shared row changes (c128-vdc-shared.js). Same input as
 * createC128VdcExtraProgram() plus `glyphBits`, the 4096-byte glyph sheet. The animation uses characters of
 * its own, so both character sets can be mixed.
 */
export function createC128VdcSharedProgram(input) {
  return buildVdcSharedProgram(input, C128_REGIONS);
}

/** `available` are the banks its frame and row records may use, in order. */
function buildVdcSharedProgram(input, available) {
  const {columns, rows, repetitions = 0, glyphBits} = input;
  validateVdcInput({ink: 15, repetitions, ...input});
  const {background, ink, frames} = withVdcHardwareInks({ink: 15, ...input});
  const encoded = encodeVdcShared({columns, rows, frames, glyphBits, ink});
  const layout = layoutVdcShared(encoded, available);
  const limit = REGION_BYTES * available.length;
  const slotCount = 1 + encoded.phrases.reduce((most, {slots}) => Math.max(most, ...slots), 0);
  const characters = Array.from({length: slotCount}, (_, slot) => encoded.characterBytes.subarray(slot * 16, slot * 16 + 8));
  const stub = basicSysStub(C128_ORIGIN);
  const program = assemble(stub.entry, (asm) => emitPlayer(asm, {
    host: VDC_SHARED_HOST, background, repetitions, chunks: input.singleFile ? [] : layout.chunks, buffer: BANK1_START, columns, rows,
    screenOffset: Math.floor((VDC_ROWS - rows) / 2) * VDC_COLUMNS + Math.floor((VDC_COLUMNS - columns) / 2),
    cellCount: columns * rows, frameCount: frames.length, ticks: [], frameSlots: [], pictureBytes: 0,
    shared: {...layout, background, ink, phrases: encoded.phrases, characters},
  }));
  const end = stub.entry + program.bytes.length;
  const prg = new Uint8Array([C128_ORIGIN & 255, C128_ORIGIN >> 8, ...stub.stub, ...program.bytes]);
  const files = bank1Files(prg, layout.chunks);
  const problem = !layout.framesFit || end > BANK1_START
    ? reason('extraTables')
    : layout.fits ? null : reason('extraFrames', {bytes: layout.usedBytes, limit});
  if (problem && !input.analyze) throw Error(problem);
  const drawMs = (drawing) => vdcSharedMs(sharedDrawWork(encoded, drawing));
  const loopMs = encoded.frameTable.map(drawMs);
  const averageMs = averageOf(loopMs);
  const frameTicks = encoded.frameTable.map(({ticks}) => ticks);
  // Delay adds up from frame to frame, and so would the margin: for the fern at 15 frames a second the estimate would
  // be 186 ms with it and is 129 ms without, where VICE measures at most 8 jiffies (133 ms).
  const [startMs, ...fittedMs] = [drawMs(encoded.start), ...loopMs].map((ms) => ms / VDC_SHARED_MARGIN);
  const lateMs = mostLateMs(startMs, fittedMs, frameTicks);
  const diagnostics = {
    renderer: 'c128-vdc-shared',
    programBytes: prg.length - 2,
    programEnd: end,
    bank1Bytes: layout.usedBytes,
    bank1Limit: limit,
    banksUsed: layout.banksUsed,
    frames: frames.length,
    chunks: layout.chunks.length,
    diskBlocks: files.reduce((sum, file) => sum + Math.ceil(file.bytes.length / 254), 0),
    diskLimit: 664,
    sharedRecords: encoded.sharedRecords,
    copyMs: Math.round(Math.max(drawMs(encoded.start), ...loopMs)),
    averageCopyMs: Math.round(averageMs),
    lateMs: Math.round(lateMs),
    copyTooSlow: averageMs > averageOf(frameTicks) * JIFFY_MS || lateMs > VDC_MOST_LATE_MS,
    problem,
  };
  return {bytes: prg, files, chunks: layout.chunks, ticks: frameTicks, averageMs, diagnostics, debugSymbols: debugSymbols(stub.entry, program.labels)};
}

const BANK_0 = C128_REGIONS.filter(({bank}) => bank === 0);

/**
 * The same player as one program, without data files: the records are part of the program, at $4000 and
 * up in bank 0, where LOAD puts them. Diagnostics follow the standard exporters (c128-vdc-export.js).
 */
export function createC128VdcSharedPrg(input) {
  const {bytes, chunks, ticks, averageMs, diagnostics, debugSymbols: symbols} = buildVdcSharedProgram({...input, singleFile: true}, BANK_0);
  const {sharedRecords, averageCopyMs, lateMs, copyTooSlow, problem} = diagnostics;
  const last = chunks.at(-1);
  const end = last ? last.address + last.bytes.length : diagnostics.programEnd;
  // From the load address to the end of the records; what lies between the player and $4000 is zeros.
  const program = new Uint8Array(end - C128_ORIGIN + 2);
  program.set(bytes);
  for (const {address, bytes: records} of chunks) program.set(records, address - C128_ORIGIN + 2);
  return {
    bytes: program,
    diagnostics: {
      machine: MACHINE.C128_80, renderer: 'c128-vdc-shared-prg', programBytes: program.length - 2, memoryLimit: nativeMemoryLimit(MACHINE.C128_80),
      worstUpdateRatio: averageMs / (averageOf(ticks) * JIFFY_MS), customCharset: true, sharedRecords, averageCopyMs, lateMs, copyTooSlow, problem,
    },
    durationTicks: ticks.reduce((sum, count) => sum + count, 0),
    frameCount: input.frames.length,
    debugSymbols: {...symbols, frameStart: symbols.copy, frameReady: symbols.drawn},
  };
}

/** D64 with the C128 80-column shared-record player and its data files. */
export function createC128VdcSharedDisk(input) {
  const program = createC128VdcSharedProgram(input);
  return {...program, disk: createD64Files(program.files.map(({name, bytes}) => ({name, bytes})))};
}
