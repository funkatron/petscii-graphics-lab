import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {STATUS_MESSAGES, STATUS_KIND, statusText, isStatusKey} from '../editor/status-messages.js';

const SAMPLE_VALUES = {
  reason: 'sample reason', name: 'Ribbon Fox', theme: 'Commodore 128', look: 'tv', palette: 'pepto',
  code: 65, machine: 'C64', ink: 'Green', slot: 'from', scope: 'Drawing', inSelection: true, count: 2,
  mode: 'both', action: 'move', warning: 'Increase Loop duration',
};

test('every message has a known kind and renders non-empty text', () => {
  for (const [key, entry] of Object.entries(STATUS_MESSAGES)) {
    assert.ok(Object.values(STATUS_KIND).includes(entry.kind), key);
    const text = statusText(key, SAMPLE_VALUES);
    assert.equal(typeof text, 'string', key);
    assert.ok(text.trim().length > 0, key);
  }
});

test('messages built from values include those values', () => {
  assert.ok(statusText('projectLoadFailed', {reason: 'Invalid C64 colors'}).includes('Invalid C64 colors'));
  assert.ok(statusText('projectRenamed', {name: 'Ribbon Fox'}).includes('Ribbon Fox'));
});

test('failures stay on screen until replaced', () => {
  for (const key of Object.keys(STATUS_MESSAGES).filter(key => /Failed$/.test(key))) {
    assert.equal(STATUS_MESSAGES[key].kind, STATUS_KIND.problem, key);
  }
});

test('an unknown key throws instead of showing nothing', () => {
  assert.throws(() => statusText('noSuchMessage'), /noSuchMessage/);
  assert.equal(isStatusKey('noSuchMessage'), false);
  assert.equal(isStatusKey('projectLoaded'), true);
  assert.equal(isStatusKey('toString'), false);
});

test('every key the editor passes to setStatus exists in the table', () => {
  const source = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const keysUsed = [...source.matchAll(/setStatus\('([a-z][A-Za-z0-9]*)'/g)].map(match => match[1]);
  const conditional = [...source.matchAll(/setStatus\([^;]*?\?'([a-z][A-Za-z0-9]*)':'([a-z][A-Za-z0-9]*)'\)[;}]/g)].flatMap(match => [match[1], match[2]]);
  const keys = [...keysUsed, ...conditional].filter(word => !/\s/.test(word));
  assert.ok(keys.length > 0);
  for (const key of keys) assert.ok(isStatusKey(key), `setStatus('${key}') has no entry in STATUS_MESSAGES`);
});
