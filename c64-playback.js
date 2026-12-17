/** Which C64/C128 player extras the editor and the MCP preview should request together. */

import {scrollDirection} from './animation-frames.js';
import {backdropBandTable} from './c64-backdrop-bands.js';
import {KALEIDOSCOPE_EFFECT} from './kaleidoscope.js';
import {MACHINE} from './machine-modes.js';

const SCROLL_EFFECTS = new Set(['scroll-x', 'scroll-y', 'scroll-diagonal']);

/**
 * Fine scroll when Scroll is the only animation. Backdrop bands when a VIC field backdrop is playing.
 * Kaleidoscope source when Kaleidoscope is the only animation, for the C64 Kaleidoscope player.
 * Plus/4 and VDC stay on their own exporters. Stills do not request either player.
 */
export function c64PlaybackExtras(source, {moving = false} = {}) {
  const machine = source.machine ?? MACHINE.C64;
  if (machine === MACHINE.PLUS4 || machine === MACHINE.C128_80) return {};
  if (!moving) return {};
  const extras = {};
  const color = source.colorEffect ?? 'none';
  const backdrop = source.backgroundEffect ?? 'none';
  if (SCROLL_EFFECTS.has(source.effect) && color === 'none' && backdrop === 'none') {
    extras.fineScroll = {effect: source.effect, direction: scrollDirection(source)};
  }
  if (source.effect === KALEIDOSCOPE_EFFECT && color === 'none' && backdrop === 'none' && machine === MACHINE.C64) {
    extras.kaleidoscope = {
      grid: source.grid, inks: source.inks, layout: source.kaleidoLayout ?? 'four', mirrorTables: source.mirrorTables,
    };
  }
  if (backdrop === 'field') extras.backdropBands = backdropBandTable(source);
  return extras;
}
