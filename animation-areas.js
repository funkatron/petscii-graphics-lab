import {reason} from './i18n/catalog.js';
/**
 * Animation areas: the marked cells that Movement or Color animates.
 *
 * An area is `{on, rows}`, saved in a project's animation settings as `motionArea` and `colorArea`.
 * `rows` has one string per picture row and one character per column: `#` marked, `.` not.
 * No area, an area that is off, or one with nothing marked all mean the whole picture.
 * Areas are never changed in place, so snapshots and saved projects can share them.
 */

export const AREA_KEYS = Object.freeze({movement: 'motionArea', color: 'colorArea'});
const MARKED = '#';
const UNMARKED = '.';

/** A flat list of 0/1 cells as an area. */
export function encodeArea(mask, W, H, on = true) {
  const rows = [];
  for (let y = 0; y < H; y++) {
    let row = '';
    for (let x = 0; x < W; x++) row += mask[y * W + x] ? MARKED : UNMARKED;
    rows.push(row);
  }
  return {on, rows};
}

/** An area as a flat list of 0/1 cells. Cells outside the area's own size are 0. */
export function decodeArea(area, W, H) {
  const mask = new Uint8Array(W * H);
  if (!area) return mask;
  for (let y = 0; y < Math.min(H, area.rows.length); y++) {
    const row = area.rows[y];
    for (let x = 0; x < Math.min(W, row.length); x++) mask[y * W + x] = row[x] === MARKED ? 1 : 0;
  }
  return mask;
}

export function rectangleArea({x, y, w, h}, W, H) {
  const mask = new Uint8Array(W * H);
  for (let row = y; row < y + h; row++) mask.fill(1, row * W + x, row * W + x + w);
  return encodeArea(mask, W, H);
}

export function areaHasCells(area) {
  return !!area && area.rows.some((row) => row.includes(MARKED));
}

/** The same marks on a picture of another size: cropped, or extended with unmarked cells. */
export function resizeArea(area, W, H) {
  if (!area || areaFits(area, W, H)) return area;
  return encodeArea(decodeArea(area, W, H), W, H, area.on);
}

function areaFits(area, W, H) {
  return area.rows.length === H && area.rows.every((row) => row.length === W);
}

/** Throws unless `area` is absent or a well-formed area for a W × H picture. */
export function validateArea(area, W, H) {
  if (area === undefined) return;
  const valid = area !== null && typeof area === 'object'
    && typeof area.on === 'boolean'
    && Array.isArray(area.rows)
    && area.rows.every((row) => typeof row === 'string' && /^[#.]*$/.test(row))
    && areaFits(area, W, H);
  if (!valid) throw Error(reason('invalidArea'));
}

/** Groups of marked cells that share an edge, each with its bounding box and cell indexes. */
export function splitAreas(mask, W, H) {
  const seen = new Uint8Array(mask.length);
  const windows = [];
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || seen[start]) continue;
    const members = [];
    const queue = [start];
    seen[start] = 1;
    let left = W;
    let top = H;
    let right = 0;
    let bottom = 0;
    const visit = (index) => {
      if (mask[index] && !seen[index]) {
        seen[index] = 1;
        queue.push(index);
      }
    };
    while (queue.length) {
      const index = queue.pop();
      const x = index % W;
      const y = Math.floor(index / W);
      members.push(index);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      if (x > 0) visit(index - 1);
      if (x < W - 1) visit(index + 1);
      if (y > 0) visit(index - W);
      if (y < H - 1) visit(index + W);
    }
    windows.push({x: left, y: top, w: right - left + 1, h: bottom - top + 1, members});
  }
  return windows;
}

/** Whether one movement plays over the whole picture: no movement area and no further movements. */
export function movesWholePicture(source) {
  return !activeArea(source.motionArea, source.W, source.H) && !source.motionExtras?.length;
}

// Playback asks for the same area on every frame, so each area is worked out once.
const parsedAreas = new WeakMap();

/** `{mask, windows}` for an area that limits animation, or null when the whole picture animates. */
export function activeArea(area, W, H) {
  if (!area?.on || !areaHasCells(area)) return null;
  const known = parsedAreas.get(area);
  if (known && known.W === W && known.H === H) return known.parsed;
  const mask = decodeArea(area, W, H);
  const parsed = mask.includes(1) ? {mask, windows: splitAreas(mask, W, H)} : null;
  parsedAreas.set(area, {W, H, parsed});
  return parsed;
}

/** One window cut out as a small picture of its own. Unmarked cells in its box are empty. */
export function windowSource(source, window) {
  const {x, y, w, h, members} = window;
  const grid = Array(w * h).fill('');
  const inks = Array(w * h).fill(source.colors?.ink ?? 0);
  for (const index of members) {
    const local = windowIndex(window, index, source.W);
    grid[local] = source.grid[index];
    inks[local] = source.inks[index];
  }
  return {...source, W: w, H: h, grid, inks};
}

/** Where a whole-picture cell index sits inside a window's small picture. */
export function windowIndex(window, index, W) {
  return (Math.floor(index / W) - window.y) * window.w + index % W - window.x;
}
