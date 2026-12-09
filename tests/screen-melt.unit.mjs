// Screen melt (Movement). Columns slide out one after another, then fall back in.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {animationCells, animationPlan} from '../animation-frames.js';
import {MELT_PATTERNS, MOTION_EFFECTS, SCREEN_MELT_EFFECT, validateProject} from '../project-validation.js';
import {meltColumnDelays, meltColumnOffsets, screenMeltFrame} from '../screen-melt.js';

const SIZES = [[1, 1], [1, 6], [6, 1], [5, 3], [8, 8], [40, 25]];

// Every cell gets a unique (glyph, ink) pair, so an output cell names its source index.
function source(W, H, extra = {}) {
  return {
    W,
    H,
    grid: Array.from({length: W * H}, (_, i) => i % 512),
    inks: Array.from({length: W * H}, (_, i) => Math.floor(i / 512)),
    effect: SCREEN_MELT_EFFECT,
    scrollDirection: 'down',
    meltPattern: 'drips',
    waveAmplitude: 100,
    colorEffect: 'none',
    seconds: 2,
    ...extra,
  };
}
const sourceIndex = (glyph, ink) => ink * 512 + glyph;

function project(animation) {
  return {
    format: 'petscii-stencil-lab',
    version: 3,
    columns: 4,
    rows: 4,
    grid: Array(16).fill(160),
    cellColors: Array(16).fill(1),
    colors: {ink: 1, background: 0},
    animation: {effect: SCREEN_MELT_EFFECT, colorEffect: 'none', seconds: 2, scale: 1, background: 'dark', ...animation},
  };
}

test('screen-melt is a saved movement with four drip patterns and two directions', () => {
  assert.equal(SCREEN_MELT_EFFECT, 'screen-melt');
  assert.ok(MOTION_EFFECTS.includes(SCREEN_MELT_EFFECT));
  assert.deepEqual(MELT_PATTERNS, ['drips', 'sweep', 'center', 'edges']);
  for (const meltPattern of MELT_PATTERNS) {
    for (const scrollDirection of ['down', 'up']) {
      assert.doesNotThrow(() => validateProject(project({meltPattern, scrollDirection})));
    }
  }
  assert.doesNotThrow(() => validateProject(project({})));
  for (const meltPattern of ['random', '', 0, 'Drips']) {
    assert.throws(() => validateProject(project({meltPattern})), /animation settings/);
  }
  for (const scrollDirection of ['left', 'right', 'up-left']) {
    assert.throws(() => validateProject(project({scrollDirection})), /animation settings/);
  }
});

test('column start order stays in 0..1 and follows the chosen pattern', () => {
  for (const W of [1, 2, 3, 8, 40]) {
    for (const pattern of MELT_PATTERNS) {
      const delays = meltColumnDelays(W, pattern);
      assert.equal(delays.length, W);
      for (const d of delays) assert.ok(d >= 0 && d <= 1, `${pattern} ${W}: ${d}`);
      if (W > 2) {
        assert.equal(Math.min(...delays), 0, `${pattern} ${W} starts at 0`);
        assert.equal(Math.max(...delays), 1, `${pattern} ${W} ends at 1`);
      }
    }
  }
  assert.deepEqual([...meltColumnDelays(1, 'drips')], [0]);
  const sweep = meltColumnDelays(8, 'sweep');
  for (let x = 1; x < 8; x++) assert.ok(sweep[x] > sweep[x - 1]);
  assert.deepEqual([...meltColumnDelays(2, 'center')], [0, 0]);
  assert.deepEqual([...meltColumnDelays(4, 'center')], [1, 0, 0, 1]);
  const center = meltColumnDelays(9, 'center');
  const edges = meltColumnDelays(9, 'edges');
  assert.equal(center[4], 0);
  assert.equal(edges[0], 0);
  assert.equal(edges[8], 0);
  for (let x = 0; x < 9; x++) {
    assert.equal(center[x], center[8 - x]);
    assert.equal(center[x] + edges[x], 1);
  }
  // Drips: a walk, so neighbours start close together but the order is not a sweep.
  const drips = meltColumnDelays(40, 'drips');
  let rises = 0;
  for (let x = 1; x < 40; x++) {
    assert.ok(Math.abs(drips[x] - drips[x - 1]) <= 0.5, `drip step at ${x}`);
    if (drips[x] > drips[x - 1]) rises++;
  }
  assert.ok(rises > 5 && rises < 34, `drips rise ${rises} times`);
  assert.deepEqual([...meltColumnDelays(40, 'drips')], [...drips]);
});

