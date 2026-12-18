#!/usr/bin/env node
// Counts brittle-test patterns in tests/*.spec.cjs and compares them with
// tests/test-patterns-baseline.json. A count that rises fails the check, so
// no new brittle test can land. A count that falls also fails, until the
// baseline is lowered with --update, so progress is recorded in the same PR.
// The rules behind each pattern are in AGENTS.md (Testing, Brittle tests)
// and docs/brittle-test-plan.md.
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const TESTS_DIR = path.join(ROOT, 'tests');
const BASELINE_PATH = path.join(TESTS_DIR, 'test-patterns-baseline.json');
const SPEC_SUFFIX = '.spec.cjs';

const PATTERNS = Object.freeze({
  statusWording: {
    rule: 'Checks the wording of #status. Check a status key, an event, or a file instead.',
    regex: /#status['"`]\)\)(?:\.not)?\.(?:toContainText|toHaveText)\(/g,
  },
  wallClock: {
    rule: 'Waits on the wall clock. Wait for a condition, or use page.clock.',
    regex: /\bwaitForTimeout\(/g,
  },
  draftRead: {
    rule: 'Reads the autosave draft, which is written on its own schedule. Check a downloaded file instead.',
    regex: /getItem\(\s*['"`]petscii-graphics-project-v3['"`]\s*\)/g,
  },
  classSelector: {
    rule: 'Selects by CSS class. Select by role, label or test id.',
    regex: /locator\(\s*['"`]\.(?!app\[data-ready)/g,
  },
});

function findPatterns(text) {
  const found = {};
  const lines = text.split('\n');
  for (const [name, {regex}] of Object.entries(PATTERNS)) {
    const hits = [];
    lines.forEach((line, index) => {
      const count = (line.match(regex) || []).length;
      for (let i = 0; i < count; i++) hits.push(index + 1);
    });
    if (hits.length) found[name] = hits;
  }
  return found;
}

function scanSpecs(dir = TESTS_DIR) {
  const result = {};
  for (const file of fs.readdirSync(dir).filter(name => name.endsWith(SPEC_SUFFIX)).sort()) {
    const found = findPatterns(fs.readFileSync(path.join(dir, file), 'utf8'));
    if (Object.keys(found).length) result[file] = found;
  }
  return result;
}

function toCounts(scan) {
  const counts = {};
  for (const name of Object.keys(PATTERNS)) counts[name] = {};
  for (const [file, found] of Object.entries(scan)) {
    for (const [name, lines] of Object.entries(found)) counts[name][file] = lines.length;
  }
  return counts;
}

function compare(baseline, scan) {
  const current = toCounts(scan);
  const rises = [];
  const falls = [];
  for (const name of Object.keys(PATTERNS)) {
    const before = baseline[name] || {};
    const after = current[name];
    for (const file of new Set([...Object.keys(before), ...Object.keys(after)])) {
      const was = before[file] || 0;
      const now = after[file] || 0;
      if (now > was) rises.push({name, file, was, now, lines: scan[file][name]});
      else if (now < was) falls.push({name, file, was, now});
    }
  }
  return {rises, falls, current};
}

function report({rises, falls}) {
  const out = [];
  for (const {name, file, was, now, lines} of rises) {
    out.push(`${name}: tests/${file} rose from ${was} to ${now}. ${PATTERNS[name].rule}`);
    out.push(`  lines: ${lines.join(', ')}`);
  }
  for (const {name, file, was, now} of falls) {
    out.push(`${name}: tests/${file} fell from ${was} to ${now}. Lower the baseline in this PR: npm run test:patterns -- --update`);
  }
  return out.join('\n');
}

function main(argv) {
  const scan = scanSpecs();
  if (argv.includes('--update')) {
    fs.writeFileSync(BASELINE_PATH, JSON.stringify(toCounts(scan), null, 2) + '\n');
    console.log(`Wrote ${path.relative(ROOT, BASELINE_PATH)}`);
    return 0;
  }
  const baseline = JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8'));
  const result = compare(baseline, scan);
  if (!result.rises.length && !result.falls.length) {
    console.log('Brittle-test patterns match the baseline.');
    return 0;
  }
  console.error(report(result));
  return 1;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));

module.exports = {PATTERNS, findPatterns, scanSpecs, toCounts, compare, report, BASELINE_PATH};
