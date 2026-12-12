/** Stage foot hint and stage-bar tool chrome (modularization slice 3). */

/**
 * Canvas hint grammar (Raskin review H3): every tool reads
 * `Tool · option · ink · action`, omitting parts that do not apply.
 */
const SHORT_MODE = Object.freeze({
  both: 'Glyph and ink',
  glyph: 'Glyph only',
  ink: 'Ink only',
});

function joinHint(parts) {
  return parts.filter(Boolean).join(' · ');
}

/** `brushMode` is 'both', 'glyph' or 'ink', from the two brush keys. */
export function fillHintText(brushMode, inkLabelText = '') {
  return joinHint(['Fill', SHORT_MODE[brushMode] ?? SHORT_MODE.both, brushMode === 'glyph' ? '' : inkLabelText, 'Tap a matching region']);
}

export function paintHintText(brushMode, inkLabelText = '') {
  return joinHint(['Draw', SHORT_MODE[brushMode] ?? SHORT_MODE.both, brushMode === 'glyph' ? '' : inkLabelText, 'Drag to draw']);
}

/** Pick copies the same parts the brush puts down. */
export function pickerHintText(brushMode) {
  return joinHint(['Pick', SHORT_MODE[brushMode] ?? SHORT_MODE.both, 'Tap a cell']);
}

export function symmetryHintSuffix(symmetryValue, symmetryOptionText, mirrorGlyphs = false) {
  if (symmetryValue === 'none') return '';
  return ` · Symmetry: ${symmetryOptionText}${mirrorGlyphs ? ', mirrored glyphs' : ''}`;
}

export function zoomPanHintSuffix(editorZoomed) {
  return editorZoomed ? ' · Two-finger drag pans' : '';
}

/** Plain tool name without the decorative glyph prefix used on some labels. */
function plainToolName(toolNames, tool) {
  const name = toolNames[tool] ?? tool.charAt(0).toUpperCase() + tool.slice(1);
  return String(name).replace(/^[^A-Za-z]+\s*/, '');
}

/**
 * @param {object} state
 * @param {boolean} state.animationPreview
 * @param {string} state.drawingTool
 * @param {boolean} state.erasing
 * @param {object | null} state.toolDrag
 * @param {boolean} state.tapPoints
 * @param {Record<string, string>} state.toolNames
 * @param {'both' | 'glyph' | 'ink'} state.brushMode From the two brush keys
 * @param {boolean} [state.rectFilled] Rect style switch
 * @param {string} state.symmetryValue
 * @param {string} state.symmetryOptionText
 * @param {boolean} [state.mirrorGlyphs]
 * @param {boolean} state.editorZoomed
 * @param {string} state.inkLabelText
 */
export function buildDrawingHintText(state) {
  if (state.animationPreview) return 'Preview (read-only) · Tools are off; editing returns to drawing';

  const pan = zoomPanHintSuffix(state.editorZoomed);
  const sym = symmetryHintSuffix(state.symmetryValue, state.symmetryOptionText, state.mirrorGlyphs);
  const ink = state.inkLabelText;
  const tool = state.drawingTool;

  if (tool === 'erase' || (tool === 'paint' && state.erasing)) return joinHint(['Erase', 'Drag to erase']) + sym + pan;
  if (tool === 'paint') return paintHintText(state.brushMode, ink) + sym + pan;
  if (tool === 'fill') return fillHintText(state.brushMode, ink) + pan;
  if (tool === 'picker') return pickerHintText(state.brushMode) + pan;

  const name = plainToolName(state.toolNames, tool);
  if (['line', 'rectangle'].includes(tool)) {
    const style = tool === 'rectangle' ? (state.rectFilled ? 'Filled' : 'Outline') : '';
    // Shapes follow the brush keys; name the option only when it is not the default.
    const mode = state.brushMode && state.brushMode !== 'both' ? SHORT_MODE[state.brushMode] : '';
    let hint = joinHint([name, style, mode, state.brushMode === 'glyph' ? '' : ink, state.tapPoints ? 'Tap endpoints' : 'Drag']);
    if (state.toolDrag) hint += ' · Cancel to abandon';
    return hint + pan;
  }
  if (tool === 'select') {
    let hint = joinHint([name, 'Drag']);
    if (state.toolDrag) hint += ' · Cancel to abandon';
    return hint + pan;
  }
  if (['move', 'duplicate'].includes(tool)) {
    return joinHint([name, state.tapPoints ? 'Tap destination' : 'Drag destination']) + pan;
  }
  if (tool === 'text') return joinHint([name, ink, 'Tap a starting cell']) + pan;
  return name + pan;
}

/**
 * @param {object} refs
 * @param {HTMLElement} refs.menu       Slot around the Symmetry button
 * @param {HTMLElement} [refs.popover] Symmetry options popover
 * @param {HTMLElement} refs.summary
 * @param {HTMLSelectElement} refs.symSelect
 * @param {HTMLInputElement} [refs.mirror] Mirror glyph shapes checkbox
 * @param {HTMLElement} [refs.mirrorRow] Its label; stays in place, dimmed while Symmetry is Off
 * @param {boolean} brushToolActive
 */
export function syncSymmetryChrome(refs, brushToolActive) {
  const { menu, popover, summary, symSelect, mirror, mirrorRow } = refs;
  const show = brushToolActive;
  if (mirror) {
    const off = symSelect.value === 'none';
    mirror.disabled = off;
    mirrorRow?.classList.toggle('tool-slot-inactive', off);
    if (mirrorRow) mirrorRow.title = off ? 'Choose a Symmetry option first' : 'Copies use the reflected glyph shape';
  }
  menu.inert = !show;
  summary.setAttribute('aria-disabled', String(!show));
  menu.classList.toggle('tool-slot-inactive', !show);
  if (!show) {
    if (popover?.matches?.(':popover-open')) popover.hidePopover();
    summary.title = 'Symmetry: Paint or Eraser only';
    summary.setAttribute('aria-label', 'Symmetry: Paint or Eraser only');
    return;
  }
  const optionText = symSelect.selectedOptions[0]?.textContent ?? '';
  summary.title = `Symmetry: ${optionText}`;
  summary.classList.toggle('symmetry-on', symSelect.value !== 'none');
  summary.setAttribute('aria-label', `Symmetry: ${optionText}`);
}

const TAP_TOOLS = Object.freeze(['line', 'rectangle', 'select', 'move', 'duplicate']);

/**
 * Whether the current tool takes corners as two taps.
 * Tap endpoints (Commands → Settings) is a saved setting for Line, Rect and Select. The keyboard and
 * Move/Duplicate turn taps on for themselves (`current`); any other tool always drags.
 *
 * @param {string} drawingTool
 * @param {boolean} preference  The Tap endpoints setting.
 * @param {boolean} current     The value in use now.
 */
export function effectiveTapPoints(drawingTool, preference, current) {
  if (!TAP_TOOLS.includes(drawingTool)) return false;
  return preference || current;
}
