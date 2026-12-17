/**
 * Plus/4 extra-memory export: the standard Plus/4 frame stream, stored in a Hannes 256 KB memory expansion.
 *
 * The D64 holds a small player (`ANIMATION`) and one frame-data file per memory bank (`F00`, `F01`, …).
 * At RUN the player checks for the expansion, selects each bank through `$FD16` and lets the KERNAL load
 * that bank's file to `$4000`. Memory below `$4000` (the player, the screen) never switches.
 *
 * Each frame is one block: its duration, the same change runs the standard player draws, and a pointer to
 * the next block. The player draws straight from the bank. It maps the bank in and the ROM out for one run
 * at a time, with interrupts masked, because the interrupt handler lives in the ROM.
 * Timing, repetitions, RUN/STOP and the exit path match the standard player. See docs/expanded-memory.md.
 */
import {assemble, basicSysStub} from './c64-player-asm.js';
import {createD64Files} from './c64-export.js';
import {encodePlus4Frames, plus4UpdateRatio} from './plus4-export.js';
import {tedToAttr} from './plus4-colors.js';

const ORIGIN = 0x1001;
export const PLUS4_BANK_START = 0x4000;
export const PLUS4_BANK_END = 0xfd00;
const REGION_BYTES = PLUS4_BANK_END - PLUS4_BANK_START;
// $FD16: bits 0-1 choose the bank (3 is the built-in memory); bit 7 keeps everything below $4000 in place.
const HANNES = 0xfd16;
const BUILT_IN = 0xff;
const EXPANSION_BANK = 0x80;
// Expansion banks first, then the built-in memory above the player.
const REGIONS = [
  {bank: 0, select: EXPANSION_BANK | 0},
  {bank: 1, select: EXPANSION_BANK | 1},
  {bank: 2, select: EXPANSION_BANK | 2},
  {bank: 3, select: BUILT_IN},
];
export const PLUS4_EXTRA_BYTES = REGION_BYTES * REGIONS.length;
const CHARSET_LOW = 0x3800;
const ROM_OUT = 0xff3f;
const ROM_IN = 0xff3e;
const DISK_BLOCK_BYTES = 254;
const DISK_BLOCKS = 664;
// [next loop starts][bank select][address low, high]
const TRAILER_BYTES = 4;
const RUNS_END = [0, 0];
const ZP = {stream: 0xd8, target: 0xda};
const DISPLAY_REGISTERS = [0xff06, 0xff07, 0xff12, 0xff13, 0xff14, 0xff15, 0xff19, 0xff0c, 0xff0d];
const DETECT_BYTES = {expansion: 0xa5, builtIn: 0x5a};
/** Extra cycles a frame costs over the standard player: mapping the bank for each run, and reading the block's ends. */
export const PLUS4_BANK_CYCLES = {perRun: 30, perBlock: 300};
export const PLUS4_EXPANSION_MISSING_TEXT = 'MEMORY EXPANSION NOT FOUND';
export const PLUS4_LOAD_ERROR_TEXT = 'LOAD ERROR';

function countRuns(runs) {
  let count = 0;
  for (let at = 0; at < runs.length; count++) {
    at += runs[at + 2] ? 4 : 4 + runs[at + 3];
  }
  return count;
}

function chunkName(index) {
  return 'F' + String(index).padStart(2, '0');
}

function petscii(text) {
  return [13, ...[...text].map((character) => character.charCodeAt(0)), 13, 0];
}

/**
 * Build the player and its data files. `problem` is null when the animation plays as asked, or one sentence
 * saying why not; the program is returned either way so the editor can show sizes.
 */
