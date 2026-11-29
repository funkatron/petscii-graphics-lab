import test from 'node:test';
import assert from 'node:assert/strict';
import {helpAnchorPlan} from '../editor/help-popovers.js';

test('help sections wrap disclosures and give other blocks a heading', () => {
  assert.equal(helpAnchorPlan('DETAILS'), 'disclosure');
  assert.equal(helpAnchorPlan('FIELDSET'), 'heading');
  assert.equal(helpAnchorPlan('DIV'), 'heading');
});
