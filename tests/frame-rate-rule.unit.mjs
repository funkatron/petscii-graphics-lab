// The frame-rate rule for native downloads: full rate first; 30 then 20 frames a second only when needed.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {NATIVE_FRAME_RATES, animationCount, animationDelay, animationPlan, firstFrameRateThatFits} from '../animation-frames.js';

// A scroll across 40 columns, eight times in a four-second loop: 200 frames of 20 ms at the editor's timing.
const source = {
  W: 40, H: 25, grid: Array(1000).fill(81), inks: Array(1000).fill(1), colors: {ink: 1, background: 0},
  effect: 'scroll-x', colorEffect: 'none', motionCycles: 8, colorCycles: 1, seconds: 4, events: [],
};
const framesAt = (minFrameMs) => animationCount({...source, minFrameMs});

test('the plan is unchanged unless a download asks for a lower rate', () => {
  assert.equal(animationCount(source), framesAt(undefined));
  assert.equal(animationCount(source), framesAt(20));
  // A request for frames shorter than the editor's is ignored.
  assert.equal(framesAt(5), animationCount(source));
});

test('30 and 20 frames a second make fewer, longer frames over the same loop', () => {
  const [full, thirty, twenty] = NATIVE_FRAME_RATES.map((rate) => ({...source, minFrameMs: rate.minFrameMs}));
  const counts = [full, thirty, twenty].map(animationCount);
  assert.ok(counts[0] > counts[1] && counts[1] > counts[2], counts.join(','));
  for (const [candidate, fps] of [[thirty, 30], [twenty, 20]]) {
    const count = animationCount(candidate);
    assert.ok(count <= source.seconds * fps, `${count} frames at ${fps} a second`);
    assert.ok(animationDelay(0, candidate) >= 1000 / fps - 1e-6, `frames last at least ${1000 / fps} ms`);
    assert.ok(Math.abs(count * animationDelay(0, candidate) - source.seconds * 1000) < 1e-6, 'the loop keeps its length');
    assert.equal(animationPlan(candidate).warning, '');
  }
});

test('full rate is used whenever it fits, and lower rates are not even tried', () => {
  const tried = [];
  const chosen = firstFrameRateThatFits(source, (candidate) => {
    tried.push(animationCount(candidate));
    return {ok: true, frames: animationCount(candidate)};
  });
  assert.equal(chosen.framesPerSecond, null);
  assert.deepEqual(tried, [animationCount(source)]);
});

test('30 frames a second is used only when full rate does not fit, and 20 only when 30 does not', () => {
  const limit = (most) => (candidate) => ({ok: animationCount(candidate) <= most, frames: animationCount(candidate)});
  const thirty = firstFrameRateThatFits(source, limit(framesAt(1000 / 30)));
  assert.equal(thirty.framesPerSecond, 30);
  assert.equal(thirty.frames, framesAt(1000 / 30));
  const twenty = firstFrameRateThatFits(source, limit(framesAt(50)));
  assert.equal(twenty.framesPerSecond, 20);
  assert.equal(twenty.frames, framesAt(50));
});

test('when no rate fits, the full-rate result or error is reported', () => {
  const never = firstFrameRateThatFits(source, (candidate) => ({ok: false, frames: animationCount(candidate)}));
  assert.equal(never.framesPerSecond, null);
  assert.equal(never.frames, animationCount(source));
  assert.throws(() => firstFrameRateThatFits(source, (candidate) => {
    throw Error(`too big at ${animationCount(candidate)}`);
  }), new RegExp(`too big at ${animationCount(source)}`));
});

test('a lower rate that would not remove any frame is skipped', () => {
  const slow = {...source, motionCycles: 1, seconds: 8};
  const tried = [];
  firstFrameRateThatFits(slow, (candidate) => {
    tried.push(candidate.minFrameMs ?? 'full');
    return {ok: false};
  });
  assert.deepEqual(tried, ['full'], `${animationCount(slow)} frames already last longer than 50 ms`);
});

test('an animation that plays late at every rate that can be built uses the lowest of them', () => {
  const late = firstFrameRateThatFits(source, (candidate) => {
    if (animationCount(candidate) > framesAt(1000 / 30)) throw Error('too big');
    return {ok: false, late: true, frames: animationCount(candidate)};
  });
  assert.equal(late.framesPerSecond, 20);
  assert.equal(late.frames, framesAt(50));
});

test('a rate that keeps time is preferred to a higher one that plays late', () => {
  const onTime = framesAt(1000 / 30);
  const chosen = firstFrameRateThatFits(source, (candidate) => ({ok: animationCount(candidate) <= onTime, late: animationCount(candidate) > onTime}));
  assert.equal(chosen.framesPerSecond, 30);
  assert.equal(chosen.late, false);
});
