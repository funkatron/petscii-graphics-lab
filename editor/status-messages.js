// Every message the status line shows, in one table. Each entry has a stable key, a kind and
// its text. The kind decides behavior: routine messages fade after a few seconds, problems
// stay until replaced. Tests check the key (#status[data-status-key]), never the words, so the
// words can be edited here without breaking a test.
export const STATUS_KIND = Object.freeze({routine: 'routine', problem: 'problem'});

const routine = text => Object.freeze({kind: STATUS_KIND.routine, text});
const problem = text => Object.freeze({kind: STATUS_KIND.problem, text});

export const STATUS_MESSAGES = Object.freeze({
  // Project files
  projectLoaded: routine('Project loaded'),
  projectLoadedNeedsGlyphs: problem('Project loaded: reload C64 glyphs to render screen codes'),
  projectLoadFailed: problem(({reason}) => `Load failed: ${reason}`),
  projectDownloadRequested: routine('Project download requested. Check Downloads or Files to confirm it was saved.'),
  projectDownloadFailed: problem(({reason}) => `Project download failed: ${reason}`),
  projectShared: routine('Project handed to the share sheet.'),
  projectShareCanceled: routine('Project sharing canceled.'),
  projectShareFailed: problem(({reason}) => `Project sharing failed: ${reason}. Please try Share / Save project again.`),
  projectRenamed: routine(({name}) => `New project name: ${name}`),
  newProjectBlockedByExport: problem('Finish or cancel the current export before starting a new project'),
  newProjectStarted: routine('New project started. Undo restores the previous drawing.'),
  // Text grids
  textImported: routine('Imported text'),
  textFileImported: routine('Imported text file'),
  textImportFailed: problem(({reason}) => `Import failed: ${reason}`),
  textCopied: routine('Text copied'),
  textCopyNeedsSelection: problem('Select text to copy'),
  // Reference image
  referenceReady: routine('Reference overlay ready. Adjust opacity, then Apply as import.'),
  referenceFailed: problem(({reason}) => reason || 'Reference image failed'),
  referenceRemoved: routine('Reference overlay removed'),
  referenceNeedsGlyphs: problem('Reload C64 glyphs to apply a reference'),
  referenceApplied: routine('Reference applied. Undo restores the previous drawing. Import is approximate, not photo-accurate.'),
  // Workspace and machine
  readyToDraw: routine('Ready to draw'),
  interfaceMatchesMachine: routine('Interface matches the machine'),
  interfaceTheme: routine(({theme}) => `Interface theme: ${theme}`),
  screenLook: routine(({look}) => ({monitor: 'Monitor screen', tv: 'Television screen', green: 'Green monitor', amber: 'Amber monitor'})[look] || 'Screen look off'),
  displayPalette: routine(({palette}) => `Display palette: ${palette}`),
  cellShapeCrt: routine('Cell shape: CRT proportion'),
  cellShapeSquare: routine('Cell shape: Square cells'),
  machineBlockedByExport: problem('Finish or cancel the current export before changing machine'),
  toolsOnRight: routine('Tools on the right'),
  toolsOnLeft: routine('Tools on the left'),
  autosaveUnavailable: problem('Autosave unavailable; download JSON to keep your work'),
  autosaveRestored: routine('Autosaved project restored'),
  autosaveRestoredNeedsGlyphs: problem('Autosaved project restored; reload C64 glyphs to render codes'),
  autosaveRestoreFailed: problem('Saved draft could not be restored; load a JSON backup'),
  // Glyphs
  glyphSelected: routine(({code}) => `Glyph ID ${code} selected`),
  glyphsLoaded: routine(({machine}) => `${machine} glyphs loaded`),
  glyphsLoadFailed: problem(({reason}) => reason),
  glyphsUnavailable: problem('C64 glyphs unavailable. Reload glyphs to resume drawing.'),
  drawingNeedsGlyphs: problem('Reload C64 glyphs to resume drawing'),
  // Colors
  backgroundSelected: routine(({ink}) => `${ink} background color selected`),
  brushInkSelected: routine(({ink}) => `${ink} brush ink selected`),
  brushAndBackgroundSwapped: routine('Brush and background swapped'),
  replaceInkSlotChosen: routine(({ink, slot}) => `${ink} ${slot} ink for replace`),
  recolored: routine(({scope}) => `${scope} recolored with brush ink`),
  replaceInkSame: problem('Choose two different inks'),
  replaceInkUnused: problem(({inSelection}) => `No painted cells use that ink${inSelection ? ' in the selection' : ''}`),
  inkReplaced: routine(({count}) => `Replaced ink on ${count} cell${count === 1 ? '' : 's'}`),
  replaceGlyphSame: problem('Choose two different glyphs'),
  replaceGlyphUnused: problem(({inSelection}) => `No cells use that glyph${inSelection ? ' in the selection' : ''}`),
  glyphReplaced: routine(({count}) => `Replaced glyph on ${count} cell${count === 1 ? '' : 's'}`),
  chooseGlyphToReplace: routine('Choose the glyph to replace'),
  chooseNewGlyph: routine('Choose the new glyph'),
  // Drawing
  drawing: routine('Drawing…'),
  strokeComplete: routine('Stroke complete'),
  canvasCleared: routine('Canvas cleared'),
  undid: routine('Undid edit'),
  redid: routine('Redid edit'),
  brushMode: routine(({mode}) => `Brush: ${({both: 'glyph and ink', glyph: 'glyph only', ink: 'ink only'})[mode]}`),
  rectFilled: routine('Rect draws filled rectangles'),
  rectOutline: routine('Rect draws outlines'),
  pickedEmptyCell: routine('Empty cell: nothing to pick'),
  pickedEraser: routine('Brush set to eraser (empty cell)'),
  pickedGlyphAndInk: routine(({ink}) => `Picked glyph and ${ink} ink`),
  pickedGlyph: routine('Picked glyph'),
  pickedInk: routine(({ink}) => `Picked ${ink} ink`),
  textApplied: routine('Text applied. Undo restores the previous drawing.'),
  textCanceled: routine('Text canceled'),
  dragToMove: routine('Drag the selection to move it.'),
  dragToCopy: routine('Drag the selection to place a copy.'),
  tapDestination: routine(({action}) => `Tap a destination, then release to ${action}.`),
  // Animation preview
  animationPlaying: routine('Animation playing'),
  animationPaused: routine('Animation paused'),
  animationStopped: routine('Animation stopped'),
  previewStopped: routine('Preview stopped'),
  animationNeedsDrawing: problem('Draw something first, then press Play'),
  animationWarning: problem(({warning}) => warning),
});

// The words for a key. Throws for an unknown key, so a typo fails loudly instead of showing nothing.
export function statusText(key, values = {}) {
  const entry = STATUS_MESSAGES[key];
  if (!entry) throw new Error(`Unknown status message: ${key}`);
  return typeof entry.text === 'function' ? entry.text(values) : entry.text;
}

export function isStatusKey(value) {
  return typeof value === 'string' && Object.hasOwn(STATUS_MESSAGES, value);
}
