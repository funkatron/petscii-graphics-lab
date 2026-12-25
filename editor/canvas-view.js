/** Editor canvas zoom, fit, and frame pan (modularization slices 1a–1b). */
import { t } from '../i18n/catalog.js';

export function editorZoomed(canvasZoom) {
  return canvasZoom > 1.001;
}

export function centerFrameScroll(frame, canvasZoom) {
  if (canvasZoom <= 1) return;
  const left = Math.max(0, (frame.scrollWidth - frame.clientWidth) / 2);
  const top = Math.max(0, (frame.scrollHeight - frame.clientHeight) / 2);
  const behavior = 'instant' in window ? 'instant' : 'auto';
  frame.scrollTo({ left, top, behavior });
}

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {HTMLCanvasElement} canvas
 */
export function drawCenterGuides(ctx, canvas, columns, rows, enabled, animationPreview) {
  if (!enabled || animationPreview) return;
  const cellW = canvas.width / columns;
  const cellH = canvas.height / rows;
  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  const stroke = Math.max(1, Math.min(cellW, cellH) / 10);
  ctx.save();
  ctx.strokeStyle = 'rgba(255,132,48,.85)';
  ctx.lineWidth = stroke;
  const dash = Math.max(3, Math.round(Math.min(cellW, cellH) / 4));
  ctx.setLineDash([dash, dash]);
  ctx.beginPath();
  ctx.moveTo(cx + 0.5, 0);
  ctx.lineTo(cx + 0.5, canvas.height);
  ctx.moveTo(0, cy + 0.5);
  ctx.lineTo(canvas.width, cy + 0.5);
  ctx.stroke();
  ctx.restore();
}

/** Pure fit math for unit tests. */
export function computeFitLayout({ availableW, availableH, columns, rows, aw, ah, canvasZoom, dpr = 1 }) {
  const fitScale = Math.max(1, Math.min(availableW / (columns * aw), availableH / (rows * ah)));
  const scale = fitScale * canvasZoom;
  const width = Math.round(columns * aw * scale);
  const height = Math.round(rows * ah * scale);
  const safeDpr = Math.min(dpr || 1, 3);
  return {
    width,
    height,
    styleW: width + 'px',
    styleH: height + 'px',
    pixelWidth: Math.round(width * safeDpr),
    pixelHeight: Math.round(height * safeDpr),
    unit: width / columns,
  };
}

/** The next level up or down; a pinched zoom between two levels steps to its neighbor. */
export function nextCanvasZoomFromWheel(zoomLevels, currentZoom, deltaY) {
  return deltaY < 0
    ? zoomLevels.find((z) => z > currentZoom) ?? zoomLevels.at(-1)
    : zoomLevels.findLast((z) => z < currentZoom) ?? zoomLevels[0];
}

/** How far the gap between two fingers must change before it is a pinch. Above twice the tap slop, so a tap is never both. */
export const PINCH_SLOP_PX = 20;
/** A finger that has moved this far is taking part in a pinch rather than resting. */
export const FINGER_MOVED_PX = 6;
/** A pinch that ends below this zoom returns to Fit. */
export const FIT_SNAP_ZOOM = 1.06;

/** A trackpad pinch arrives as many small wheel steps; one click of a mouse wheel is larger than this. */
export const TRACKPAD_DELTA_PX = 50;
/** A trackpad pinch has no end event in most browsers, so it ends after this pause. */
export const TRACKPAD_IDLE_MS = 150;

export function isTrackpadPinch({ deltaMode, deltaY }) {
  return deltaMode === 0 && Math.abs(deltaY) < TRACKPAD_DELTA_PX;
}

/** Zoom for a finger gap, in whole percent. The slop is taken off so zooming starts without a jump. */
export function pinchZoom({ startZoom, startGap, gap, direction, zoomLevels }) {
  const zoom = startZoom * Math.max(1, gap - direction * PINCH_SLOP_PX) / startGap;
  return Math.round(Math.max(zoomLevels[0], Math.min(zoomLevels.at(-1), zoom)) * 100) / 100;
}

