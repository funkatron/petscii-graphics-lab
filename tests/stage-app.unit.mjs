import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {STAGED_MARKER, checkOut, stageApp} from '../scripts/stage-app.mjs';

const repository = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const SHA = 'abc1234';
const NOW = new Date('2026-12-18T17:30:00.123Z');

// A throwaway repository in the system temp folder, so a refused or mistaken --out can only
// ever touch these files, never the real checkout.
function fakeRepository(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'stage-app-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  const files = {
    'index.html': '<!doctype html>', 'LICENSE': 'BSD', 'app-version.js': '', 'build-info.js': 'committed',
    'editor/a.js': '', 'i18n/a.js': '', 'platform/a.js': '', 'styles/a.css': '', 'assets/a.svg': '', 'vendor/a.js': '',
    'tests/a.spec.cjs': '', 'docs/a.md': '', 'scripts/a.mjs': '', 'package.json': '{}', 'Upper.js': '',
  };
  for (const [name, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, name)), {recursive: true});
    fs.writeFileSync(path.join(root, name), body);
  }
  return root;
}

test('stages the real editor files and nothing that only serves development', async t => {
  fs.mkdirSync(path.join(repository, 'test-results'), {recursive: true});
  const dir = fs.mkdtempSync(path.join(repository, 'test-results', 'stage-app-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const out = path.join(dir, 'app');
  const committed = fs.readFileSync(path.join(repository, 'build-info.js'), 'utf8');
  const info = stageApp({root: repository, out, channel: 'desktop', sha: SHA, now: NOW});
  assert.deepEqual(info, {published: true, sha: SHA, utc: '2026-12-18T17:30:00Z', channel: 'desktop'});
  for (const file of ['index.html', 'LICENSE', 'app-version.js', 'build-stamp.js', 'vendor/gifenc.esm.js', 'editor/status-messages.js', 'platform/save-file.js', 'styles/shell.css', 'assets/c64-glyphs.svg'])
    assert.ok(fs.existsSync(path.join(out, file)), file);
  for (const entry of ['tests', 'docs', 'agents', 'scripts', '.github', 'node_modules', 'package.json', 'playwright.config.cjs'])
    assert.equal(fs.existsSync(path.join(out, entry)), false, entry);
  const {BUILD_INFO} = await import(path.join(out, 'build-info.js'));
  assert.deepEqual(BUILD_INFO, info);
  assert.equal(fs.readFileSync(path.join(repository, 'build-info.js'), 'utf8'), committed);
});

test('copies only lower-case root modules, and restaging replaces an earlier staged build', t => {
  const root = fakeRepository(t);
  const out = path.join(root, 'apps', 'web');
  stageApp({root, out, channel: 'web', sha: SHA, now: NOW});
  assert.deepEqual(fs.readdirSync(out).sort(), [STAGED_MARKER, 'LICENSE', 'app-version.js', 'assets', 'build-info.js', 'editor', 'i18n', 'index.html', 'platform', 'styles', 'vendor'].sort());
  fs.writeFileSync(path.join(out, 'stale.js'), '');
  stageApp({root, out, channel: 'web', sha: SHA, now: NOW});
  assert.equal(fs.existsSync(path.join(out, 'stale.js')), false);
  assert.equal(fs.readFileSync(path.join(root, 'build-info.js'), 'utf8'), 'committed');
});

test('refuses any folder it could damage, before deleting anything', t => {
  const root = fakeRepository(t);
  const work = path.join(root, 'work');
  fs.mkdirSync(work);
  fs.writeFileSync(path.join(work, 'keep.txt'), 'mine');
  for (const out of [root, path.dirname(root), path.join(root, 'editor'), path.join(root, 'vendor', 'staged'), path.join(root, 'tests'), work, path.join(root, 'LICENSE')])
    assert.throws(() => checkOut(root, out), /--out/, out);
  assert.throws(() => stageApp({root, out: path.join(root, 'tests'), channel: 'web', sha: SHA, now: NOW}), /--out/);
  assert.throws(() => stageApp({root, channel: 'web', sha: SHA, now: NOW}), /--out/);
  assert.equal(fs.readFileSync(path.join(work, 'keep.txt'), 'utf8'), 'mine');
  assert.ok(fs.existsSync(path.join(root, 'tests', 'a.spec.cjs')));
  assert.ok(fs.existsSync(path.join(root, 'editor', 'a.js')));
});

test('rejects an unknown channel or a missing commit id without creating the folder', t => {
  const root = fakeRepository(t);
  const out = path.join(root, 'apps', 'web');
  assert.throws(() => stageApp({root, out, channel: 'android', sha: SHA}), /--channel/);
  assert.throws(() => stageApp({root, out, channel: 'web', sha: ''}), /sha/);
  assert.equal(fs.existsSync(out), false);
});
