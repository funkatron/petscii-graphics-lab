// Game of Life (Movement): the drawing erodes under Life rules, then the same generations play backwards.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {animationCells, animationCount} from '../animation-frames.js';
import {LIFE_EFFECT, LIFE_RULES, MOTION_EFFECTS, validateProject} from '../project-validation.js';
import {lifeGeneration, lifeGenerations, lifeHistory, lifeSamples, lifeStep} from '../life.js';

function source(W, H, grid, extra = {}) {
  return {
    W, H, grid, inks: grid.map((_, i) => i % 16), effect: LIFE_EFFECT, lifeRule: 'conway', waveAmplitude: 100,
    colorEffect: 'none', seconds: 4, ...extra,
  };
}
function fromRows(rows, glyph = 81) {
  const W = rows[0].length;
  return {W, H: rows.length, grid: rows.join('').split('').map((c) => (c === '#' ? glyph : ''))};
}
const shape = (cells, W) => {
  const rows = [];
  for (let i = 0; i < cells.length; i += W) rows.push(cells.slice(i, i + W).map((c) => (c === '' ? '.' : '#')).join(''));
  return rows;
};
function project(animation) {
  return {
    format: 'petscii-stencil-lab', version: 3, columns: 4, rows: 4, grid: Array(16).fill(160), cellColors: Array(16).fill(1),
    colors: {ink: 1, background: 0},
    animation: {effect: LIFE_EFFECT, colorEffect: 'none', seconds: 2, scale: 1, background: 'dark', ...animation},
  };
}

test('Game of Life is a Movement with three rules, and projects validate them', () => {
  assert.ok(MOTION_EFFECTS.includes(LIFE_EFFECT));
  assert.deepEqual(LIFE_RULES, ['conway', 'highlife', 'maze']);
  for (const lifeRule of LIFE_RULES) validateProject(project({lifeRule}));
  assert.throws(() => validateProject(project({lifeRule: 'seeds'})), /Invalid animation settings/);
});

test('Conway rules: blinker oscillates, block is still, lonely cells die', () => {
  const blinker = fromRows(['.....', '..#..', '..#..', '..#..', '.....']);
  const step = lifeStep(blinker.grid, Array(25).fill(1), 5, 5, 'conway');
  assert.deepEqual(shape(step.cells, 5), ['.....', '.....', '.###.', '.....', '.....']);
  const block = fromRows(['....', '.##.', '.##.', '....']);
  assert.deepEqual(lifeStep(block.grid, Array(16).fill(1), 4, 4).cells, block.grid);
  const lonely = fromRows(['...', '.#.', '...']);
  assert.ok(lifeStep(lonely.grid, Array(9).fill(1), 3, 3).cells.every((c) => c === ''));
});

test('HighLife births on 6 neighbours; Maze survives with 1 to 5', () => {
  const six = fromRows(['###', '#.#', '#..']);
  assert.equal(lifeStep(six.grid, Array(9).fill(1), 3, 3, 'conway').cells[4], '');
  assert.notEqual(lifeStep(six.grid, Array(9).fill(1), 3, 3, 'highlife').cells[4], '');
  const pair = fromRows(['....', '.##.', '....']);
  assert.ok(lifeStep(pair.grid, Array(12).fill(1), 4, 3, 'conway').cells.every((c) => c === ''));
  assert.deepEqual(lifeStep(pair.grid, Array(12).fill(1), 4, 3, 'maze').cells, pair.grid);
});

test('newborn cells copy the most common neighbouring glyph and ink; edges are dead', () => {
  const W = 3;
  const cells = ['', 90, '', 81, '', 81, '', '', ''];
  const inks = [0, 7, 0, 2, 0, 2, 0, 0, 0];
  const next = lifeStep(cells, inks, W, 3, 'conway');
  assert.equal(next.cells[4], 81);
  assert.equal(next.inks[4], 2);
  // Three cells along the top edge: the row above is off canvas, so only the middle survives and two are born below.
  const edge = fromRows(['###', '...', '...']);
  assert.deepEqual(shape(lifeStep(edge.grid, Array(9).fill(1), 3, 3).cells, 3), ['.#.', '.#.', '...']);
});

test('space glyphs count as dead, so typed art with space-filled gaps does not die of overcrowding', () => {
  // A block of four surrounded by spaces (screen code 32) in both character sets stays a still life.
  for (const space of [32, 96, 288, 352]) {
    const grid = [space, space, space, space, space, 81, 81, space, space, 81, 81, space, space, space, space, space];
    const next = lifeStep(grid, Array(16).fill(1), 4, 4, 'conway');
    assert.deepEqual(next.cells, ['', '', '', '', '', 81, 81, '', '', 81, 81, '', '', '', '', ''], `space ${space}`);
  }
});

test('the loop starts and ends on the drawing, erodes, and regrows through the same generations', () => {
  const {W, H, grid} = fromRows(['........', '.######.', '.#.##.#.', '.######.', '........']);
  for (const lifeRule of LIFE_RULES) {
    const s = source(W, H, grid, {lifeRule});
    const count = animationCount(s);
    assert.deepEqual(animationCells(0, s).cells, grid);
    assert.deepEqual(animationCells(count - 1, s).cells, grid);
    const history = lifeHistory(s);
    const shown = [];
    for (let f = 0; f < count; f++) shown.push(JSON.stringify(animationCells(f, s).cells));
    // Every generation appears, and the regrow half mirrors the erode half.
    for (const generation of history) assert.ok(shown.includes(JSON.stringify(generation.cells)), lifeRule);
    assert.notDeepEqual(history.at(-1).cells, grid, `${lifeRule} changes the drawing`);
  }
});

test('Generations maps 10–100% to 4–32 with one frame per generation', () => {
  assert.deepEqual([10, 25, 50, 75, 100].map((waveAmplitude) => lifeGenerations({waveAmplitude})), [4, 8, 16, 24, 32]);
  const s = source(6, 4, Array(24).fill(81), {waveAmplitude: 50});
  assert.equal(lifeSamples(s), 40);
  const generations = Array.from({length: 40}, (_, f) => lifeGeneration(f / 40, s));
  assert.equal(generations[0], 0);
  assert.equal(Math.max(...generations), 16);
  assert.equal(generations.at(-1), 0);
  for (let g = 0; g <= 16; g++) assert.ok(generations.includes(g), `generation ${g} is shown`);
});
