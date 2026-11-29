import test from 'node:test';
import assert from 'node:assert/strict';
import {BUILD_INFO} from '../build-info.js';
import {buildStampLabel} from '../build-stamp.js';

test('the committed build stamp is not a published build', () => {
  assert.equal(BUILD_INFO.published, false);
  assert.equal(buildStampLabel(BUILD_INFO), 'Not a published build');
  assert.equal(buildStampLabel({published: true, sha: '', utc: ''}), 'Not a published build');
  assert.equal(
    buildStampLabel({published: true, sha: 'abc1234', utc: '2026-11-29T00:00:00Z'}),
    'Published 2026-11-29T00:00:00Z · abc1234',
  );
});
