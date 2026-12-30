// C128 80-column extra RAM: which of the two players a download holds, when an animation keeps time, and the
// frame rates tried until it does.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {C128_80_FRAME_RATES, animationCells, firstFrameRateThatFits} from '../animation-frames.js';
import {animationSource, exportFrameTimes, glyphBits as readGlyphBits, loadProject, nativeProgram} from '../agents/petscii-preview/pgl-shared.mjs';
import {createC128VdcExtraProgram, createC128VdcSharedProgram} from '../c64-reu-export.js';
import {createC128VdcProgram} from '../c128-vdc-export.js';
import {createC128VdcAdaptiveProgram} from '../c128-vdc-standard.js';

const glyphBits = readGlyphBits('c64');
const SHARED = 'c128-vdc-shared';
const WHOLE = 'c128-vdc-extra';
const fern = loadProject(fileURLToPath(new URL('../assets/examples/gentle-fern.json', import.meta.url)));

const input = (columns, rows, frames) => ({columns, rows, background: 0, ink: 15, glyphBits, frames, repetitions: 0});
const choose = (columns, rows, frames, options = {}) => createC128VdcExtraProgram({...input(columns, rows, frames), ...options});

/** Pictures in which every cell differs from the picture before. */
const busyFrames = (columns, rows, durations, {glyphs = 40, inks = 1} = {}) => durations.map((durationMs, f) => ({
  cells: Array.from({length: columns * rows}, (_, i) => 1 + (i * 7 + f * 3) % glyphs),
  inks: Array.from({length: columns * rows}, (_, i) => (i + f) % inks),
  durationMs,
}));

function fernAt(framesPerSecond) {
  const source = {...animationSource(fern, {}), minFrameMs: 1000 / framesPerSecond};
  const frames = exportFrameTimes(source).map(({index, durationMs}) => ({...animationCells(index, source), durationMs}));
  return input(source.W, source.H, frames);
}

test('the fern keeps time at 15 frames a second and not at 20', () => {
  const fifteen = createC128VdcSharedProgram(fernAt(15)).diagnostics;
  assert.equal(fifteen.copyTooSlow, false);
  // VICE measured 8 jiffies (133 ms) at most; the estimate may be higher but not above the 150 ms allowed.
  assert.ok(fifteen.lateMs > 0 && fifteen.lateMs <= 150, `${fifteen.lateMs} ms late`);
  assert.equal(createC128VdcSharedProgram(fernAt(20)).diagnostics.copyTooSlow, true);
});

test('frames that pile up more than 0.15 s of delay do not keep time, even with a long rest after them', () => {
  const QUICK_MS = 2000 / 60;
  const rest = 3000;
  const withQuick = (count) => createC128VdcSharedProgram(input(80, 20, busyFrames(80, 20, [...Array(count).fill(QUICK_MS), rest]))).diagnostics;
  const one = withQuick(1);
  assert.ok(one.lateMs > 17 && one.lateMs <= 150, `${one.lateMs} ms late`);
  assert.equal(one.copyTooSlow, false);
  const twelve = withQuick(12);
  assert.ok(twelve.averageCopyMs < (12 * QUICK_MS + rest) / 13, 'on average there is time enough');
  assert.ok(twelve.lateMs > 150, `${twelve.lateMs} ms late`);
  assert.equal(twelve.copyTooSlow, true);
});

test('a picture that never changes is never late', () => {
  const [still] = busyFrames(80, 25, [1000 / 60]);
  for (const frames of [[still], Array(5).fill(still)]) {
    const {lateMs, copyTooSlow} = createC128VdcSharedProgram(input(80, 25, frames)).diagnostics;
    assert.deepEqual({lateMs, copyTooSlow}, {lateMs: 0, copyTooSlow: false});
  }
});

test('the player that fits is used: row changes for many pictures, whole pictures for many characters and colors', () => {
  const dot = (f) => ({cells: Array.from({length: 2000}, (_, i) => (i === f ? 81 : 32)), inks: Array(2000).fill(1), durationMs: 200});
  assert.equal(choose(80, 25, Array.from({length: 40}, (_, f) => dot(f))).diagnostics.renderer, SHARED);
  // 120 characters in 16 colors is far more than the 256 pairs the row-change player can name.
  const colorful = busyFrames(80, 25, Array(4).fill(400), {glyphs: 120, inks: 16});
  assert.equal(choose(80, 25, colorful).diagnostics.renderer, WHOLE);
});

test('when both players fit and keep time, the smaller disk wins', () => {
  const frames = busyFrames(40, 10, Array(6).fill(400));
  const chosen = choose(40, 10, frames).diagnostics;
  const whole = createC128VdcExtraProgram({...input(40, 10, frames), glyphBits: undefined}).diagnostics;
  const shared = createC128VdcSharedProgram(input(40, 10, frames)).diagnostics;
  assert.deepEqual([whole.copyTooSlow, shared.copyTooSlow], [false, false]);
  assert.equal(chosen.diskBlocks, Math.min(whole.diskBlocks, shared.diskBlocks));
});

