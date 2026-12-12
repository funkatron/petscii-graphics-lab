/**
 * Brush keys: two visible switches that say which parts of a cell the brush
 * changes. Draw, Fill and Pick all read the same pair, so there is one rule
 * instead of a separate hidden option menu on each tool.
 */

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
  glyph: { on: 'Brush puts down the glyph', off: 'Brush keeps each cell’s glyph' },
  ink: { on: 'Brush puts down the ink', off: 'Brush keeps each cell’s ink' },
});

/** Accessible name and tooltip for one key. */
export function keyLabel(key, on) {
  return KEY_TEXT[key][on ? 'on' : 'off'];
}

/**
 * @param {object} options
 * @param {HTMLButtonElement} options.glyphKey
 * @param {HTMLButtonElement} options.inkKey
 * @param {() => {glyphOn: boolean, inkOn: boolean}} options.getState
 * @param {(next: {glyphOn: boolean, inkOn: boolean}) => void} options.setState
 */
export function initBrushKeys({ glyphKey, inkKey, getState, setState }) {
  const keys = { glyph: glyphKey, ink: inkKey };

  function paintKey(key, on, locked) {
    const button = keys[key];
    button.setAttribute('aria-pressed', String(on));
    button.setAttribute('aria-label', keyLabel(key, on));
    button.title = keyLabel(key, on);
    // The key also shows its preview and its word; only the state text changes.
    button.querySelector('.brush-key-state').textContent = on ? 'On' : 'Off';
    button.disabled = locked;
  }

  function refresh(locked = false) {
    const state = getState();
    paintKey('glyph', state.glyphOn, locked);
    paintKey('ink', state.inkOn, locked);
  }

  glyphKey.addEventListener('click', () => setState(toggleKey(getState(), 'glyph')));
  inkKey.addEventListener('click', () => setState(toggleKey(getState(), 'ink')));

  return { refresh };
}
