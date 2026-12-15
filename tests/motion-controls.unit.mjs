import test from 'node:test';
import assert from 'node:assert/strict';
import { createRecentList } from '../editor/motion-controls.js';

const defaults = ['none', 'replay', 'scroll', 'wave'];

test('first use fills the slots with the defaults in order', () => {
  assert.deepEqual(createRecentList({ defaults }).slots(), defaults);
});

test('using a value that is already shown changes no slot', () => {
  const list = createRecentList({ defaults });
  assert.equal(list.touch('scroll'), false);
  assert.deepEqual(list.slots(), defaults);
});

test('a new value takes the slot used longest ago, and the rest stay put', () => {
  const list = createRecentList({ defaults });
  list.touch('none'); // 'replay' is now the oldest.
  assert.equal(list.touch('ripple'), true);
  assert.deepEqual(list.slots(), ['none', 'ripple', 'scroll', 'wave']);
  list.touch('life');
  assert.deepEqual(list.slots(), ['none', 'ripple', 'life', 'wave']);
});

test('saved state is restored, and the oldest saved use is replaced first', () => {
  const first = createRecentList({ defaults });
  first.touch('ripple');
  first.touch('replay');
  const second = createRecentList({ defaults, saved: JSON.parse(JSON.stringify(first.state())) });
  assert.deepEqual(second.slots(), first.slots());
  second.touch('life');
  assert.deepEqual(second.slots(), ['ripple', 'replay', 'life', 'wave']);
});

test('unknown, repeated and malformed saved values are dropped and refilled from the defaults', () => {
  const isKnown = (value) => [...defaults, 'ripple'].includes(value);
  const list = createRecentList({ defaults, isKnown, saved: { slots: ['ripple', 'gone', 'ripple', 7], used: 'bad' } });
  assert.deepEqual(list.slots(), ['ripple', 'none', 'replay', 'scroll']);
  assert.equal(list.touch('gone'), false);
  assert.deepEqual(list.slots(), ['ripple', 'none', 'replay', 'scroll']);
});

test('the list never grows past its size', () => {
  const list = createRecentList({ defaults, size: 2 });
  assert.deepEqual(list.slots(), ['none', 'replay']);
  list.touch('wave');
  assert.equal(list.slots().length, 2);
});
