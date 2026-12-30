/** Vector drawing tools: preview math and canvas drag handling (mod slice 2). */

/**
 * @param {[number, number]} start
 * @param {[number, number]} end
 */
export function normalizeSelectionRect(start, end) {
  const x0 = Math.min(start[0], end[0]);
  const y0 = Math.min(start[1], end[1]);
  const x1 = Math.max(start[0], end[0]);
  const y1 = Math.max(start[1], end[1]);
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/**
 * Pure preview grid for line / rectangle / select / move / duplicate drags.
 * @param {object} drag
 * @param {[number, number]} pointer Cell coords [x, y]
 * @param {object} ctx
 * @param {number} ctx.columns
 * @param {number} ctx.rows
 * @param {readonly unknown[]} ctx.grid
 * @param {readonly unknown[]} ctx.cellInks
 * @param {unknown} ctx.glyph
 * @param {unknown} ctx.ink
 * @param {{ x: number, y: number, w: number, h: number } | null} ctx.selection
 * @param {boolean} [ctx.rectFilled] Rectangle drags fill the whole box instead of its outline
 * @param {'both' | 'glyph' | 'ink'} [ctx.brushMode] From the brush keys; Line and Rect follow it like Draw
 */
export function applyToolPreview(drag, pointer, ctx) {
  const W = ctx.columns;
  const H = ctx.rows;
  const cells = ctx.grid.slice();
  const inks = ctx.cellInks.slice();
  const glyph = ctx.glyph;
  const ink = ctx.ink;
  const selection = ctx.selection;

  const put = (x, y, g = glyph, c = ink) => {
    if (x >= 0 && y >= 0 && x < W && y < H) {
      cells[y * W + x] = g;
      inks[y * W + x] = c;
    }
  };

  // Line and Rect put down what the brush keys allow, exactly as Draw does:
  // glyph only keeps each cell's ink; ink only keeps each glyph and skips empty cells.
  const brushMode = ctx.brushMode ?? 'both';
  const brush = (x, y) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = y * W + x;
    if (brushMode === 'glyph') cells[i] = glyph;
    else if (brushMode === 'ink') {
      if (cells[i] !== '') inks[i] = ink;
    } else put(x, y);
  };

  const x0 = Math.min(drag.start[0], pointer[0]);
  const y0 = Math.min(drag.start[1], pointer[1]);
  const x1 = Math.max(drag.start[0], pointer[0]);
  const y1 = Math.max(drag.start[1], pointer[1]);

  let rect;

  if (drag.kind === 'select') {
    rect = normalizeSelectionRect(drag.start, pointer);
  } else if (drag.kind === 'line') {
    const n = Math.max(x1 - x0, y1 - y0, 1);
    for (let i = 0; i <= n; i++) {
      const x = Math.round(drag.start[0] + ((pointer[0] - drag.start[0]) * i) / n);
      const y = Math.round(drag.start[1] + ((pointer[1] - drag.start[1]) * i) / n);
      brush(x, y);
    }
  } else if (drag.kind === 'rectangle') {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (ctx.rectFilled || x === x0 || x === x1 || y === y0 || y === y1) brush(x, y);
      }
    }
  } else if (drag.data && selection) {
    const s = drag.data;
    const x = Math.max(0, Math.min(W - s.w, pointer[0] - (drag.offset?.[0] ?? 0)));
    const y = Math.max(0, Math.min(H - s.h, pointer[1] - (drag.offset?.[1] ?? 0)));
    rect = { x, y, w: s.w, h: s.h };
    if (drag.kind === 'move') {
      for (let yy = selection.y; yy < selection.y + selection.h; yy++) {
        for (let xx = selection.x; xx < selection.x + selection.w; xx++) {
          put(xx, yy, '');
        }
      }
    }
    s.cells.forEach((g, i) => {
      if (g !== '' || drag.kind === 'move') {
        put(x + (i % s.w), y + Math.floor(i / s.w), g, s.inks[i]);
      }
    });
  }

  return { cells, inks, rect };
}

/**
 * A rectangle of cells turned over in place. Each cell keeps its ink, and its glyph becomes the one drawn as
 * its reflection; a glyph without one, such as most letters, keeps its shape.
 * @param {object} options
 * @param {readonly (number | '')[]} options.cells The whole picture
 * @param {readonly unknown[]} options.inks
 * @param {number} options.columns
 * @param {{ x: number, y: number, w: number, h: number }} options.rect
 * @param {'x' | 'y'} options.axis `x` swaps left and right, `y` swaps top and bottom
 * @param {ArrayLike<number>} options.partners Reflected glyph by glyph ID, or -1 (glyph-mirror.js, one table per axis)
 * @returns {{ cells: (number | '')[], inks: unknown[], kept: number }} New arrays; `kept` counts the glyphs without a reflection
 */
export function flipCells({ cells, inks, columns, rect, axis, partners }) {
  const flipped = { cells: cells.slice(), inks: inks.slice(), kept: 0 };
  for (let y = 0; y < rect.h; y++) {
    for (let x = 0; x < rect.w; x++) {
      const fromX = axis === 'x' ? rect.w - 1 - x : x;
      const fromY = axis === 'y' ? rect.h - 1 - y : y;
      const from = (rect.y + fromY) * columns + rect.x + fromX;
      const to = (rect.y + y) * columns + rect.x + x;
      const glyph = cells[from];
      const partner = glyph === '' ? '' : partners[glyph];
      if (partner === -1) flipped.kept += 1;
      flipped.cells[to] = partner === -1 ? glyph : partner;
      flipped.inks[to] = inks[from];
    }
  }
  return flipped;
}

