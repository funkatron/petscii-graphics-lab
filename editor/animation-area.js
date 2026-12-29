/**
 * Marking where Movement and Color animate (docs/selective-animation-plan.md).
 *
 * The animation tray's "Plays in" group turns an area on or off for the chosen effect. Marking takes over the
 * canvas and covers the top strip with its own bar, so nothing changes size. Areas are immutable
 * (animation-areas.js): every edit replaces one, which keeps Undo snapshots cheap and correct.
 *
 * Movement and Color can each have up to four effects, each with its own settings and area
 * (docs/area-effects-plan.md). The tray's controls show one of each, the open one; this module keeps
 * the settings of the others and swaps them in when a row of the tray's list is chosen.
 */
import {
  AREA_KEYS, activeArea, areaHasCells, decodeArea, encodeArea, rectangleArea, resizeArea,
} from '../animation-areas.js';
import { COLOR_FIELDS, MAX_EXTRA_EFFECTS, MOVEMENT_FIELDS, withoutColor, withoutMovement } from '../project-validation.js';
import { normalizeSelectionRect } from './drawing-tools.js';
import { t } from '../i18n/catalog.js';

// All words of this feature, from the language catalogs (i18n/en/ui.js, keys starting with "area.").
const area = (key, values) => t('ui', 'area.' + key, values);
const both = (key) => ({ movement: area(key + '.movement'), color: area(key + '.color') });
const KIND_NAMES = Object.freeze(both('kind'));
export const AREA_TEXT = Object.freeze({
  add: area('row.add'),
  barTitle: both('barTitle'),
  cell: (column, row) => area('cell', { column, row }),
  // The marked area has a label once it has cells, so only then can the hint mention dragging it.
  hintWithMove: (hint) => area('hint.withMove', { hint }),
  hint: {
    box: { add: area('hint.box.add'), remove: area('hint.box.remove') },
    brush: { add: area('hint.brush.add'), remove: area('hint.brush.remove') },
  },
});

const OTHER_KIND = Object.freeze({ movement: 'color', color: 'movement' });
// The tray's list has four rows for each kind: movementKey1 to 4 and colorKey1 to 4.
const effectKeys = (kind) => Array.from({ length: MAX_EXTRA_EFFECTS + 1 }, (_, index) => kind + 'Key' + (index + 1));
/** What differs between the two lists of effects: their settings and where a project saves them. */
const EFFECT_KINDS = Object.freeze({
  movement: { fieldNames: MOVEMENT_FIELDS, effectKey: 'effect', extrasKey: 'motionExtras' },
  color: { fieldNames: COLOR_FIELDS, effectKey: 'colorEffect', extrasKey: 'colorExtras' },
});
const KINDS = Object.freeze(Object.keys(EFFECT_KINDS));
const DIM_AROUND_AREA = 'rgba(11,18,40,.86)';
const DIM_WITHOUT_AREA = 'rgba(11,18,40,.3)';
const OUTLINE_DARK = '#0b1228';
// One color for each effect, by its place in the tray's list: its row's small map, and, while another
// area is marked, its outline, label and fill on the canvas. None is near the accent orange, which means "live now". Labels and the solid or
// dashed line say the same without color.
const AREA_COLORS = Object.freeze({
  movement: Object.freeze(['#6cc7ff', '#5fe3a6', '#aaa4ff', '#c3e35a']),
  color: Object.freeze(['#ff9ad5', '#ffe066', '#e3a6ff', '#ff9c94']),
});
// The area being changed is white, with a heavier line and a solid label, so color always means another effect.
const MARKED_COLOR = '#ffffff';
const FILL_MARKED = .2;
const LINE_MARKED = 4;
const LINE_OTHER = 2;
const LINE_OTHER_ALPHA = .6;
const FILL_OTHER = .14;
// A label is a tab on its area: the area's fill, over a dark backing that keeps its words readable.
const LABEL_BACKING = 'rgba(11,18,40,.8)';
const FILL_LABEL = .2;
// Label sizes in CSS pixels. The marked area's label is a handle, so it is taller and carries a move mark.
const LABEL_HEIGHT = 20;
const HANDLE_HEIGHT = 28;
const MOVE_MARK_SIZE = 14;
const LABEL_TARGET = 44; // The smallest touch target, however small the label is drawn.
// A row's map of an effect that plays over the whole picture: its frame, as a part of the shorter side, and its fill.
const MAP_FRAME = .08;
const MAP_WHOLE_ALPHA = .35;
const ARROW_STEPS = Object.freeze({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] });

/** Marks or unmarks every cell on the straight run from one cell to another. */
export function markRun(mask, from, to, W, value) {
  const steps = Math.max(Math.abs(to[0] - from[0]), Math.abs(to[1] - from[1]), 1);
  for (let step = 0; step <= steps; step++) {
    const x = Math.round(from[0] + (to[0] - from[0]) * step / steps);
    const y = Math.round(from[1] + (to[1] - from[1]) * step / steps);
    mask[y * W + x] = value;
  }
}

/** The smallest box around the marked cells, or null when none is marked. */
export function maskBounds(mask, W, H) {
  let bounds = null;
  for (let i = 0; i < W * H; i++) {
    if (!mask[i]) continue;
    const x = i % W;
    const y = Math.floor(i / W);
    bounds = bounds
      ? { left: Math.min(bounds.left, x), top: bounds.top, right: Math.max(bounds.right, x), bottom: y }
      : { left: x, top: y, right: x, bottom: y };
  }
  return bounds;
}

