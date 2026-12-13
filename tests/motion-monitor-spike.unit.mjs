import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readoutText, summarize, trimSamples } from '../editor/motion-monitor-spike.js';

test('trimSamples keeps only the recent window', () => {
  const samples = [{ t: 0 }, { t: 900 }, { t: 1500 }, { t: 2100 }];
  assert.deepEqual(trimSamples(samples, 2500, 1000).map((s) => s.t), [1500, 2100]);
  assert.equal(trimSamples(samples, 1000, 5000), samples);
});

test('summarize reports rates, the longest pause and lag over a window', () => {
  const frames = [0, 16, 33, 83, 100].map((t) => ({ t }));
  const draws = [{ t: 0, ms: 2 }, { t: 50, ms: 4 }];
  const inputs = [{ t: 16, ms: 10 }, { t: 33, ms: 30 }];
  const s = summarize({ frames, draws, inputs }, 1000, 12);
  assert.equal(s.pageFps, 5);
  assert.equal(s.worstGapMs, 50);
  assert.equal(s.monitorFps, 2);
  assert.equal(s.expectedFps, 12);
  assert.equal(s.drawMs, 3);
  assert.equal(s.inputLagMs, 20);
  assert.equal(s.worstInputLagMs, 30);
});

test('summarize copes with no samples', () => {
  const s = summarize({ frames: [], draws: [], inputs: [] }, 2000, 0);
  assert.deepEqual([s.pageFps, s.worstGapMs, s.drawMs, s.inputLagMs], [0, 0, 0, 0]);
});

test('readoutText names what the monitor needed, or that it drew every frame', () => {
  const s = { monitorFps: 11.6, expectedFps: 12, pageFps: 59.8, worstGapMs: 33.4, drawMs: 2.25, inputLagMs: 9, worstInputLagMs: 21 };
  assert.equal(readoutText(s, { everyFrame: false }), 'Monitor 12 fps of 12 needed\nPage 60 fps · longest pause 33 ms\nPicture 2.3 ms · stroke lag 9 ms (worst 21)');
  assert.match(readoutText(s, { everyFrame: true }), /^Monitor 12 fps \(every frame\)/);
});
