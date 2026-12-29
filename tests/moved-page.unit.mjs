/** The page left at the old GitHub Pages address (pages/moved.html, docs/cloudflare-app-hosting.md). */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import {KEPT_DRAFT_KEY} from '../editor/kept-draft.js';

const page = fs.readFileSync(new URL('../pages/moved.html', import.meta.url), 'utf8');
const script = page.match(/<script>([\s\S]*?)<\/script>/)[1];
const editor = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const PROJECT_KEY = editor.match(/const PROJECT_KEY='([^']+)'/)[1];
const NEW_ADDRESS = 'https://app.petsciigraphicslab.com/';

/** Opens the page with these saved values; `blocked` makes storage throw. */
function visit({saved = {}, search = '', hash = '', blocked = false} = {}) {
  const store = new Map(Object.entries(saved));
  const elements = {
    moved: {hidden: true},
    openNew: {href: '', addEventListener(type, listener) { this[type] = listener; }},
  };
  let sentTo = null;
  vm.runInNewContext(script, {
    location: {search, hash, replace: address => { sentTo = address; }},
    document: {getElementById: id => elements[id]},
    localStorage: {
      getItem(key) { if (blocked) throw new Error('blocked'); return store.get(key) ?? null; },
      setItem(key, value) { store.set(key, value); },
    },
  });
  return {sentTo, elements, store};
}

test('a browser with nothing saved goes straight on, with its query and hash', () => {
  assert.equal(visit({search: '?lang=de', hash: '#x'}).sentTo, NEW_ADDRESS + '?lang=de#x');
});

test('blocked storage goes straight on', () => {
  assert.equal(visit({blocked: true}).sentTo, NEW_ADDRESS);
});

for (const key of [PROJECT_KEY, KEPT_DRAFT_KEY])
  test('a browser that holds ' + key + ' is told before it leaves', () => {
    const {sentTo, elements} = visit({saved: {[key]: '{}'}, search: '?lang=de'});
    assert.equal(sentTo, null);
    assert.equal(elements.moved.hidden, false);
    assert.equal(elements.openNew.href, NEW_ADDRESS + '?lang=de');
  });

test('after opening the new address once, the page goes straight on and the drawing stays', () => {
  const first = visit({saved: {[PROJECT_KEY]: '{}'}});
  first.elements.openNew.click();
  const saved = Object.fromEntries(first.store);
  assert.equal(saved[PROJECT_KEY], '{}');
  assert.equal(visit({saved}).sentTo, NEW_ADDRESS);
});
