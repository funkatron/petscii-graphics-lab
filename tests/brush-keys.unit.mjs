import { test } from 'node:test';
import assert from 'node:assert/strict';
import { brushMode, keyLabel, keyName, normalizeBrushKeys, toggleKey } from '../editor/brush-keys.js';

test('brushMode names the three legal states', () => {
  assert.equal(brushMode({ glyphOn: true, inkOn: true }), 'both');
  assert.equal(brushMode({ glyphOn: true, inkOn: false }), 'glyph');
  assert.equal(brushMode({ glyphOn: false, inkOn: true }), 'ink');
});

test('toggleKey switches one key and leaves the other', () => {
  assert.deepEqual(toggleKey({ glyphOn: true, inkOn: true }, 'glyph'), { glyphOn: false, inkOn: true });
  assert.deepEqual(toggleKey({ glyphOn: true, inkOn: true }, 'ink'), { glyphOn: true, inkOn: false });
  assert.deepEqual(toggleKey({ glyphOn: false, inkOn: true }, 'glyph'), { glyphOn: true, inkOn: true });
});

test('toggleKey never leaves both keys off', () => {
  assert.deepEqual(toggleKey({ glyphOn: true, inkOn: false }, 'glyph'), { glyphOn: false, inkOn: true });
  assert.deepEqual(toggleKey({ glyphOn: false, inkOn: true }, 'ink'), { glyphOn: true, inkOn: false });
});

test('toggleKey does not change its argument', () => {
  const state = { glyphOn: true, inkOn: true };
  toggleKey(state, 'ink');
  assert.deepEqual(state, { glyphOn: true, inkOn: true });
});

test('normalizeBrushKeys defaults to both on and repairs an empty brush', () => {
  assert.deepEqual(normalizeBrushKeys(undefined), { glyphOn: true, inkOn: true });
  assert.deepEqual(normalizeBrushKeys({ brushGlyph: false }), { glyphOn: false, inkOn: true });
  assert.deepEqual(normalizeBrushKeys({ brushGlyph: false, brushInk: false }), { glyphOn: true, inkOn: true });
  assert.deepEqual(normalizeBrushKeys({ brushInk: 'no' }), { glyphOn: true, inkOn: true });
});

test('keyLabel says what the brush does with that part', () => {
  assert.equal(keyLabel('glyph', true), 'Brush puts down the glyph');
  assert.equal(keyLabel('ink', false), 'Brush keeps each cell’s ink');
});

test('keyName names the part and what is loaded', () => {
  assert.equal(keyName('glyph', 'ID 160'), 'Glyph: ID 160');
  assert.equal(keyName('ink', 'Light blue'), 'Ink: Light blue');
  assert.equal(keyName('ink'), 'Ink');
});
