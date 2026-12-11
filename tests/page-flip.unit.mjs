// Page flip (Movement): rows or columns turn over like cards to a back face, then turn back.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {animationCells, animationCount} from '../animation-frames.js';
import {FLIP_AXES, FLIP_BACKS, MOTION_EFFECTS, PAGE_FLIP_EFFECT, validateProject} from '../project-validation.js';
import {pageFlipFrame, pageFlipSamples, pageFlipTurn} from '../page-flip.js';

const W = 6;
const H = 4;
// Row y holds glyph 81 + y with ink y + 1, except one gap per row.
const grid = Array.from({length: W * H}, (_, i) => (i % W === (Math.floor(i / W) + 1) % W ? '' : 81 + Math.floor(i / W)));
const inks = Array.from({length: W * H}, (_, i) => 1 + Math.floor(i / W));
const source = (extra = {}) => ({W, H, grid, inks, effect: PAGE_FLIP_EFFECT, flipAxis: 'rows', flipBack: 'inverse',
  waveAmplitude: 100, colorEffect: 'none', seconds: 4, ...extra});
const BACK_PHASE = 0.55;

function project(animation) {
  return {
    format: 'petscii-stencil-lab', version: 3, columns: 4, rows: 4, grid: Array(16).fill(160), cellColors: Array(16).fill(1),
    colors: {ink: 1, background: 0},
    animation: {effect: PAGE_FLIP_EFFECT, colorEffect: 'none', seconds: 2, scale: 1, background: 'dark', ...animation},
  };
}

test('Page flip is a Movement with two axes and two backs, and projects validate them', () => {
  assert.ok(MOTION_EFFECTS.includes(PAGE_FLIP_EFFECT));
  assert.deepEqual(FLIP_AXES, ['rows', 'columns']);
  assert.deepEqual(FLIP_BACKS, ['inverse', 'mirror']);
  for (const flipAxis of FLIP_AXES) for (const flipBack of FLIP_BACKS) validateProject(project({flipAxis, flipBack}));
  assert.throws(() => validateProject(project({flipAxis: 'diagonal'})), /Invalid animation settings/);
  assert.throws(() => validateProject(project({flipBack: 'blank'})), /Invalid animation settings/);
});

test('the loop starts and ends on the drawing for every setting', () => {
  for (const flipAxis of FLIP_AXES) {
    for (const flipBack of FLIP_BACKS) {
      const s = source({flipAxis, flipBack});
      const count = animationCount(s);
      assert.deepEqual(animationCells(0, s).cells, grid);
      assert.deepEqual(animationCells(count - 1, s).cells, grid);
      assert.deepEqual(animationCells(count - 1, s).inks, inks);
    }
  }
});

test('inverse back is reverse video; gaps become solid blocks in the same character set', () => {
  const back = pageFlipFrame(BACK_PHASE, source());
  back.cells.forEach((cell, i) => assert.equal(cell, grid[i] === '' ? 160 : grid[i] ^ 128, `cell ${i}`));
  assert.deepEqual(back.inks, inks);
  const lower = pageFlipFrame(BACK_PHASE, source({grid: grid.map((g) => (g === '' ? '' : g + 256))}));
  assert.equal(lower.cells[0], 81 + 256 + 128);
  // A gap's reverse is the solid block of the drawing's own set, so one character set is kept (REU needs that).
  assert.equal(lower.cells[1], 160 + 256);
  assert.ok(lower.cells.every((cell) => cell === '' || cell >= 256));
});

test('mirror back reflects across the flip axis', () => {
  const rows = pageFlipFrame(BACK_PHASE, source({flipBack: 'mirror'}));
  for (let y = 0; y < H; y++) {
    assert.deepEqual(rows.cells.slice(y * W, y * W + W), grid.slice((H - 1 - y) * W, (H - y) * W));
    assert.deepEqual(rows.inks.slice(y * W, y * W + W), inks.slice((H - 1 - y) * W, (H - y) * W));
  }
  const columns = pageFlipFrame(BACK_PHASE, source({flipBack: 'mirror', flipAxis: 'columns'}));
  for (let i = 0; i < W * H; i++) {
    const mirrored = Math.floor(i / W) * W + (W - 1 - (i % W));
    assert.equal(columns.cells[i], grid[mirrored]);
  }
});

test('edge-on strips are line glyphs in the strip ink; every strip shows an edge during the wave', () => {
  for (const flipAxis of FLIP_AXES) {
    const s = source({flipAxis});
    const count = animationCount(s);
    const strips = flipAxis === 'rows' ? H : W;
    const line = flipAxis === 'rows' ? 64 : 93;
    const seen = new Set();
    for (let f = 0; f < count; f++) {
      const {cells} = animationCells(f, s);
      for (let k = 0; k < strips; k++) {
        const strip = flipAxis === 'rows' ? cells.slice(k * W, k * W + W) : Array.from({length: H}, (_, y) => cells[y * W + k]);
        if (strip.every((cell) => cell === line)) seen.add(k);
      }
    }
    assert.equal(seen.size, strips, `${flipAxis}: ${[...seen].join(',')}`);
  }
  // Row 2 edge-on uses its own ink (3).
  const phase = (() => {
    for (let p = 0.15; p < 0.45; p += 0.001) {
      const t = pageFlipTurn(p, 2, H, 1);
      if (t >= 0.3 && t < 0.7) return p;
    }
    return null;
  })();
  const frame = pageFlipFrame(phase, source());
  assert.deepEqual(frame.cells.slice(2 * W, 3 * W), Array(W).fill(64));
  assert.deepEqual(frame.inks.slice(2 * W, 3 * W), Array(W).fill(3));
});

test('Stagger 0% turns every strip together; 100% sweeps in order', () => {
  for (let p = 0; p < 1; p += 0.01) {
    const together = new Set(Array.from({length: H}, (_, k) => pageFlipTurn(p, k, H, 0)));
    assert.equal(together.size, 1, `phase ${p}`);
  }
  const sweep = Array.from({length: H}, (_, k) => pageFlipTurn(0.3, k, H, 1));
  for (let k = 1; k < H; k++) assert.ok(sweep[k] <= sweep[k - 1], sweep.join(','));
  assert.equal(pageFlipSamples({W: 40, H: 25, flipAxis: 'columns'}), 100);
  assert.equal(pageFlipSamples({W: 40, H: 4, flipAxis: 'rows'}), 40);
});
