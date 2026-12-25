#!/usr/bin/env node
// Write every interface message of one language beside the English one, as a CSV file a reviewer can
// open in a spreadsheet. Usage: node scripts/translation-review-sheet.mjs [language] [output.csv]
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { catalogFor } from '../i18n/catalog.js';

const HEADINGS = ['Where', 'English', 'Translation', 'Better wording', 'Comment', 'Key'];
const KEYWORDS_PLACE = 'Search words in Commands';
const PLACES = {
  page: 'Page: buttons, labels and notes',
  status: 'Message line at the top',
  ui: 'Help, hints and names',
  reason: 'Why something could not be done',
};

/** One row for each different pair of texts; the keys that share it are listed together. */
export function reviewRows(locale) {
  const english = catalogFor('en');
  const translated = catalogFor(locale);
  if (translated === english) throw new Error(`No translation to review: ${locale}`);
  const rows = new Map();
  for (const [group, messages] of Object.entries(english)) {
    for (const [key, source] of Object.entries(messages)) {
      const place = /(^|\.)keywords(\.|$)/.test(key) ? KEYWORDS_PLACE : PLACES[group];
      const translation = translated[group][key];
      const pair = JSON.stringify([place, source, translation]);
      const row = rows.get(pair) ?? { place, source, translation, keys: [] };
      row.keys.push(`${group}: ${key}`);
      rows.set(pair, row);
    }
  }
  // Search words matter least, so they come last.
  return [...rows.values()].sort((a, b) => (a.place === KEYWORDS_PLACE) - (b.place === KEYWORDS_PLACE));
}

const cell = (text) => `"${text.replaceAll('"', '""')}"`;

/** The rows as CSV. It starts with a byte order mark, so spreadsheets read ü and ß correctly. */
export function reviewCsv(locale) {
  const lines = reviewRows(locale).map((row) => [row.place, row.source, row.translation, '', '', row.keys.join(', ')]);
  return '\uFEFF' + [HEADINGS, ...lines].map((line) => line.map(cell).join(',')).join('\r\n') + '\r\n';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [locale = 'de', output = `translation-review-${locale}.csv`] = process.argv.slice(2);
  writeFileSync(output, reviewCsv(locale));
  console.log(`Wrote ${reviewRows(locale).length} rows to ${output}`);
}
