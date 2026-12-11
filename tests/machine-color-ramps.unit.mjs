// Color effects must use each machine's own palette: VIC numbers on C64 and C128 40-col,
// VDC (RGBI) cousins on C128 80-col, and TED colors on the Plus/4.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {animationCells, animationCount} from '../animation-frames.js';
import {BONFIRE_COLORS} from '../bonfire.js';
import {PLUS4_BONFIRE_RAMP, PLUS4_COLORS, tedIndex} from '../plus4-colors.js';
import {VDC_COLORS, vicInkToVdc} from '../vdc-colors.js';

const W = 16;
const H = 10;
function fire(machine, colorEffect = 'bonfire', ink = 1) {
  const inks = Array(W * H).fill(ink);
  return {W, H, grid: Array(W * H).fill(160), inks, cellColors: inks, colors: {background: 0, border: 0}, machine,
    effect: 'bonfire', colorEffect, seconds: 2, motionCycles: 1, colorCycles: 1};
}
function usedInks(source) {
  const seen = new Set();
  for (let f = 0; f < animationCount(source); f++) {
    const frame = animationCells(f, source);
    frame.cells.forEach((cell, i) => { if (cell !== '') seen.add(frame.inks[i]); });
  }
  return seen;
}
function rgb(hex) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}
// Warm: red is the strongest channel and blue the weakest (white counts as the hottest step).
function warm(hex) {
  const [r, g, b] = rgb(hex);
  return (r >= g && g >= b) || (r === 255 && g === 255 && b === 255);
}

test('C64 and C128 40-col Bonfire use the same VIC fire colors', () => {
  const c64 = usedInks(fire('c64'));
  assert.deepEqual([...usedInks(fire('c128'))].sort(), [...c64].sort());
  assert.ok([...c64].every((ink) => BONFIRE_COLORS.includes(ink)));
});

test('C128 80-col Bonfire maps the fire to VDC red, brown, light red, yellow and white', () => {
  const inks = usedInks(fire('c128-80'));
  const allowed = new Set(BONFIRE_COLORS.map(vicInkToVdc));
  assert.ok([...inks].every((ink) => allowed.has(ink)), [...inks].join(','));
  assert.ok(inks.size >= 4);
  for (const ink of inks) assert.ok(warm(VDC_COLORS[ink][1]), `${VDC_COLORS[ink][0]} is not a fire color`);
});

test('Plus/4 Bonfire uses the TED fire ramp for both color ids', () => {
  assert.deepEqual(PLUS4_BONFIRE_RAMP, [tedIndex(2, 0), tedIndex(2, 1), tedIndex(2, 2), tedIndex(2, 3), tedIndex(8, 3),
    tedIndex(8, 4), tedIndex(8, 5), tedIndex(8, 6), tedIndex(7, 7), tedIndex(8, 7), tedIndex(1, 7)]);
  for (const ramp of PLUS4_BONFIRE_RAMP) assert.ok(warm(PLUS4_COLORS[ramp][1]), PLUS4_COLORS[ramp].join(' '));
  for (const colorEffect of ['plus4-bonfire', 'bonfire']) {
    const inks = usedInks(fire('plus4', colorEffect));
    assert.ok([...inks].every((ink) => PLUS4_BONFIRE_RAMP.includes(ink)), `${colorEffect}: ${[...inks].join(',')}`);
    assert.ok(inks.size >= 8, `${colorEffect} uses ${inks.size} TED fire steps`);
  }
});

test('other C64 color effects use VDC cousins on C128 80-col, not raw VIC numbers', () => {
  // VIC color-glow (brown, orange, red, light red, yellow, white) must stay warm on the VDC.
  const glow = {...fire('c128-80', 'color-glow', 15), effect: 'none'};
  const inks = usedInks(glow);
  for (const ink of inks) assert.ok(warm(VDC_COLORS[ink][1]), `${VDC_COLORS[ink][0]} in color-glow`);
});
