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

test('summarize reports the longest pause while drawing', () => {
  const s = summarize({ frames: [], draws: [], inputs: [], drawingGaps: [{ t: 1, ms: 17 }, { t: 2, ms: 64 }] }, 2000, 0);
  assert.equal(s.drawingPauseMs, 64);
  assert.equal(summarize({ frames: [], draws: [], inputs: [] }, 2000, 0).drawingPauseMs, 0);
});

test('summarize copes with no samples', () => {
  const s = summarize({ frames: [], draws: [], inputs: [] }, 2000, 0);
  assert.deepEqual([s.pageFps, s.worstGapMs, s.drawMs, s.inputLagMs], [0, 0, 0, 0]);
});

test('readoutText names what the monitor needed, or that it drew every frame', () => {
  const s = { monitorFps: 11.6, expectedFps: 12, pageFps: 59.8, worstGapMs: 33.4, drawMs: 2.25, inputLagMs: 9, worstInputLagMs: 21 };
  assert.equal(readoutText({ ...s, drawingPauseMs: 40 }, { everyFrame: false }), 'Monitor 12 fps of 12 needed\nPage 60 fps · longest pause 33 ms\nPicture 2.3 ms\nWhile drawing (last 30 s): stroke lag 9 ms (worst 21) · longest pause 40 ms');
  assert.match(readoutText(s, { everyFrame: true }), /^Monitor 12 fps \(every frame\)/);
});

import { describeDevice, formatReport } from '../editor/motion-monitor-spike.js';

const IPAD_SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.2 Safari/605.1.15';

test('describeDevice names an iPad that Safari reports as a Mac', () => {
  assert.deepEqual(describeDevice({ userAgent: IPAD_SAFARI, platform: 'MacIntel', maxTouchPoints: 5 }), { device: 'iPad (Safari reports a Mac)', browser: 'Safari 26.2', appleTouch: true });
  assert.equal(describeDevice({ userAgent: IPAD_SAFARI, platform: 'MacIntel', maxTouchPoints: 0 }).device, 'Mac');
});

test('describeDevice reads other browsers', () => {
  const chrome = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/145.0.0.0 Safari/537.36';
  assert.deepEqual(describeDevice({ userAgent: chrome, platform: 'Linux x86_64', maxTouchPoints: 0 }), { device: 'Linux', browser: 'Chrome 145.0.0.0', appleTouch: false });
  const criOS = 'Mozilla/5.0 (iPad; CPU OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1';
  assert.deepEqual(describeDevice({ userAgent: criOS, platform: 'iPad', maxTouchPoints: 5 }), { device: 'iPad', browser: 'Chrome for iOS 131.0', appleTouch: true });
  assert.equal(describeDevice({}).browser, 'Unknown browser');
});

test('formatReport includes build, device, screen, picture, input and timings', () => {
  const env = { userAgent: IPAD_SAFARI, platform: 'MacIntel', maxTouchPoints: 5, hardwareConcurrency: 8, deviceMemory: 0, devicePixelRatio: 2, screenWidth: 1180, screenHeight: 820, viewportWidth: 1180, viewportHeight: 820 };
  const summary = { monitorFps: 24, expectedFps: 24, pageFps: 60, worstGapMs: 18, drawMs: 1.2, inputLagMs: 8, worstInputLagMs: 16 };
  const text = formatReport({ now: '13 Dec 2026, 09:50', app: { version: '0.39.5', build: 'abc1234' }, env, picture: { columns: 40, rows: 25, machine: 'C64 · Pepto', movement: 'Scroll', color: 'None', seconds: '4' }, input: { finger: 0, Pencil: 120, mouse: 0 } }, summary, { everyFrame: false });
  const lines = text.split('\n');
  assert.equal(lines[1], 'App 0.39.5 · build abc1234');
  assert.equal(lines[2], 'Device iPad (Safari reports a Mac) · 5 touch points · 8 cores');
  assert.match(lines[3], /^Browser Safari 26\.2 \(Safari’s version follows the iPadOS version\)$/);
  assert.equal(lines[4], 'Screen 1180 × 820 at 2× · window 1180 × 820 (landscape)');
  assert.equal(lines[5], 'Picture 40 × 25 · C64 · Pepto · Movement Scroll · Color None · loop 4 s');
  assert.equal(lines[6], 'Drawn with Pencil (120 moves)');
  assert.equal(lines[7], 'Monitor 24 fps of 24 needed');
  assert.equal(lines.at(-1), 'Browser string ' + IPAD_SAFARI);
});
