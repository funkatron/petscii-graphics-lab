/** Shared BASIC SYS stub, jiffy timing, and a small label-aware 6502 assembler. */

/** Same cumulative 60 Hz rounding the replay player uses for frame delays. */
export function cumulativeJiffies(frames, label) {
  let elapsed = 0;
  let previous = 0;
  return frames.map((frame) => {
    if (!Number.isFinite(frame.durationMs) || frame.durationMs <= 0) {
      throw Error(label + ': invalid frame timing');
    }
    elapsed += frame.durationMs;
    const end = Math.round(elapsed * 60 / 1000);
    const ticks = end - previous;
    previous = end;
    if (ticks < 1 || ticks > 65534) throw Error(label + ': frame duration is outside the supported range');
    return ticks;
  });
}

export function centeredScreenOffset(columns, rows) {
  return Math.floor((25 - rows) / 2) * 40 + Math.floor((40 - columns) / 2);
}

export function basicSysStub(origin) {
  // Link + line number + SYS + decimal entry + EOL + EOP. Digit count and entry must agree.
  let digitCount = 4;
  for (let i = 0; i < 8; i++) {
    const stubLen = 8 + digitCount;
    const entry = origin + stubLen;
    const sys = String(entry);
    if (sys.length === digitCount) {
      const digits = [...sys].map(c => c.charCodeAt(0));
      const link = origin + 6 + digitCount;
      return {stub: [(link & 255), (link >> 8), 10, 0, 0x9e, ...digits, 0, 0, 0], entry};
    }
    digitCount = sys.length;
  }
  throw Error('Unable to build BASIC SYS stub');
}

/**
 * Assemble code that starts at `origin`. `build` receives emit/label/abs/branch helpers.
 * Relative branches throw if they fall outside -128..127.
 */
export function assemble(origin, build) {
  const bytes = [];
  const labels = {};
  const fixups = [];
  const emit = (...values) => {
    for (const value of values) bytes.push(value & 255);
  };
  const label = (name) => {
    labels[name] = origin + bytes.length;
  };
  const word = (value) => emit(value & 255, value >> 8);
  const abs = (op, target) => {
    emit(op);
    if (typeof target === 'string') {
      fixups.push({at: bytes.length, target});
      word(0);
      return;
    }
    word(target);
  };
  const branch = (op, target) => {
    emit(op);
    fixups.push({at: bytes.length, target, relative: true});
    emit(0);
  };
  const immLabel = (op, target, high = false) => {
    emit(op);
    fixups.push({at: bytes.length, target, byte: true, high});
    emit(0);
  };
  const refByte = (target, high = false) => {
    fixups.push({at: bytes.length, target, byte: true, high});
    emit(0);
  };
  build({emit, label, word, abs, branch, immLabel, refByte, here: () => origin + bytes.length});
  for (const fix of fixups) {
    const address = labels[fix.target];
    if (address === undefined) throw Error('Unknown player label ' + fix.target);
    if (fix.relative) {
      const delta = address - (origin + fix.at + 1);
      if (delta < -128 || delta > 127) throw Error('Branch out of range: ' + fix.target);
      bytes[fix.at] = delta & 255;
    } else if (fix.byte) {
      bytes[fix.at] = fix.high ? (address >> 8) & 255 : address & 255;
    } else {
      bytes[fix.at] = address & 255;
      bytes[fix.at + 1] = (address >> 8) & 255;
    }
  }
  return {bytes, labels};
}

const SHELL_SCREEN = 0x0400;
const SHELL_COLOR = 0xd800;
const SHELL_BLANK = 32;
// Display state the players change; saved on the stack at start and restored on exit.
const SHELL_DISPLAY_REGISTERS = [0xdd00, 0xdd02, 0xd011, 0xd016, 0xd018, 0xd020, 0xd021, 0x00cc, 0x0288];
const SHELL_SCREEN_PASSES = [0x000, 0x100, 0x200, 0x2e8];

/**
 * The C64 player shell shared by the players that draw each frame from stored source data (Kaleidoscope,
 * Screen melt): save the display state (plus `saved` addresses), show the VIC bank and character set, blank
 * the screen, run `setup`, then loop: `JSR drawFrame`, wait the frame's jiffies (labels `tickLo` / `tickHi`,
 * cumulative, from the caller), advance, repeat `repetitions` times (0 = forever), hold, and on RUN/STOP
 * restore everything and clear the screen. Labels for debugging: `frameReady`, `hold`, `exit`.
 * The caller emits `drawFrame`, `tickLo` and `tickHi`; `frameIndex` holds the frame being drawn.
 */
export function emitPlaybackShell(asm, {background, ink, charset = 0, repetitions = 0, frameCount, saved = [], setup = () => {}}) {
  const {emit, label, abs, branch} = asm;
  const lda = (value) => emit(0xa9, value & 255);
  const sta = (target) => abs(0x8d, target);
  const registers = [...SHELL_DISPLAY_REGISTERS, ...saved];

  for (const address of registers) {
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
  // Blank the whole screen once; drawFrame then draws the artwork area.
  emit(0xa2, 0);
  label('blank');
  lda(SHELL_BLANK);
  for (const page of SHELL_SCREEN_PASSES) abs(0x9d, SHELL_SCREEN + page);
  lda(ink);
  for (const page of SHELL_SCREEN_PASSES) abs(0x9d, SHELL_COLOR + page);
  emit(0xe8);
  branch(0xd0, 'blank');
  setup();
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
  for (const address of [...registers].reverse()) {
    emit(0x68);
    sta(address);
  }
  lda(147);
  abs(0x20, 0xffd2);
  emit(0x60);
  for (const name of ['remaining', 'started', 'frameIndex', 'delay', 'delayHigh', 'lastTick']) {
    label(name);
    emit(0);
  }
}