export function createPlus4ExtraProgram(input) {
  const {columns, rows, background, ink, frames, repetitions = 0, glyphBits} = input;
  if (!Number.isInteger(repetitions) || repetitions < 0 || repetitions > 100) {
    throw Error('Plus/4 repetitions must be a whole number from 0 to 100 (0 loops continuously)');
  }
  const encoded = encodePlus4Frames({columns, rows, background, ink, frames, glyphBits, charsetAddress: CHARSET_LOW});
  // Play order: every frame, then the block that turns the last frame back into the first.
  const blocks = [...encoded.blocks, encoded.loop];
  const loopIndex = blocks.length - 1;
  const nextOf = (index) => (index < loopIndex ? index + 1 : loopIndex > 1 ? 1 : loopIndex);
  const lengthOf = (block) => 2 + block.runs.length + RUNS_END.length + TRAILER_BYTES;

  const regions = REGIONS.map((region) => ({...region, bytes: new Uint8Array(REGION_BYTES), used: 0}));
  let fits = true;
  const placed = blocks.map((block) => {
    const length = lengthOf(block);
    const region = regions.find((candidate) => candidate.used + length <= REGION_BYTES);
    if (!region) {
      fits = false;
      return {select: BUILT_IN, address: PLUS4_BANK_START, length, region: null, offset: 0};
    }
    const place = {select: region.select, address: PLUS4_BANK_START + region.used, length, region, offset: region.used};
    region.used += length;
    return place;
  });
  blocks.forEach((block, index) => {
    const place = placed[index];
    if (!place.region) return;
    const next = placed[nextOf(index)];
    place.region.bytes.set([
      block.ticks & 255, block.ticks >> 8, ...block.runs, ...RUNS_END,
      Number(nextOf(index) === loopIndex), next.select, next.address & 255, next.address >> 8,
    ], place.offset);
  });
  const chunks = regions.filter((region) => region.used).map((region) => ({select: region.select, bank: region.bank, bytes: region.bytes.subarray(0, region.used)}));

  const stub = basicSysStub(ORIGIN);
  const program = assemble(stub.entry, (asm) => emitPlayer(asm, {
    background: tedToAttr(background), custom: encoded.custom, charset: encoded.charset, repetitions, chunks, first: placed[0],
  }));
  const programEnd = stub.entry + program.bytes.length;
  const prg = new Uint8Array([ORIGIN & 255, ORIGIN >> 8, ...stub.stub, ...program.bytes]);
  const files = [{name: 'ANIMATION', bytes: prg}, ...chunks.map((chunk, index) => {
    const bytes = new Uint8Array(chunk.bytes.length + 2);
    bytes[0] = PLUS4_BANK_START & 255;
    bytes[1] = PLUS4_BANK_START >> 8;
    bytes.set(chunk.bytes, 2);
    return {name: chunkName(index), bytes, bank: chunk.bank};
  })];

  // The first picture is drawn before the clock starts; every later one must be drawn within its time on screen.
  const ratios = blocks.slice(1).map((block) => plus4UpdateRatio(
    block.cost + countRuns(block.runs) * PLUS4_BANK_CYCLES.perRun + PLUS4_BANK_CYCLES.perBlock, block.ticks,
  ));
  const worstUpdateRatio = frames.length > 1 ? Math.max(...ratios) : 0;
  const frameBytes = placed.reduce((sum, place) => sum + place.length, 0);
  const diskBlocks = files.reduce((sum, file) => sum + Math.ceil(file.bytes.length / DISK_BLOCK_BYTES), 0);
  const diagnostics = {
    machine: 'plus4',
    renderer: 'plus4-hannes',
    programBytes: prg.length - 2,
    programEnd,
    frameBytes,
    frameLimit: PLUS4_EXTRA_BYTES,
    banksUsed: chunks.map((chunk) => chunk.bank),
    frames: frames.length,
    chunks: chunks.length,
    diskBlocks,
    diskLimit: DISK_BLOCKS,
    customCharset: encoded.custom,
    charset: encoded.charset,
    worstUpdateRatio,
    streamBytes: encoded.streamBytes,
  };
  const bytesText = (value) => value.toLocaleString('en-US');
  const problem = !fits
    ? `This animation needs ${bytesText(frameBytes)} bytes of frames; the Plus/4 memory expansion player holds ${bytesText(PLUS4_EXTRA_BYTES)}. Use a shorter loop or a smaller canvas.`
    : diskBlocks > DISK_BLOCKS
      ? `This animation needs ${bytesText(diskBlocks)} disk blocks; one disk holds ${DISK_BLOCKS}. Use a shorter loop or a smaller canvas.`
      : worstUpdateRatio > 1
        ? 'This animation changes too much for this Plus/4 playback speed. Choose a longer loop or simplify the drawing.'
        : null;
  diagnostics.problem = problem;
  return {
    bytes: prg,
    files,
    diagnostics,
    problem,
    durationTicks: encoded.durationTicks,
    frameCount: frames.length,
    debugSymbols: {
      entry: stub.entry,
      frameStart: program.labels.frame,
      frameReady: program.labels.frameReady,
      hold: program.labels.hold,
      exit: program.labels.exit,
    },
  };
}