/**
 * @param {object} options
 * @param {HTMLElement} options.frame
 * @param {HTMLCanvasElement} options.canvas
 * @param {HTMLSelectElement} options.editorZoom
 * @param {readonly number[]} options.zoomLevels
 * @param {(value: unknown) => boolean} options.isCanvasZoom
 * @param {() => number} options.getCanvasZoom
 * @param {(zoom: number) => void} options.setCanvasZoomState
 * @param {() => void} [options.persistZoom]
 * @param {() => { columns: number, rows: number, machine: string, cellAspect: string }} options.getGridContext
 * @param {(machine: string, aspect: string) => { aw: number, ah: number }} options.cellAspectUnits
 * @param {() => void} options.redraw
 * @param {() => void} options.updateDrawingHint
 * @param {() => boolean} options.getAnimationPreview
 * @param {() => void} options.onCancelStroke
 * @param {() => void} options.onPinchStart Undo whatever the first finger began
 * @param {(unit: number) => void} options.setUnit
 */
export function initCanvasView(options) {
  const {
    frame,
    canvas,
    editorZoom,
    zoomLevels,
    isCanvasZoom,
    getCanvasZoom,
    setCanvasZoomState,
    persistZoom,
    getGridContext,
    cellAspectUnits,
    redraw,
    updateDrawingHint,
    getAnimationPreview,
    onCancelStroke,
    onPinchStart,
    setUnit,
  } = options;

  const zoomName = (zoom) => (zoom === 1 ? t('page', 'zoomButton.fit') : Math.round(zoom * 100) + '%');
  const pinchedOption = new Option();
  let fittedGridKey = '';
  const panPointers = new Map();
  // Where the two fingers started: their gap, the zoom, and the canvas point between them.
  let pinchAnchor = null;
  let pinching = false;
  let listenersAttached = false;

  function isEditorZoomed() {
    return editorZoomed(getCanvasZoom());
  }

  /** Fingers that are moving the canvas. At Fit, a resting second finger moves nothing until it pinches. */
  function panPointerCount() {
    return pinching || isEditorZoomed() ? panPointers.size : 0;
  }

  function fingerPair() {
    const [a, b] = panPointers.values();
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, gap: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
  }

  function fingersOppose() {
    const [a, b] = [...panPointers.values()].map((f) => ({ x: f.x - f.fromX, y: f.y - f.fromY }));
    return Math.hypot(a.x, a.y) >= FINGER_MOVED_PX && Math.hypot(b.x, b.y) >= FINGER_MOVED_PX && a.x * b.x + a.y * b.y < 0;
  }

  function setPinchAnchor() {
    const pair = fingerPair();
    for (const finger of panPointers.values()) Object.assign(finger, { fromX: finger.x, fromY: finger.y });
    pinchAnchor = {
      // At Fit one finger may be drawing while another rests or slides, so only opposite movement is a pinch.
      mustOppose: !isEditorZoomed() && !pinching,
      gap: pair.gap,
      zoom: getCanvasZoom(),
      direction: 0,
      ...canvasPoint(pair),
    };
  }

  function canvasPoint({ x, y }) {
    const box = canvas.getBoundingClientRect();
    return { across: (x - box.left) / box.width, down: (y - box.top) / box.height };
  }

  /** Scrolls so a canvas point sits at a screen position. */
  function followPoint({ across, down }, { x, y }) {
    const box = canvas.getBoundingClientRect();
    frame.scrollLeft += box.left + across * box.width - x;
    frame.scrollTop += box.top + down * box.height - y;
  }

  /** Only stretches the picture; settleZoom() draws it sharp again. */
  function stretchTo(zoom) {
    if (zoom === getCanvasZoom()) return;
    setCanvasZoomState(zoom);
    updateCanvasViewChrome({ center: false });
    const layout = measureLayout();
    canvas.style.width = layout.styleW;
    canvas.style.height = layout.styleH;
  }

  function moveWithFingers() {
    const pair = fingerPair();
    const change = pair.gap - pinchAnchor.gap;
    if (!pinchAnchor.direction && Math.abs(change) >= PINCH_SLOP_PX && (!pinchAnchor.mustOppose || fingersOppose())) {
      pinchAnchor.direction = Math.sign(change);
      if (!pinching) onPinchStart();
      pinching = true;
    }
    if (pinchAnchor.direction) {
      stretchTo(pinchZoom({
        startZoom: pinchAnchor.zoom, startGap: pinchAnchor.gap, gap: pair.gap, direction: pinchAnchor.direction, zoomLevels,
      }));
    }
    if (isEditorZoomed()) followPoint(pinchAnchor, pair);
  }

  // Trackpad pinch: `zoom` keeps the exact value, because one step can be smaller than a whole percent.
  let trackpad = null;

  function moveTrackpad({ clientX, clientY }, zoomFrom) {
    if (!trackpad) {
      const zoom = getCanvasZoom();
      trackpad = { zoom, startZoom: zoom, point: canvasPoint({ x: clientX, y: clientY }), timer: null };
      pinching = true;
    }
    trackpad.zoom = Math.max(zoomLevels[0], Math.min(zoomLevels.at(-1), zoomFrom(trackpad)));
    stretchTo(Math.round(trackpad.zoom * 100) / 100);
    followPoint(trackpad.point, { x: clientX, y: clientY });
  }

  function endTrackpad() {
    if (!trackpad) return;
    clearTimeout(trackpad.timer);
    // A small pinch outward from Fit keeps its zoom; only pinching inward returns to Fit.
    const snap = trackpad.zoom < trackpad.startZoom;
    trackpad = null;
    settleZoom(snap);
  }

  function settleZoom(snapToFit) {
    pinching = false;
    if (snapToFit && getCanvasZoom() < FIT_SNAP_ZOOM) setCanvasZoomState(zoomLevels[0]);
    if (persistZoom) persistZoom();
    fittedGridKey = '';
    fit({ center: false });
  }

  function trackPanPointer(e) {
    endTrackpad();
    // A primary touch starts a new gesture, so a lost pointerup cannot wedge the next one.
    if (e.isPrimary) {
      panPointers.clear();
      pinchAnchor = null;
    }
    panPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (panPointers.size < 2) return;
    if (!pinchAnchor) setPinchAnchor();
    if (!isEditorZoomed()) return;
    onCancelStroke();
    try {
      frame.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  }

  function releasePanPointer(e) {
    panPointers.delete(e.pointerId);
    try {
      frame.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    if (panPointers.size >= 2) {
      setPinchAnchor();
      return;
    }
    pinchAnchor = null;
    if (pinching) settleZoom(true);
  }

  // A pinched zoom is not one of the listed levels; it gets an option of its own so its name can show.
  function syncZoomSelect(canvasZoom) {
    const listed = zoomLevels.includes(canvasZoom);
    if (!listed) {
      pinchedOption.value = String(canvasZoom);
      pinchedOption.textContent = zoomName(canvasZoom);
      if (!pinchedOption.isConnected) editorZoom.append(pinchedOption);
    } else pinchedOption.remove();
    editorZoom.value = String(canvasZoom);
  }

  function updateCanvasViewChrome({ center = true } = {}) {
    const canvasZoom = getCanvasZoom();
    const zoomed = editorZoomed(canvasZoom);
    frame.classList.toggle('canvas-zoomed', zoomed);
    frame.setAttribute('data-zoom', String(canvasZoom));
    syncZoomSelect(canvasZoom);
    updateDrawingHint();
    if (zoomed && center) requestAnimationFrame(() => centerFrameScroll(frame, canvasZoom));
  }

  function measureLayout() {
    // Fit inside the frame's content box. The bevel border and padding vary by
    // breakpoint, so measure them; a fixed inset let the canvas overshoot and CSS
    // max-width/max-height then squashed one axis, distorting the cell shape.
    const r = frame.getBoundingClientRect();
    const cs = getComputedStyle(frame);
    const px = (name) => parseFloat(cs[name]) || 0;
    const insetX = px('borderLeftWidth') + px('borderRightWidth') + px('paddingLeft') + px('paddingRight');
    const insetY = px('borderTopWidth') + px('borderBottomWidth') + px('paddingTop') + px('paddingBottom');
    const availableW = Math.max(20, r.width - insetX - 4);
    const availableH = Math.max(20, r.height - insetY - 4);
    const { columns, rows, machine, cellAspect } = getGridContext();
    const { aw, ah } = cellAspectUnits(machine, cellAspect);
    return computeFitLayout({
      availableW,
      availableH,
      columns,
      rows,
      aw,
      ah,
      canvasZoom: getCanvasZoom(),
      dpr: devicePixelRatio,
    });
  }

  function fit({ center = true } = {}) {
    // The pinch owns the size until the fingers lift.
    if (pinching) return;
    const { columns, rows, machine, cellAspect } = getGridContext();
    const canvasZoom = getCanvasZoom();
    const layout = measureLayout();
    const unchangedSize =
      canvas.style.width === layout.styleW &&
      canvas.style.height === layout.styleH &&
      canvas.width === layout.pixelWidth &&
      canvas.height === layout.pixelHeight;
    setUnit(layout.unit);
    if (!unchangedSize) {
      canvas.style.width = layout.styleW;
      canvas.style.height = layout.styleH;
      if (canvas.width !== layout.pixelWidth) canvas.width = layout.pixelWidth;
      if (canvas.height !== layout.pixelHeight) canvas.height = layout.pixelHeight;
    }
    const gridKey = `${columns}x${rows}x${cellAspect}x${machine}x${canvasZoom}`;
    if (unchangedSize && fittedGridKey === gridKey) return;
    fittedGridKey = gridKey;
    redraw();
    updateCanvasViewChrome({ center });
  }

  function setCanvasZoom(next, opts = { persist: true, scroll: true }) {
    endTrackpad();
    const value = isCanvasZoom(next) ? Number(next) : 1;
    if (value === getCanvasZoom()) return;
    setCanvasZoomState(value);
    if (opts.persist && persistZoom) persistZoom();
    fittedGridKey = '';
    fit();
    if (opts.scroll && value > 1) {
      requestAnimationFrame(() => centerFrameScroll(frame, value));
    }
  }

  function populateZoomSelect() {
    editorZoom.replaceChildren(
      ...zoomLevels.map((z) => new Option(zoomName(z), String(z))),
    );
    syncZoomSelect(getCanvasZoom());
    editorZoom.onchange = () => setCanvasZoom(editorZoom.value);
  }

  function attachWheelAndPan() {
    if (listenersAttached) return;
    listenersAttached = true;

    frame.addEventListener(
      'wheel',
      (e) => {
        if (getAnimationPreview() || (!e.ctrlKey && !e.metaKey)) return;
        e.preventDefault();
        if (isTrackpadPinch(e)) {
          if (panPointers.size) return;
          moveTrackpad(e, ({ zoom }) => zoom * Math.exp(-e.deltaY / 100));
          clearTimeout(trackpad.timer);
          trackpad.timer = setTimeout(endTrackpad, TRACKPAD_IDLE_MS);
          return;
        }
        endTrackpad();
        setCanvasZoom(nextCanvasZoomFromWheel(zoomLevels, getCanvasZoom(), e.deltaY));
      },
      { passive: false },
    );

    frame.addEventListener(
      'pointerdown',
      (e) => {
        if (getAnimationPreview() || e.pointerType === 'mouse') return;
        trackPanPointer(e);
        if (panPointerCount() >= 2 && e.cancelable) e.preventDefault();
      },
      true,
    );
    frame.addEventListener(
      'pointermove',
      (e) => {
        const finger = panPointers.get(e.pointerId);
        if (!finger) return;
        finger.x = e.clientX;
        finger.y = e.clientY;
        if (panPointers.size < 2) return;
        moveWithFingers();
        if (panPointerCount() < 2) return;
        if (e.cancelable) e.preventDefault();
      },
      true,
    );
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      frame.addEventListener(
        type,
        (e) => {
          // The canvas gives up its capture when a stroke is dropped; that finger is still down.
          if (type === 'lostpointercapture' && e.target !== frame) return;
          if (panPointers.has(e.pointerId)) releasePanPointer(e);
        },
        true,
      );
    }

    frame.addEventListener(
      'touchstart',
      (e) => {
        if (getAnimationPreview()) {
          if (e.cancelable) e.preventDefault();
          return;
        }
        if (!isEditorZoomed()) {
          if (e.cancelable) e.preventDefault();
          return;
        }
        if (e.touches.length >= 2) {
          if (e.cancelable) e.preventDefault();
          return;
        }
        if (e.target === canvas && e.cancelable) e.preventDefault();
      },
      { passive: false },
    );
    frame.addEventListener(
      'touchmove',
      (e) => {
        if (getAnimationPreview()) {
          if (e.cancelable) e.preventDefault();
          return;
        }
        if (!isEditorZoomed()) {
          if (e.cancelable) e.preventDefault();
          return;
        }
        if (e.touches.length >= 2) {
          if (e.cancelable) e.preventDefault();
          return;
        }
        if (e.target === canvas && e.cancelable) e.preventDefault();
      },
      { passive: false },
    );
    // Safari reports a trackpad pinch as gesture events. A touchscreen sends them too, beside the pointers that already zoom.
    for (const type of ['gesturestart', 'gesturechange', 'gestureend']) {
      frame.addEventListener(type, (e) => {
        if (e.cancelable) e.preventDefault();
        if (panPointers.size || getAnimationPreview()) return;
        if (type === 'gestureend') endTrackpad();
        else moveTrackpad(e, ({ startZoom }) => startZoom * e.scale);
      }, { passive: false });
    }
  }

  return {
    fit,
    setCanvasZoom,
    updateCanvasViewChrome,
    isEditorZoomed,
    panPointerCount,
    populateZoomSelect,
    attachWheelAndPan,
    invalidateFittedKey: () => {
      fittedGridKey = '';
    },
  };
}