/** The shift nearest to the one asked for that keeps the box inside the picture. */
export function clampShift(bounds, W, H, dx, dy) {
  const within = (value, low, high) => Math.max(low, Math.min(high, value));
  return [within(dx, -bounds.left, W - 1 - bounds.right), within(dy, -bounds.top, H - 1 - bounds.bottom)];
}

/** A new mask with every marked cell moved, as far as the picture's edges allow. */
export function shiftMask(mask, W, H, dx, dy) {
  const shifted = new Uint8Array(W * H);
  const bounds = maskBounds(mask, W, H);
  if (!bounds) return shifted;
  const [stepX, stepY] = clampShift(bounds, W, H, dx, dy);
  mask.forEach((marked, i) => { if (marked) shifted[i + stepY * W + stepX] = 1; });
  return shifted;
}

/**
 * The label under a point, or null. A label drawn there comes first; then one whose touch target, at least
 * `minSize` each way around its middle, reaches the point. The marked area's label (`main`) wins a tie.
 */
export function labelAt(places, x, y, minSize) {
  const reaches = (place, size) => Math.abs(x - place.x - place.width / 2) <= Math.max(place.width, size) / 2
    && Math.abs(y - place.y - place.height / 2) <= Math.max(place.height, size) / 2;
  for (const size of [0, minSize]) {
    const hits = places.filter((place) => reaches(place, size));
    if (hits.length) return hits.find((place) => place.main) ?? hits[0];
  }
  return null;
}

/**
 * @param {object} options
 * @param {(id: string) => HTMLElement} options.$
 * @param {HTMLCanvasElement} options.canvas
 * @param {() => {W: number, H: number}} options.getSize
 * @param {() => ({x: number, y: number, w: number, h: number} | null)} options.getSelection
 * @param {(event: PointerEvent) => [number, number]} options.cellFromEvent
 * @param {() => boolean} options.isPanning  Two fingers are moving the canvas.
 * @param {() => string} options.getKind  The kind of effect chosen in the tray: movement, color or backdrop.
 * @param {(kind: string) => void} options.showKind  Chooses a kind and shows its settings.
 * @param {() => boolean} options.isTrayOpen
 * @param {() => void} options.remember  Records one Undo step before a change.
 * @param {() => void} options.onChange  An area changed: save, and refresh the settings and the canvas.
 * @param {(kind: string) => void} options.onStart  Marking began.
 * @param {(empty: boolean) => void} options.onFinish  Marking ended; `empty` when nothing is marked.
 * @param {() => void} options.redraw
 * @param {() => object} options.readControls  The settings in the tray's controls.
 * @param {(kind: string, fields: object) => void} options.writeEffect  Puts one movement's or color effect's settings into the tray's controls.
 * @param {(kind: string, fields: object) => string} options.effectName  An effect's name, for its row.
 * @param {(kind: string, moved: number) => void} options.onEffectRemoved  An effect was removed; `moved` later ones took lower numbers.
 */