/** The same program on a disk image: `ANIMATION` first, then one data file per bank. */
export function createPlus4ExtraDisk(input) {
  const program = createPlus4ExtraProgram(input);
  if (program.problem) throw Error(program.problem);
  return {...program, disk: createD64Files(program.files.map(({name, bytes}) => ({name, bytes})))};
}

function emitPlayer({emit, label, abs, branch, immLabel}, plan) {
  const {background, custom, charset, repetitions, chunks, first} = plan;
  const lda = (value) => emit(0xa9, value & 255);
  const sta = (address) => abs(0x8d, address);
  const get = (name) => {
    abs(0x20, 'get');
    sta(name);
  };
  // The block's bank in, the ROM out: only with interrupts masked, because the interrupt handler lives in the ROM.
  const map = () => {
    emit(0x78);
    abs(0xad, 'select');
    sta(HANNES);
    sta(ROM_OUT);
  };
  const unmap = () => {
    sta(ROM_IN);
    lda(BUILT_IN);
    sta(HANNES);
    emit(0x58);
  };

  for (let z = 0xd8; z <= 0xdf; z++) emit(0xa5, z, 0x48);
  for (const address of DISPLAY_REGISTERS) {
    abs(0xad, address);
    emit(0x48);
  }
  emit(0xd8);

  // Detect: with the expansion, bank 0 and the built-in memory keep different bytes at the same address.
  lda(EXPANSION_BANK);
  sta(HANNES);
  lda(DETECT_BYTES.expansion);
  sta(PLUS4_BANK_START);
  lda(BUILT_IN);
  sta(HANNES);
  lda(DETECT_BYTES.builtIn);
  sta(PLUS4_BANK_START);
  lda(EXPANSION_BANK);
  sta(HANNES);
  abs(0xae, PLUS4_BANK_START);
  lda(BUILT_IN);
  sta(HANNES);
  emit(0xe0, DETECT_BYTES.expansion);
  branch(0xf0, 'loadFiles');
  emit(0xa2, 0);
  label('missingText');
  abs(0xbd, 'missingMessage');
  branch(0xf0, 'missingDone');
  abs(0x20, 0xffd2);
  emit(0xe8);
  branch(0xd0, 'missingText');
  label('missingDone');
  abs(0x4c, 'exitNoClear');

  // Load each bank's file to $4000 with that bank selected. The KERNAL itself lives below $4000 or in ROM.
  label('loadFiles');
  lda(0);
  sta('fileIndex');
  label('loadNext');
  abs(0xae, 'fileIndex');
  abs(0xbd, 'fileSelect');
  sta(HANNES);
  lda(1);
  emit(0xa6, 0xae); // current device
  emit(0xe0, 8);
  branch(0xb0, 'device');
  emit(0xa2, 8);
  label('device');
  emit(0xa0, 1); // load to the address stored in the file
  abs(0x20, 0xffba);
  // Names are three characters each, stored back to back.
  abs(0xad, 'fileIndex');
  emit(0x0a, 0x18);
  abs(0x6d, 'fileIndex');
  emit(0x18);
  immLabel(0x69, 'fileNames');
  emit(0xaa);
  immLabel(0xa9, 'fileNames', true);
  emit(0x69, 0, 0xa8);
  lda(3);
  abs(0x20, 0xffbd);
  lda(0);
  abs(0x20, 0xffd5);
  emit(0x08); // keep the carry while the built-in memory is put back
  lda(BUILT_IN);
  sta(HANNES);
  emit(0x28);
  branch(0x90, 'loaded');
  emit(0xa2, 0);
  label('loadErrorText');
  abs(0xbd, 'loadErrorMessage');
  branch(0xf0, 'loadErrorDone');
  abs(0x20, 0xffd2);
  emit(0xe8);
  branch(0xd0, 'loadErrorText');
  label('loadErrorDone');
  abs(0x4c, 'exitNoClear');
  label('loaded');
  abs(0xee, 'fileIndex');
  abs(0xad, 'fileIndex');
  emit(0xc9, chunks.length);
  branch(0xd0, 'loadNext');

  // Character mode, 25 rows, 40 columns, hardware reverse; the same display setup as the standard player.
  lda(0x1b);
  sta(0xff06);
  abs(0xad, 0xff07);
  emit(0x29, 0x7f, 0x09, 0x08);
  sta(0xff07);
  abs(0xad, 0xff12);
  if (custom) emit(0x29, 0xfb);
  else emit(0x09, 0x04);
  sta(0xff12);
  lda(((custom ? CHARSET_LOW : charset ? 0xd400 : 0xd000) >> 8) & 0xfc);
  sta(0xff13);
  lda(background);
  sta(0xff15);
  sta(0xff19);
  lda(0);
  sta(0xff0c);
  lda(0xcc);
  sta(0xff0d);

  lda(repetitions);
  sta('remaining');
  lda(0);
  sta('started');
  lda(first.select);
  sta('select');
  lda(first.address & 255);
  emit(0x85, ZP.stream);
  lda(first.address >> 8);
  emit(0x85, ZP.stream + 1);

  // One block: its duration, its runs, then where the next block is.
  label('frame');
  map();
  get('delay');
  get('delayHigh');
  unmap();
  abs(0x20, 'plane');
  label('frameReady');
  abs(0xad, 'started');
  branch(0xd0, 'wait');
  abs(0xee, 'started');
  emit(0xa5, 0xa5);
  sta('lastTick');

  label('wait');
  abs(0x20, 0xffe1);
  branch(0xd0, 'clock');
  abs(0x4c, 'exit');
  label('clock');
  emit(0xa5, 0xa5);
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
  // The frame's time is up. When the next block starts a new loop, count the loop that just ended.
  abs(0xad, 'nextLoops');
  branch(0xf0, 'frame');
  abs(0xad, 'remaining');
  branch(0xf0, 'frame');
  abs(0xce, 'remaining');
  branch(0xd0, 'frame');

  label('hold');
  abs(0x20, 0xffe1);
  branch(0xd0, 'hold');

  label('exit');
  lda(147);
  abs(0x20, 0xffd2);
  label('exitNoClear');
  for (const address of [...DISPLAY_REGISTERS].reverse()) {
    emit(0x68);
    sta(address);
  }
  for (let z = 0xdf; z >= 0xd8; z--) emit(0x68, 0x85, z);
  emit(0x60);

  label('get');
  emit(0xa0, 0, 0xb1, ZP.stream, 0xe6, ZP.stream);
  branch(0xd0, 'got');
  emit(0xe6, ZP.stream + 1);
  label('got');
  emit(0xc9, 0, 0x60);

  // Change runs, as in the standard player: [address][count][value] or [address][0][count][values…]; a zero high byte
  // ends them. The bank is mapped for one run at a time, so interrupts are never held off for long.
  label('plane');
  map();
  abs(0x20, 'get');
  emit(0x85, ZP.target);
  abs(0x20, 'get');
  emit(0x85, ZP.target + 1);
  branch(0xf0, 'planeEnd');
  abs(0x20, 'get');
  emit(0xaa);
  branch(0xf0, 'literal');
  abs(0x20, 'get');
  label('run');
  emit(0x91, ZP.target, 0xc8, 0xca);
  branch(0xd0, 'run');
  label('runDone');
  unmap();
  abs(0x4c, 'plane');
  label('literal');
  abs(0x20, 'get');
  emit(0xaa);
  label('literalByte');
  emit(0xb1, ZP.stream, 0x91, ZP.target, 0xc8, 0xca);
  branch(0xd0, 'literalByte');
  emit(0x98, 0x18, 0x65, ZP.stream, 0x85, ZP.stream);
  branch(0x90, 'runDone');
  emit(0xe6, ZP.stream + 1);
  branch(0xd0, 'runDone');
  // The next block: whether it starts a new loop, its bank, and its address.
  label('planeEnd');
  get('nextLoops');
  abs(0x20, 'get');
  emit(0x48);
  abs(0x20, 'get');
  emit(0xaa);
  abs(0x20, 'get');
  emit(0x85, ZP.stream + 1, 0x86, ZP.stream);
  unmap();
  emit(0x68);
  sta('select');
  emit(0x60);

  label('missingMessage');
  emit(...petscii(PLUS4_EXPANSION_MISSING_TEXT));
  label('loadErrorMessage');
  emit(...petscii(PLUS4_LOAD_ERROR_TEXT));
  label('fileSelect');
  emit(...chunks.map((chunk) => chunk.select));
  label('fileNames');
  chunks.forEach((chunk, index) => emit(...[...chunkName(index)].map((character) => character.charCodeAt(0))));
  for (const name of ['fileIndex', 'remaining', 'lastTick', 'delay', 'delayHigh', 'started', 'nextLoops', 'select']) {
    label(name);
    emit(0);
  }
}
