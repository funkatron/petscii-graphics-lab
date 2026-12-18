import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// index.html announces finished work with document events; tests/helpers.cjs repeats the names.
// This keeps the two lists the same. Both files are read as text: the unit job installs no packages.
const editor = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const helpers = fs.readFileSync(new URL('./helpers.cjs', import.meta.url), 'utf8');

function declared(source, pattern, name, where) {
  const match = source.match(pattern);
  assert.ok(match, `${name} is declared in ${where}`);
  return Function(`return (${match[1]})`)();
}

for (const name of ['PROJECT_EVENTS', 'TEXT_GRID_EVENTS', 'REFERENCE_EVENTS', 'EXPORT_EVENTS', 'EXPORT_OUTCOME']) {
  test(`${name} matches between the editor and the test helpers`, () => {
    const inEditor = declared(editor, new RegExp(`const ${name}=Object\\.freeze\\((\\{[^}]*\\})\\)`), name, 'index.html');
    const inHelpers = declared(helpers, new RegExp(`const ${name}=(\\{[^}]*\\});`), name, 'tests/helpers.cjs');
    assert.deepEqual(inHelpers, inEditor);
  });
}
