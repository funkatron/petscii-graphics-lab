import test from 'node:test';
import assert from 'node:assert/strict';
import { exportProgressLabel, progressPercent, initExportProgress, downloadReadyFile } from '../editor/export-progress.js';

// Minimal stand-ins for the elements the module touches.
function fakeBar() {
  const classes = new Set();
  return {
    value: 0, max: 1, hasValue: true,
    removeAttribute(name) { if (name === 'value') this.hasValue = false; },
    classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), has: (c) => classes.has(c) },
  };
}
function fakePage() {
  const els = {
    exportProgress: fakeBar(), stageExportProgress: fakeBar(),
    exportProgressWrap: { hidden: true }, stageExportProgressWrap: { hidden: true },
    downloadStatus: { textContent: '' }, stageExportStatus: { textContent: '' },
    status: { textContent: '' }, exportBadge: { textContent: '' },
  };
  return { els, $: (id) => els[id] ?? null };
}

test('exportProgressLabel names each kind and falls back to "animation"', () => {
  assert.equal(exportProgressLabel('gif'), 'GIF');
  assert.equal(exportProgressLabel('video'), 'video');
  assert.equal(exportProgressLabel('zip'), 'PNG frames');
  assert.equal(exportProgressLabel('c64'), 'animation');
  assert.equal(exportProgressLabel('toString'), 'animation');
});

test('progressPercent rounds, clamps to 100 and is 0 when the total is unknown', () => {
  assert.equal(progressPercent(1, 3, false), 33);
  assert.equal(progressPercent(2, 3, false), 67);
  assert.equal(progressPercent(5, 4, false), 100);
  assert.equal(progressPercent(3, 0, false), 0);
  assert.equal(progressPercent(3, 4, true), 0);
});

test('begin shows both bars as indeterminate and says what is being prepared', () => {
  const { els, $ } = fakePage();
  initExportProgress({ $ }).begin('gif');
  assert.equal(els.exportBadge.textContent, 'Working…');
  assert.equal(els.exportProgressWrap.hidden, false);
  assert.equal(els.stageExportProgressWrap.hidden, false);
  for (const id of ['downloadStatus', 'stageExportStatus', 'status']) assert.equal(els[id].textContent, 'Preparing GIF…');
  for (const id of ['exportProgress', 'stageExportProgress']) {
    assert.equal(els[id].hasValue, false);
    assert.ok(els[id].classList.has('export-progress-indeterminate'));
  }
});

test('frame sets both bars to the same percentage and reports the count', () => {
  const { els, $ } = fakePage();
  const progress = initExportProgress({ $ });
  progress.begin('video');
  progress.frame('video', 3, 12);
  assert.equal(els.status.textContent, 'Rendering video: 3 / 12');
  for (const id of ['exportProgress', 'stageExportProgress']) {
    assert.equal(els[id].value, 25);
    assert.equal(els[id].max, 100);
    assert.ok(!els[id].classList.has('export-progress-indeterminate'));
  }
});

test('end hides both bars and clears their status lines but not the main status', () => {
  const { els, $ } = fakePage();
  const progress = initExportProgress({ $ });
  progress.begin('zip');
  progress.phase('Canceling animation export…');
  progress.end();
  assert.equal(els.exportProgressWrap.hidden, true);
  assert.equal(els.stageExportProgressWrap.hidden, true);
  assert.equal(els.downloadStatus.textContent, '');
  assert.equal(els.stageExportStatus.textContent, '');
  assert.equal(els.status.textContent, 'Canceling animation export…');
  assert.equal(els.exportProgress.value, 0);
});

test('a missing stage bar is skipped', () => {
  const { els, $ } = fakePage();
  delete els.stageExportProgress;
  initExportProgress({ $ }).frame('gif', 1, 2);
  assert.equal(els.exportProgress.value, 50);
});

test('downloadReadyFile clicks a temporary link with the file name and removes it', () => {
  const events = [];
  const link = { click: () => events.push(['click', link.href, link.download]), remove: () => events.push(['remove']) };
  const doc = { createElement: (tag) => (assert.equal(tag, 'a'), link), body: { append: (el) => events.push(['append', el === link]) } };
  downloadReadyFile({ url: 'blob:x', name: 'art.gif' }, doc);
  assert.deepEqual(events, [['append', true], ['click', 'blob:x', 'art.gif'], ['remove']]);
});
