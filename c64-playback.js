/** Which C64/C128 player extras the editor and the MCP preview should request together. */

import {activeArea} from './animation-areas.js';
import {scrollDirection} from './animation-frames.js';
import {backdropBandTable} from './c64-backdrop-bands.js';
import {KALEIDOSCOPE_EFFECT} from './kaleidoscope.js';
import {MACHINE} from './machine-modes.js';
import {SCREEN_MELT_EFFECT} from './screen-melt.js';

const SCROLL_EFFECTS = new Set(['scroll-x', 'scroll-y', 'scroll-diagonal']);

/**
 * Fine scroll when Scroll is the only animation. Backdrop bands when a VIC field backdrop is playing.
 * Kaleidoscope source when Kaleidoscope is the only animation, for the C64 Kaleidoscope player;
 * likewise the Screen melt source for the C64 Screen melt player.
 * Movement limited to an area plays sampled frames: these players move the whole screen.
 * Plus/4 and VDC stay on their own exporters. Stills do not request either player.
 */
export function c64PlaybackExtras(source, {moving = false} = {}) {
  const machine = source.machine ?? MACHINE.C64;
  if (machine === MACHINE.PLUS4 || machine === MACHINE.C128_80) return {};
  if (!moving) return {};
  const extras = {};
  const color = source.colorEffect ?? 'none';
  const backdrop = source.backgroundEffect ?? 'none';
  const wholePicture = !activeArea(source.motionArea, source.W, source.H);
  if (wholePicture && SCROLL_EFFECTS.has(source.effect) && color === 'none' && backdrop === 'none') {
    extras.fineScroll = {effect: source.effect, direction: scrollDirection(source)};
  }
  if (wholePicture && source.effect === KALEIDOSCOPE_EFFECT && color === 'none' && backdrop === 'none' && machine === MACHINE.C64) {
    extras.kaleidoscope = {
      grid: source.grid, inks: source.inks, layout: source.kaleidoLayout ?? 'four', mirrorTables: source.mirrorTables,
    };
  }
  if (wholePicture && source.effect === SCREEN_MELT_EFFECT && color === 'none' && backdrop === 'none' && machine === MACHINE.C64) {
    extras.melt = {grid: source.grid, inks: source.inks};
  }
  if (backdrop === 'field') extras.backdropBands = backdropBandTable(source);
  return extras;
}
