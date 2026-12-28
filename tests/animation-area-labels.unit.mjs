import test from 'node:test';
import assert from 'node:assert/strict';
import {clampShift, labelAt, maskBounds, shiftMask} from '../editor/animation-area.js';

const W = 6, H = 4;
const mask = (...rows) => Uint8Array.from(rows.join(''), cell => (cell === '#' ? 1 : 0));
const rows = cells => Array.from({length: H}, (_, y) => Array.from(cells.slice(y * W, (y + 1) * W), cell => (cell ? '#' : '.')).join(''));
const L_SHAPE = ['......', '.#....', '.##...', '......'];
const TWO_PARTS = ['#.....', '......', '...##.', '......'];

const main = {kind: 'movement', index: 0, main: true, x: 100, y: 100, width: 80, height: 28};
const other = {kind: 'color', index: 1, main: false, x: 300, y: 100, width: 80, height: 20};

test('a point on a label finds it, and so does one just outside it', () => {
  assert.equal(labelAt([main, other], 310, 110, 44), other);
  assert.equal(labelAt([main, other], 310, 90, 44), other); // 10 above a 20 high label: inside its 44 target.
  assert.equal(labelAt([main, other], 310, 87, 44), null);
  assert.equal(labelAt([], 310, 110, 44), null);
});

test('where touch targets overlap, the marked area wins, but never over a label drawn at that point', () => {
  const below = {...other, x: 100, y: 130};
  assert.equal(labelAt([below, main], 120, 129, 44), main);
  assert.equal(labelAt([main, below], 120, 132, 44), below);
});

test('bounds enclose every marked cell', () => {
  assert.deepEqual(maskBounds(mask(...L_SHAPE), W, H), {left: 1, top: 1, right: 2, bottom: 2});
  assert.deepEqual(maskBounds(mask(...TWO_PARTS), W, H), {left: 0, top: 0, right: 4, bottom: 2});
  assert.equal(maskBounds(new Uint8Array(W * H), W, H), null);
});

test('a shift stops at the edges of the picture', () => {
  const bounds = {left: 1, top: 1, right: 2, bottom: 2};
  assert.deepEqual(clampShift(bounds, W, H, 2, 1), [2, 1]);
  assert.deepEqual(clampShift(bounds, W, H, 9, 9), [3, 1]);
  assert.deepEqual(clampShift(bounds, W, H, -9, -9), [-1, -1]);
});

test('moving keeps the shape and leaves the original alone', () => {
  const shape = mask(...L_SHAPE);
  assert.deepEqual(rows(shiftMask(shape, W, H, 2, -1)), ['...#..', '...##.', '......', '......']);
  assert.deepEqual(rows(shiftMask(shape, W, H, 99, 99)), ['......', '......', '....#.', '....##']);
  assert.deepEqual(rows(shiftMask(shape, W, H, 0, 0)), L_SHAPE);
  assert.deepEqual(rows(shape), L_SHAPE);
  assert.deepEqual(rows(shiftMask(mask(...TWO_PARTS), W, H, 1, 1)), ['......', '.#....', '......', '....##']);
  assert.deepEqual(rows(shiftMask(new Uint8Array(W * H), W, H, 1, 1)), Array(H).fill('......'));
});