test('the loop opens and closes on the drawing, and is empty between melt and return', () => {
  for (const [W, H] of SIZES) {
    for (const meltPattern of MELT_PATTERNS) {
      const s = source(W, H, {meltPattern});
      for (const phase of [0, 0.1, 0.199, 0.999999]) {
        assert.deepEqual(screenMeltFrame(phase, s).cells, s.grid, `${W}×${H} ${meltPattern} @${phase}`);
      }
      for (const phase of [0.55, 0.575, 0.6]) {
        const gap = screenMeltFrame(phase, s);
        assert.ok(gap.cells.every((cell) => cell === ''), `${W}×${H} ${meltPattern} empty at ${phase}`);
      }
      assert.deepEqual(animationCells(0, s).cells, s.grid);
    }
  }
});

test('each column moves as one piece along its own column, without wrapping', () => {
  for (const [W, H] of SIZES) {
    for (const meltPattern of MELT_PATTERNS) {
      for (const scrollDirection of ['down', 'up']) {
        const s = source(W, H, {meltPattern, scrollDirection});
        for (let step = 0; step < 50; step++) {
          const phase = step / 50;
          const frame = screenMeltFrame(phase, s);
          const shift = new Map();
          for (let i = 0; i < W * H; i++) {
            if (frame.cells[i] === '') continue;
            const from = sourceIndex(frame.cells[i], frame.inks[i]);
            const x = i % W;
            assert.equal(from % W, x, 'stays in its column');
            const dy = Math.floor(i / W) - Math.floor(from / W);
            if (shift.has(x)) assert.equal(dy, shift.get(x), 'whole column shares one shift');
            shift.set(x, dy);
            if (scrollDirection === 'down') assert.ok(phase < 0.55 ? dy >= 0 : dy <= 0);
            else assert.ok(phase < 0.55 ? dy <= 0 : dy >= 0);
          }
        }
      }
    }
  }
});

test('columns accelerate out, then settle back in, without moving backward', () => {
  const s = source(12, 25, {meltPattern: 'sweep'});
  for (const [start, end] of [[0.2, 0.55], [0.6, 1]]) {
    let previous = meltColumnOffsets(start, s);
    for (let step = 1; step < 200; step++) {
      const phase = start + (end - start) * step / 200;
      const offsets = meltColumnOffsets(phase, s);
      for (let x = 0; x < 12; x++) assert.ok(offsets[x] >= previous[x], `x${x} @${phase}`);
      previous = offsets;
    }
  }
  // Gravity: the first column's second half of the fall covers more rows than its first half.
  const fallen = (phase) => meltColumnOffsets(phase, s)[0];
  assert.ok(fallen(0.2 + 0.14) - fallen(0.2 + 0.07) > fallen(0.2 + 0.07) - fallen(0.2));
});

test('Up mirrors Down, and Stagger spreads the column starts', () => {
  const W = 8;
  const H = 8;
  const down = source(W, H);
  const flip = (cells) => Array.from({length: W * H}, (_, i) => cells[(H - 1 - Math.floor(i / W)) * W + (i % W)]);
  const flipped = {...down, grid: flip(down.grid), inks: flip(down.inks), scrollDirection: 'up'};
  for (let step = 0; step < 32; step++) {
    const phase = step / 32;
    assert.deepEqual(screenMeltFrame(phase, flipped).cells, flip(screenMeltFrame(phase, down).cells), `@${phase}`);
  }
  const spread = (amplitude) => {
    const offsets = meltColumnOffsets(0.35, source(40, 25, {meltPattern: 'sweep', waveAmplitude: amplitude}));
    return Math.max(...offsets) - Math.min(...offsets);
  };
  assert.ok(spread(100) > spread(10), `${spread(100)} > ${spread(10)}`);
});

test('sampling: about 1.25 samples per row with at least 32, capped by the loop budget', () => {
  assert.equal(animationPlan(source(8, 8)).count, 32);
  assert.equal(animationPlan(source(40, 25)).count, 32);
  assert.equal(animationPlan(source(40, 40)).count, 50);
  assert.equal(animationPlan(source(8, 8, {seconds: 0.5})).count, 25);
  const fast = animationPlan(source(8, 8, {seconds: 0.5, motionCycles: 2}));
  assert.equal(fast.warning, '');
  const tooFast = animationPlan(source(8, 8, {seconds: 0.5, motionCycles: 16}));
  assert.match(tooFast.warning, /Too many cycles/);
});
