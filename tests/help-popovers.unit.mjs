import test from 'node:test';
import assert from 'node:assert/strict';
import {helpAnchorPlan, helpPlacement} from '../editor/help-popovers.js';

test('help sections wrap disclosures and give other blocks a heading', () => {
  assert.equal(helpAnchorPlan('DETAILS'), 'disclosure');
  assert.equal(helpAnchorPlan('FIELDSET'), 'heading');
  assert.equal(helpAnchorPlan('DIV'), 'heading');
});

const viewport = {width: 1180, height: 820};
const panel = {width: 360, height: 500};
const box = (left, top, size = 44) => ({left, top, right: left + size, bottom: top + size});

test('help stays in the bottom-right corner when that does not cover its button', () => {
  assert.deepEqual(helpPlacement(viewport, box(100, 100), panel), {left: 808, top: 308, maxHeight: 500});
});

test('help stays on the right, under or over its button, before moving across the screen', () => {
  assert.deepEqual(helpPlacement(viewport, box(1000, 6), {width: 360, height: 796}), {left: 808, top: 58, maxHeight: 750});
  assert.deepEqual(helpPlacement(viewport, box(1000, 600), panel), {left: 808, top: 92, maxHeight: 500});
});

test('help moves to the left corner when the right edge has too little room', () => {
  const tall = {width: 1180, height: 400};
  assert.deepEqual(helpPlacement(tall, box(1000, 150), {width: 360, height: 376}), {left: 12, top: 12, maxHeight: 376});
});

test('help never overlaps its button, even when no corner is clear', () => {
  const small = {width: 390, height: 700};
  for (const button of [box(20, 300), box(300, 650), box(170, 20)]) {
    const place = helpPlacement(small, button, {width: 360, height: 900});
    const rect = {left: place.left, top: place.top, right: place.left + 360, bottom: place.top + place.maxHeight};
    const clear = rect.bottom <= button.top || rect.top >= button.bottom || rect.right <= button.left || rect.left >= button.right;
    assert.ok(clear, JSON.stringify({button, place}));
    assert.ok(place.top >= 12 && rect.bottom <= small.height - 12);
  }
});
