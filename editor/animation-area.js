/**
 * Marking where Movement and Color animate (docs/selective-animation-plan.md).
 *
 * The animation tray's Where group turns an area on or off for the open tab. Marking takes over the
 * canvas and covers the top strip with its own bar, so nothing changes size. Areas are immutable
 * (animation-areas.js): every edit replaces one, which keeps Undo snapshots cheap and correct.
 */
import {
  AREA_KEYS, activeArea, areaHasCells, decodeArea, encodeArea, rectangleArea, resizeArea,
} from '../animation-areas.js';
import { normalizeSelectionRect } from './drawing-tools.js';
import { t } from '../i18n/catalog.js';

// All words of this feature, from the language catalogs (i18n/en/ui.js, keys starting with "area.").
const area = (key, values) => t('ui', 'area.' + key, values);
const both = (key) => ({ movement: area(key + '.movement'), color: area(key + '.color') });
const KIND_NAMES = Object.freeze(both('kind'));
export const AREA_TEXT = Object.freeze({
  part: area('part'),
  barTitle: both('barTitle'),
  copyFrom: both('copyFrom'),
  // The words after "Copy"; narrow screens leave them out.
  copySource: both('copySource'),
  cell: (column, row) => area('cell', { column, row }),
  hint: {
    box: { add: area('hint.box.add'), remove: area('hint.box.remove') },
    brush: { add: area('hint.brush.add'), remove: area('hint.brush.remove') },
  },
});

const OTHER_KIND = Object.freeze({ movement: 'color', color: 'movement' });
const DIM_AROUND_AREA = 'rgba(11,18,40,.62)';
const DIM_WITHOUT_AREA = 'rgba(11,18,40,.3)';
const OUTLINE_DARK = '#0b1228';
const OUTLINE_MARKED = '#ffb48d';
const OUTLINE_OTHER = '#e6e9ee';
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

/**
 * @param {object} options
 * @param {(id: string) => HTMLElement} options.$
 * @param {HTMLCanvasElement} options.canvas
 * @param {() => {W: number, H: number}} options.getSize
 * @param {() => ({x: number, y: number, w: number, h: number} | null)} options.getSelection
 * @param {(event: PointerEvent) => [number, number]} options.cellFromEvent
 * @param {() => boolean} options.isPanning  Two fingers are moving the canvas.
 * @param {() => string} options.getTab  Name of the open tray tab.
 * @param {() => boolean} options.isTrayOpen
 * @param {() => void} options.remember  Records one Undo step before a change.
 * @param {() => void} options.onChange  An area changed: save, and refresh the settings and the canvas.
 * @param {(kind: string) => void} options.onStart  Marking began.
 * @param {(empty: boolean) => void} options.onFinish  Marking ended; `empty` when nothing is marked.
 * @param {() => void} options.redraw
 */
