import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TOOL_ICONS, TOOL_ORDER, TOOL_WORDS, toolIconSvg, toolKeyHtml } from '../editor/tool-icons.js';

test('every tool has a word and a picture', () => {
  assert.deepEqual(Object.keys(TOOL_WORDS).sort(), Object.keys(TOOL_ICONS).sort());
  for (const id of [...TOOL_ORDER, 'undo', 'redo']) {
    assert.ok(TOOL_WORDS[id].length > 0, id);
    assert.ok(TOOL_ICONS[id].startsWith('M'), id);
  }
});

test('owner-approved names', () => {
  assert.equal(TOOL_WORDS.paint, 'Draw');
  assert.equal(TOOL_WORDS.erase, 'Erase');
  assert.equal(TOOL_WORDS.rectangle, 'Rect');
});

test('no two tools share a picture', () => {
  const paths = Object.values(TOOL_ICONS);
  assert.equal(new Set(paths).size, paths.length);
});

test('a tool key is a hidden picture followed by its word', () => {
  assert.equal(toolKeyHtml('fill'), toolIconSvg('fill') + '<span class="tool-word">Fill</span>');
  assert.match(toolIconSvg('fill'), /^<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M[^"]+"\/><\/svg>$/);
  assert.throws(() => toolIconSvg('nope'), /Unknown tool icon/);
});
