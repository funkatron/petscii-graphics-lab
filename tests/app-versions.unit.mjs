import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {APP_VERSION} from '../app-version.js';

const versionOf = file => JSON.parse(fs.readFileSync(new URL(file, import.meta.url), 'utf8')).version;

test('the editor and every app shell carry the same version', () => {
  const root = versionOf('../package.json');
  assert.equal(APP_VERSION, root);
  assert.equal(versionOf('../package-lock.json'), root);
  assert.equal(versionOf('../apps/desktop/package.json'), root);
  assert.equal(versionOf('../apps/desktop/package-lock.json'), root);
  assert.equal(versionOf('../apps/ipad/package.json'), root);
  assert.equal(versionOf('../apps/ipad/package-lock.json'), root);
});
