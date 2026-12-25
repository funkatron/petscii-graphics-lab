// Animation areas: Movement and Color each play inside their own marked cells; the rest stays as drawn.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  activeArea, areaHasCells, decodeArea, encodeArea, rectangleArea, resizeArea, splitAreas,
} from '../animation-areas.js';
import {animationCells, animationCount, animationDelay, animationPlan} from '../animation-frames.js';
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

// Several movements, each in its own area (docs/area-effects-plan.md).
const TOP = area('##########', '##########', '..........', '..........', '..........', '..........');
const BOTTOM = area('..........', '..........', '..........', '..........', '######....', '######....');
const twoMovements = (extra = {}) => source({
  effect: 'scroll-x', scrollDirection: 'left', motionArea: TOP,
  motionExtras: [{effect: 'scroll-y', scrollDirection: 'up', area: BOTTOM}], ...extra,
});
const cellsIn = (rows, cells) => cells.filter((_, i) => maskOf(rows)[i]);

test('two movements each play in their own area, and the rest keeps the drawing', () => {
  const both = twoMovements();
  const frames = allFrames(both);
  const count = frames.length;
  // The same effects alone, sampled at the same moments of the loop.
  const alone = (settings) => {
    const one = source(settings);
    const own = animationCount(one);
    return (frame) => animationCells(Math.floor(frame * own / count), one).cells;
  };
  const first = alone({effect: 'scroll-x', scrollDirection: 'left', motionArea: TOP});
  const second = alone({effect: 'scroll-y', scrollDirection: 'up', motionArea: BOTTOM});
  let firstMoved = false;
  let secondMoved = false;
  frames.forEach(({cells}, frame) => {
    assert.deepEqual(cellsIn(TOP.rows, cells), cellsIn(TOP.rows, first(frame)), `first, frame ${frame}`);
    assert.deepEqual(cellsIn(BOTTOM.rows, cells), cellsIn(BOTTOM.rows, second(frame)), `second, frame ${frame}`);
    for (const y of [2, 3]) assert.deepEqual(rowOf(cells, y), rowOf(both.grid, y));
    firstMoved ||= cells[0] !== both.grid[0];
    secondMoved ||= cells[4 * W] !== both.grid[4 * W];
  });
  assert.ok(firstMoved && secondMoved);
  assert.deepEqual(frames[0].cells, both.grid, 'the loop starts, and so ends, on the drawing');
});

test('where two movements share a cell, the later one shows, and it moves the drawing, not the first result', () => {
  const overlap = area('..........', '####......', '..........', '..........', '..........', '..........');
  const both = source({effect: 'scroll-y', scrollDirection: 'up', motionExtras: [{effect: 'scroll-x', scrollDirection: 'left', area: overlap}]});
  const count = animationCount(both);
  const onTop = source({effect: 'scroll-x', scrollDirection: 'left', motionArea: overlap});
  const own = animationCount(onTop);
  for (let frame = 0; frame < count; frame++) {
    const {cells} = animationCells(frame, both);
    assert.deepEqual(cellsIn(overlap.rows, cells), cellsIn(overlap.rows, animationCells(Math.floor(frame * own / count), onTop).cells));
  }
});

test('each movement keeps its own cycles inside the shared loop', () => {
  const both = twoMovements({seconds: 8, motionCycles: 2, motionExtras: [{effect: 'scroll-y', scrollDirection: 'up', motionCycles: 1, area: BOTTOM}]});
  const frames = allFrames(both);
  const half = frames.length / 2;
  assert.deepEqual(cellsIn(TOP.rows, frames[half].cells), cellsIn(TOP.rows, both.grid), 'two cycles: back at the start halfway');
  assert.notDeepEqual(cellsIn(BOTTOM.rows, frames[half].cells), cellsIn(BOTTOM.rows, both.grid), 'one cycle: halfway round');
});

test('the loop has enough frames for its busiest movement', () => {
  const slow = source({effect: 'scroll-x', motionArea: BOTTOM, seconds: 4});
  const busy = source({effect: 'wave', motionArea: TOP, seconds: 4});
  const both = source({effect: 'scroll-x', motionArea: BOTTOM, seconds: 4, motionExtras: [{effect: 'wave', area: TOP}]});
  assert.ok(animationCount(busy) > animationCount(slow));
  assert.equal(animationCount(both), animationCount(busy));
  assert.equal(animationPlan(both).warning, '');
});

