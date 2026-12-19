import test from 'node:test';
import assert from 'node:assert/strict';
import {createSaver, clearExports, capacitorPlugins, SAVE_RESULT, REVOKE_DELAY_MS, CHUNK_BYTES, CACHE_DIRECTORY} from '../platform/save-file.js';

// Only the boundaries are fake: the page (links), URL, the timer, fetch and the iPad plugins.
function fakePage() {
  const clicked = [];
  let attached = 0;
  const doc = {
    createElement: tag => {
      assert.equal(tag, 'a');
      const link = {click: () => clicked.push({href: link.href, download: link.download, target: link.target, rel: link.rel, attached}), remove: () => attached--};
      return link;
    },
    body: {append: () => attached++},
  };
  return {doc, clicked, attached: () => attached};
}
function fakeUrls() {
  const revoked = [];
  return {revoked, createObjectURL: () => 'blob:made-here', revokeObjectURL: url => revoked.push(url)};
}
function fakeTimer() {
  const pending = [];
  return {pending, schedule: (run, delay) => pending.push({run, delay})};
}
const pageNotUsed = {createElement: () => assert.fail('the iPad app must not use a download link')};

function fakePlugins({shareError} = {}) {
  const files = new Map(), calls = [];
  const plugins = {
    Filesystem: {
      writeFile: async ({path, data, directory}) => {calls.push('write'); files.set(directory + ':' + path, [data])},
      appendFile: async ({path, data, directory}) => {calls.push('append'); files.get(directory + ':' + path).push(data)},
      getUri: async ({path, directory}) => ({uri: 'file:///' + directory + '/' + path}),
      rmdir: async () => calls.push('rmdir'),
    },
    Share: {share: async options => {calls.push(['share', options]); if (shareError) throw shareError}},
  };
  const bytesOf = key => Buffer.concat(files.get(key).map(piece => Buffer.from(piece, 'base64')));
  return {plugins, calls, files, bytesOf};
}

test('website: a Blob is saved through one temporary link, and its URL is released later', async () => {
  const page = fakePage(), urls = fakeUrls(), timer = fakeTimer();
  const save = createSaver({channel: 'web', doc: page.doc, urls, schedule: timer.schedule});
  assert.equal(await save({name: 'art.svg', blob: new Blob(['<svg/>'])}), SAVE_RESULT.requested);
  assert.deepEqual(page.clicked.map(({href, download, attached}) => ({href, download, attached})), [{href: 'blob:made-here', download: 'art.svg', attached: 1}]);
  assert.equal(page.attached(), 0);
  assert.equal(timer.pending[0].delay, REVOKE_DELAY_MS);
  assert.deepEqual(urls.revoked, []);
  timer.pending[0].run();
  assert.deepEqual(urls.revoked, ['blob:made-here']);
});

test('website and desktop: a URL passed in is clicked as it is and left for its owner to release', async () => {
  for (const channel of ['web', 'desktop', undefined]) {
    const page = fakePage(), urls = fakeUrls(), timer = fakeTimer();
    await createSaver({channel, doc: page.doc, urls, schedule: timer.schedule})({name: 'art.gif', url: 'blob:owned-elsewhere'});
    assert.deepEqual(page.clicked.map(({href, download, target}) => ({href, download, target})), [{href: 'blob:owned-elsewhere', download: 'art.gif', target: undefined}], String(channel));
    assert.deepEqual(timer.pending, []);
  }
});

test('website: a data: URL opens in a new tab, as Safari needs to finish the download', async () => {
  const page = fakePage();
  await createSaver({channel: 'web', doc: page.doc})({name: 'p.json', url: 'data:application/octet-stream;base64,e30='});
  assert.equal(page.clicked[0].target, '_blank');
  assert.equal(page.clicked[0].rel, 'noopener');
});

