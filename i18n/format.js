// Message formatting for every language. Catalogs are flat maps from a descriptive key to a
// message in the ICU MessageFormat subset used here; see docs/localization.md.
//
//   {name}                                   a value, printed as it is
//   {bytes, number}                          a number in the language's own format (1,200 or 1.200)
//   {count, plural, one {# cell} other {# cells}}   a plural; # is the number
//   {kind, select, wave {…} other {…}}       a choice by code
//
// Apostrophes are plain text, unlike full ICU. A message that needs a literal brace cannot be written.

export const SUPPORTED_LOCALES = Object.freeze(['en', 'de']);

const pluralRules = new Map();
const numberFormats = new Map();
const compiled = new Map();

function pluralCategory(locale, value) {
  if (!pluralRules.has(locale)) pluralRules.set(locale, new Intl.PluralRules(locale));
  return pluralRules.get(locale).select(value);
}

function formatNumber(locale, value) {
  if (!numberFormats.has(locale)) numberFormats.set(locale, new Intl.NumberFormat(locale));
  return numberFormats.get(locale).format(value);
}

/** Index of the brace that closes the one at `open`. */
function closingBrace(message, open) {
  let depth = 0;
  for (let i = open; i < message.length; i++) {
    if (message[i] === '{') depth++;
    else if (message[i] === '}' && --depth === 0) return i;
  }
  throw new Error(`Unclosed { in message: ${message}`);
}

/** `one {…} other {…}` as a map from case to its parsed parts. */
function parseCases(source, message) {
  const cases = new Map();
  let i = 0;
  while (i < source.length) {
    const open = source.indexOf('{', i);
    if (open < 0) break;
    const name = source.slice(i, open).trim();
    const close = closingBrace(source, open);
    if (!name) throw new Error(`A case has no name in message: ${message}`);
    cases.set(name, parse(source.slice(open + 1, close)));
    i = close + 1;
  }
  if (!cases.has('other')) throw new Error(`No "other" case in message: ${message}`);
  return cases;
}

/** A message as a list of parts: text, or {name}, or {name, kind, cases}. */
export function parse(message) {
  const parts = [];
  let i = 0;
  while (i < message.length) {
    const open = message.indexOf('{', i);
    if (open < 0) {
      parts.push(message.slice(i));
      break;
    }
    if (open > i) parts.push(message.slice(i, open));
    const close = closingBrace(message, open);
    const inner = message.slice(open + 1, close);
    const [name, kind] = inner.split(',', 2).map((word) => word.trim());
    if (!name) throw new Error(`Empty {} in message: ${message}`);
    if (kind === undefined || kind === 'number') parts.push({ name, kind });
    else if (kind === 'plural' || kind === 'select') {
      parts.push({ name, kind, cases: parseCases(inner.slice(inner.indexOf(',', inner.indexOf(',') + 1) + 1), message) });
    } else throw new Error(`Unknown format "${kind}" in message: ${message}`);
    i = close + 1;
  }
  return parts;
}

function render(parts, locale, values, number) {
  let text = '';
  for (const part of parts) {
    if (typeof part === 'string') {
      text += number === undefined ? part : part.replaceAll('#', number);
      continue;
    }
    if (!Object.hasOwn(values, part.name)) throw new Error(`Message needs a value for {${part.name}}`);
    const value = values[part.name];
    if (!part.kind) text += String(value);
    else if (part.kind === 'number') text += formatNumber(locale, value);
    else if (part.kind === 'select') text += render(part.cases.get(String(value)) ?? part.cases.get('other'), locale, values, number);
    else {
      const chosen = part.cases.get(`=${value}`) ?? part.cases.get(pluralCategory(locale, value)) ?? part.cases.get('other');
      text += render(chosen, locale, values, formatNumber(locale, value));
    }
  }
  return text;
}

/** Format `message` for `locale` with named `values`. Parsed messages are cached. */
export function formatMessage(locale, message, values = {}) {
  if (!compiled.has(message)) compiled.set(message, parse(message));
  return render(compiled.get(message), locale, values);
}