test('Replay with a further movement loops evenly instead of holding its last frame', () => {
  const both = source({effect: 'replay', seconds: 4, motionExtras: [{effect: 'scroll-x', area: TOP}]});
  const frames = allFrames(both);
  const last = frames.length - 1;
  assert.equal(animationDelay(last, both), animationDelay(0, both));
  assert.notEqual(animationDelay(last, source({effect: 'replay', seconds: 4})), animationDelay(0, source({effect: 'replay', seconds: 4})));
  assert.ok(frames.some(({cells}) => cells[0] !== frames[0].cells[0]), 'the area moves');
});

test('every movement except Replay plays as a further movement without touching cells outside', () => {
  for (const effect of MOTION_EFFECTS.filter((name) => !['none', 'replay', 'inverse'].includes(name))) {
    const both = source({effect: 'scroll-x', motionArea: TOP, motionExtras: [{effect, area: BOTTOM}]});
    for (const {cells} of allFrames(both)) {
      for (const y of [2, 3]) assert.deepEqual(rowOf(cells, y), rowOf(both.grid, y), effect);
      assert.deepEqual(cells.slice(4 * W + 6, 5 * W), both.grid.slice(4 * W + 6, 5 * W), effect);
    }
  }
});

test('players that move the whole screen step aside when there are further movements', () => {
  const extras = [{effect: 'wave', area: TOP}];
  assert.ok(c64PlaybackExtras(source({effect: 'scroll-x'}), {moving: true}).fineScroll);
  assert.equal(c64PlaybackExtras(source({effect: 'scroll-x', motionExtras: extras}), {moving: true}).fineScroll, undefined);
  assert.ok(proceduralVicEligible(source({effect: 'column-wave'})));
  assert.ok(!proceduralVicEligible(source({effect: 'column-wave', motionExtras: extras})));
});

test('a project keeps well-formed further movements and rejects broken ones', () => {
  const project = (animation) => ({
    format: 'petscii-stencil-lab', version: 3, columns: W, rows: H, grid: Array(W * H).fill(''),
    selectedGlyph: 0, symmetry: 'none', animation: {effect: 'scroll-x', seconds: 2, scale: 2, background: 'dark', ...animation},
  });
  const good = {effect: 'wave', waveLength: 25, motionCycles: 2, area: TOP};
  assert.doesNotThrow(() => validateProject(project({motionExtras: [good, {effect: 'scroll-diagonal', scrollDirection: 'up-left', area: BOTTOM}]})));
  assert.doesNotThrow(() => validateProject(project({scrollDirection: 'left', motionExtras: [{effect: 'scroll-diagonal', scrollDirection: 'up-left', area: BOTTOM}]})));
  const broken = {
    'not a list': {good},
    'too many': [good, good, good, good],
    'not an object': ['wave'],
    'no effect': [{area: TOP}],
    'nothing to play': [{...good, effect: 'none'}],
    Replay: [{...good, effect: 'replay'}],
    'unknown effect': [{...good, effect: 'spin'}],
    'a color setting': [{...good, colorEffect: 'plasma'}],
    'a bad value': [{...good, waveLength: 33}],
    'a direction the effect does not have': [{effect: 'wave', waveDirection: 'up-left-ish', area: TOP}],
    'no area': [{effect: 'wave'}],
    'an empty area': [{effect: 'wave', area: area(...Array(H).fill('.'.repeat(W)))}],
    'an area that is off': [{effect: 'wave', area: {...TOP, on: false}}],
    'an area of the wrong size': [{effect: 'wave', area: area('##')}],
  };
  for (const [name, motionExtras] of Object.entries(broken)) {
    assert.throws(() => validateProject(project({motionExtras})), name);
  }
  assert.throws(() => validateProject(project({effect: 'none', motionExtras: [good]})), 'no first movement');
});

// Several color effects, each in its own area (docs/area-effects-plan.md).
const twoColors = (extra = {}) => source({
  colorEffect: 'color-wave', colorArea: TOP, colorExtras: [{colorEffect: 'inverse', area: BOTTOM}], ...extra,
});

test('two color effects each play in their own area, and the rest keeps the drawing', () => {
  const first = allFrames(source({colorEffect: 'color-wave', colorArea: TOP}));
  const second = allFrames(source({colorEffect: 'inverse', colorArea: BOTTOM}));
  const drawn = source();
  const frames = allFrames(twoColors());
  assert.equal(frames.length % first.length, 0);
  assert.equal(frames.length % second.length, 0);
  frames.forEach((frame, index) => {
    const one = first[index * first.length / frames.length];
    const two = second[index * second.length / frames.length];
    for (let i = 0; i < W * H; i++) {
      const want = maskOf(TOP.rows)[i] ? one : maskOf(BOTTOM.rows)[i] ? two : {cells: drawn.grid, inks: drawn.inks};
      if (Number.isInteger(index * first.length / frames.length) && Number.isInteger(index * second.length / frames.length)) {
        assert.ok(frame.cells[i] === want.cells[i] && frame.inks[i] === want.inks[i], `frame ${index} cell ${i}`);
      }
    }
  });
  assert.ok(frames.some((frame) => cellsIn(TOP.rows, frame.inks).some((ink, i) => ink !== cellsIn(TOP.rows, drawn.inks)[i])));
  assert.ok(frames.some((frame) => cellsIn(BOTTOM.rows, frame.cells).some((cell, i) => cell !== cellsIn(BOTTOM.rows, drawn.grid)[i])));
});

