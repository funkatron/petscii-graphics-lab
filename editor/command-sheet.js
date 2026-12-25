/**
 * Commands sheet (redesign phase 5): one sheet holds every occasional command, in words.
 *
 * The rows are written in index.html, so each command keeps the element id its handler and
 * tests already use. This module reads them as one list, filters it, and owns the sheet's
 * opening, closing, inline forms and choice lists. It never runs a command's logic itself.
 */
import { t } from '../i18n/catalog.js';

/** Lower-case words of a query; empty for blank input. */
export function queryTerms(query) {
  return String(query ?? '').toLowerCase().split(/\s+/).filter(Boolean);
}

/**
 * Commands that match a query, in their original order.
 * A command matches when every word of the query appears in its label or keywords
 * (case-insensitive). A blank query matches every command.
 *
 * @param {{label: string, keywords?: string|string[]}[]} commands
 * @param {string} query
 */
export function filterCommands(commands, query) {
  const terms = queryTerms(query);
  if (!terms.length) return commands.slice();
  return commands.filter((command) => {
    const keywords = Array.isArray(command.keywords) ? command.keywords.join(' ') : command.keywords ?? '';
    const haystack = (command.label + ' ' + keywords).toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
}

/** True for ⌘K or Ctrl+K with no other modifier: the shortcut that opens the sheet. */
export function isCommandShortcut(event) {
  return Boolean(event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && String(event.key).toLowerCase() === 'k';
}

/**
 * The shortcut as this device writes it: ⌘K on a Mac, iPhone or iPad (a hardware keyboard there
 * uses Command), Ctrl+K anywhere else. Both work everywhere; the label only names the usual one.
 * @param {{platform?: string, userAgent?: string}} nav  Usually `navigator`.
 */
export function commandShortcutLabel(nav = {}) {
  const apple = /Mac|iPhone|iPad|iPod/.test(nav.platform ?? '') || /Macintosh|iPhone|iPad/.test(nav.userAgent ?? '');
  return apple ? '⌘K' : 'Ctrl+K';
}

const ROW_SELECTOR = '[data-command]';

/** The visible words of a row, without its value or state badge. */
function rowLabel(row) {
  const label = row.querySelector('.command-label');
  return (label ? label.textContent : row.textContent).trim();
}

/**
 * Read the sheet's rows as one command list.
 * @param {ParentNode} root
 * @returns {{id: string, column: string, label: string, keywords: string, element: HTMLElement}[]}
 */
export function commandsFromSheet(root) {
  return [...root.querySelectorAll(ROW_SELECTOR)].map((element) => ({
    id: element.id,
    column: element.closest('[data-column]')?.dataset.column ?? '',
    label: rowLabel(element),
    keywords: element.dataset.keywords ?? '',
    element,
  }));
}

/**
 * Show a native <select> as a list of choice rows. The select stays the source of truth:
 * a tap sets its value and dispatches `change`, so existing handlers run unchanged.
 *
 * @param {HTMLSelectElement} select
 * @param {HTMLElement} container  Receives one row per option.
 * @param {string} groupLabel      Added to each row's keywords, so "machine" finds every machine.
 * @param {object} [options]
 * @param {(value: string) => boolean} [options.optionDisabled]  True for a choice that cannot be
 *   taken right now (Screen look's looks while the look is off). Read on every sync.
 */
export function initChoiceRows(select, container, groupLabel, { optionDisabled = () => false } = {}) {
  const rows = [...select.options].map((option) => {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'command-row command-choice';
    row.id = select.id + '-choice-' + option.value;
    row.dataset.command = '';
    row.dataset.choiceFor = select.id;
    row.dataset.value = option.value;
    // A choice named in another language (Commands → Language) says so, for screen readers.
    if (option.lang) row.lang = option.lang;
    row.dataset.keywords = groupLabel;
    row.innerHTML = '<span class="command-label"></span><span class="command-state" aria-hidden="true"></span>';
    row.querySelector('.command-state').textContent = t('ui', 'commands.on');
    row.querySelector('.command-label').textContent = option.textContent;
    row.addEventListener('click', () => {
      if (select.value === option.value) return;
      select.value = option.value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      sync();
    });
    container.append(row);
    return row;
  });
  function sync() {
    for (const row of rows) row.setAttribute('aria-pressed', String(row.dataset.value === select.value));
    const disabled = select.disabled || !!select.closest('fieldset:disabled');
    for (const row of rows) row.disabled = disabled || optionDisabled(row.dataset.value);
  }
  // Code that sets select.value directly (machine changes, project loads) calls refresh().
  select.addEventListener('change', sync);
  sync();
  return { sync };
}

/**
 * Wire the sheet. Controls marked `data-closes` close the sheet before their own handler runs,
 * so the person sees the result on the picture. Choices, toggles and forms keep it open.
 * Mark an unavailable row or group with `data-unavailable` and `hidden`; the filter leaves it hidden.
 *
 * @param {object} deps
 * @param {(id: string) => HTMLElement} deps.$
 * @param {() => void} [deps.onOpen]   Refresh values and labels before the sheet shows.
 * @param {() => void} [deps.onClose]
 * @param {() => boolean} [deps.focusFilterOnOpen]  True when an ordinary open should put the
 *   cursor in Find a command (the Start typing to search preference).
 */
export function initCommandSheet({ $, onOpen = () => {}, onClose = () => {}, focusFilterOnOpen = () => false }) {
  const sheet = $('commandSheet');
  const filter = $('commandFilter');
  const empty = $('commandFilterEmpty');
  const choiceGroups = [];

  function openForm(formId, open = true) {
    for (const row of sheet.querySelectorAll('[data-form]')) {
      const form = $(row.dataset.form);
      const show = open && row.dataset.form === formId;
      row.setAttribute('aria-expanded', String(show));
      form.hidden = !show;
    }
  }

  function applyFilter() {
    // Rows the page has set aside (Share on desktop, Display palette on Plus/4) never show.
    const unavailable = (element) => !!element.closest('[data-unavailable]');
    const commands = commandsFromSheet(sheet).filter((command) => !unavailable(command.element));
    const matches = new Set(filterCommands(commands, filter.value).map((command) => command.element));
    const filtering = queryTerms(filter.value).length > 0;
    if (filtering) openForm(null, false);
    for (const command of commands) command.element.hidden = filtering && !matches.has(command.element);
    for (const group of sheet.querySelectorAll('.command-group')) {
      group.hidden = unavailable(group) || (filtering && !group.querySelector('[data-command]:not([hidden])'));
    }
    empty.hidden = !filtering || matches.size > 0;
  }

  function open({ focusFilter = false, form = null, focus = null } = {}) {
    onOpen();
    for (const group of choiceGroups) group.sync();
    if (!sheet.open) sheet.showModal();
    openForm(form, !!form);
    // An open for a form or a named control keeps that focus; any other open may start in search.
    if (focus) $(focus).focus({ preventScroll: true });
    else if (focusFilter || (!form && focusFilterOnOpen())) filter.focus({ preventScroll: true });
  }

  function close() {
    if (sheet.open) sheet.close();
  }

  // The close event arrives after the closing click's handlers. A handler may already have
  // reopened the sheet (a project name to fix), so only reset a sheet that is still closed.
  sheet.addEventListener('close', () => {
    if (sheet.open) return;
    filter.value = '';
    applyFilter();
    openForm(null, false);
    onClose();
  });
  // Capture: close before the row's own handler, which may open another dialog.
  sheet.addEventListener('click', (event) => {
    const control = event.target.closest?.('[data-closes]');
    if (control && sheet.contains(control)) close();
  }, true);
  sheet.addEventListener('click', (event) => {
    const row = event.target.closest?.('[data-form]');
    if (row && sheet.contains(row)) openForm(row.dataset.form, row.getAttribute('aria-expanded') !== 'true');
    // A tap on the backdrop (outside the sheet's box) returns to drawing.
    if (event.target === sheet) {
      const r = sheet.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) close();
    }
  });
  filter.addEventListener('input', applyFilter);
  filter.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    const first = sheet.querySelector('[data-command]:not([hidden]):not(:disabled)');
    if (!first) return;
    event.preventDefault();
    first.click();
  });
  $('commandSheetClose').addEventListener('click', close);
  document.addEventListener('keydown', (event) => {
    if (!isCommandShortcut(event)) return;
    event.preventDefault();
    open({ focusFilter: true });
  });

  return {
    open,
    close,
    openForm,
    isOpen: () => sheet.open,
    /** Show a select as choice rows inside the sheet. */
    addChoices(select, container, groupLabel, options) {
      const group = initChoiceRows(select, container, groupLabel, options);
      choiceGroups.push(group);
      return group;
    },
    /** Re-read every choice list after code changed a select's value or disabled state. */
    syncChoices() {
      for (const group of choiceGroups) group.sync();
    },
    commands: () => commandsFromSheet(sheet),
  };
}
