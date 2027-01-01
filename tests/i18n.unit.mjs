// The translation runtime (i18n/): message formatting, language choice, and that every language
// has the same messages as English.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { formatMessage, parse, SUPPORTED_LOCALES } from '../i18n/format.js';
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

test('a plain value is printed as it is, and {n, number} in the language\'s format', () => {
  assert.equal(formatMessage('en', '{width} × {height}', { width: 5120, height: 3200 }), '5120 × 3200');
  assert.equal(formatMessage('en', '{bytes, number} bytes', { bytes: 40000 }), '40,000 bytes');
  assert.equal(formatMessage('de', '{seconds, number} s', { seconds: 1.5 }), '1,5 s');
});

test('a choice can hold a value and another plural', () => {
  const message = '{repeats, select, some {{loops, plural, one {# loop} other {# loops}} of {name}} other {once}}';
  assert.equal(formatMessage('en', message, { repeats: 'some', loops: 3, name: 'fern' }), '3 loops of fern');
  assert.equal(formatMessage('en', message, { repeats: 'none' }), 'once');
});

test('status messages read correctly in German', () => {
  const status = catalogFor('de').status;
  assert.equal(formatMessage('de', status.toolsOnRight), 'Werkzeuge rechts');
  assert.equal(formatMessage('de', status.inkReplaced, { count: 1 }), 'Farbe in 1 Zelle ersetzt');
  assert.equal(formatMessage('de', status.inkReplaced, { count: 1200 }), 'Farbe in 1.200 Zellen ersetzt');
  assert.equal(formatMessage('de', status.recolored, { scope: 'selection' }), 'Auswahl mit der Pinselfarbe umgefärbt');
});

test('outside a page, text is English', () => {
  assert.equal(t('page', 'saveStatus'), 'Saved on this device');
});

// The values a message takes, with the named cases of each choice. Plural cases are left out,
// because languages have different plural forms.
function placeholders(message) {
  const found = new Set();
  const walk = (parts) => {
    for (const part of parts) {
      if (typeof part === 'string') continue;
      const cases = part.cases ? [...part.cases.keys()] : [];
      found.add(part.kind === 'select' ? `${part.name}: ${cases.sort().join(' | ')}` : part.name);
      for (const body of part.cases?.values() ?? []) walk(body);
    }
  };
  walk(parse(message));
  return [...found].sort();
}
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

  test(`${locale}: every message can be shown with its values filled in`, () => {
    for (const [group, messages] of Object.entries(translated)) {
      for (const [key, message] of Object.entries(messages)) {
        const values = Object.fromEntries(placeholders(message).map((name) => [name.split(':')[0], 2]));
        assert.ok(formatMessage(locale, message, values).trim(), `${group}.${key}`);
      }
    }
  });

  test(`${locale}: no message is empty`, () => {
    for (const [group, messages] of Object.entries(translated)) {
      for (const [key, message] of Object.entries(messages)) assert.ok(message.trim(), `${group}.${key}`);
    }
  });
}

test('a reload after choosing a language drops the language from the address', async () => {
  const { addressWithoutLocale } = await import('../i18n/locale.js');
  assert.equal(addressWithoutLocale('https://example.test/lab/?lang=de&x=1#top'), 'https://example.test/lab/?x=1#top');
  assert.equal(addressWithoutLocale('https://example.test/lab/'), 'https://example.test/lab/');
});

test('help text holds no markup, because it is placed into markup', () => {
  for (const locale of SUPPORTED_LOCALES) {
    for (const [key, message] of Object.entries(catalogFor(locale).ui)) {
      if (key.startsWith('help.')) assert.doesNotMatch(message, /</, `${locale}: ${key}`);
    }
  }
});

test('every message a script names is in the catalogs', () => {
  const root = new URL('../', import.meta.url);
  const folders = ['', 'editor/', 'platform/'];
  const files = folders.flatMap((folder) => readdirSync(new URL(folder || '.', root))
    .filter((name) => name.endsWith('.js') || (!folder && name === 'index.html'))
    .map((name) => folder + name));
  const english = catalogFor('en');
  let checked = 0;
  for (const file of files) {
    const source = readFileSync(new URL(file, root), 'utf8');
    const named = [
      ...[...source.matchAll(/\breason\('([^']+)'[,)]/g)].map((match) => ['reason', match[1]]),
      ...[...source.matchAll(/\bui(?:Html)?\('([^']+)'[,)]/g)].map((match) => ['ui', match[1]]),
      ...[...source.matchAll(/\bt\('(page|ui|status|reason)', ?'([^']+)'[,)]/g)].map((match) => [match[1], match[2]]),
    ];
    for (const [group, key] of named) {
      assert.ok(Object.hasOwn(english[group], key), `${file}: ${group}.${key}`);
      checked++;
    }
  }
  assert.ok(checked > 0);
});

// "Tap" is wrong with a mouse, so messages say "choose" or "mark" (#382). Real finger gestures keep the word,
// and search words keep it so that the old name of Mark endpoints still finds it.
const FINGER_GESTURES = ['shortcutsForm.tapWithTwoFingers', 'shortcutsForm.tapWithThreeFingers', 'help.shortcuts.twoFinger', 'help.shortcuts.threeFinger'];
const TAP_WORDS = { en: /\btap(s|ped|ping)?\b/i, de: /\b(an)?tipp(e|en|st|t)?\b/i };

for (const [locale, tapWord] of Object.entries(TAP_WORDS)) {
  test(`${locale}: only finger gestures are described as a tap`, () => {
    const found = Object.values(catalogFor(locale)).flatMap((messages) => Object.entries(messages))
      .filter(([key, message]) => !key.endsWith('.keywords') && tapWord.test(message)).map(([key]) => key);
    assert.deepEqual(found.sort(), [...FINGER_GESTURES].sort());
  });
}

test('the canvas name does not depend on touch', () => {
  for (const locale of ['en', 'de']) assert.doesNotMatch(catalogFor(locale).page['canvas.label'], /touch/i, locale);
});
