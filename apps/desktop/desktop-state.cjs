// The desktop shell's own small state: where the window was, and the last folder a download
// was saved to. The editor's drawing and settings stay in its localStorage, not here.
const fs = require('node:fs');
const path = require('node:path');

/** The smallest window the editor's layout supports. Saved bounds below this are ignored. */
const MIN_WINDOW = Object.freeze({width: 820, height: 600});
const DEFAULT_WINDOW = Object.freeze({width: 1280, height: 860});

function isNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function validBounds(bounds) {
  if (!bounds || !isNumber(bounds.width) || !isNumber(bounds.height)) return null;
  if (bounds.width < MIN_WINDOW.width || bounds.height < MIN_WINDOW.height) return null;
  const valid = {width: Math.round(bounds.width), height: Math.round(bounds.height)};
  if (isNumber(bounds.x) && isNumber(bounds.y)) Object.assign(valid, {x: Math.round(bounds.x), y: Math.round(bounds.y)});
  return valid;
}

/**
 * Read the state file. A missing, unreadable or malformed file, or any malformed field,
 * gives that field's default: a bad file never stops the app from opening.
 * @param {string} file
 * @param {{lastSaveDir: string}} defaults Folder for the first Save dialog (the Downloads folder).
 */
function readState(file, defaults) {
  const state = {windowBounds: {...DEFAULT_WINDOW}, maximized: false, lastSaveDir: defaults.lastSaveDir};
  let saved;
  try {
    saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return state;
  }
  if (!saved || typeof saved !== 'object') return state;
  state.windowBounds = validBounds(saved.windowBounds) ?? state.windowBounds;
  if (typeof saved.maximized === 'boolean') state.maximized = saved.maximized;
  if (typeof saved.lastSaveDir === 'string' && path.isAbsolute(saved.lastSaveDir)) state.lastSaveDir = saved.lastSaveDir;
  return state;
}

/** Write the state file through a temporary file, so a crash mid-write cannot corrupt it. */
function writeState(file, state) {
  const temporary = file + '.tmp';
  try {
    fs.mkdirSync(path.dirname(file), {recursive: true});
    fs.writeFileSync(temporary, JSON.stringify(state, null, 2));
    fs.renameSync(temporary, file);
  } catch (error) {
    // Losing the window position is harmless; say so in the log rather than stop quitting.
    console.error('Could not save the desktop state:', error.message);
  }
}

module.exports = {readState, writeState, MIN_WINDOW, DEFAULT_WINDOW};
