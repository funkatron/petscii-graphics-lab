/**
 * Brush keys: two visible switches that say which parts of a cell the brush
 * changes. Draw, Fill and Pick all read the same pair, so there is one rule
 * instead of a separate hidden option menu on each tool.
 */
import { t } from '../i18n/catalog.js';

/**
 * @param {{glyphOn: boolean, inkOn: boolean}} state
 * @returns {'both' | 'glyph' | 'ink'}
 */
export function brushMode(state) {
  if (state.glyphOn && state.inkOn) return 'both';
  return state.glyphOn ? 'glyph' : 'ink';
}

/**
 * Switch one key. The brush must always change something, so turning off the
 * only lit key lights the other one.
 *
 * @param {{glyphOn: boolean, inkOn: boolean}} state
 * @param {'glyph' | 'ink'} key
 * @returns {{glyphOn: boolean, inkOn: boolean}}
 */
export function toggleKey(state, key) {
  const next = { glyphOn: state.glyphOn, inkOn: state.inkOn };
  if (key === 'glyph') next.glyphOn = !next.glyphOn;
  else next.inkOn = !next.inkOn;

  if (!next.glyphOn && !next.inkOn) {
    if (key === 'glyph') next.inkOn = true;
    else next.glyphOn = true;
  }
  return next;
}

/** Saved values default to on; only an explicit `false` turns a key off. */
export function normalizeBrushKeys(saved) {
  const state = { glyphOn: saved?.brushGlyph !== false, inkOn: saved?.brushInk !== false };
  if (!state.glyphOn && !state.inkOn) return { glyphOn: true, inkOn: true };
  return state;
}

const KEY_TEXT = Object.freeze({
  glyph: { on: t('ui', 'brushKey.glyphOn'), off: t('ui', 'brushKey.glyphOff') },
  ink: { on: t('ui', 'brushKey.inkOn'), off: t('ui', 'brushKey.inkOff') },
});

/** What one key does now, in a sentence. Shown as the key's tooltip. */
export function keyLabel(key, on) {
  return KEY_TEXT[key][on ? 'on' : 'off'];
}

const KEY_NAME = Object.freeze({
  glyph: { bare: t('ui', 'brushKey.glyph'), withValue: (value) => t('ui', 'brushKey.glyphValue', { value }) },
  ink: { bare: t('ui', 'brushKey.ink'), withValue: (value) => t('ui', 'brushKey.inkValue', { value }) },
});

/** Accessible name: the part and what is loaded, for example "Ink: Light blue". `aria-pressed` carries on or off. */
export function keyName(key, value = '') {
  return value ? KEY_NAME[key].withValue(value) : KEY_NAME[key].bare;
}

/**
 * @param {object} options
 * @param {HTMLButtonElement} options.glyphKey
 * @param {HTMLButtonElement} options.inkKey
 * @param {() => {glyphOn: boolean, inkOn: boolean}} options.getState
 * @param {(next: {glyphOn: boolean, inkOn: boolean}) => void} options.setState
 * @param {() => {glyph: string, ink: string}} [options.getValues] Names of the loaded glyph and ink
 */
export function initBrushKeys({ glyphKey, inkKey, getState, setState, getValues = () => ({ glyph: '', ink: '' }) }) {
  const keys = { glyph: glyphKey, ink: inkKey };

  function paintKey(key, on, locked, value) {
    const button = keys[key];
    button.setAttribute('aria-pressed', String(on));
    button.setAttribute('aria-label', keyName(key, value));
    button.title = keyLabel(key, on);
    button.disabled = locked;
  }

  function refresh(locked = false) {
    const state = getState();
    const values = getValues();
    paintKey('glyph', state.glyphOn, locked, values.glyph);
    paintKey('ink', state.inkOn, locked, values.ink);
  }

  glyphKey.addEventListener('click', () => setState(toggleKey(getState(), 'glyph')));
  inkKey.addEventListener('click', () => setState(toggleKey(getState(), 'ink')));

  return { refresh };
}
