import { test } from 'node:test';
import assert from 'node:assert/strict';
import { commandShortcutLabel, filterCommands, isCommandShortcut, queryTerms } from '../editor/command-sheet.js';

const commands = [
  { id: 'newProject', label: 'New project', keywords: 'blank start' },
  { id: 'downloadD64', label: 'Disk image', keywords: 'download d64 1541 floppy' },
  { id: 'downloadPrg', label: 'Program', keywords: 'download prg run' },
  { id: 'clear', label: 'Clear picture', keywords: ['erase', 'empty'] },
];

test('a blank query returns every command in order', () => {
  assert.deepEqual(filterCommands(commands, '').map((c) => c.id), ['newProject', 'downloadD64', 'downloadPrg', 'clear']);
  assert.deepEqual(filterCommands(commands, '   ').map((c) => c.id), ['newProject', 'downloadD64', 'downloadPrg', 'clear']);
});

test('matching ignores case and reads labels and keywords', () => {
  assert.deepEqual(filterCommands(commands, 'DISK').map((c) => c.id), ['downloadD64']);
  assert.deepEqual(filterCommands(commands, 'floppy').map((c) => c.id), ['downloadD64']);
  assert.deepEqual(filterCommands(commands, 'empty').map((c) => c.id), ['clear']);
});

test('every word must match, in any order', () => {
  assert.deepEqual(filterCommands(commands, 'download').map((c) => c.id), ['downloadD64', 'downloadPrg']);
  assert.deepEqual(filterCommands(commands, 'prg download').map((c) => c.id), ['downloadPrg']);
  assert.deepEqual(filterCommands(commands, 'disk program'), []);
});

test('filterCommands keeps original order and does not change its input', () => {
  const copy = commands.slice();
  const result = filterCommands(commands, 'p');
  assert.deepEqual(result.map((c) => c.id), ['newProject', 'downloadD64', 'downloadPrg', 'clear']);
  assert.notEqual(result, commands);
  assert.deepEqual(commands, copy);
});

test('a command without keywords matches on its label', () => {
  assert.deepEqual(filterCommands([{ id: 'a', label: 'About' }], 'about').map((c) => c.id), ['a']);
});

test('queryTerms splits on any whitespace', () => {
  assert.deepEqual(queryTerms(' Disk\timage '), ['disk', 'image']);
  assert.deepEqual(queryTerms(undefined), []);
});

test('only ⌘K or Ctrl+K without other modifiers opens the sheet', () => {
  assert.equal(isCommandShortcut({ key: 'k', metaKey: true }), true);
  assert.equal(isCommandShortcut({ key: 'K', ctrlKey: true }), true);
  assert.equal(isCommandShortcut({ key: 'k' }), false);
  assert.equal(isCommandShortcut({ key: 'k', metaKey: true, shiftKey: true }), false);
  assert.equal(isCommandShortcut({ key: 'k', ctrlKey: true, altKey: true }), false);
  assert.equal(isCommandShortcut({ key: 'j', metaKey: true }), false);
});

test('the shortcut label follows the device: Command on Apple devices, Ctrl elsewhere', () => {
  assert.equal(commandShortcutLabel({ platform: 'MacIntel' }), '⌘K');
  assert.equal(commandShortcutLabel({ platform: 'iPad' }), '⌘K');
  // iPadOS Safari reports itself as a Mac in its user agent.
  assert.equal(commandShortcutLabel({ platform: '', userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' }), '⌘K');
  assert.equal(commandShortcutLabel({ platform: 'Win32', userAgent: 'Mozilla/5.0 (Windows NT 10.0)' }), 'Ctrl+K');
  assert.equal(commandShortcutLabel({ platform: 'Linux x86_64' }), 'Ctrl+K');
  assert.equal(commandShortcutLabel(), 'Ctrl+K');
});
