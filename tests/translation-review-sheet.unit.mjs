import assert from 'node:assert/strict';
import test from 'node:test';
import { catalogFor } from '../i18n/catalog.js';
import { reviewCsv, reviewRows } from '../scripts/translation-review-sheet.mjs';

test('the review sheet lists every message once, with its translation', () => {
  const rows = reviewRows('de');
  const listed = rows.flatMap((row) => row.keys).sort();
  const expected = Object.entries(catalogFor('en'))
    .flatMap(([group, messages]) => Object.keys(messages).map((key) => `${group}: ${key}`)).sort();
  assert.deepEqual(listed, expected);
  const fit = rows.find((row) => row.keys.includes('page: zoomButton.fit'));
  assert.equal(fit.source, catalogFor('en').page['zoomButton.fit']);
  assert.equal(fit.translation, catalogFor('de').page['zoomButton.fit']);
});

test('the review sheet is CSV that keeps umlauts and quotation marks', () => {
  const csv = reviewCsv('de');
  assert.ok(csv.startsWith('\uFEFF"Where","English","Translation"'));
  assert.match(csv, /ü/);
  assert.equal((csv.match(/"/g).length) % 2, 0);
});

test('a language without a translation is refused', () => {
  assert.throws(() => reviewRows('en'), /No translation to review/);
  assert.throws(() => reviewRows('xx'), /No translation to review/);
});