export function initAnimationAreas({
  $, canvas, getSize, getSelection, cellFromEvent, isPanning, getKind, showKind, isTrayOpen, remember, onChange, onStart, onFinish, redraw,
  readControls, writeEffect, effectName, onEffectRemoved,
}) {
  /**
   * Effects 1 to 4 of one kind. `fields` is null for the open one: its settings are in the tray's controls.
   * Only the last may be empty (effect None): the one a person is about to set up.
   */
  function effectList(kind) {
    const { fieldNames, effectKey } = EFFECT_KINDS[kind];
    const pick = (settings) => Object.fromEntries(fieldNames.filter((key) => settings[key] !== undefined).map((key) => [key, settings[key]]));
    const list = {
      items: [{ fields: null, area: null }],
      open: 0,
      lastPlayed: null, // {index, fields}: the open effect as last read while it played something.
      none: Object.freeze({ [effectKey]: 'none' }),
      pick,
      fieldsOf: (index) => list.items[index].fields ?? pick(readControls()),
      plays: (index) => list.fieldsOf(index)[effectKey] !== 'none',
      count: () => list.items.filter((_, index) => list.plays(index)).length,
    };
    return list;
  }
  const lists = { movement: effectList('movement'), color: effectList('color') };
  const openArea = (kind) => ({
    get() { return lists[kind].items[lists[kind].open].area; },
    set(next) { lists[kind].items[lists[kind].open] = { ...lists[kind].items[lists[kind].open], area: next }; },
  });
  const areas = Object.defineProperties({}, { movement: openArea('movement'), color: openArea('color') });

  /** Shows another effect in the controls. An empty one left behind is forgotten. */
  function openAt(kind, index) {
    const list = lists[kind];
    list.items[list.open] = { ...list.items[list.open], fields: list.fieldsOf(list.open) };
    if (list.open > 0 && !list.plays(list.open)) {
      list.items.splice(list.open, 1);
      if (index > list.open) index -= 1;
    }
    if (index === list.items.length) list.items.push({ fields: list.none, area: null });
    show(kind, index);
  }
  /** Replay draws the whole picture's strokes, so only the first movement offers it. */
  function offerReplay() {
    const replay = $('animationEffect').querySelector('option[value=replay]');
    if (replay) replay.disabled = lists.movement.open > 0;
  }
  function show(kind, index) {
    const list = lists[kind];
    list.open = index;
    offerReplay();
    writeEffect(kind, list.items[index].fields);
    list.items[index] = { ...list.items[index], fields: null };
  }
  /** Takes the open effect out; later ones take lower numbers. The first keeps its key. */
  function removeOpen(kind, { announce = true } = {}) {
    const list = lists[kind];
    const moved = list.items.length - 1 - list.open;
    if (list.items.length === 1) {
      list.items = [{ fields: null, area: null }];
      return;
    }
    // The controls already say None. Put the effect back for a moment so Undo can return it.
    if (list.lastPlayed?.index === list.open) {
      writeEffect(kind, list.lastPlayed.fields);
      remember();
    }
    list.lastPlayed = null;
    list.items.splice(list.open, 1);
    if (list.open === list.items.length) list.items.push({ fields: list.none, area: null });
    show(kind, list.open);
    if (moved && announce) onEffectRemoved(kind, moved);
  }
  const fitted = { movement: null, color: null };
  let marking = null; // The kind being marked, or null.
  let shape = 'box';
  let mode = 'add';
  // {id, from, to, mask}: a pointer drag, or a keyboard box with id 'keyboard'. `base` is the area as it was
  // when its label was picked up to move it; `label` is another area's label, pressed to edit that area.
  let drag = null;
  let labelPlaces = []; // Where the last paint drew each label, in canvas pixels: {kind, index, main, color, x, y, width, height}.
  let cursor = null; // Keyboard cell; shown once an arrow key is used.

  // Any command that changes the picture's size leaves areas to be cropped or extended here.
  function areaOf(kind) {
    const area = areas[kind];
    const { W, H } = getSize();
    const known = fitted[kind];
    if (!known || known.from !== area || known.W !== W || known.H !== H) {
      fitted[kind] = { from: area, W, H, area: resizeArea(area, W, H) };
    }
    return fitted[kind].area;
  }
  const limits = (kind) => {
    const { W, H } = getSize();
    return activeArea(areaOf(kind), W, H);
  };
  const maskOf = (kind) => {
    const { W, H } = getSize();
    return decodeArea(areaOf(kind), W, H);
  };

  function replace(kind, area) {
    remember();
    areas[kind] = areaHasCells(area) ? area : null;
    onChange();
  }

  function commitMask(mask) {
    const { W, H } = getSize();
    const before = maskOf(marking);
    if (before.every((marked, i) => marked === mask[i])) redraw();
    else replace(marking, encodeArea(mask, W, H));
  }

  /** The marks as they would be if the drag ended now. */
  function draftMask() {
    if (!drag) return maskOf(marking);
    if (drag.mask) return drag.mask;
    const { W, H } = getSize();
    const mask = maskOf(marking);
    const box = decodeArea(rectangleArea(normalizeSelectionRect(drag.from, drag.to), W, H), W, H);
    box.forEach((inside, i) => { if (inside) mask[i] = mode === 'add' ? 1 : 0; });
    return mask;
  }

  function startDrag(id, cell) {
    drag = { id, from: cell, to: cell, mask: null };
    if (shape === 'brush') {
      drag.mask = maskOf(marking);
      extendDrag(cell);
    } else redraw();
  }
  /** Picks up the marked area by its label. */
  function startMove(id, cell) {
    const base = maskOf(marking);
    drag = { id, from: cell, to: cell, base, mask: base };
    redraw();
  }
  function extendDrag(cell) {
    const { W, H } = getSize();
    if (drag.base) drag.mask = shiftMask(drag.base, W, H, cell[0] - drag.from[0], cell[1] - drag.from[1]);
    else if (drag.mask) markRun(drag.mask, drag.to, cell, W, mode === 'add' ? 1 : 0);
    drag.to = cell;
    redraw();
  }
  function endDrag() {
    const mask = draftMask();
    drag = null;
    commitMask(mask);
  }
  function cancelDrag() {
    if (!drag) return;
    const { id } = drag;
    drag = null;
    if (typeof id === 'number' && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    redraw();
  }

  function start(kind) {
    marking = kind;
    drag = null;
    cursor = null;
    onStart(kind);
    sync();
    redraw();
    canvas.focus({ preventScroll: true });
  }
  /**
   * A further effect cannot play over the whole picture, so when marking leaves it without an area it goes.
   * Returns whether it went.
   */
  function dropUnmarkedFurther() {
    if (lists[marking].open === 0 || areaHasCells(areaOf(marking))) return false;
    writeEffect(marking, lists[marking].none);
    removeOpen(marking);
    return true;
  }
  /** Marks another effect's area instead, without leaving marking. */
  function switchTo({ kind, index }) {
    const left = { kind: marking, index: lists[marking].open };
    const dropped = dropUnmarkedFurther();
    openAt(kind, dropped && kind === left.kind && index > left.index ? index - 1 : index);
    marking = kind;
    cursor = null;
    showKind(kind);
    onChange();
  }
  function finish() {
    if (!marking) return;
    cancelDrag();
    const empty = !areaHasCells(areaOf(marking));
    dropUnmarkedFurther();
    marking = null;
    showLabelUnder(null);
    onFinish(empty);
    sync();
    redraw();
    const key = $(empty ? 'areaPart' : 'areaChange');
    // A further effect that was not kept has no settings to return to.
    (key.closest('[hidden]') ? $('effectList').querySelector('[aria-pressed=true]') : key).focus({ preventScroll: true });
  }

  function usePart(kind) {
    const area = areaOf(kind);
    const selection = getSelection();
    const { W, H } = getSize();
    if (area?.on) return;
    if (area) replace(kind, { ...area, on: true });
    else if (selection) replace(kind, rectangleArea(selection, W, H));
    else start(kind);
  }

  /** The small picture on a row: the cells its effect plays in. Null marks the whole picture. */
  function drawMap(map, marks, color) {
    const { W, H } = getSize();
    if (map.width !== W) map.width = W;
    if (map.height !== H) map.height = H;
    const mapContext = map.getContext('2d');
    mapContext.clearRect(0, 0, W, H);
    mapContext.fillStyle = color;
    if (!marks) {
      // A framed, faint fill: a solid block would read as an ink swatch, and a bare frame as a marked border.
      const edge = Math.max(1, Math.round(Math.min(W, H) * MAP_FRAME));
      mapContext.globalAlpha = MAP_WHOLE_ALPHA;
      mapContext.fillRect(0, 0, W, H);
      mapContext.globalAlpha = 1;
      for (const side of [[0, 0, W, edge], [0, H - edge, W, edge], [0, 0, edge, H], [W - edge, 0, edge, H]]) mapContext.fillRect(...side);
    } else marks.forEach((marked, i) => { if (marked) mapContext.fillRect(i % W, Math.floor(i / W), 1, 1); });
  }

  /** One effect's row: its area and name, or the way to add one. */
  function syncRow(kind, index, count) {
    const { W, H } = getSize();
    const list = lists[kind];
    const row = $(effectKeys(kind)[index]);
    const used = index < list.items.length && list.plays(index);
    const open = index === list.open;
    const chosen = open && getKind() === kind;
    // The row after the last effect adds one. Later rows keep their place but show nothing.
    const adds = !used && !chosen;
    const name = used ? effectName(kind, list.fieldsOf(index)) : area((adds ? 'card.add.' : 'card.none.') + kind);
    const limit = used ? (open ? limits(kind) : activeArea(resizeArea(list.items[index].area, W, H), W, H)) : null;
    row.classList.toggle('used', used);
    row.classList.toggle('adds', adds);
    row.classList.toggle('spare', index > count);
    row.disabled = index > count;
    row.setAttribute('aria-pressed', String(chosen));
    row.querySelector('.effect-row-name').textContent = adds ? AREA_TEXT.add : name;
    row.setAttribute('aria-label', used
      ? area('effectKey.used.' + kind, { number: index + 1, name })
      : area('effectKey.empty.' + kind, { number: index + 1, name }));
    drawMap(row.querySelector('.area-map'), limit?.mask ?? null, AREA_COLORS[kind][index]);
  }

  const press = (id, on) => $(id).setAttribute('aria-pressed', String(on));

  function sync() {
    for (const kind of KINDS) {
      const count = lists[kind].count();
      effectKeys(kind).forEach((_, index) => syncRow(kind, index, count));
    }
    const kind = AREA_KEYS[getKind()] ? getKind() : null;
    if (kind) {
      const part = !!limits(kind);
      press('areaWhole', !part);
      press('areaPart', part);
      $('areaChange').disabled = !part;
      // Only the first effect of a kind can cover the whole picture.
      $('areaWhole').disabled = lists[kind].open > 0;
    }

    // The list was made for the areas as they were.
    if ($('areaCopyPopover').matches(':popover-open')) $('areaCopyPopover').hidePopover();
    $('areaBar').hidden = !marking;
    if (!marking) return;
    press('areaBox', shape === 'box');
    press('areaBrush', shape === 'brush');
    press('areaAdd', mode === 'add');
    press('areaRemove', mode === 'remove');
    $('areaBarTitle').textContent = AREA_TEXT.barTitle[marking];
    const marked = areaHasCells(areaOf(marking));
    const hint = marked ? AREA_TEXT.hintWithMove(AREA_TEXT.hint[shape][mode]) : AREA_TEXT.hint[shape][mode];
    if ($('areaBarHint').textContent !== hint) $('areaBarHint').textContent = hint;
    $('areaCopy').disabled = !otherAreas().length;
    $('areaClear').disabled = !marked;
  }

  /** An effect's name for its label and its row in the Copy list; the kind alone where that is enough. */
  const nameOf = (kind, index) => (lists[kind].plays(index)
    ? area('kindNamed', { kind: KIND_NAMES[kind], name: effectName(kind, lists[kind].fieldsOf(index)) })
    : KIND_NAMES[kind]);

  /** Every area with cells except the one being marked, in the order of the tray's list. */
  function otherAreas() {
    const { W, H } = getSize();
    return KINDS.flatMap((kind) => lists[kind].items.map((item, index) => ({
      kind, index, area: index === lists[kind].open ? areaOf(kind) : resizeArea(item.area, W, H),
    }))).filter(({ kind, index, area: cells }) => areaHasCells(cells) && !(kind === marking && index === lists[kind].open));
  }

  function buildCopyList() {
    const { W, H } = getSize();
    $('areaCopyPopover').replaceChildren(...otherAreas().map(({ kind, index, area: cells }) => {
      const choice = document.createElement('button');
      choice.type = 'button';
      choice.className = 'zoom-choice';
      const map = document.createElement('canvas');
      map.className = 'area-map';
      map.setAttribute('aria-hidden', 'true');
      drawMap(map, decodeArea(cells, W, H), AREA_COLORS[kind][index]);
      const name = document.createElement('span');
      name.textContent = nameOf(kind, index);
      choice.append(map, name);
      choice.onclick = () => {
        $('areaCopyPopover').hidePopover();
        replace(marking, { ...cells, on: true });
        $('areaCopy').focus({ preventScroll: true });
      };
      return choice;
    }));
  }
  /** Under its key, kept inside the window. */
  function placeCopyList() {
    const list = $('areaCopyPopover');
    const key = $('areaCopy').getBoundingClientRect();
    list.style.left = Math.max(8, Math.min(key.left, innerWidth - list.offsetWidth - 8)) + 'px';
    list.style.top = key.bottom + 6 + 'px';
  }

  /** The line around an area's cells, as a path. */
  function edgesOf(mask) {
    const { W, H } = getSize();
    const cellW = canvas.width / W;
    const cellH = canvas.height / H;
    const edges = new Path2D();
    const side = (x0, y0, x1, y1) => { edges.moveTo(x0 * cellW, y0 * cellH); edges.lineTo(x1 * cellW, y1 * cellH); };
    mask.forEach((marked, i) => {
      if (!marked) return;
      const x = i % W;
      const y = Math.floor(i / W);
      if (y === 0 || !mask[i - W]) side(x, y, x + 1, y);
      if (y === H - 1 || !mask[i + W]) side(x, y + 1, x + 1, y + 1);
      if (x === 0 || !mask[i - 1]) side(x, y, x, y + 1);
      if (x === W - 1 || !mask[i + 1]) side(x + 1, y, x + 1, y + 1);
    });
    return edges;
  }
  /** Draws areas' lines: a dark casing under them all, then solid lines, then dashed, so two on one edge both show. */
  function outline(ctx, drawn, width = LINE_OTHER) {
    const scale = canvas.width / (canvas.clientWidth || canvas.width);
    const lines = drawn.map(({ kind, color, mask }) => ({ edges: edgesOf(mask), color, dashed: kind === 'color' }));
    ctx.save();
    ctx.lineCap = 'square';
    ctx.strokeStyle = OUTLINE_DARK;
    ctx.lineWidth = 2 * width * scale;
    for (const { edges } of lines) ctx.stroke(edges);
    ctx.lineWidth = width * scale;
    for (const line of [...lines.filter(({ dashed }) => !dashed), ...lines.filter(({ dashed }) => dashed)]) {
      ctx.lineCap = line.dashed ? 'butt' : 'square';
      ctx.setLineDash(line.dashed ? [7 * scale, 5 * scale] : []);
      ctx.strokeStyle = line.color;
      ctx.stroke(line.edges);
    }
    ctx.restore();
  }

  /** Four arrows from one middle: this can be dragged any way. */
  function drawMoveMark(ctx, middleX, middleY, scale) {
    const reach = MOVE_MARK_SIZE / 2 * scale;
    const head = 2.5 * scale;
    ctx.save();
    ctx.strokeStyle = OUTLINE_DARK;
    ctx.lineWidth = 1.5 * scale;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (const [dx, dy] of Object.values(ARROW_STEPS)) {
      const tipX = middleX + dx * reach;
      const tipY = middleY + dy * reach;
      ctx.moveTo(middleX, middleY);
      ctx.lineTo(tipX, tipY);
      ctx.moveTo(tipX - (dx + dy) * head, tipY - (dy + dx) * head);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(tipX - (dx - dy) * head, tipY - (dy - dx) * head);
    }
    ctx.stroke();
    ctx.restore();
  }

  const labelFont = (scale) => `600 ${13 * scale}px "IBM Plex Sans", system-ui, sans-serif`;
  /** Where a label's words start: after the move mark on the marked area's. */
  const labelInset = (solid, scale) => (solid ? MOVE_MARK_SIZE + 12 : 6) * scale;
  /** Finds a label's place above or below its area, the first one clear of the labels in `taken`. Null without cells. */
  function placeLabel(ctx, mask, label, solid, taken) {
    const { W, H } = getSize();
    const first = mask.indexOf(1);
    if (first < 0) return null;
    const cellW = canvas.width / W;
    const cellH = canvas.height / H;
    const scale = canvas.width / (canvas.clientWidth || canvas.width);
    const bottom = Math.floor(mask.lastIndexOf(1) / W) + 1;
    ctx.save();
    ctx.font = labelFont(scale);
    const width = labelInset(solid, scale) + ctx.measureText(label).width + 6 * scale;
    ctx.restore();
    const height = (solid ? HANDLE_HEIGHT : LABEL_HEIGHT) * scale;
    const gap = 3 * scale;
    const line = (solid ? LINE_MARKED : LINE_OTHER) / 2 * scale; // Half the outline, so the label meets it.
    const start = Math.max(0, Math.min(first % W * cellW, canvas.width - width));
    const above = Math.floor(first / W) * cellH - height - line;
    const below = Math.min(canvas.height - height, bottom * cellH + line);
    const rows = above >= 0 ? [above, below] : [below];
    /** The first free place along a row, moving past each label in the way; null when the row is full. */
    const placeOn = (y) => {
      let x = start;
      while (x + width <= canvas.width) {
        const inWay = taken.find((other) => x < other.x + other.width && other.x < x + width && y < other.y + other.height && other.y < y + height);
        if (!inWay) return { x, y, width, height };
        x = inWay.x + inWay.width + gap;
      }
      return null;
    };
    return rows.map(placeOn).find(Boolean) ?? { x: start, y: rows[0], width, height };
  }
  function drawLabel(ctx, label, { color, solid }, place) {
    const { width, height } = place;
    const scale = canvas.width / (canvas.clientWidth || canvas.width);
    ctx.save();
    ctx.font = labelFont(scale);
    ctx.fillStyle = solid ? color : LABEL_BACKING;
    ctx.fillRect(place.x, place.y, width, height);
    ctx.fillStyle = color;
    if (!solid) {
      ctx.globalAlpha = FILL_LABEL;
      ctx.fillRect(place.x, place.y, width, height);
      ctx.globalAlpha = 1;
    } else ctx.fillStyle = OUTLINE_DARK;
    ctx.textBaseline = 'middle';
    ctx.fillText(label, place.x + labelInset(solid, scale), place.y + height / 2);
    if (solid) drawMoveMark(ctx, place.x + (6 + MOVE_MARK_SIZE / 2) * scale, place.y + height / 2, scale);
    ctx.restore();
  }

  /** Lays `style` over the cells that pass `test(marked, index)`, without seams between cells. */
  function fillCells(ctx, mask, style, test) {
    const { W, H } = getSize();
    const edgeX = (x) => Math.round(x * canvas.width / W);
    const edgeY = (y) => Math.round(y * canvas.height / H);
    ctx.save();
    ctx.globalAlpha = style.alpha ?? 1;
    ctx.fillStyle = style.color;
    mask.forEach((marked, i) => {
      const x = i % W;
      const y = Math.floor(i / W);
      if (test(marked, i)) ctx.fillRect(edgeX(x), edgeY(y), edgeX(x + 1) - edgeX(x), edgeY(y + 1) - edgeY(y));
    });
    ctx.restore();
  }

  /**
   * On the editor canvas only. While the tray is open: the chosen effect's outline. While marking: the rest of
   * the picture dims, the marked area brightens, and every other area a fill in its own color.
   */
  function paint(ctx) {
    labelPlaces = [];
    if (!marking) {
      const kind = getKind();
      const chosen = isTrayOpen() && AREA_KEYS[kind] ? limits(kind) : null;
      if (chosen) outline(ctx, [{ kind, color: MARKED_COLOR, mask: chosen.mask }]);
      return;
    }
    const main = marking;
    const other = OTHER_KIND[main];
    const { W, H } = getSize();
    const mask = draftMask();
    fillCells(ctx, mask, { color: mask.includes(1) ? DIM_AROUND_AREA : DIM_WITHOUT_AREA }, (marked) => !marked);
    fillCells(ctx, mask, { color: MARKED_COLOR, alpha: FILL_MARKED }, (marked) => marked);
    const others = [];
    for (const kind of [other, main]) {
      lists[kind].items.forEach((item, index) => {
        const open = index === lists[kind].open;
        if (open && kind === main) return;
        const parsed = open ? limits(kind) : activeArea(resizeArea(item.area, W, H), W, H);
        if (parsed) others.push({ kind, index, color: AREA_COLORS[kind][index], mask: parsed.mask });
      });
    }
    // Where another area overlaps the marked one, only its outline shows, so the marked cells stay clear.
    for (const { color, mask: cells } of others) {
      fillCells(ctx, cells, { color, alpha: FILL_OTHER }, (marked, i) => marked && !mask[i]);
    }
    const labelOf = (kind, index) => (lists[kind].count() > 1 ? nameOf(kind, index) : KIND_NAMES[kind]);
    // The marked area's line goes over the others, and every label over every line.
    const marked = { kind: main, index: lists[main].open, color: MARKED_COLOR, solid: true, mask };
    ctx.save();
    ctx.globalAlpha = LINE_OTHER_ALPHA;
    outline(ctx, others);
    ctx.restore();
    outline(ctx, [marked], LINE_MARKED);
    for (const { kind, index, mask: cells, solid, color } of [marked, ...others]) {
      const place = placeLabel(ctx, cells, labelOf(kind, index), solid, labelPlaces);
      if (place) labelPlaces.push({ kind, index, main: !!solid, color, ...place });
    }
    // The marked area chooses its place first but is drawn last: in a small picture labels can still overlap.
    for (const place of [...labelPlaces].reverse()) {
      drawLabel(ctx, labelOf(place.kind, place.index), { color: place.color, solid: place.main }, place);
    }
    if (cursor) {
      const [x, y] = cursor;
      ctx.save();
      ctx.lineWidth = 3 * canvas.width / (canvas.clientWidth || canvas.width);
      ctx.strokeStyle = '#fff';
      ctx.strokeRect(x * canvas.width / W, y * canvas.height / H, canvas.width / W, canvas.height / H);
      ctx.restore();
    }
  }

  // Canvas input. These listeners are attached before the drawing tools', and stop them while marking.
  function labelUnder(event) {
    const box = canvas.getBoundingClientRect();
    const scale = canvas.width / box.width;
    return labelAt(labelPlaces, (event.clientX - box.left) * scale, (event.clientY - box.top) * scale, LABEL_TARGET * scale);
  }
  /** Lets the mouse pointer say what a press on a label does. */
  function showLabelUnder(label) {
    if (label) canvas.dataset.areaLabel = label.main ? 'move' : 'edit';
    else delete canvas.dataset.areaLabel;
  }
  function onPointerDown(event) {
    if (!marking) return;
    event.stopImmediatePropagation();
    if (event.cancelable) event.preventDefault();
    if (event.isPrimary === false || isPanning()) { cancelDrag(); return; }
    if (drag && drag.id !== 'keyboard') return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    cursor = null;
    try { canvas.setPointerCapture(event.pointerId); } catch { /* A synthetic pointer cannot be captured. */ }
    const label = labelUnder(event);
    const cell = cellFromEvent(event);
    if (label?.main) startMove(event.pointerId, cell);
    // Another area opens when the press ends on its label, so a two-finger pan can still begin there.
    else if (label) drag = { id: event.pointerId, from: cell, to: cell, mask: maskOf(marking), label };
    else startDrag(event.pointerId, cell);
  }
  function onPointerMove(event) {
    if (!marking) return;
    event.stopImmediatePropagation();
    if (!drag) showLabelUnder(labelUnder(event));
    if (!drag || drag.id !== event.pointerId) return;
    if (isPanning()) { cancelDrag(); return; }
    if (event.cancelable) event.preventDefault();
    if (drag.label) return;
    const cell = cellFromEvent(event);
    if (cell[0] !== drag.to[0] || cell[1] !== drag.to[1]) extendDrag(cell);
  }
  function onPointerEnd(event) {
    if (!marking) return;
    event.stopImmediatePropagation();
    if (!drag || drag.id !== event.pointerId) return;
    if (event.type !== 'pointerup') { cancelDrag(); return; }
    if (drag.label) {
      const { label } = drag;
      const released = labelUnder(event);
      cancelDrag();
      if (released?.kind === label.kind && released.index === label.index) switchTo(label);
      return;
    }
    extendDrag(cellFromEvent(event));
    endDrag();
  }
  canvas.addEventListener('pointerdown', onPointerDown, true);
  canvas.addEventListener('pointermove', onPointerMove, true);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, onPointerEnd, true);

  /** Moves the marked area by one cell. */
  function nudge([dx, dy]) {
    const { W, H } = getSize();
    const moved = shiftMask(maskOf(marking), W, H, dx, dy);
    const bounds = maskBounds(moved, W, H);
    if (!bounds) return;
    commitMask(moved);
    canvas.setAttribute('aria-description', AREA_TEXT.cell(bounds.left + 1, bounds.top + 1));
  }
  document.addEventListener('keydown', (event) => {
    if (!marking) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if ($('areaCopyPopover').matches(':popover-open')) {
        $('areaCopyPopover').hidePopover();
        $('areaCopy').focus({ preventScroll: true });
      } else if (drag) cancelDrag();
      else finish();
      return;
    }
    if (document.activeElement !== canvas) return;
    const step = ARROW_STEPS[event.key];
    const confirm = event.key === 'Enter' || event.key === ' ';
    const { W, H } = getSize();
    if (!step && !confirm) return;
    // The canvas has its own drawing keys; they wait while an area is marked.
    event.preventDefault();
    event.stopPropagation();
    if (step && event.shiftKey) {
      if (!drag) nudge(step);
      return;
    }
    if (step || !cursor) {
      // The first key only shows the cursor.
      cursor = cursor
        ? [Math.max(0, Math.min(W - 1, cursor[0] + step[0])), Math.max(0, Math.min(H - 1, cursor[1] + step[1]))]
        : [0, 0];
      canvas.setAttribute('aria-description', AREA_TEXT.cell(cursor[0] + 1, cursor[1] + 1));
      if (drag?.id === 'keyboard') extendDrag(cursor);
      else redraw();
    } else if (drag?.id === 'keyboard') endDrag();
    else if (!drag) {
      startDrag('keyboard', cursor);
      if (shape === 'brush') endDrag();
    }
  }, true);

  const choose = (apply) => () => { cancelDrag(); apply(); sync(); };
  $('areaBox').onclick = choose(() => { shape = 'box'; });
  $('areaBrush').onclick = choose(() => { shape = 'brush'; });
  $('areaAdd').onclick = choose(() => { mode = 'add'; });
  $('areaRemove').onclick = choose(() => { mode = 'remove'; });
  $('areaCopyPopover').addEventListener('beforetoggle', (event) => {
    const opens = event.newState === 'open';
    $('areaCopy').setAttribute('aria-expanded', String(opens));
    if (!opens) return;
    cancelDrag();
    buildCopyList();
    requestAnimationFrame(placeCopyList);
  });
  window.addEventListener('resize', () => { if ($('areaCopyPopover').matches(':popover-open')) placeCopyList(); });
  $('areaClear').onclick = () => { cancelDrag(); replace(marking, null); canvas.focus({ preventScroll: true }); };
  $('areaDone').onclick = finish;
  $('areaWhole').onclick = () => {
    const area = areaOf(getKind());
    if (area?.on) replace(getKind(), { ...area, on: false });
  };
  $('areaPart').onclick = () => usePart(getKind());
  $('areaChange').onclick = () => start(getKind());
  for (const kind of KINDS) {
    effectKeys(kind).forEach((id, index) => {
      $(id).onclick = () => {
        if (marking) return;
        const list = lists[kind];
        if (index !== list.open) openAt(kind, index);
        showKind(kind);
        onChange();
        $(effectKeys(kind)[list.open]).focus({ preventScroll: true });
      };
    });
  }

  /** One kind's effects as a project saves them: the first, and the further ones that play in an area. */
  function placed(kind) {
    const list = lists[kind];
    const { effectKey } = EFFECT_KINDS[kind];
    const all = list.items.map((item, index) => ({ fields: list.fieldsOf(index), area: index === list.open ? areaOf(kind) : item.area }));
    if (all[list.open].fields[effectKey] !== 'none') list.lastPlayed = { index: list.open, fields: all[list.open].fields };
    const extras = all.slice(1)
      .filter(({ fields, area: marked }) => fields[effectKey] !== 'none' && areaHasCells(marked))
      .map(({ fields, area: marked }) => ({ ...fields, area: { ...marked, on: true } }));
    return {
      ...all[0].fields,
      ...(all[0].area ? { [AREA_KEYS[kind]]: all[0].area } : {}),
      ...(extras.length ? { [EFFECT_KINDS[kind].extrasKey]: extras } : {}),
    };
  }

  return {
    /**
     * The settings to save, play and download, from the settings in the tray's controls: the first
     * movement and color effect at the top, the further ones in `motionExtras` and `colorExtras`.
     */
    arrange(controls) {
      return { ...withoutColor(withoutMovement(controls)), ...placed('movement'), ...placed('color') };
    },
    /**
     * Takes areas and effects from project or snapshot settings; missing areas mean the whole picture.
     * Returns the settings to put in the controls: those of the effects that are open afterwards.
     * `keepOpen` stays on the open effects when they still exist, as Undo does.
     */
    load(animation, { keepOpen = false } = {}) {
      drag = null;
      const shown = KINDS.map((kind) => {
        const list = lists[kind];
        const { extrasKey } = EFFECT_KINDS[kind];
        list.items = [
          { fields: list.pick(animation), area: animation[AREA_KEYS[kind]] ?? null },
          ...(animation[extrasKey] ?? []).map(({ area: marked, ...fields }) => ({ fields, area: marked })),
        ];
        list.open = keepOpen && list.open < list.items.length ? list.open : 0;
        list.lastPlayed = null;
        const fields = list.items[list.open].fields;
        list.items[list.open] = { ...list.items[list.open], fields: null };
        return { ...list.none, ...fields };
      });
      offerReplay();
      return Object.assign(withoutColor(withoutMovement(animation)), ...shown);
    },
    /** Commits the crop that goes with a picture resize, so growing again does not bring marks back. */
    resize(W, H) {
      for (const kind of KINDS) {
        const list = lists[kind];
        const kept = list.items.map((item, index) => {
          const next = resizeArea(index === list.open ? areaOf(kind) : item.area, W, H);
          return { ...item, area: areaHasCells(next) ? next : null };
        });
        // A further effect whose area was cropped away has nowhere to play.
        const open = kept[list.open];
        list.items = kept.filter((item, index) => index === 0 || item.area || item === open);
        list.open = list.items.indexOf(open);
        if (list.open > 0 && !open.area && list.plays(list.open)) {
          writeEffect(kind, list.none);
          removeOpen(kind, { announce: false });
        }
      }
    },
    /** The open effect of this kind changed in the controls. */
    effectChanged(kind) {
      const list = lists[kind];
      if (!list.plays(list.open)) {
        if (list.items.length > 1) removeOpen(kind);
      } else if (list.open > 0 && !areaHasCells(areaOf(kind))) {
        usePart(kind);
      }
    },
    /** Shows the first movement and color effect, for views that describe the animation from the controls. */
    openFirst() {
      if (marking) return;
      const changed = KINDS.filter((kind) => lists[kind].open !== 0);
      changed.forEach((kind) => openAt(kind, 0));
      if (changed.length) onChange();
    },
    /**
     * Keeps only the further effects that pass `test`, as a machine change does for color effects the
     * new machine does not have. The first effect is in the controls and is the caller's to change.
     */
    keepFurther(kind, test) {
      const list = lists[kind];
      if (list.open !== 0) openAt(kind, 0);
      list.items = list.items.filter((item, index) => index === 0 || test(item.fields));
      list.lastPlayed = null;
    },
    /** How many effects of this kind play, for summaries. */
    count: (kind) => lists[kind].count(),
    isPart: (kind) => !!limits(kind),
    isMarking: () => !!marking,
    /** While marking, the marked cells play on the canvas and hold still during a drag. */
    playsOnCanvas: () => !!marking && !drag && !!limits(marking),
    cancelDrag,
    paint,
    sync,
  };
}
