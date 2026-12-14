import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyGesture,
  initTouchGestures,
  HOLD_MS,
  HOLD_SLOP_PX,
  TAP_MS,
  TAP_LIFT_MS,
  TAP_SLOP_PX,
} from '../editor/touch-gestures.js';

const down = (id, t, x = 100, y = 100) => ({ type: 'down', id, x, y, t });
const move = (id, t, x, y = 100) => ({ type: 'move', id, x, y, t });
const up = (id, t, x = 100, y = 100) => ({ type: 'up', id, x, y, t });
const cancel = (id, t) => ({ type: 'cancel', id, x: 100, y: 100, t });

test('the thresholds match the Phase 7 plan', () => {
  assert.equal(HOLD_MS, 450);
  assert.equal(HOLD_SLOP_PX, 6);
  assert.equal(TAP_MS, 250);
  assert.equal(TAP_SLOP_PX, 10);
});

test('one finger held still for the hold time is a hold-pick, whether still down or lifted', () => {
  assert.equal(classifyGesture([down(1, 0)], HOLD_MS), 'hold-pick');
  assert.equal(classifyGesture([down(1, 0), move(1, 200, 104), up(1, 600, 104)]), 'hold-pick');
});

test('a hold is cancelled by moving, lifting early, a second finger or a pointer cancel', () => {
  assert.equal(classifyGesture([down(1, 0)], HOLD_MS - 1), null);
  assert.equal(classifyGesture([down(1, 0), move(1, 100, 100 + HOLD_SLOP_PX)], HOLD_MS), null);
  assert.equal(classifyGesture([down(1, 0), up(1, 120)], HOLD_MS), null);
  assert.equal(classifyGesture([down(1, 0), down(2, 300, 160)], HOLD_MS), null);
  assert.equal(classifyGesture([down(1, 0), cancel(1, 100)], HOLD_MS), null);
});

test('a short one-finger tap is not a gesture, so it paints', () => {
  assert.equal(classifyGesture([down(1, 0), up(1, 90)]), null);
});

test('two fingers down and up together is an undo tap; three is a redo tap', () => {
  assert.equal(classifyGesture([down(1, 0), down(2, 30, 160), up(1, 120), up(2, 140, 160)]), 'two-finger-tap');
  assert.equal(
    classifyGesture([down(1, 0), down(2, 20, 150), down(3, 40, 200), up(2, 150, 150), up(1, 160), up(3, 170, 200)]),
    'three-finger-tap',
  );
});

test('a tap stays a tap at its limits and fails just past them', () => {
  const lastDown = TAP_MS;
  assert.equal(classifyGesture([down(1, 0), down(2, lastDown, 160), up(1, lastDown + TAP_LIFT_MS), up(2, lastDown + 10, 160)]), 'two-finger-tap');
  assert.equal(classifyGesture([down(1, 0), down(2, lastDown + 1, 160), up(1, 300), up(2, 300, 160)]), null);
  assert.equal(classifyGesture([down(1, 0), down(2, 10, 160), up(1, 10 + TAP_LIFT_MS + 1), up(2, 100, 160)]), null);
  assert.equal(classifyGesture([down(1, 0), down(2, 10, 160), move(2, 50, 160 + TAP_SLOP_PX - 1), up(1, 100), up(2, 120, 169)]), 'two-finger-tap');
  assert.equal(classifyGesture([down(1, 0), down(2, 10, 160), move(2, 50, 160 + TAP_SLOP_PX), up(1, 100), up(2, 120, 170)]), null);
});

test('pinches, drags, four-finger taps, cancels and unfinished taps are not taps', () => {
  // Pinch: fingers move apart.
  assert.equal(classifyGesture([down(1, 0, 100), down(2, 20, 200), move(1, 60, 60), move(2, 60, 240), up(1, 150, 60), up(2, 160, 240)]), null);
  // A drawing finger with a second finger landing late.
  assert.equal(classifyGesture([down(1, 0), move(1, 200, 180), down(2, 400, 300), up(2, 450, 300), up(1, 500, 180)]), null);
  assert.equal(
    classifyGesture([down(1, 0), down(2, 10, 140), down(3, 20, 180), down(4, 30, 220), up(1, 100), up(2, 100, 140), up(3, 100, 180), up(4, 100, 220)]),
    null,
  );
  assert.equal(classifyGesture([down(1, 0), down(2, 20, 160), cancel(1, 80), up(2, 100, 160)]), null);
  assert.equal(classifyGesture([down(1, 0), down(2, 20, 160), up(1, 100)]), null);
});

test('malformed input classifies as nothing', () => {
  assert.equal(classifyGesture([]), null);
  assert.equal(classifyGesture(undefined), null);
  assert.equal(classifyGesture([up(1, 0)]), null);
  assert.equal(classifyGesture([down(1, 0), down(1, 10)]), null);
});

