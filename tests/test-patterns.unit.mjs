import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import checker from '../scripts/check-test-patterns.cjs';
const {findPatterns, scanSpecs, compare, report, BASELINE_PATH} = checker;

test('browser specs have no more brittle patterns than the baseline', () => {
  const baseline = JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8'));
  const result = compare(baseline, scanSpecs());
  assert.equal(report(result), '', 'Fix the new pattern, or lower the baseline with npm run test:patterns -- --update');
});

test('each brittle pattern is caught, with its line number', () => {
  const sample = [
    "await expect(page.locator('#status')).toContainText('Project loaded');",
    "await expect(page.locator('#status')).not.toHaveText('Saving');",
    'await page.waitForTimeout(1);',
    "JSON.parse(localStorage.getItem('petscii-graphics-project-v3'));",
    "await page.locator('.tool-word').click();",
  ].join('\n');
  assert.deepEqual(findPatterns(sample), {
    statusWording: [1, 2],
    wallClock: [3],
    draftRead: [4],
    classSelector: [5],
  });
});

test('allowed forms are not caught', () => {
  const sample = [
    "await page.locator('.app[data-ready=true]').waitFor();",
    "await expect(page.locator('#status')).toHaveAttribute('data-status-key', 'projectLoaded');",
    "await page.getByRole('button', {name: 'Draw'}).click();",
    "localStorage.removeItem('petscii-graphics-project-v3');",
    "await page.locator('#saveStatus').click();",
  ].join('\n');
  assert.deepEqual(findPatterns(sample), {});
});

test('a rise fails with the file and lines, and a fall asks for a lower baseline', () => {
  const baseline = {statusWording: {}, wallClock: {'a.spec.cjs': 1}, draftRead: {'b.spec.cjs': 2}, classSelector: {}};
  const scan = {'a.spec.cjs': {wallClock: [4, 9]}, 'b.spec.cjs': {draftRead: [3]}};
  const {rises, falls} = compare(baseline, scan);
  assert.deepEqual(rises.map(({name, file, now, lines}) => ({name, file, now, lines})), [{name: 'wallClock', file: 'a.spec.cjs', now: 2, lines: [4, 9]}]);
  assert.deepEqual(falls.map(({name, file, now}) => ({name, file, now})), [{name: 'draftRead', file: 'b.spec.cjs', now: 1}]);
  const message = report({rises, falls});
  assert.match(message, /tests\/a\.spec\.cjs/);
  assert.match(message, /lines: 4, 9/);
  assert.match(message, /--update/);
});