test('where two color effects share a cell, the later one shows, and it colors the drawing, not the first result', () => {
  const shared = area('##########', '##########', '..........', '..........', '..........', '..........');
  const alone = allFrames(source({colorEffect: 'inverse', colorArea: shared}));
  const frames = allFrames(source({colorEffect: 'color-wave', colorArea: TOP, colorExtras: [{colorEffect: 'inverse', area: shared}]}));
  frames.forEach((frame, index) => {
    const want = alone[Math.floor(index * alone.length / frames.length)];
    if (Number.isInteger(index * alone.length / frames.length)) {
      assert.deepEqual(frame.inks, want.inks, `frame ${index}`);
      assert.deepEqual(frame.cells, want.cells, `frame ${index}`);
    }
  });
});

test('each color effect keeps its own cycles inside the shared loop', () => {
  const frames = allFrames(twoColors({colorCycles: 1, colorExtras: [{colorEffect: 'inverse', colorCycles: 4, area: BOTTOM}]}));
  const flips = frames.filter((frame, index) => index > 0 && rowOf(frame.cells, 4)[0] !== rowOf(frames[index - 1].cells, 4)[0]).length;
  // Four cycles of on and off: seven changes inside the loop, and one more where it wraps.
  assert.equal(flips, 7);
});

test('the loop has enough frames for its busiest color effect', () => {
  const calm = animationCount(source({colorEffect: 'inverse'}));
  const busy = animationCount(source({colorEffect: 'inverse', colorExtras: [{colorEffect: 'plasma', colorCycles: 2, area: BOTTOM}]}));
  const alone = animationCount(source({colorEffect: 'plasma', colorCycles: 2}));
  assert.ok(busy > calm);
  assert.equal(busy, alone);
});

test('several movements and several color effects play together', () => {
  const frames = allFrames(twoMovements({colorEffect: 'inverse', colorArea: TOP, colorExtras: [{colorEffect: 'color-wave', area: BOTTOM}]}));
  const drawn = source();
  for (const frame of frames) {
    for (let i = 0; i < W * H; i++) {
      if (!maskOf(TOP.rows)[i] && !maskOf(BOTTOM.rows)[i]) {
        assert.ok(frame.cells[i] === drawn.grid[i] && frame.inks[i] === drawn.inks[i], `cell ${i}`);
      }
    }
  }
});

test('a project keeps well-formed further color effects and rejects broken ones', () => {
  const project = (animation) => ({
    format: 'petscii-stencil-lab', version: 3, columns: W, rows: H, grid: Array(W * H).fill(''),
    selectedGlyph: 0, symmetry: 'none', animation: {effect: 'none', colorEffect: 'color-wave', seconds: 2, scale: 2, background: 'dark', ...animation},
  });
  const good = {colorEffect: 'plasma', colorCycles: 2, colorWaveLength: 25, area: TOP};
  assert.doesNotThrow(() => validateProject(project({colorExtras: [good, {colorEffect: 'inverse', area: BOTTOM}]})));
  const broken = {
    'not a list': {good},
    'too many': [good, good, good, good],
    'not an object': ['plasma'],
    'no effect': [{area: TOP}],
    'nothing to play': [{...good, colorEffect: 'none'}],
    'a backdrop effect': [{...good, colorEffect: 'field'}],
    'unknown effect': [{...good, colorEffect: 'sparkle'}],
    'a movement setting': [{...good, effect: 'wave'}],
    'a bad value': [{...good, colorWaveLength: 33}],
    'no area': [{colorEffect: 'plasma'}],
    'an empty area': [{colorEffect: 'plasma', area: area(...Array(H).fill('.'.repeat(W)))}],
    'an area that is off': [{colorEffect: 'plasma', area: {...TOP, on: false}}],
    'an area of the wrong size': [{colorEffect: 'plasma', area: area('##')}],
  };
  for (const [name, colorExtras] of Object.entries(broken)) {
    assert.throws(() => validateProject(project({colorExtras})), name);
  }
  assert.throws(() => validateProject(project({colorEffect: 'none', colorExtras: [good]})), 'no first color effect');
});