test('iPad: a 7 MB file is written in three pieces that join back into the same bytes, then shared', async () => {
  const fake = fakePlugins();
  const bytes = new Uint8Array(7 * 1024 * 1024);
  for (let i = 0; i < bytes.length; i++) bytes[i] = (i * 31 + 7) & 255;
  const save = createSaver({channel: 'ipad', doc: pageNotUsed, plugins: fake.plugins});
  assert.equal(await save({name: 'loop.mp4', blob: new Blob([bytes])}), SAVE_RESULT.shared);
  assert.deepEqual(fake.calls.filter(call => typeof call === 'string'), ['write', 'append', 'append']);
  assert.ok(fake.bytesOf(CACHE_DIRECTORY + ':exports/loop.mp4').equals(Buffer.from(bytes)));
  assert.deepEqual(fake.calls.at(-1), ['share', {files: ['file:///CACHE/exports/loop.mp4']}]);
  assert.equal(CHUNK_BYTES % 3, 0);
});

test('iPad: a file given only as a URL is fetched first', async () => {
  const fake = fakePlugins();
  const fetchFile = async url => (assert.equal(url, 'data:text/plain;base64,aGk='), {blob: async () => new Blob(['hi'])});
  await createSaver({channel: 'ipad', doc: pageNotUsed, plugins: fake.plugins, fetchFile})({name: 'p.json', url: 'data:text/plain;base64,aGk='});
  assert.equal(fake.bytesOf(CACHE_DIRECTORY + ':exports/p.json').toString(), 'hi');
});

test('iPad: an empty file is still written once and shared', async () => {
  const fake = fakePlugins();
  assert.equal(await createSaver({channel: 'ipad', doc: pageNotUsed, plugins: fake.plugins})({name: 'empty.txt', blob: new Blob([])}), SAVE_RESULT.shared);
  assert.equal(fake.bytesOf(CACHE_DIRECTORY + ':exports/empty.txt').length, 0);
});

test('iPad: closing the share sheet resolves to canceled; any other failure reaches the caller', async () => {
  const canceled = fakePlugins({shareError: new Error('Share canceled')});
  assert.equal(await createSaver({channel: 'ipad', doc: pageNotUsed, plugins: canceled.plugins})({name: 'a.png', blob: new Blob(['x'])}), SAVE_RESULT.canceled);
  const broken = fakePlugins({shareError: new Error('No space left')});
  await assert.rejects(createSaver({channel: 'ipad', doc: pageNotUsed, plugins: broken.plugins})({name: 'a.png', blob: new Blob(['x'])}), /No space left/);
});

test('iPad: without its plugins the save fails with a clear reason instead of doing nothing', async () => {
  await assert.rejects(createSaver({channel: 'ipad', doc: pageNotUsed, plugins: undefined})({name: 'a.png', blob: new Blob(['x'])}), /file and share/);
});

test('clearing old exports happens only in the iPad app, and a missing folder is not an error', async () => {
  const fake = fakePlugins();
  assert.equal(await clearExports({channel: 'web', plugins: fake.plugins}), false);
  assert.deepEqual(fake.calls, []);
  assert.equal(await clearExports({channel: 'ipad', plugins: fake.plugins}), true);
  assert.deepEqual(fake.calls, ['rmdir']);
  const missing = {...fake.plugins, Filesystem: {rmdir: async () => {throw new Error('Folder does not exist.')}}};
  assert.equal(await clearExports({channel: 'ipad', plugins: missing}), true);
  const denied = {...fake.plugins, Filesystem: {rmdir: async () => {throw new Error('Permission denied')}}};
  await assert.rejects(clearExports({channel: 'ipad', plugins: denied}), /Permission denied/);
});

test('the iPad plugins come from Capacitor.Plugins, or from registerPlugin when a build does not list them', () => {
  const listed = {Filesystem: {name: 'listed files'}, Share: {name: 'listed share'}};
  assert.deepEqual(capacitorPlugins({Plugins: listed, registerPlugin: () => assert.fail('not needed')}), listed);
  const registered = capacitorPlugins({Plugins: {}, registerPlugin: name => ({name: 'registered ' + name})});
  assert.deepEqual(registered, {Filesystem: {name: 'registered Filesystem'}, Share: {name: 'registered Share'}});
  assert.equal(capacitorPlugins(undefined), undefined);
});
