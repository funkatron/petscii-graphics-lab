import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDrawingHintText,
  effectiveTapPoints,
  symmetryHintSuffix,
} from '../editor/stage-hint.js';

const toolNames = { line: 'Line', paint: 'Draw' };

function baseState(overrides = {}) {
  return {
    animationPreview: false,
    drawingTool: 'paint',
    erasing: false,
    toolDrag: null,
    tapPoints: false,
    toolNames,
    brushMode: 'both',
    symmetryValue: 'none',
    symmetryOptionText: 'Off',
    editorZoomed: false,
    inkLabelText: ' · Cyan',
    ...overrides,
  };
}

test('buildDrawingHintText shows preview banner copy', () => {
  const text = buildDrawingHintText(baseState({ animationPreview: true }));
  assert.equal(text, 'Preview (read-only) · Tools are off; editing returns to drawing');
});

test('buildDrawingHintText says to mark endpoints for line', () => {
  const text = buildDrawingHintText(
    baseState({ drawingTool: 'line', tapPoints: true }),
  );
  assert.match(text, /Mark endpoints/);
});

test('buildDrawingHintText warns when tool drag is active', () => {
  const text = buildDrawingHintText(
    baseState({ drawingTool: 'rectangle', toolDrag: { kind: 'rectangle' } }),
  );
  assert.match(text, /Cancel to abandon/);
});

test('effectiveTapPoints is off for tools without endpoints', () => {
  assert.equal(effectiveTapPoints('paint', true, true), false);
  assert.equal(effectiveTapPoints('erase', false, true), false);
});

test('effectiveTapPoints follows the setting for Line, Rect and Select, and keeps a temporary on', () => {
  for (const tool of ['line', 'rectangle', 'select']) {
    assert.equal(effectiveTapPoints(tool, true, false), true);
    assert.equal(effectiveTapPoints(tool, false, false), false);
    assert.equal(effectiveTapPoints(tool, false, true), true);
  }
  assert.equal(effectiveTapPoints('move', false, true), true);
});

test('symmetryHintSuffix empty when off', () => {
  assert.equal(symmetryHintSuffix('none', 'Off'), '');
  assert.match(symmetryHintSuffix('horizontal', 'Left/right'), /Left\/right/);
});
test('hint names the tool first for every tool (Raskin review H3)', () => {
  const names = { picker: 'Pick', fill: 'Fill', line: 'Line', rectangle: 'Rect', select: 'Select', text: 'Text' };
  const cases = [
    [{ drawingTool: 'paint' }, 'Draw · Glyph and ink · Cyan · Drag to draw'],
    [{ drawingTool: 'paint', brushMode: 'glyph' }, 'Draw · Glyph only · Drag to draw'],
    [{ drawingTool: 'paint', brushMode: 'ink' }, 'Draw · Ink only · Cyan · Drag to draw'],
    [{ drawingTool: 'erase', erasing: true }, 'Erase · Drag to erase'],
    [{ drawingTool: 'fill', brushMode: 'ink' }, 'Fill · Ink only · Cyan · Choose a matching region'],
    [{ drawingTool: 'picker' }, 'Pick · Glyph and ink · Choose a cell'],
    [{ drawingTool: 'picker', brushMode: 'ink' }, 'Pick · Ink only · Choose a cell'],
    [{ drawingTool: 'line' }, 'Line · Cyan · Drag'],
    [{ drawingTool: 'rectangle', tapPoints: true }, 'Rect · Outline · Cyan · Mark endpoints'],
    [{ drawingTool: 'rectangle', rectFilled: true }, 'Rect · Filled · Cyan · Drag'],
    [{ drawingTool: 'line', brushMode: 'ink' }, 'Line · Ink only · Cyan · Drag'],
    [{ drawingTool: 'rectangle', brushMode: 'glyph' }, 'Rect · Outline · Glyph only · Drag'],
    [{ drawingTool: 'select' }, 'Select · Drag'],
    [{ drawingTool: 'move' }, 'Move · Drag destination'],
    [{ drawingTool: 'text' }, 'Text · Cyan · Choose a starting cell'],
  ];
  for (const [over, expected] of cases) {
    assert.equal(buildDrawingHintText(baseState({ toolNames: names, inkLabelText: 'Cyan', ...over })), expected);
  }
});

test('symmetry and zoom extend the hint with the same separator', () => {
  const text = buildDrawingHintText(baseState({ inkLabelText: 'Cyan', symmetryValue: 'horizontal', symmetryOptionText: 'Left/right', mirrorGlyphs: true, editorZoomed: true }));
  assert.equal(text, 'Draw · Glyph and ink · Cyan · Drag to draw · Symmetry: Left/right, mirrored glyphs · Two-finger drag pans');
});

test('Select says that a selection can be dragged, but not while a new one is being drawn', () => {
  const select = (state) => buildDrawingHintText(baseState({ drawingTool: 'select', toolNames: { select: 'Select' }, ...state }));
  assert.equal(select({}), 'Select · Drag');
  assert.equal(select({ hasSelection: true }), 'Select · Drag inside to move');
  assert.equal(select({ hasSelection: true, toolDrag: { kind: 'select' } }), 'Select · Drag · Cancel to abandon');
});
