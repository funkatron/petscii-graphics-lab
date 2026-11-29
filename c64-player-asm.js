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