export function initAnimationAreas({
  $, canvas, getSize, getSelection, cellFromEvent, isPanning, getTab, isTrayOpen, remember, onChange, onStart, onFinish, redraw,
}) {
  const areas = { movement: null, color: null };
  const fitted = { movement: null, color: null };
  let marking = null; // The kind being marked, or null.
  let shape = 'box';
  let mode = 'add';
  let drag = null; // {id, from, to, mask}: a pointer drag, or a keyboard box with id 'keyboard'.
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
  function extendDrag(cell) {
    if (drag.mask) markRun(drag.mask, drag.to, cell, getSize().W, mode === 'add' ? 1 : 0);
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
  function finish() {
    if (!marking) return;
    cancelDrag();
    const empty = !areaHasCells(areaOf(marking));
    marking = null;
    onFinish(empty);
    sync();
    redraw();
    $(empty ? 'areaPart' : 'areaChange').focus({ preventScroll: true });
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

  function drawMap(kind) {
    const { W, H } = getSize();
    const map = $('areaMap');
    if (map.width !== W) map.width = W;
    if (map.height !== H) map.height = H;
    const mapContext = map.getContext('2d');
    const parsed = kind && limits(kind);
    mapContext.clearRect(0, 0, W, H);
    mapContext.fillStyle = OUTLINE_MARKED;
    if (!parsed) mapContext.fillRect(0, 0, W, H);
    else parsed.mask.forEach((marked, i) => { if (marked) mapContext.fillRect(i % W, Math.floor(i / W), 1, 1); });
  }

  const press = (id, on) => $(id).setAttribute('aria-pressed', String(on));

  function sync() {
    const kind = AREA_KEYS[getTab()] ? getTab() : null;
    const part = !!(kind && limits(kind));
    // Timing and Backdrop always cover the whole picture; the group keeps its place.
    $('animationWhere').toggleAttribute('inert', !kind);
    press('areaWhole', !part);
    press('areaPart', part);
    $('areaChange').disabled = !part;
    drawMap(kind);

    $('areaBar').hidden = !marking;
    if (!marking) return;
    press('areaBox', shape === 'box');
    press('areaBrush', shape === 'brush');
    press('areaAdd', mode === 'add');
    press('areaRemove', mode === 'remove');
    $('areaBarTitle').textContent = AREA_TEXT.barTitle[marking];
    const hint = AREA_TEXT.hint[shape][mode];
    if ($('areaBarHint').textContent !== hint) $('areaBarHint').textContent = hint;
    $('areaCopy').setAttribute('aria-label', AREA_TEXT.copyFrom[marking]);
    $('areaCopySource').textContent = AREA_TEXT.copySource[marking];
    $('areaCopy').disabled = !areaHasCells(areaOf(OTHER_KIND[marking]));
    $('areaClear').disabled = !areaHasCells(areaOf(marking));
  }

  function outline(ctx, mask, label, { dashed, color, taken }) {
    const { W, H } = getSize();
    const first = mask.indexOf(1);
    if (first < 0) return null;
    const cellW = canvas.width / W;
    const cellH = canvas.height / H;
    const scale = canvas.width / (canvas.clientWidth || canvas.width);
    const edges = new Path2D();
    const side = (x0, y0, x1, y1) => { edges.moveTo(x0 * cellW, y0 * cellH); edges.lineTo(x1 * cellW, y1 * cellH); };
    let left = W;
    let bottom = 0;
    mask.forEach((marked, i) => {
      if (!marked) return;
      const x = i % W;
      const y = Math.floor(i / W);
      left = Math.min(left, x);
      bottom = Math.max(bottom, y + 1);
      if (y === 0 || !mask[i - W]) side(x, y, x + 1, y);
      if (y === H - 1 || !mask[i + W]) side(x, y + 1, x + 1, y + 1);
      if (x === 0 || !mask[i - 1]) side(x, y, x, y + 1);
      if (x === W - 1 || !mask[i + 1]) side(x + 1, y, x + 1, y + 1);
    });
    ctx.save();
    ctx.lineCap = 'square';
    ctx.strokeStyle = OUTLINE_DARK;
    ctx.lineWidth = 5 * scale;
    ctx.stroke(edges);
    if (dashed) { ctx.lineCap = 'butt'; ctx.setLineDash([7 * scale, 5 * scale]); }
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5 * scale;
    ctx.stroke(edges);

    ctx.font = `600 ${13 * scale}px "IBM Plex Sans", system-ui, sans-serif`;
    const width = ctx.measureText(label).width + 12 * scale;
    const height = 20 * scale;
    const gap = 3 * scale;
    const x = Math.min(first % W * cellW, canvas.width - width);
    const above = Math.floor(first / W) * cellH - height - gap;
    const below = Math.min(canvas.height - height, bottom * cellH + gap);
    const overlaps = (y) => taken && x < taken.x + taken.width && taken.x < x + width && y < taken.y + height && taken.y < y + height;
    let y = above >= 0 ? above : below;
    if (overlaps(y)) y = y === above ? below : above >= 0 ? above : y + height;
    if (overlaps(y)) y = Math.max(0, taken.y - height);
    ctx.setLineDash([]);
    ctx.fillStyle = OUTLINE_DARK;
    ctx.fillRect(x, y, width, height);
    ctx.fillStyle = color;
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 6 * scale, y + height / 2);
    ctx.restore();
    return { x, y, width };
  }

  /** Outlines on the editor canvas only: while marking, or while the animation tray is open. */
  function paint(ctx) {
    const tab = getTab();
    const main = marking ?? (AREA_KEYS[tab] ? tab : 'movement');
    const other = OTHER_KIND[main];
    if (!marking && !isTrayOpen()) return;
    const { W, H } = getSize();
    const mask = marking ? draftMask() : limits(main)?.mask;
    if (marking) {
      ctx.save();
      ctx.fillStyle = mask.includes(1) ? DIM_AROUND_AREA : DIM_WITHOUT_AREA;
      const edgeX = (x) => Math.round(x * canvas.width / W);
      const edgeY = (y) => Math.round(y * canvas.height / H);
      mask.forEach((marked, i) => {
        const x = i % W;
        const y = Math.floor(i / W);
        if (!marked) ctx.fillRect(edgeX(x), edgeY(y), edgeX(x + 1) - edgeX(x), edgeY(y + 1) - edgeY(y));
      });
      ctx.restore();
    }
    const style = (kind, taken) => ({ dashed: kind === 'color', color: kind === main ? OUTLINE_MARKED : OUTLINE_OTHER, taken });
    const taken = mask ? outline(ctx, mask, KIND_NAMES[main], style(main, null)) : null;
    const otherMask = limits(other)?.mask;
    if (otherMask) outline(ctx, otherMask, KIND_NAMES[other], style(other, taken));
    if (marking && cursor) {
      const [x, y] = cursor;
      ctx.save();
      ctx.lineWidth = 3 * canvas.width / (canvas.clientWidth || canvas.width);
      ctx.strokeStyle = '#fff';
      ctx.strokeRect(x * canvas.width / W, y * canvas.height / H, canvas.width / W, canvas.height / H);
      ctx.restore();
    }
  }

  // Canvas input. These listeners are attached before the drawing tools', and stop them while marking.
  function onPointerDown(event) {
    if (!marking) return;
    event.stopImmediatePropagation();
    if (event.cancelable) event.preventDefault();
    if (event.isPrimary === false || isPanning()) { cancelDrag(); return; }
    if (drag && drag.id !== 'keyboard') return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    cursor = null;
    try { canvas.setPointerCapture(event.pointerId); } catch { /* A synthetic pointer cannot be captured. */ }
    startDrag(event.pointerId, cellFromEvent(event));
  }
  function onPointerMove(event) {
    if (!marking) return;
    event.stopImmediatePropagation();
    if (!drag || drag.id !== event.pointerId) return;
    if (isPanning()) { cancelDrag(); return; }
    if (event.cancelable) event.preventDefault();
    const cell = cellFromEvent(event);
    if (cell[0] !== drag.to[0] || cell[1] !== drag.to[1]) extendDrag(cell);
  }
  function onPointerEnd(event) {
    if (!marking) return;
    event.stopImmediatePropagation();
    if (!drag || drag.id !== event.pointerId) return;
    if (event.type !== 'pointerup') { cancelDrag(); return; }
    extendDrag(cellFromEvent(event));
    endDrag();
  }
  canvas.addEventListener('pointerdown', onPointerDown, true);
  canvas.addEventListener('pointermove', onPointerMove, true);
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, onPointerEnd, true);

  document.addEventListener('keydown', (event) => {
    if (!marking) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      if (drag) cancelDrag();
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
  $('areaCopy').onclick = () => { cancelDrag(); replace(marking, { ...areaOf(OTHER_KIND[marking]), on: true }); };
  $('areaClear').onclick = () => { cancelDrag(); replace(marking, null); canvas.focus({ preventScroll: true }); };
  $('areaDone').onclick = finish;
  $('areaWhole').onclick = () => {
    const area = areaOf(getTab());
    if (area?.on) replace(getTab(), { ...area, on: false });
  };
  $('areaPart').onclick = () => usePart(getTab());
  $('areaChange').onclick = () => start(getTab());

  return {
    /** The saved fields, for animation settings, snapshots and projects. */
    settings: () => Object.fromEntries(Object.entries(AREA_KEYS).filter(([kind]) => areaOf(kind)).map(([kind, key]) => [key, areaOf(kind)])),
    /** Takes areas from project or snapshot settings; missing ones mean the whole picture. */
    load(animation) {
      drag = null;
      for (const [kind, key] of Object.entries(AREA_KEYS)) areas[kind] = animation[key] ?? null;
    },
    /** Commits the crop that goes with a picture resize, so growing again does not bring marks back. */
    resize(W, H) {
      for (const kind of Object.keys(areas)) {
        const next = resizeArea(areaOf(kind), W, H);
        areas[kind] = areaHasCells(next) ? next : null;
      }
    },
    isPart: (kind) => !!limits(kind),
    isMarking: () => !!marking,
    /** While marking, the marked cells play on the canvas and hold still during a drag. */
    playsOnCanvas: () => !!marking && !drag && !!limits(marking),
    cancelDrag,
    paint,
    sync,
  };
}
