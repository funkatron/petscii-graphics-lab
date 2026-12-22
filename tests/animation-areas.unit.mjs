// Animation areas: Movement and Color each play inside their own marked cells; the rest stays as drawn.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  activeArea, areaHasCells, decodeArea, encodeArea, rectangleArea, resizeArea, splitAreas,
} from '../animation-areas.js';
import {animationCells, animationCount} from '../animation-frames.js';
import {c64PlaybackExtras} from '../c64-playback.js';
import {proceduralVicEligible} from '../c64-procedural-vic.js';
import {buildMirrorTables} from '../glyph-mirror.js';
import {COLOR_EFFECTS, MOTION_EFFECTS, validateProject} from '../project-validation.js';

const W = 10;
const H = 6;
const mirrorTables = buildMirrorTables(new Uint8Array(4096));
const area = (...rows) => ({on: true, rows});
const maskOf = (rows) => Uint8Array.from(rows.join(''), (c) => (c === '#' ? 1 : 0));

function source(extra = {}) {
  // Every cell differs from its neighbours, so any movement is visible.
  const grid = Array.from({length: W * H}, (_, i) => 65 + i);
  return {
    W, H, grid, inks: grid.map((_, i) => i % 16), base: Array(W * H).fill(''), baseColors: Array(W * H).fill(1),
    events: grid.map((g, i) => [i, g]), eventColors: grid.map((_, i) => i % 16),
    colors: {ink: 1, background: 0}, machine: 'c64', palette: 'pepto', mirrorTables,
    effect: 'none', colorEffect: 'none', backgroundEffect: 'none', seconds: 2, ...extra,
  };
}
const allFrames = (from) => Array.from({length: animationCount(from)}, (_, frame) => animationCells(frame, from));
const rowOf = (cells, y) => cells.slice(y * W, y * W + W);

test('marked cells that share an edge are one window; a corner is not enough', () => {
  const rows = ['##....', '.#..#.', '..#...'];
  const windows = splitAreas(maskOf(rows), 6, 3).map(({x, y, w, h, members}) => ({x, y, w, h, cells: members.length}));
  assert.deepEqual(windows, [
    {x: 0, y: 0, w: 2, h: 2, cells: 3},
    {x: 4, y: 1, w: 1, h: 1, cells: 1},
    {x: 2, y: 2, w: 1, h: 1, cells: 1},
  ]);
  assert.deepEqual(splitAreas(new Uint8Array(18), 6, 3), []);
  assert.equal(splitAreas(new Uint8Array(18).fill(1), 6, 3)[0].members.length, 18);
});

test('an area survives encoding, and resizing crops or extends it', () => {
  const marked = rectangleArea({x: 1, y: 0, w: 2, h: 2}, 4, 2);
  assert.deepEqual(marked, {on: true, rows: ['.##.', '.##.']});
  assert.deepEqual(encodeArea(decodeArea(marked, 4, 2), 4, 2), marked);
  assert.deepEqual(resizeArea(marked, 2, 3), {on: true, rows: ['.#', '.#', '..']});
  assert.deepEqual(resizeArea({...marked, on: false}, 5, 1), {on: false, rows: ['.##..']});
  assert.equal(resizeArea(marked, 4, 2), marked);
});

test('no area, an area that is off and an empty area all mean the whole picture', () => {
  const moving = source({effect: 'scroll-x', colorEffect: 'color-cycle'});
  const whole = allFrames(moving);
  const marks = rectangleArea({x: 2, y: 1, w: 3, h: 2}, W, H);
  const empty = encodeArea(new Uint8Array(W * H), W, H);
  assert.equal(areaHasCells(empty), false);
  for (const none of [undefined, {...marks, on: false}, empty]) {
    assert.equal(activeArea(none, W, H), null);
    assert.deepEqual(allFrames({...moving, motionArea: none, colorArea: none}), whole);
  }
});

test('Scroll in an area wraps inside it', () => {
  const from = source({effect: 'scroll-x', scrollDirection: 'left', motionArea: rectangleArea({x: 3, y: 2, w: 4, h: 1}, W, H)});
  assert.equal(animationCount(from) % 4, 0);
  const frames = allFrames(from);
  const [a, b, c, d] = rowOf(from.grid, 2).slice(3, 7);
  const seen = new Set(frames.map((frame) => rowOf(frame.cells, 2).slice(3, 7).join()));
  assert.deepEqual(seen, new Set([[a, b, c, d], [b, c, d, a], [c, d, a, b], [d, a, b, c]].map(String)));
  for (const frame of frames) {
    assert.deepEqual(rowOf(frame.cells, 2).slice(0, 3), rowOf(from.grid, 2).slice(0, 3));
    assert.deepEqual(rowOf(frame.cells, 2).slice(7), rowOf(from.grid, 2).slice(7));
  }
});

test('separate windows of different widths each finish the loop where they began', () => {
  const mask = decodeArea(rectangleArea({x: 0, y: 0, w: 3, h: 1}, W, H), W, H);
  decodeArea(rectangleArea({x: 0, y: 3, w: 7, h: 2}, W, H), W, H).forEach((on, i) => { mask[i] ||= on; });
  const from = source({effect: 'scroll-x', motionArea: encodeArea(mask, W, H)});
  const frames = allFrames(from);
  assert.deepEqual(frames[0].cells, from.grid);
  // The last frame is one step before the start: each window has moved by its width less one.
  const last = frames.at(-1).cells;
  assert.deepEqual(rowOf(last, 0).slice(0, 3), [2, 0, 1].map((x) => from.grid[x]));
  assert.deepEqual(rowOf(last, 3).slice(0, 7), [6, 0, 1, 2, 3, 4, 5].map((x) => from.grid[3 * W + x]));
});

