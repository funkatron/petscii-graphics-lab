// Kaleidoscope (Movement). Artwork scrolls in one segment; the others mirror it.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {animationPlan} from '../animation-frames.js';
import {KALEIDO_LAYOUTS, KALEIDOSCOPE_EFFECT, MOTION_EFFECTS, validateProject} from '../project-validation.js';
import {kaleidoscopeFrame, kaleidoscopeSamples} from '../kaleidoscope.js';

const DIRECTIONS = ['left', 'right', 'up', 'down', 'up-left', 'up-right', 'down-left', 'down-right'];
const SIZES = [[1, 1], [2, 2], [5, 3], [8, 8], [9, 7], [40, 25]];

// Fake partner tables: glyph g has a left↔right partner 1000+g and a top↔bottom partner 2000+g,
// except odd glyphs, which have none (like letters). Partners of partners are left alone here.
const TABLES = (() => {
  const horizontal = new Int16Array(4096).fill(-1);
  const vertical = new Int16Array(4096).fill(-1);
  for (let g = 0; g < 512; g += 2) {
    horizontal[g] = 1000 + g;
    vertical[g] = 2000 + g;
    vertical[1000 + g] = 3000 + g;
  }
  return {horizontal, vertical};
})();
const original = (glyph) => (glyph >= 3000 ? glyph - 3000 : glyph >= 2000 ? glyph - 2000 : glyph >= 1000 ? glyph - 1000 : glyph);

function source(W, H, extra = {}) {
  return {
    W,
    H,
    grid: Array.from({length: W * H}, (_, i) => i % 512),
    inks: Array.from({length: W * H}, (_, i) => Math.floor(i / 512)),
    effect: KALEIDOSCOPE_EFFECT,
    scrollDirection: 'left',
    kaleidoLayout: 'four',
    colorEffect: 'none',
    seconds: 4,
    mirrorTables: TABLES,
    ...extra,
  };
}
const sourceIndex = (glyph, ink) => ink * 512 + original(glyph);

function project(animation) {
  return {
    format: 'petscii-stencil-lab',
    version: 3,
    columns: 4,
    rows: 4,
    grid: Array(16).fill(160),
    cellColors: Array(16).fill(1),
    colors: {ink: 1, background: 0},
    animation: {effect: KALEIDOSCOPE_EFFECT, colorEffect: 'none', seconds: 2, scale: 1, background: 'dark', ...animation},
  };
}

test('kaleidoscope is a saved movement with three layouts and eight directions', () => {
  assert.equal(KALEIDOSCOPE_EFFECT, 'kaleidoscope');
  assert.ok(MOTION_EFFECTS.includes(KALEIDOSCOPE_EFFECT));
  assert.deepEqual(KALEIDO_LAYOUTS, ['four', 'sides', 'stack']);
  for (const kaleidoLayout of KALEIDO_LAYOUTS) {
    for (const scrollDirection of DIRECTIONS) {
      assert.doesNotThrow(() => validateProject(project({kaleidoLayout, scrollDirection})));
    }
  }
  assert.doesNotThrow(() => validateProject(project({})));
  for (const kaleidoLayout of ['eight', '', 4, 'Four']) {
    assert.throws(() => validateProject(project({kaleidoLayout})), /animation settings/);
  }
  assert.throws(() => validateProject(project({scrollDirection: 'sideways'})), /animation settings/);
});

test('every segment mirrors the first one, with partner glyphs and the same inks', () => {
  for (const [W, H] of SIZES) {
    for (const kaleidoLayout of KALEIDO_LAYOUTS) {
      for (const phase of [0, 0.25, 0.5, 0.8]) {
        const s = source(W, H, {kaleidoLayout, scrollDirection: 'up-left'});
        const {cells, inks} = kaleidoscopeFrame(phase, s);
        const mirrorX = kaleidoLayout !== 'stack';
        const mirrorY = kaleidoLayout !== 'sides';
        const segW = mirrorX ? Math.ceil(W / 2) : W;
        const segH = mirrorY ? Math.ceil(H / 2) : H;
        for (let y = 0; y < H; y++) {
          for (let x = 0; x < W; x++) {
            const flipX = x >= segW;
            const flipY = y >= segH;
            const lx = flipX ? W - 1 - x : x;
            const ly = flipY ? H - 1 - y : y;
            const at = y * W + x;
            const home = ly * W + lx;
            const label = `${W}×${H} ${kaleidoLayout} @${phase} ${x},${y}`;
            assert.equal(inks[at], inks[home], label);
            assert.equal(original(cells[at]), original(cells[home]), label);
            const base = original(cells[home]);
            let expected = base;
            if (base % 2 === 0) {
              if (flipX && flipY) expected = 3000 + base;
              else if (flipX) expected = 1000 + base;
              else if (flipY) expected = 2000 + base;
            }
            assert.equal(cells[at], expected, label);
          }
        }
      }
    }
  }
});

test('without partner tables, mirrored cells keep their glyph', () => {
  const s = source(8, 8, {mirrorTables: null});
  const {cells} = kaleidoscopeFrame(0, s);
  assert.equal(cells[7], cells[0]);
  assert.equal(cells[63], cells[0]);
});

test('the first segment scrolls the whole drawing, wrapping, one cell per sample', () => {
  for (const [W, H] of SIZES) {
    for (const scrollDirection of DIRECTIONS) {
      const s = source(W, H, {scrollDirection, mirrorTables: null});
      const vx = scrollDirection.endsWith('left') ? -1 : scrollDirection.endsWith('right') ? 1 : 0;
      const vy = scrollDirection.startsWith('up') ? -1 : scrollDirection.startsWith('down') ? 1 : 0;
      const samples = kaleidoscopeSamples(s);
      assert.equal(samples, Math.max(vx ? W : 0, vy ? H : 0));
      assert.deepEqual(kaleidoscopeFrame(1, s).cells, kaleidoscopeFrame(0, s).cells);
      let previous = null;
      for (let step = 0; step <= samples; step++) {
        const phase = step / samples;
        const frame = kaleidoscopeFrame(phase, s);
        const from = sourceIndex(frame.cells[0], frame.inks[0]);
        const sx = Math.round(phase * W) % W;
        const sy = Math.round(phase * H) % H;
        assert.equal(from % W, ((-vx * sx) % W + W) % W, `${W}×${H} ${scrollDirection} x @${step}`);
        assert.equal(Math.floor(from / W), ((-vy * sy) % H + H) % H, `${W}×${H} ${scrollDirection} y @${step}`);
        if (previous !== null) {
          const dx = Math.abs((from % W) - (previous % W));
          const dy = Math.abs(Math.floor(from / W) - Math.floor(previous / W));
          assert.ok(dx <= 1 || dx === W - 1, `x step ${dx}`);
          assert.ok(dy <= 1 || dy === H - 1, `y step ${dy}`);
        }
        previous = from;
      }
    }
  }
});

test('sampling follows the longest moving axis, capped by the loop budget', () => {
  assert.equal(animationPlan(source(40, 25, {scrollDirection: 'left'})).count, 40);
  assert.equal(animationPlan(source(40, 25, {scrollDirection: 'down'})).count, 25);
  assert.equal(animationPlan(source(40, 25, {scrollDirection: 'up-right'})).count, 40);
  assert.equal(animationPlan(source(40, 25, {scrollDirection: 'left', seconds: 0.5})).count, 25);
});
