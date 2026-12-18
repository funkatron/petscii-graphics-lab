import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';

const {readState, writeState, DEFAULT_WINDOW} = createRequire(import.meta.url)('../apps/desktop/desktop-state.cjs');
const DEFAULTS = {lastSaveDir: path.join(os.tmpdir(), 'Downloads')};

function folder(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'desktop-state-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  return dir;
}

test('a missing or unreadable state file gives the defaults', t => {
  const dir = folder(t);
  const expected = {windowBounds: {...DEFAULT_WINDOW}, maximized: false, lastSaveDir: DEFAULTS.lastSaveDir};
  assert.deepEqual(readState(path.join(dir, 'missing.json'), DEFAULTS), expected);
  fs.writeFileSync(path.join(dir, 'broken.json'), '{not json');
  assert.deepEqual(readState(path.join(dir, 'broken.json'), DEFAULTS), expected);
  fs.writeFileSync(path.join(dir, 'null.json'), 'null');
  assert.deepEqual(readState(path.join(dir, 'null.json'), DEFAULTS), expected);
});

test('state written on quit is read back on the next launch', t => {
  const file = path.join(folder(t), 'nested', 'desktop-state.json');
  const state = {windowBounds: {x: 40, y: 30, width: 1400, height: 900}, maximized: true, lastSaveDir: path.join(os.tmpdir(), 'art')};
  writeState(file, state);
  assert.deepEqual(readState(file, DEFAULTS), state);
  assert.equal(fs.existsSync(file + '.tmp'), false);
});

test('each malformed field falls back on its own; good fields are kept', t => {
  const file = path.join(folder(t), 'desktop-state.json');
  fs.writeFileSync(file, JSON.stringify({windowBounds: {width: 300, height: 200}, maximized: 'yes', lastSaveDir: path.join(os.tmpdir(), 'art')}));
  assert.deepEqual(readState(file, DEFAULTS), {windowBounds: {...DEFAULT_WINDOW}, maximized: false, lastSaveDir: path.join(os.tmpdir(), 'art')});
  fs.writeFileSync(file, JSON.stringify({windowBounds: {width: 1000.4, height: 700}, maximized: true, lastSaveDir: 'relative/folder'}));
  assert.deepEqual(readState(file, DEFAULTS), {windowBounds: {width: 1000, height: 700}, maximized: true, lastSaveDir: DEFAULTS.lastSaveDir});
});
