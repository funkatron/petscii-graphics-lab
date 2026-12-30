// The message catalogs of each language, and the two ways text reaches the page: t() for text a
// script writes, translatePage() for text in the markup. docs/localization.md explains how to add
// a language.
import { formatMessage } from './format.js';
import { uiLocale } from './locale.js';
import { PAGE_EN } from './en/page.js';
import { PAGE_DE } from './de/page.js';
import { STATUS_EN } from './en/status.js';
import { STATUS_DE } from './de/status.js';
import { UI_EN } from './en/ui.js';
import { UI_DE } from './de/ui.js';
import { REASON_EN } from './en/reason.js';
import { REASON_DE } from './de/reason.js';

const CATALOGS = Object.freeze({
  en: Object.freeze({ page: PAGE_EN, status: STATUS_EN, ui: UI_EN, reason: REASON_EN }),
  de: Object.freeze({ page: PAGE_DE, status: STATUS_DE, ui: UI_DE, reason: REASON_DE }),
});
/** A preview translation is a draft nobody fluent has reviewed yet. */
export const PREVIEW_LOCALES = Object.freeze(['de']);

export function catalogFor(locale) {
  return CATALOGS[locale] ?? CATALOGS.en;
}

/** Whether `group` has a message named `key`. */
export function hasMessage(group, key) {
  return Object.hasOwn(catalogFor('en')[group] ?? {}, key);
}

/** The message for `key` in `group`, in the interface language, with `values` filled in. */
export function t(group, key, values) {
  const locale = uiLocale();
  const message = catalogFor(locale)[group]?.[key];
  if (message === undefined) throw new Error(`No ${group} message "${key}"`);
  return formatMessage(locale, message, values);
}

const hasText = (node) => node.nodeType === 3 && /\S/.test(node.data);

/** Replace an element's one text node, keeping the spaces around it and any icons or controls beside it. */
function setOwnText(element, text) {
  const node = [...element.childNodes].find(hasText);
  if (!node) element.append(text);
  else node.data = node.data.match(/^\s*/)[0] + text + node.data.match(/\s*$/)[0];
}

/** Rebuild a sentence around its child elements: {0}, {1}… in the message are those elements, in order. */
function setRichText(element, message) {
  const children = [...element.children];
  const pieces = message.split(/\{(\d+)\}/);
  element.replaceChildren(...pieces.map((piece, index) => (index % 2 ? children[Number(piece)] : piece)).filter((piece) => piece !== ''));
}

/** Why something could not be done, in the interface language. In Node (tests and tools) it is English. */
export const reason = (key, values) => t('reason', key, values);

/**
 * Put the markup's text in the interface language. English is what the markup already says, so
 * nothing is touched then.
 */
export function translatePage(root = document) {
  const locale = uiLocale();
  root.documentElement?.setAttribute('lang', locale);
  if (locale === 'en') return;
  const page = catalogFor(locale).page;
  const message = (key) => {
    if (!Object.hasOwn(page, key)) throw new Error(`No page message "${key}"`);
    return page[key];
  };
  for (const element of root.querySelectorAll('[data-i18n-rich]')) setRichText(element, message(element.dataset.i18nRich));
  for (const element of root.querySelectorAll('[data-i18n]')) setOwnText(element, message(element.dataset.i18n));
  for (const element of root.querySelectorAll('[data-i18n-attr]')) {
    for (const pair of element.dataset.i18nAttr.split(';')) {
      const [attribute, key] = pair.split(':');
      element.setAttribute(attribute, message(key));
    }
  }
}
