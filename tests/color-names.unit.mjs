// editor/color-names.js: every color of every machine has a name in the catalogs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { colorName, numberedColorName } from '../editor/color-names.js';
import { hasMessage } from '../i18n/catalog.js';
import { PEPTO_COLORS } from '../c64-colors.js';
import { VDC_COLORS } from '../vdc-colors.js';
import { CHROMA_NAMES } from '../plus4-colors.js';

test('every C64, C128 and Plus/4 color name has a message', () => {
  const names = [...PEPTO_COLORS.map(([name]) => name), ...VDC_COLORS.map(([name]) => name), ...CHROMA_NAMES];
  for (const name of names) {
    const key = 'color.' + name.toLowerCase().replace(/[ -]+(\w)/g, (_, letter) => letter.toUpperCase());
    assert.ok(hasMessage('ui', key), `${name} needs the message ${key}`);
    assert.equal(colorName(name), name);
  }
});

test('a Plus/4 shade keeps its brightness step', () => {
  assert.equal(colorName('Blue-green L3'), 'Blue-green L3');
});

test('an unknown name is shown as it is, and an ink with no name gets a number', () => {
  assert.equal(colorName('Chartreuse'), 'Chartreuse');
  assert.equal(numberedColorName(17), 'Color 17');
});