test('every movement stays inside its area, down to one cell', () => {
  const shapes = [
    {x: 4, y: 2, w: 1, h: 1}, {x: 4, y: 1, w: 1, h: 5}, {x: 3, y: 2, w: 5, h: 1}, {x: 1, y: 1, w: 7, h: 4},
  ].map((rect) => rectangleArea(rect, W, H));
  shapes.push(area('..........', '.####.....', '.#........', '.#..###...', '....#.....', '..........'));
  for (const effect of MOTION_EFFECTS.filter((name) => name !== 'none')) {
    for (const motionArea of shapes) {
      const from = source({effect, motionArea});
      const mask = decodeArea(motionArea, W, H);
      for (const {cells, inks} of allFrames(from)) {
        assert.equal(cells.length, W * H);
        for (let i = 0; i < W * H; i++) {
          const label = `${effect} at ${i} in ${motionArea.rows.join('/')}`;
          if (mask[i]) assert.ok(cells[i] === '' || (Number.isInteger(cells[i]) && Number.isInteger(inks[i])), label);
          else assert.ok(cells[i] === from.grid[i] && inks[i] === from.inks[i], label);
        }
      }
    }
  }
});

test('every color effect changes only marked cells, and matches the whole-picture wave there', () => {
  const colorArea = rectangleArea({x: 2, y: 1, w: 5, h: 3}, W, H);
  const mask = decodeArea(colorArea, W, H);
  for (const colorEffect of COLOR_EFFECTS.filter((name) => !['none', 'field', 'plus4-field'].includes(name))) {
    const whole = allFrames(source({colorEffect}));
    allFrames(source({colorEffect, colorArea})).forEach((frame, index) => {
      const drawn = source();
      for (let i = 0; i < W * H; i++) {
        const want = mask[i] ? whole[index] : {cells: drawn.grid, inks: drawn.inks};
        assert.ok(frame.cells[i] === want.cells[i] && frame.inks[i] === want.inks[i], `${colorEffect} frame ${index} cell ${i}`);
      }
    });
  }
});

test('movement and color use their own areas together', () => {
  const motionArea = rectangleArea({x: 0, y: 5, w: W, h: 1}, W, H);
  const colorArea = rectangleArea({x: 0, y: 0, w: W, h: 2}, W, H);
  const from = source({effect: 'scroll-x', colorEffect: 'color-cycle', motionArea, colorArea});
  const frames = allFrames(from);
  assert.ok(frames.some((frame) => String(rowOf(frame.cells, 5)) !== String(rowOf(from.grid, 5))));
  assert.ok(frames.some((frame) => String(rowOf(frame.inks, 0)) !== String(rowOf(from.inks, 0))));
  for (const frame of frames) {
    assert.deepEqual(rowOf(frame.cells, 0), rowOf(from.grid, 0));
    for (const y of [2, 3, 4]) assert.deepEqual(rowOf(frame.inks, y), rowOf(from.inks, y));
    assert.deepEqual([...rowOf(frame.inks, 5)].sort(), [...rowOf(from.inks, 5)].sort());
  }
});

test('players that move the whole screen step aside for a movement area only', () => {
  const marks = rectangleArea({x: 1, y: 1, w: 3, h: 3}, W, H);
  for (const effect of ['scroll-x', 'kaleidoscope', 'screen-melt']) {
    assert.notDeepEqual(c64PlaybackExtras(source({effect}), {moving: true}), {}, effect);
    assert.deepEqual(c64PlaybackExtras(source({effect, motionArea: marks}), {moving: true}), {}, effect);
    assert.notDeepEqual(c64PlaybackExtras(source({effect, colorArea: marks}), {moving: true}), {}, effect);
  }
  assert.ok(proceduralVicEligible(source({effect: 'column-wave'})));
  assert.ok(!proceduralVicEligible(source({effect: 'column-wave', motionArea: marks})));
});

test('a project keeps well-formed areas and rejects broken ones', () => {
  const project = (animation) => ({
    format: 'petscii-stencil-lab', version: 3, columns: 3, rows: 2, grid: Array(6).fill(160),
    animation: {effect: 'scroll-x', seconds: 2, scale: 1, background: 'dark', ...animation},
  });
  validateProject(project({}));
  validateProject(project({motionArea: area('#..', '...'), colorArea: {on: false, rows: ['...', '..#']}}));
  const broken = [
    null, 'all', {rows: ['#..', '...']}, {on: 1, rows: ['#..', '...']}, {on: true}, area('#..'), area('#..', '....'),
    area('#..', '..x'), {on: true, rows: ['#..', 3]},
  ];
  for (const bad of broken) {
    for (const key of ['motionArea', 'colorArea']) {
      assert.throws(() => validateProject(project({[key]: bad})), /Invalid animation area/, JSON.stringify(bad));
    }
  }
});
