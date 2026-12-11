// Reassemble (Movement): glyphs leave their places, rest apart, then fly home and settle.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {animationCells, animationCount} from '../animation-frames.js';
import {MOTION_EFFECTS, REASSEMBLE_EFFECT, REASSEMBLE_STYLES, validateProject} from '../project-validation.js';
import {reassembleAway, reassembleFrame, reassembleTarget} from '../reassemble.js';

const SIZES = [[1, 1], [1, 6], [6, 1], [5, 3], [8, 8], [40, 25]];

// Every cell gets a unique (glyph, ink) pair, so an output cell names its source index.
function source(W, H, extra = {}) {
  return {
    W,
    H,
    grid: Array.from({length: W * H}, (_, i) => i % 512),
    inks: Array.from({length: W * H}, (_, i) => Math.floor(i / 512)),
    effect: REASSEMBLE_EFFECT,
    reassembleStyle: 'scatter',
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
    animation: {effect: REASSEMBLE_EFFECT, colorEffect: 'none', seconds: 2, scale: 1, background: 'dark', ...animation},
  };
}

test('Reassemble is a Movement with three styles, and projects validate them', () => {
  assert.ok(MOTION_EFFECTS.includes(REASSEMBLE_EFFECT));
  assert.deepEqual(REASSEMBLE_STYLES, ['scatter', 'explode', 'gather']);
  for (const reassembleStyle of REASSEMBLE_STYLES) validateProject(project({reassembleStyle}));
  validateProject(project({}));
  assert.throws(() => validateProject(project({reassembleStyle: 'spiral'})), /Invalid animation settings/);
});

test('the loop starts and ends on the picture as drawn, for every style and size', () => {
  for (const [W, H] of SIZES) {
    for (const reassembleStyle of REASSEMBLE_STYLES) {
      const s = source(W, H, {reassembleStyle});
      const count = animationCount(s);
      for (const frame of [0, count - 1]) {
        const picture = animationCells(frame, s);
        assert.deepEqual(picture.cells, s.grid, `${W}x${H} ${reassembleStyle} frame ${frame}`);
        assert.deepEqual(picture.inks, s.inks, `${W}x${H} ${reassembleStyle} frame ${frame} inks`);
      }
    }
  }
});

test('glyphs move as whole cells with their own inks; nothing is duplicated', () => {
  for (const reassembleStyle of REASSEMBLE_STYLES) {
    const s = source(12, 7, {reassembleStyle});
    for (let k = 0; k <= 40; k++) {
      const {cells, inks} = reassembleFrame(k / 40, s);
      const seen = new Set();
      cells.forEach((glyph, at) => {
        if (glyph === '') return;
        const from = sourceIndex(glyph, inks[at]);
        assert.ok(from >= 0 && from < s.grid.length);
        assert.equal(s.grid[from], glyph);
        assert.ok(!seen.has(from), `${reassembleStyle} phase ${k / 40}: glyph ${from} shown twice`);
        seen.add(from);
      });
    }
  }
});

test('while apart: scatter keeps glyphs on the canvas, explode empties it, gather packs the center', () => {
  const W = 20;
  const H = 12;
  const apart = 0.5;
  const scatter = reassembleFrame(apart, source(W, H, {reassembleStyle: 'scatter'}));
  const explode = reassembleFrame(apart, source(W, H, {reassembleStyle: 'explode'}));
  const gather = reassembleFrame(apart, source(W, H, {reassembleStyle: 'gather'}));
  const shown = (frame) => frame.cells.filter((cell) => cell !== '').length;
  // Scatter: glyphs land on random cells; collisions hide some, but most stay visible and moved.
  assert.ok(shown(scatter) > W * H * 0.5, String(shown(scatter)));
  assert.notDeepEqual(scatter.cells, source(W, H).grid);
  assert.equal(shown(explode), 0);
  // Gather: every visible glyph is within a few cells of the center.
  gather.cells.forEach((cell, at) => {
    if (cell === '') return;
    const reach = Math.min(W, H) / 4 + 1;
    assert.ok(Math.abs(at % W - (W - 1) / 2) <= reach && Math.abs(Math.floor(at / W) - (H - 1) / 2) <= reach, `cell ${at}`);
  });
  for (let i = 0; i < W * H; i++) {
    const target = reassembleTarget(i, W, H, 'explode');
    assert.ok(target.x < 0 || target.x >= W || target.y < 0 || target.y >= H, `explode target ${i} is off canvas`);
  }
});

test('Stagger spreads departures: at 0% every glyph moves together', () => {
  const together = reassembleAway(0.3, source(10, 6, {waveAmplitude: 0}));
  assert.equal(new Set(together).size, 1);
  const staggered = reassembleAway(0.3, source(10, 6, {waveAmplitude: 100}));
  assert.ok(new Set(staggered).size > 10);
  // The hold and the rest are the same at any stagger.
  for (const waveAmplitude of [0, 50, 100]) {
    assert.ok(reassembleAway(0.1, source(6, 4, {waveAmplitude})).every((v) => v === 0));
    assert.ok(reassembleAway(0.5, source(6, 4, {waveAmplitude})).every((v) => v === 1));
  }
});

test('empty cells never move and the frame count samples flights finely', () => {
  const s = source(8, 4, {grid: Array.from({length: 32}, (_, i) => (i === 9 ? 81 : '')), inks: Array(32).fill(3)});
  for (let k = 0; k <= 20; k++) {
    const frame = reassembleFrame(k / 20, s);
    assert.ok(frame.cells.filter((cell) => cell !== '').length <= 1);
  }
  assert.ok(animationCount(source(8, 8)) >= 36);
  assert.ok(animationCount(source(40, 25)) >= 60);
});
