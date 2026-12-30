import test from 'node:test';
import assert from 'node:assert/strict';
import {isCut, popoverPlacement} from '../editor/read-whole.js';

test('a line is cut off when its words are wider than its box', () => {
  assert.equal(isCut({scrollWidth: 289, clientWidth: 255}), true);
  assert.equal(isCut({scrollWidth: 255, clientWidth: 255}), false);
  // One pixel of rounding is not a cut.
  assert.equal(isCut({scrollWidth: 256, clientWidth: 255}), false);
  // A line squeezed to nothing is hidden, so there is nothing to tap.
  assert.equal(isCut({scrollWidth: 228, clientWidth: 0}), false);
});

test('the popover sits under its group and stays inside the window', () => {
  assert.deepEqual(popoverPlacement({width: 1180}, {left: 340, bottom: 48}, 440), {left: 340, top: 54});
  assert.deepEqual(popoverPlacement({width: 820}, {left: 500, bottom: 48}, 440), {left: 372, top: 54});
  assert.deepEqual(popoverPlacement({width: 390}, {left: 4, bottom: 48}, 374), {left: 8, top: 54});
});
