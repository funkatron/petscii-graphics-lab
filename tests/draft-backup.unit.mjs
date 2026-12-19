import test from 'node:test';
import assert from 'node:assert/strict';
import {createDraftBackup, DRAFT_PATH, LIBRARY_DIRECTORY} from '../platform/draft-backup.js';

// Only the iPad Filesystem plugin is fake: a folder of named texts.
function fakeFilesystem({failWrite, failRead} = {}) {
  const files = new Map(), writes = [];
  const key = (directory, path) => directory + ':' + path;
  let release;
  const Filesystem = {
    gate: null,
    writeFile: async ({path, data, directory, encoding}) => {
      assert.equal(encoding, 'utf8');
      if (Filesystem.gate) await Filesystem.gate;
      if (failWrite) throw new Error(failWrite);
      writes.push(data);
      files.set(key(directory, path), data);
    },
    readFile: async ({path, directory}) => {
      if (failRead) throw new Error(failRead);
      if (!files.has(key(directory, path))) throw new Error('File does not exist.');
      return {data: files.get(key(directory, path))};
    },
  };
  const hold = () => {Filesystem.gate = new Promise(resolve => {release = resolve})};
  const open = () => {Filesystem.gate = null; release()};
  return {plugins: {Filesystem}, files, writes, hold, open, saved: () => files.get(key(LIBRARY_DIRECTORY, DRAFT_PATH))};
}

test('outside the iPad app nothing is written or read', async () => {
  for (const channel of ['web', 'desktop', undefined]) {
    const fake = fakeFilesystem();
    const draft = createDraftBackup({channel, plugins: fake.plugins});
    assert.equal(await draft.backup('{"a":1}'), false);
    assert.equal(await draft.restore(), null);
    assert.deepEqual(fake.writes, []);
  }
});

test('iPad: an autosave is written to the Library draft file and read back as the same text', async () => {
  const fake = fakeFilesystem();
  const draft = createDraftBackup({channel: 'ipad', plugins: fake.plugins});
  assert.equal(await draft.restore(), null);
  assert.equal(await draft.backup('{"grid":[81]}'), true);
  assert.equal(fake.saved(), '{"grid":[81]}');
  assert.equal(await draft.restore(), '{"grid":[81]}');
});

test('iPad: autosaves that arrive during a write become one write of the newest, never an older one last', async () => {
  const fake = fakeFilesystem();
  const draft = createDraftBackup({channel: 'ipad', plugins: fake.plugins});
  fake.hold();
  const first = draft.backup('one');
  const second = draft.backup('two');
  const third = draft.backup('three');
  fake.open();
  assert.deepEqual(await Promise.all([first, second, third]), [true, true, true]);
  assert.deepEqual(fake.writes, ['one', 'three']);
  assert.equal(fake.saved(), 'three');
  assert.equal(await draft.backup('four'), true);
  assert.equal(fake.saved(), 'four');
});

test('iPad: a failed write reaches the caller, and the next autosave writes again', async () => {
  const broken = fakeFilesystem({failWrite: 'Disk full'});
  const draft = createDraftBackup({channel: 'ipad', plugins: broken.plugins});
  await assert.rejects(draft.backup('a'), /Disk full/);
  await assert.rejects(draft.backup('b'), /Disk full/);
});

test('iPad: a read error other than a missing file reaches the caller', async () => {
  const fake = fakeFilesystem({failRead: 'Permission denied'});
  await assert.rejects(createDraftBackup({channel: 'ipad', plugins: fake.plugins}).restore(), /Permission denied/);
});

test('iPad: without the Filesystem plugin, backup and restore fail with a clear reason', async () => {
  const draft = createDraftBackup({channel: 'ipad', plugins: undefined});
  await assert.rejects(draft.backup('a'), /file features/);
  await assert.rejects(draft.restore(), /file features/);
});
