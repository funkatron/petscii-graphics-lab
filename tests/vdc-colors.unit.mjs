import assert from 'node:assert/strict';
import test from 'node:test';
import {
  VDC_COLORS,
  atlasIdToVdcCell,
  vdcAttr,
  vdcHardwareInk,
  vdcHex,
  vdcInkToVic,
  vdcName,
  vicInkToVdc,
} from '../vdc-colors.js';

test('VDC palette exposes sixteen named RGBI colors', () => {
  assert.equal(VDC_COLORS.length, 16);
  assert.equal(vdcHex(10), '#55ff55');
  assert.equal(vdcName(10), 'Light green');
  assert.equal(vdcHex(-1), '#000000');
});

test('VIC↔VDC cousin map stays in 0–15', () => {
  for (let ink = 0; ink < 16; ink++) {
    const vdc = vicInkToVdc(ink);
    assert.ok(vdc >= 0 && vdc <= 15);
    const vic = vdcInkToVic(vdc);
    assert.ok(vic >= 0 && vic <= 15);
  }
  assert.equal(vicInkToVdc(0), 0);
  assert.equal(vicInkToVdc(1), 15);
});

test('atlasIdToVdcCell packs reverse and bank bits', () => {
  assert.deepEqual(atlasIdToVdcCell(65), {screen: 65, attrHi: 0});
  assert.deepEqual(atlasIdToVdcCell(128), {screen: 0, attrHi: 0x40});
  assert.deepEqual(atlasIdToVdcCell(256 + 65), {screen: 65, attrHi: 0x80});
  assert.deepEqual(atlasIdToVdcCell(256 + 128), {screen: 0, attrHi: 0xc0});
  assert.equal(vdcAttr(14, 0x40), 0x4e);
  assert.throws(() => atlasIdToVdcCell(512), /Invalid/);
  assert.throws(() => vdcAttr(16), /Invalid/);
});

// The chip's own color numbers 0-15, from VICE (data/C128/vdc_deft.vpl and src/vdc/vdc-color.c). Intensity is the
// lowest bit, so each color sits beside its bright version. The names match https://c128lib.github.io/Reference/Vdc.
const VICE_VDC_COLORS = [
  '#000000', '#555555', '#0000aa', '#5555ff', '#00aa00', '#55ff55', '#00aaaa', '#55ffff',
  '#aa0000', '#ff5555', '#aa00aa', '#ff55ff', '#aa5500', '#ffff55', '#aaaaaa', '#ffffff',
];

test('each drawing color becomes the VDC color number that shows it', () => {
  for (let ink = 0; ink < 16; ink++) assert.equal(VICE_VDC_COLORS[vdcHardwareInk(ink)], vdcHex(ink), vdcName(ink));
  for (const ink of [-1, 16, 1.5]) assert.throws(() => vdcHardwareInk(ink), /Invalid/);
});