/**
 * Dashed marquee in backing-store pixels (not exported). White dashes lie on a black line, so the
 * outline shows on artwork of any color.
 */
export function strokeToolOutline(ctx, canvas, rect, columns, rows) {
  if (!rect) return;
  const box = [
    rect.x * (canvas.width / columns) + 1,
    rect.y * (canvas.height / rows) + 1,
    rect.w * (canvas.width / columns) - 2,
    rect.h * (canvas.height / rows) - 2,
  ];
  ctx.save();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#000';
  ctx.strokeRect(...box);
  ctx.strokeStyle = '#fff';
  ctx.setLineDash([5, 3]);
  ctx.strokeRect(...box);
  ctx.restore();
}

/**
 * @param {object} options
 */
export function initDrawingTools(options) {
  const {
    canvas,
    getToolDrag,
    setToolDrag,
    getDrawingTool,
    setDrawingTool,
    setErasing,
    getTapPoints,
    getAnimationPreview,
    getRomReady,
    isContextHelpOpen,
    positionFromEvent,
    getPreviewContext,
    onPreviewFrame,
    commitTool,
    afterToolCommit,
    onSelectionFromDrag,
    redraw,
    onTextCell,
    onPickerCell,
    onFillCell,
    getSelection,
    setSelection,
    selectionData,
    clearSelection,
  } = options;

  function toolPreview(p) {
    const d = getToolDrag();
    if (!d) return;
    const result = applyToolPreview(d, p, getPreviewContext());
    d.cells = result.cells;
    d.inks = result.inks;
    d.rect = result.rect;
    onPreviewFrame(result);
  }

  function onPointerDown(e) {
    if (isContextHelpOpen()) return;
    const drawingTool = getDrawingTool();
    if (drawingTool === 'paint' || drawingTool === 'erase') return;
    e.stopImmediatePropagation();
    const toolDrag = getToolDrag();
    if (toolDrag?.anchor) {
      if (getAnimationPreview() || !getRomReady() || e.isPrimary === false || (e.pointerType === 'mouse' && e.button !== 0)) {
        return;
      }
      toolDrag.id = e.pointerId;
      toolDrag.anchor = false;
      toolDrag.second = true;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      toolPreview(positionFromEvent(e));
      return;
    }
    if (getAnimationPreview() || !getRomReady() || toolDrag || e.isPrimary === false || (e.pointerType === 'mouse' && e.button !== 0)) {
      return;
    }
    e.preventDefault();
    const p = positionFromEvent(e);
    if (drawingTool === 'text') {
      onTextCell(p);
      return;
    }
    if (drawingTool === 'picker') {
      onPickerCell(p);
      return;
    }
    if (drawingTool === 'fill') {
      onFillCell(p);
      return;
    }
    let kind = drawingTool;
    let data;
    let offset;
    const selection = getSelection();
    if (
      ['select', 'move', 'duplicate'].includes(kind) &&
      selection &&
      p[0] >= selection.x &&
      p[0] < selection.x + selection.w &&
      p[1] >= selection.y &&
      p[1] < selection.y + selection.h
    ) {
      data = selectionData();
      offset = [p[0] - selection.x, p[1] - selection.y];
      if (kind !== 'duplicate') kind = 'move';
    } else if (['select', 'move', 'duplicate'].includes(kind)) {
      kind = 'select';
      clearSelection();
    }
    setToolDrag({ kind, data, offset, start: p, id: e.pointerId });
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    toolPreview(p);
  }

  function onPointerMove(e) {
    const toolDrag = getToolDrag();
    if (!toolDrag || toolDrag.anchor || toolDrag.id !== e.pointerId) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    toolPreview(positionFromEvent(e));
  }

  function onPointerEnd(e) {
    const toolDrag = getToolDrag();
    if (!toolDrag || toolDrag.id !== e.pointerId || (toolDrag.anchor && e.type === 'lostpointercapture')) return;
    e.stopImmediatePropagation();
    const d = toolDrag;
    if (e.type === 'pointerup' && getTapPoints() && !d.second) {
      d.anchor = true;
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      return;
    }
    if (e.type === 'pointerup') toolPreview(positionFromEvent(e));
    setToolDrag(null);
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    if (e.type === 'pointerup') {
      if (d.kind !== 'select') commitTool(d.cells, d.inks);
      if (d.rect && ['select', 'move', 'duplicate'].includes(d.kind)) {
        setSelection(d.rect);
        setDrawingTool('select');
        setErasing(false);
        onSelectionFromDrag();
      }
      afterToolCommit();
      redraw();
    }
  }

  function attachToolListeners() {
    canvas.addEventListener('pointerdown', onPointerDown, true);
    canvas.addEventListener('pointermove', onPointerMove, true);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      canvas.addEventListener(type, onPointerEnd, true);
    }
  }

  /** A second finger took over: drop the first finger's drag, or go back to waiting for the second point. */
  function interruptDrag() {
    const d = getToolDrag();
    if (!d || d.anchor) return;
    if (d.second) Object.assign(d, { anchor: true, second: false, id: null });
    else setToolDrag(null);
  }

  return { toolPreview, attachToolListeners, interruptDrag, clearDrag: () => setToolDrag(null) };
}