// The three questions platform/device.js answers, for every device people use.
import test from 'node:test';
import assert from 'node:assert/strict';
import devicesModule from './devices.cjs';
import { hasAppleKeyboard, isAppleTouchDevice, usesTouch } from '../platform/device.js';

const { DEVICES } = devicesModule;
// coarse: whether the browser's main pointer is a finger.
const EXPECTED = {
  ipad: { coarse: true, appleTouch: true, touch: true, appleKeyboard: true },
  ipadAsMac: { coarse: true, appleTouch: true, touch: true, appleKeyboard: true },
  ipadApp: { coarse: true, appleTouch: true, touch: true, appleKeyboard: true },
  iphone: { coarse: true, appleTouch: true, touch: true, appleKeyboard: true },
  mac: { coarse: false, appleTouch: false, touch: false, appleKeyboard: true },
  macApp: { coarse: false, appleTouch: false, touch: false, appleKeyboard: true },
  windows: { coarse: false, appleTouch: false, touch: false, appleKeyboard: false },
  windowsTouch: { coarse: false, appleTouch: false, touch: false, appleKeyboard: false },
  windowsApp: { coarse: false, appleTouch: false, touch: false, appleKeyboard: false },
  linux: { coarse: false, appleTouch: false, touch: false, appleKeyboard: false },
};

test('every described device has an expected answer', () => {
  assert.deepEqual(Object.keys(EXPECTED).sort(), Object.keys(DEVICES).sort());
});

for (const [name, { coarse, ...answers }] of Object.entries(EXPECTED)) {
  test(`${name}: iPad or iPhone, touch or mouse, Apple keyboard or not`, () => {
    const nav = DEVICES[name];
    assert.deepEqual({
      appleTouch: isAppleTouchDevice(nav),
      touch: usesTouch(nav, coarse),
      appleKeyboard: hasAppleKeyboard(nav),
    }, answers);
  });
}

test('an iPad counts as touch even when a trackpad is its main pointer', () => {
  assert.equal(usesTouch(DEVICES.ipad, false), true);
  assert.equal(usesTouch(DEVICES.ipadAsMac, false), true);
});

test('a Windows laptop used as a tablet counts as touch while its main pointer is a finger', () => {
  assert.equal(usesTouch(DEVICES.windowsTouch, true), true);
});

test('a browser that says nothing about itself is a computer with a mouse and no Apple keyboard', () => {
  assert.equal(isAppleTouchDevice(), false);
  assert.equal(usesTouch(), false);
  assert.equal(hasAppleKeyboard(), false);
});
