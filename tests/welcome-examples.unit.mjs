import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validateProject} from '../project-validation.js';
import {EXAMPLES, WELCOME_KEY, exampleById, exampleUrl, fetchExample, readWelcomeAtStart, writeWelcomeAtStart} from '../editor/welcome-examples.js';

const root = new URL('..', import.meta.url);
const read = (relative) => readFileSync(new URL(relative, root));

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)), removeItem: (key) => values.delete(key)};
}

test('every example is a valid v3 project that plays and has a 400 px thumbnail', () => {
  assert.equal(EXAMPLES.length, 4);
  assert.equal(new Set(EXAMPLES.map((example) => example.id)).size, EXAMPLES.length);
  for (const example of EXAMPLES) {
    const data = JSON.parse(read(exampleUrl(example.id, 'json')));
    assert.doesNotThrow(() => validateProject(data), example.id);
    assert.ok(data.grid.some((cell) => cell !== ''), `${example.id} has artwork`);
    const animated = data.animation.effect !== 'none' || data.animation.colorEffect !== 'none' || (data.animation.backgroundEffect ?? 'none') !== 'none';
    assert.ok(animated, `${example.id} plays something`);
    const png = read(exampleUrl(example.id, 'png'));
    assert.equal(png.subarray(1, 4).toString(), 'PNG');
    assert.equal(png.readUInt32BE(16), 400, `${example.id} thumbnail width`);
  }
});

test('the examples show the bonfire, an 80-column C128 piece and a Plus/4 piece', () => {
  const project = (id) => JSON.parse(read(exampleUrl(id, 'json')));
  assert.equal(project('bonfire').animation.effect, 'bonfire');
  assert.deepEqual([project('gentle-fern').machine, project('gentle-fern').columns], ['c128-80', 80]);
  assert.equal(project('chipmaker').machine, 'plus4');
});

test('the intro screen example plays three movements and three color effects in their own areas', () => {
  const {animation} = JSON.parse(read(exampleUrl('demo-screen', 'json')));
  assert.equal(animation.motionExtras.length, 2);
  assert.equal(animation.colorExtras.length, 2);
  assert.ok(animation.motionArea.on && animation.colorArea.on);
});

test('the intro screen example names its project after its card', () => {
  const {projectName} = JSON.parse(read(exampleUrl('demo-screen', 'json')));
  assert.equal(projectName, exampleById('demo-screen').title);
});

test('the 80-column example stacks four movements', () => {
  const {animation} = JSON.parse(read(exampleUrl('gentle-fern', 'json')));
  assert.deepEqual([animation.effect, ...animation.motionExtras.map((extra) => extra.effect)], ['parallax', 'kaleidoscope', 'wave', 'ripple']);
});

test('exampleById finds known examples only', () => {
  assert.equal(exampleById('bonfire').title, 'Bonfire');
  assert.equal(exampleById('nope'), null);
});

test('the welcome sheet shows until this device turns it off', () => {
  const storage = memoryStorage();
  assert.equal(readWelcomeAtStart(storage), true);
  writeWelcomeAtStart(storage, false);
  assert.equal(storage.getItem(WELCOME_KEY), 'off');
  assert.equal(readWelcomeAtStart(storage), false);
  writeWelcomeAtStart(storage, true);
  assert.equal(readWelcomeAtStart(storage), true);
  // Any other stored value, or storage that throws, means show.
  assert.equal(readWelcomeAtStart(memoryStorage({[WELCOME_KEY]: 'maybe'})), true);
  assert.equal(readWelcomeAtStart({getItem() { throw Error('denied'); }}), true);
  assert.doesNotThrow(() => writeWelcomeAtStart({setItem() { throw Error('full'); }}, false));
});

test('fetchExample reports unknown examples and unreadable files', async () => {
  await assert.rejects(fetchExample('nope', async () => ({ok: true, json: async () => ({})})), /Unknown example/);
  await assert.rejects(fetchExample('bonfire', async () => ({ok: false, status: 404})), /404/);
  const data = await fetchExample('bonfire', async (url) => ({ok: true, json: async () => JSON.parse(read(url))}));
  assert.equal(data.projectName, 'bonfire');
});

