// The translation runtime (i18n/): message formatting, language choice, and that every language
// has the same messages as English.
import test from 'node:test';
import assert from 'node:assert/strict';
import { formatMessage, SUPPORTED_LOCALES } from '../i18n/format.js';
import { localeForTag, browserLocale, AUTOMATIC_LOCALES } from '../i18n/locale.js';
import { catalogFor, PREVIEW_LOCALES, t } from '../i18n/catalog.js';

test('a message fills in its named values', () => {
  assert.equal(formatMessage('en', 'Saved {name}', { name: 'fern' }), 'Saved fern');
  assert.equal(formatMessage('de', '{name} gespeichert', { name: 'fern' }), 'fern gespeichert');
});

test('plural messages follow the language and print the number for #', () => {
  const english = '{count, plural, =0 {No cells} one {# cell} other {# cells}}';
  assert.equal(formatMessage('en', english, { count: 0 }), 'No cells');
  assert.equal(formatMessage('en', english, { count: 1 }), '1 cell');
  assert.equal(formatMessage('en', english, { count: 1200 }), '1,200 cells');
  const german = '{count, plural, one {# Zelle} other {# Zellen}}';
  assert.equal(formatMessage('de', german, { count: 1 }), '1 Zelle');
  assert.equal(formatMessage('de', german, { count: 1200 }), '1.200 Zellen');
});

test('select messages choose a named case and fall back to other', () => {
  const message = '{tool, select, draw {Drag to draw} other {Tap a cell}}';
  assert.equal(formatMessage('en', message, { tool: 'draw' }), 'Drag to draw');
  assert.equal(formatMessage('en', message, { tool: 'fill' }), 'Tap a cell');
});

test('a broken message or a missing value is an error, never blank text', () => {
  assert.throws(() => formatMessage('en', 'Saved {name}', {}));
  assert.throws(() => formatMessage('en', 'Saved {name', { name: 'fern' }));
  assert.throws(() => formatMessage('en', '{count, plural, one {# cell}}', { count: 2 }));
  assert.throws(() => t('page', 'no-such-key'));
});

test('a language tag maps to a supported language by its first part', () => {
  assert.equal(localeForTag('de-AT'), 'de');
  assert.equal(localeForTag('EN-us'), 'en');
  assert.equal(localeForTag('fr'), null);
});

test('a preview language is never chosen from the browser settings', () => {
  for (const locale of PREVIEW_LOCALES) assert.equal(AUTOMATIC_LOCALES.includes(locale), false, locale);
  assert.equal(browserLocale(['de-DE', 'en']), 'en');
  assert.equal(browserLocale(['fr', 'de'], ['en', 'de']), 'de');
  assert.equal(browserLocale([]), 'en');
});

test('outside a page, text is English', () => {
  assert.equal(t('page', 'saveStatus'), 'Saved on this device');
});

const placeholders = (message) => [...message.matchAll(/\{(\w+)/g)].map((match) => match[1]).sort();
// A sentence this long that reads the same in both languages has almost certainly been missed.
const UNTRANSLATED_WORDS = 5;

for (const locale of SUPPORTED_LOCALES.filter((value) => value !== 'en')) {
  const english = catalogFor('en');
  const translated = catalogFor(locale);

  test(`${locale}: has the same messages as English`, () => {
    assert.deepEqual(Object.keys(translated).sort(), Object.keys(english).sort());
    for (const group of Object.keys(english)) {
      assert.deepEqual(Object.keys(translated[group]).sort(), Object.keys(english[group]).sort(), group);
    }
  });

  test(`${locale}: every message keeps the values and inline elements of the English one`, () => {
    for (const [group, messages] of Object.entries(english)) {
      for (const [key, message] of Object.entries(messages)) {
        assert.deepEqual(placeholders(translated[group][key]), placeholders(message), `${group}.${key}`);
      }
    }
  });

  test(`${locale}: no sentence is left in English`, () => {
    for (const [group, messages] of Object.entries(english)) {
      for (const [key, message] of Object.entries(messages)) {
        if (message.split(/\s+/).length < UNTRANSLATED_WORDS) continue;
        assert.notEqual(translated[group][key], message, `${group}.${key}`);
      }
    }
  });

  test(`${locale}: no message is empty`, () => {
    for (const [group, messages] of Object.entries(translated)) {
      for (const [key, message] of Object.entries(messages)) assert.ok(message.trim(), `${group}.${key}`);
    }
  });
}