test('both character sets can be mixed, and too many characters and colors with them are explained', () => {
  const mixed = busyFrames(20, 5, [200, 200]).map((frame) => ({...frame, cells: frame.cells.map((glyph, i) => (i % 2 ? glyph + 256 : glyph))}));
  assert.equal(choose(20, 5, mixed).diagnostics.renderer, SHARED);
  const tooMany = busyFrames(80, 25, [400, 400], {glyphs: 100, inks: 16}).map((frame) => ({...frame, cells: frame.cells.map((glyph, i) => (i % 2 ? glyph + 256 : glyph))}));
  assert.throws(() => choose(80, 25, tooMany), /256 different pairs of character and color/);
});

test('when neither player fits, the bytes needed are reported', () => {
  const dense = busyFrames(80, 25, Array(60).fill(200), {glyphs: 120, inks: 16});
  assert.throws(() => choose(80, 25, dense), /C128 extra RAM holds 96,000/);
});

test('the fern downloads with extra RAM at 15 frames a second', async () => {
  const {result, disk} = await nativeProgram(fern, {mode: 'animation', repetitions: 0, expandedMemory: 'c128-bank1'});
  assert.equal(disk.length, 174848);
  assert.equal(result.framesPerSecond, 15);
  assert.equal(result.diagnostics.renderer, SHARED);
  assert.equal(result.diagnostics.copyTooSlow, false);
});

test('an animation that never keeps time still downloads, at the lowest rate tried', async () => {
  const project = {...fern, animation: undefined};
  const {result} = await nativeProgram(project, {
    mode: 'animation', repetitions: 0, expandedMemory: 'c128-bank1', settings: {effect: 'kaleidoscope', seconds: 4},
  });
  assert.equal(result.diagnostics.copyTooSlow, true);
  assert.equal(result.framesPerSecond, 15);
});

test('15 frames a second is tried last, and only with the C128 80-column rates', () => {
  const source = {...animationSource(fern, {})};
  const triedWith = (...rates) => {
    const tried = [];
    firstFrameRateThatFits(source, ({minFrameMs}) => {
      tried.push(minFrameMs ? Math.round(1000 / minFrameMs) : null);
      return {ok: false};
    }, ...rates);
    return tried;
  };
  assert.deepEqual(triedWith(), [null, 30, 20]);
  assert.deepEqual(triedWith(C128_80_FRAME_RATES), [null, 30, 20, 15]);
});

test('one program: an animation the plain player holds keeps its bytes', () => {
  const calm = input(20, 5, busyFrames(20, 5, Array(4).fill(200)));
  const chosen = createC128VdcAdaptiveProgram({...calm, glyphSheet: glyphBits});
  assert.equal(chosen.diagnostics.renderer, 'vdc');
  assert.deepEqual(chosen.bytes, createC128VdcProgram(calm).bytes);
});

test('one program: row changes take over when the plain player is too slow, before the frame rate drops', async () => {
  const cellCount = 40 * 9;
  const busy = {
    ...fern, columns: 40, rows: 9, animation: undefined, drawingReplay: undefined, animationAreas: undefined,
    grid: Array.from({length: cellCount}, (_, i) => (i * 7) % 128), cellColors: Array.from({length: cellCount}, (_, i) => i % 16),
  };
  const {result, framesPerSecond} = await nativeProgram(busy, {mode: 'animation', settings: {effect: 'scroll-x', seconds: 2, motionCycles: 2}});
  assert.equal(result.diagnostics.renderer, 'c128-vdc-shared-prg');
  assert.equal(result.diagnostics.copyTooSlow, false);
  assert.ok(framesPerSecond === null || framesPerSecond > 15, `${framesPerSecond} frames a second`);
});

test('one program: the fern fits at 15 frames a second without extra RAM', async () => {
  const {result, framesPerSecond} = await nativeProgram(fern, {mode: 'animation', repetitions: 0});
  const {renderer, programBytes, memoryLimit, lateMs} = result.diagnostics;
  assert.deepEqual([renderer, framesPerSecond], ['c128-vdc-shared-prg', 15]);
  assert.equal(result.bytes.length, programBytes + 2);
  assert.ok(programBytes <= memoryLimit, `${programBytes} bytes`);
  assert.ok(lateMs <= 150, `${lateMs} ms late`);
});

test('one program: without the glyph sheet, for a still, and for too many different cells, the plain player answers', () => {
  const tooFast = input(80, 25, busyFrames(80, 25, Array(4).fill(1000 / 30)));
  assert.equal(createC128VdcAdaptiveProgram({...tooFast, analyze: true}).diagnostics.renderer, 'vdc');
  assert.throws(() => createC128VdcAdaptiveProgram(tooFast), /changes too much/);
  const manyCells = input(80, 25, busyFrames(80, 25, Array(30).fill(100), {glyphs: 100, inks: 16}));
  assert.throws(() => createC128VdcAdaptiveProgram({...manyCells, glyphSheet: glyphBits}), /changes too much|memory budget/);
  const still = input(80, 25, busyFrames(80, 25, [1000]));
  assert.equal(createC128VdcAdaptiveProgram({...still, glyphSheet: glyphBits}).diagnostics.renderer, 'vdc');
});
