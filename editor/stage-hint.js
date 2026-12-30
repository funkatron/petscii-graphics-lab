/** Stage foot hint and stage-bar tool chrome (modularization slice 3). */

/**
 * Canvas hint grammar (Raskin review H3): every tool reads
 * `Tool · option · ink · action`, omitting parts that do not apply.
 */
import { t } from '../i18n/catalog.js';

const ui = (key, values) => t('ui', key, values);
const SEPARATOR = ' · ';
const BRUSH_MODES = Object.freeze(['both', 'glyph', 'ink']);
/** What the brush puts down, as the hint says it. */
const shortMode = (brushMode) => ui('hint.mode.' + (BRUSH_MODES.includes(brushMode) ? brushMode : 'both'));

function joinHint(parts) {
  return parts.filter(Boolean).join(SEPARATOR);
}

/** `brushMode` is 'both', 'glyph' or 'ink', from the two brush keys. */
export function fillHintText(brushMode, inkLabelText = '') {
  return joinHint([ui('tool.fill'), shortMode(brushMode), brushMode === 'glyph' ? '' : inkLabelText, ui('hint.fillAction')]);
}

export function paintHintText(brushMode, inkLabelText = '') {
  return joinHint([ui('tool.paint'), shortMode(brushMode), brushMode === 'glyph' ? '' : inkLabelText, ui('hint.drawAction')]);
}

/** Pick copies the same parts the brush puts down. */
export function pickerHintText(brushMode) {
  return joinHint([ui('tool.picker'), shortMode(brushMode), ui('hint.pickAction')]);
}

export function symmetryHintSuffix(symmetryValue, symmetryOptionText, mirrorGlyphs = false) {
  if (symmetryValue === 'none') return '';
  return SEPARATOR + ui('hint.symmetry', { option: symmetryOptionText, mirrored: Boolean(mirrorGlyphs) });
}

export function zoomPanHintSuffix(editorZoomed) {
  return editorZoomed ? SEPARATOR + ui('hint.pan') : '';
}

const NAMED_TOOLS = Object.freeze(['move', 'duplicate']);
/** Plain tool name without the decorative glyph prefix used on some labels. */
function plainToolName(toolNames, tool) {
  const name = toolNames[tool] ?? (NAMED_TOOLS.includes(tool) ? ui('tool.' + tool) : tool.charAt(0).toUpperCase() + tool.slice(1));
  return String(name).replace(/^[^\p{L}]+\s*/u, '');
}

/**
 * @param {object} state
 * @param {boolean} state.animationPreview
 * @param {string} state.drawingTool
 * @param {boolean} state.erasing
 * @param {object | null} state.toolDrag
 * @param {boolean} [state.hasSelection]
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
  if (state.animationPreview) return ui('hint.preview');

  const pan = zoomPanHintSuffix(state.editorZoomed);
  const sym = symmetryHintSuffix(state.symmetryValue, state.symmetryOptionText, state.mirrorGlyphs);
  const ink = state.inkLabelText;
  const tool = state.drawingTool;

  if (tool === 'erase' || (tool === 'paint' && state.erasing)) return joinHint([ui('tool.erase'), ui('hint.eraseAction')]) + sym + pan;
  if (tool === 'paint') return paintHintText(state.brushMode, ink) + sym + pan;
  if (tool === 'fill') return fillHintText(state.brushMode, ink) + pan;
  if (tool === 'picker') return pickerHintText(state.brushMode) + pan;

  const name = plainToolName(state.toolNames, tool);
  if (['line', 'rectangle'].includes(tool)) {
    const style = tool === 'rectangle' ? (state.rectFilled ? ui('hint.filled') : ui('hint.outline')) : '';
    // Shapes follow the brush keys; name the option only when it is not the default.
    const mode = state.brushMode && state.brushMode !== 'both' ? shortMode(state.brushMode) : '';
    let hint = joinHint([name, style, mode, state.brushMode === 'glyph' ? '' : ink, state.tapPoints ? ui('hint.tapEndpoints') : ui('hint.drag')]);
    if (state.toolDrag) hint += SEPARATOR + ui('hint.cancel');
    return hint + pan;
  }
  if (tool === 'select') {
    let hint = joinHint([name, state.hasSelection && !state.toolDrag ? ui('hint.dragInside') : ui('hint.drag')]);
    if (state.toolDrag) hint += SEPARATOR + ui('hint.cancel');
    return hint + pan;
  }
  if (['move', 'duplicate'].includes(tool)) {
    return joinHint([name, state.tapPoints ? ui('hint.tapDestination') : ui('hint.dragDestination')]) + pan;
  }
  if (tool === 'text') return joinHint([name, ink, ui('hint.textStart')]) + pan;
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
    if (mirrorRow) mirrorRow.title = off ? ui('symmetry.mirrorNeedsOption') : ui('symmetry.mirrorHelp');
  }
  menu.inert = !show;
  summary.setAttribute('aria-disabled', String(!show));
  menu.classList.toggle('tool-slot-inactive', !show);
  if (!show) {
    if (popover?.matches?.(':popover-open')) popover.hidePopover();
    summary.title = ui('symmetry.needsTool');
    summary.setAttribute('aria-label', ui('symmetry.needsTool'));
    return;
  }
  const optionText = symSelect.selectedOptions[0]?.textContent ?? '';
  summary.title = ui('symmetry.summary', { option: optionText });
  summary.classList.toggle('symmetry-on', symSelect.value !== 'none');
  summary.setAttribute('aria-label', ui('symmetry.summary', { option: optionText }));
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
