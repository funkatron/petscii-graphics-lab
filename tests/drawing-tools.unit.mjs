import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyToolPreview, flipCells, normalizeSelectionRect } from '../editor/drawing-tools.js';

const grid = Array(16).fill('');
const inks = Array(16).fill(1);

test('normalizeSelectionRect orders corners', () => {
  assert.deepEqual(normalizeSelectionRect([3, 5], [1, 2]), { x: 1, y: 2, w: 3, h: 4 });
});

test('applyToolPreview outlines a 3×3 hollow rectangle', () => {
  const drag = { kind: 'rectangle', start: [1, 1] };
  const { cells } = applyToolPreview(drag, [3, 3], {
    columns: 4,
    rows: 4,
    grid,
    cellInks: inks,
    glyph: 160,
    ink: 5,
    selection: null,
  });
  assert.equal(cells[5], 160);
  assert.equal(cells[7], 160);
  assert.equal(cells[9], 160);
  assert.equal(cells[11], 160);
  assert.equal(cells[6], 160);
  assert.equal(cells[10], '');
});

test('applyToolPreview draws a horizontal line', () => {
  const drag = { kind: 'line', start: [0, 2] };
  const { cells } = applyToolPreview(drag, [3, 2], {
    columns: 4,
    rows: 4,
    grid,
    cellInks: inks,
    glyph: 42,
    ink: 3,
    selection: null,
  });
  for (let x = 0; x <= 3; x++) assert.equal(cells[2 * 4 + x], 42);
});

test('applyToolPreview move clears source selection cells', () => {
  const sourceGrid = Array(16).fill('');
  sourceGrid[5] = 99;
  const drag = {
    kind: 'move',
    start: [0, 0],
    offset: [0, 0],
    data: { w: 1, h: 1, cells: [99], inks: [2] },
  };
  const selection = { x: 1, y: 1, w: 1, h: 1 };
  const { cells } = applyToolPreview(drag, [3, 3], {
    columns: 4,
    rows: 4,
    grid: sourceGrid,
    cellInks: inks,
    glyph: 1,
    ink: 1,
    selection,
  });
  assert.equal(cells[5], '');
  assert.equal(cells[15], 99);
});

// Glyph 1 reflects to 2 and back, 3 is its own reflection, and 4 has none.
const PARTNERS = [0, 2, 1, 3, -1];
const flip = (cells, options) => flipCells({ cells, inks: cells.map((_, i) => i), columns: 4, partners: PARTNERS, ...options });

test('flipCells swaps cells with their inks and reflects each glyph, inside the rectangle only', () => {
  const cells = [1, 4, '', 1, 3, 1, 2, 1];
  const rect = { x: 0, y: 0, w: 3, h: 2 };
  const across = flip(cells, { rect, axis: 'x' });
  assert.deepEqual(across.cells, ['', 4, 2, 1, 1, 2, 3, 1]);
  assert.deepEqual(across.inks, [2, 1, 0, 3, 6, 5, 4, 7]);
  assert.equal(across.kept, 1);
  const down = flip(cells, { rect, axis: 'y' });
  assert.deepEqual(down.cells, [3, 2, 1, 1, 2, 4, '', 1]);
  assert.deepEqual(down.inks, [4, 5, 6, 3, 0, 1, 2, 7]);
});

test('flipping twice restores the picture, and the original is never changed', () => {
  const cells = [1, 4, '', 1, 3, 1, 2, 1];
  const original = cells.slice();
  for (const axis of ['x', 'y']) {
    const rect = { x: 1, y: 0, w: 3, h: 2 };
    const once = flipCells({ cells, inks: original, columns: 4, rect, axis, partners: PARTNERS });
    const twice = flipCells({ ...once, columns: 4, rect, axis, partners: PARTNERS });
    assert.deepEqual(twice.cells, original);
    assert.deepEqual(twice.inks, original);
  }
  assert.deepEqual(cells, original);
});