// The listener half, driven with a fake frame and a fake clock.
function harness({ enabled = true, holdable = true } = {}) {
  const handlers = {};
  const frame = { addEventListener: (type, fn) => { (handlers[type] ||= []).push(fn); } };
  const canvas = { id: 'canvas' };
  const timers = [];
  const calls = [];
  const api = initTouchGestures({
    frame,
    canvas,
    isEnabled: () => enabled,
    canHoldPick: () => holdable,
    onPick: point => calls.push(['pick', point.clientX, point.clientY]),
    onUndo: () => calls.push(['undo']),
    onRedo: () => calls.push(['redo']),
    cancelStroke: () => calls.push(['cancelStroke']),
    setTimer: (fn, ms) => { const t = { fn, ms, live: true }; timers.push(t); return t; },
    clearTimer: t => { t.live = false; },
  });
  const fire = (type, id, t, x = 100, y = 100, pointerType = 'touch', isPrimary = false) => {
    for (const fn of handlers[type] || []) fn({ type, pointerId: id, pointerType, isPrimary, clientX: x, clientY: y, timeStamp: t, target: canvas });
  };
  const runTimers = () => { for (const t of timers) if (t.live) { t.live = false; t.fn(); } };
  const settle = () => new Promise(resolve => queueMicrotask(resolve));
  return { api, fire, runTimers, settle, calls, timers };
}

test('a held finger picks once, at the touch point', () => {
  const h = harness();
  h.fire('pointerdown', 1, 0, 40, 50);
  h.fire('pointermove', 1, 100, 43, 50);
  h.runTimers();
  assert.deepEqual(h.calls, [['pick', 40, 50]]);
  h.fire('pointerup', 1, 700, 43, 50);
  assert.deepEqual(h.calls, [['pick', 40, 50]]);
});

test('moving, lifting or a second finger stops the hold timer', () => {
  for (const spoil of [
    h => h.fire('pointermove', 1, 100, 100 + HOLD_SLOP_PX),
    h => h.fire('pointerup', 1, 100),
    h => h.fire('pointerdown', 2, 100, 160),
  ]) {
    const h = harness();
    h.fire('pointerdown', 1, 0);
    spoil(h);
    h.runTimers();
    assert.ok(!h.calls.some(c => c[0] === 'pick'), JSON.stringify(h.calls));
  }
});

test('no hold timer for tools that do not take a hold, or with mouse and pen', () => {
  const tool = harness({ holdable: false });
  tool.fire('pointerdown', 1, 0);
  assert.equal(tool.timers.length, 0);
  const pen = harness();
  pen.fire('pointerdown', 1, 0, 100, 100, 'pen');
  assert.equal(pen.timers.length, 0);
});

test('a second finger cancels nothing until the tap is confirmed; then the stroke is cancelled and undo follows the event', async () => {
  const h = harness();
  h.fire('pointerdown', 1, 0, 100, 100, 'touch', true);
  h.fire('pointerdown', 2, 30, 160);
  assert.deepEqual(h.calls, []);
  assert.equal(h.api.multiTouch(), true);
  h.fire('pointerup', 1, 120);
  h.fire('pointerup', 2, 140, 160);
  assert.deepEqual(h.calls, [['cancelStroke']]);
  await h.settle();
  assert.deepEqual(h.calls, [['cancelStroke'], ['undo']]);
  // multiTouch stays true for the finished gesture, then a new gesture clears it.
  assert.equal(h.api.multiTouch(), true);
  h.fire('pointerdown', 3, 400, 100, 100, 'touch', true);
  assert.equal(h.api.multiTouch(), false);
});

test('a primary touch starts a fresh gesture even after a lost pointerup', async () => {
  const h = harness();
  h.fire('pointerdown', 1, 0, 100, 100, 'touch', true);
  h.fire('pointerdown', 2, 10, 160); // finger 2 never reports pointerup
  h.fire('pointerup', 1, 50);
  h.fire('pointerdown', 5, 1000, 100, 100, 'touch', true);
  h.fire('pointerdown', 6, 1020, 160);
  h.fire('pointerup', 5, 1100);
  h.fire('pointerup', 6, 1120, 160);
  await h.settle();
  assert.deepEqual(h.calls, [['cancelStroke'], ['undo']]);
});

test('a three-finger tap redoes', async () => {
  const h = harness();
  h.fire('pointerdown', 1, 0);
  h.fire('pointerdown', 2, 10, 150);
  h.fire('pointerdown', 3, 20, 200);
  for (const id of [1, 2, 3]) h.fire('pointerup', id, 150, id === 1 ? 100 : id === 2 ? 150 : 200);
  await h.settle();
  assert.deepEqual(h.calls, [['cancelStroke'], ['redo']]);
});

test('a second finger landing late during a drag leaves the stroke alone', async () => {
  const h = harness();
  h.fire('pointerdown', 1, 0);
  h.fire('pointermove', 1, 100, 200);
  h.fire('pointerdown', 2, 400, 300);
  h.fire('pointerup', 2, 450, 300);
  h.fire('pointerup', 1, 500, 200);
  await h.settle();
  assert.deepEqual(h.calls, []);
});

test('gestures do nothing while disabled', async () => {
  const h = harness({ enabled: false });
  h.fire('pointerdown', 1, 0);
  h.fire('pointerdown', 2, 30, 160);
  h.fire('pointerup', 1, 120);
  h.fire('pointerup', 2, 140, 160);
  await h.settle();
  assert.equal(h.timers.length, 0);
  assert.deepEqual(h.calls, []);
});
