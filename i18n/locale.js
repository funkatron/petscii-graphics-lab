// The language the interface is shown in: the person's own choice (kept in localStorage, or given
// once as ?lang=de in the address), else the browser's preferred languages, else English.
import { SUPPORTED_LOCALES } from './format.js';

export const LOCALE_STORAGE_KEY = 'petscii-locale';
export const LOCALE_PARAMETER = 'lang';
/**
 * Languages chosen automatically from the browser's settings. A language still being translated
 * is left out, so nobody gets a half-translated editor without asking for it.
 */
export const AUTOMATIC_LOCALES = Object.freeze(['en']);

function isLocale(value) {
  return SUPPORTED_LOCALES.includes(value);
}

/** The supported language a tag such as `de-AT` asks for, if any. */
export function localeForTag(tag) {
  const primary = String(tag).toLowerCase().split('-')[0];
  return isLocale(primary) ? primary : null;
}

/** The first language in `tags` that is chosen automatically, in the browser's order; English otherwise. */
export function browserLocale(tags, automatic = AUTOMATIC_LOCALES) {
  for (const tag of tags) {
    const locale = localeForTag(tag);
    if (locale && automatic.includes(locale)) return locale;
  }
  return 'en';
}

/** The stored choice; `auto` when nothing valid is stored or storage is blocked. */
export function storedLocaleChoice() {
  try {
    const value = globalThis.localStorage?.getItem(LOCALE_STORAGE_KEY);
    return isLocale(value) ? value : 'auto';
  } catch {
    return 'auto';
  }
}

/** Store `choice` for the next page load. Returns false when storage is blocked. */
export function storeLocaleChoice(choice) {
  try {
    if (choice === 'auto') globalThis.localStorage.removeItem(LOCALE_STORAGE_KEY);
    else globalThis.localStorage.setItem(LOCALE_STORAGE_KEY, choice);
    return true;
  } catch {
    return false;
  }
}

/** A language asked for in the page address, which then becomes the stored choice. */
function requestedLocale() {
  if (typeof location === 'undefined') return null;
  const value = new URLSearchParams(location.search).get(LOCALE_PARAMETER);
  return isLocale(value) ? value : null;
}

/** `href` without the language parameter, so a reload follows the stored choice instead of the address. */
export function addressWithoutLocale(href) {
  const url = new URL(href);
  url.searchParams.delete(LOCALE_PARAMETER);
  return url.href;
}

function preferredTags() {
  // Outside a page (Node tests and tools) the machine's own language must not change the text.
  const nav = globalThis.navigator;
  if (!nav || typeof document === 'undefined') return [];
  return nav.languages?.length ? nav.languages : nav.language ? [nav.language] : [];
}

let current = null;
/** The interface language for this page load. It does not change until the page reloads. */
export function uiLocale() {
  if (current) return current;
  const requested = requestedLocale();
  if (requested) storeLocaleChoice(requested);
  const choice = requested ?? storedLocaleChoice();
  current = choice === 'auto' ? browserLocale(preferredTags()) : choice;
  return current;
}
