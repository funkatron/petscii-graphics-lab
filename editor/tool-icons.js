/**
 * Tool keys: every drawing tool shows a picture and a word (redesign phase 2).
 * The word does the telling; the picture helps the eye find the slot again.
 */

import {t} from '../i18n/catalog.js';

/** Tools that show a word. Element ids keep their older names. */
const TOOL_WORD_IDS = Object.freeze(['paint', 'erase', 'picker', 'fill', 'line', 'rectangle', 'select', 'text', 'undo', 'redo']);
/** The word on each tool key, in the interface language. */
export const TOOL_WORDS = Object.freeze(Object.fromEntries(TOOL_WORD_IDS.map(id => [id, t('ui', 'tool.' + id)])));

/** Order of the tools in the strip. */
export const TOOL_ORDER = Object.freeze(['paint', 'erase', 'picker', 'fill', 'line', 'rectangle', 'select', 'text']);

/** 24 × 24 stroke paths. */
export const TOOL_ICONS = Object.freeze({
  // Pencil.
  paint: 'M4 20l1.2-4.2L16.5 4.5l3 3L8.2 18.8 4 20zM14.5 6.5l3 3',
  // Eraser block resting on a line.
  erase: 'M9 19h11M6.2 15.8l8.3-9.3 5.3 4.7-7 7.8H8.5zM10.5 11l5.3 4.7',
  // Eyedropper.
  picker: 'M13 7l4 4M11.5 8.5l4 4-7.5 7.5H5v-3zM14.5 5.5l1.8-1.8a2.1 2.1 0 0 1 3 3L17.5 8.5',
  // Tilted bucket with a drop.
  fill: 'M4.5 12.5L12 5l7 7-6.3 6.3a2 2 0 0 1-2.8 0zM9.5 2.5L12 5M5 12.5h13.5M20.5 16c1 1.6 1.4 2.3 1.4 3a1.4 1.4 0 0 1-2.8 0c0-.7.4-1.4 1.4-3z',
  // Diagonal with a dot at each end.
  line: 'M6.5 17.5l11-11M5 19m-1.6 0a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0M19 5m-1.6 0a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0',
  // Rectangle outline.
  rectangle: 'M4.5 6.5h15v11h-15z',
  // Dashed rectangle.
  select: 'M4 6h3M10.5 6h3M17 6h3M4 18h3M10.5 18h3M17 18h3M4 6v3M4 15v3M20 6v3M20 15v3M4 11v2M20 11v2',
  // Letter A beside a text cursor.
  text: 'M5 19l5.5-14h1L17 19M7.4 14h7.2M20.5 4v16',
  undo: 'M9 6L4.5 10.5 9 15M5 10.5h9a4.5 4.5 0 0 1 0 9h-2',
  redo: 'M15 6l4.5 4.5L15 15M19 10.5h-9a4.5 4.5 0 0 0 0 9h2',
});

/**
 * Pictures for the other word keys in the strip and dock (design system pass, 17 December 2026).
 * Each sits before the key's word; the word stays the accessible name.
 */
export const KEY_ICONS = Object.freeze({
  // Magnifier: the canvas zoom key.
  zoom: 'M10.5 16.5a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM15 15l5 5',
  // Rectangle outline and filled rectangle: the Rect style keys.
  rectOutline: 'M5 7h14v10H5z',
  rectFilled: 'M5 7h14v10H5z',
  // Project panel actions: a new page, a folder, a download into a tray, a grid, a picture.
  projectNew: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M12 11v6M9 14h6',
  projectOpen: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  projectSave: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  textGrid: 'M4 4h16v16H4zM4 10h16M4 15h16M10 4v16M15 4v16',
  traceImage: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15.5 7.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z',
});
const FILLED_KEY_ICONS = new Set(['rectFilled']);

/** Decorative SVG for a strip or dock key. */
export function keyIconSvg(id) {
  const path = KEY_ICONS[id];
  if (!path) throw new Error('Unknown key icon: ' + id);
  const filled = FILLED_KEY_ICONS.has(id) ? ' key-icon-filled' : '';
  return '<svg class="key-icon' + filled + '" viewBox="0 0 24 24" aria-hidden="true"><path d="' + path + '"/></svg>';
}

/** Decorative SVG for one tool; the button's word is its name. */
export function toolIconSvg(id) {
  const path = TOOL_ICONS[id];
  if (!path) throw new Error('Unknown tool icon: ' + id);
  return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + path + '"/></svg>';
}

/** Inner HTML for a tool key: picture, then word. */
export function toolKeyHtml(id) {
  return toolIconSvg(id) + '<span class="tool-word">' + TOOL_WORDS[id] + '</span>';
}

/** Turn an existing button into a tool key. Its accessible name is the visible word. */
export function makeToolKey(button, id) {
  button.classList.add('tool-key');
  button.classList.remove('tool-icon', 'tool-with-label');
  button.innerHTML = toolKeyHtml(id);
  button.removeAttribute('aria-label');
  button.removeAttribute('title');
  return button;
}
