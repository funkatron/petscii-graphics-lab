// Every message the status line shows, in one table. Each entry has a stable key, a kind and
// its text. The kind decides behavior: routine messages fade after a few seconds, problems
// stay until replaced. Tests check the key (#status[data-status-key]), never the words, so the
// words can be edited here without breaking a test.
export const STATUS_KIND = Object.freeze({routine: 'routine', problem: 'problem'});

function frameCount(frames, framesPerSecond) {
  return `${frames} frame${frames === 1 ? '' : 's'}${framesPerSecond ? ` at ${framesPerSecond} frames a second` : ''}`;
}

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
  // Examples (welcome sheet and Commands → Open an example)
  exampleOpened: routine(({title}) => `Opened the ${title} example. Undo restores the previous drawing.`),
  exampleOpenFailed: problem(({reason}) => `Could not open the example: ${reason}`),
  exampleBlockedByExport: problem('Finish or cancel the current export before opening an example'),
  // Text grids
  textImported: routine('Imported text'),
  textFileImported: routine('Imported text file'),
  textImportFailed: problem(({reason}) => `Import failed: ${reason}`),
  textCopied: routine('Text copied'),
  textCopyNeedsSelection: problem('Select text to copy'),
  // Reference image
  referenceReady: routine('Reference overlay ready. Choose Fit or Fill and adjust opacity, then Apply as import.'),
  referenceFailed: problem(({reason}) => reason || 'Reference image failed'),
  referenceRemoved: routine('Reference overlay removed'),
  referenceNeedsGlyphs: problem('Reload C64 glyphs to apply a reference'),
  referenceApplied: routine('Reference applied, with the background taken from the picture. Undo restores the previous drawing. Import is approximate, not photo-accurate.'),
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
  areaMarked: routine('Only the marked area animates. The rest stays still.'),
  areaEmpty: routine('Nothing is marked, so the whole picture animates.'),
  animationStopped: routine('Animation stopped'),
  previewStopped: routine('Preview stopped'),
  animationNeedsDrawing: problem('Draw something first, then press Play'),
  animationWarning: problem(({warning}) => warning),
  // Downloads: pictures and animations
  artworkNeedsGlyphs: problem('Glyph data unavailable; reload C64 glyphs before exporting artwork'),
  animationNeedsGlyphs: problem('Reload C64 glyphs before exporting animation'),
  exportNotStarted: problem(({reason}) => reason),
  pngRendering: routine('Rendering PNG…'),
  pngExported: routine(({width, height}) => `PNG exported: ${width} × ${height}`),
  pngExportFailed: problem(({reason}) => `PNG export failed: ${reason}`),
  saveFailed: problem(({reason}) => `Saving the file failed: ${reason}`),
  draftBackupFailed: problem(({reason}) => `The backup copy of your drawing could not be saved: ${reason}`),
  videoRepeatsInvalid: problem('Video repetitions must be a whole number from 1 to 100'),
  animationDownloadRequested: routine(({button}) => `Download requested. Tap ${button} again if needed.`),
  animationExportReady: routine(({label, frames, width, height, loops, seconds, button}) =>
    `${label} ready: ${frames} frames · ${width} × ${height}` +
    (loops === undefined ? '' : ` · ${loops} ${loops === 1 ? 'loop' : 'loops'} · ${seconds} s`) +
    `. Tap ${button} again if the download did not start.`),
  animationExportCanceled: routine('Animation export canceled'),
  animationExportFailed: problem(({label, reason}) => `${label} export failed: ${reason}`),
  colorRamVicOnly: problem('Color RAM export is only available for VIC machines (C64 / C128 40-col)'),
  colorRamDownloaded: routine('Downloaded color RAM (one palette index per cell, row-major)'),
  glyphIdsDownloaded: routine('Downloaded glyph IDs (16-bit little-endian; FFFF = empty)'),
  // Downloads: programs and disks for the machine
  nativeRepeatsInvalid: problem(({host}) => `${host} repetitions must be a whole number from 0 to 100`),
  nativeDownloadRequested: routine(({output}) => `${output} download requested`),
  nativePreparing: routine(({output}) => `Preparing ${output}…`),
  nativeExpansionReady: routine(({host, frames, framesPerSecond, frameBytes, diskBlocks}) =>
    `${host} expansion disk: ${frameCount(frames, framesPerSecond)}, ${frameBytes.toLocaleString()} bytes of frames, ${diskBlocks} blocks. Needs a Hannes 256 KB expansion. RUN/STOP exits.`),
  nativeReuReady: routine(({host, frames, framesPerSecond, smallerFrames, reuBytes, reuSize, diskBlocks}) =>
    `${host} REU disk: ${frameCount(frames, framesPerSecond)}, ${smallerFrames ? 'smaller-frames player, ' : ''}${reuBytes.toLocaleString()} REU bytes (needs ${reuSize}), ${diskBlocks} blocks. RUN/STOP exits.`),
  nativeExtraRamReady: routine(({host, frames, framesPerSecond, smallerFrames, bankBytes, bankLimit, diskBlocks, copyMs}) =>
    `${host} extra RAM disk: ${frameCount(frames, framesPerSecond)}, ${smallerFrames ? 'smaller-frames player, ' : ''}${bankBytes.toLocaleString()} of ${bankLimit.toLocaleString()} bytes in banks 0 and 1, ${diskBlocks} blocks.` +
    (copyMs ? ` Frames shorter than the ${copyMs} ms copy play late.` : '') + ' RUN/STOP exits.'),
  nativeReady: routine(({host, format, frames, framesPerSecond, bytes, timingOverridden}) =>
    `${host} ${format === 'd64' ? 'disk' : 'program'}: ${frameCount(frames, framesPerSecond)}, ${bytes} bytes. RUN/STOP exits.${timingOverridden ? ' Timing warning overridden.' : ''}`),
  nativeExportCanceled: routine('Export canceled'),
  nativeExportFailed: problem(({host, reason}) => `${host} export failed: ${reason}`),
});

// The words for a key. Throws for an unknown key, so a typo fails loudly instead of showing nothing.
export function statusText(key, values = {}) {
  const entry = STATUS_MESSAGES[key];
  if (!entry) throw new Error(`Unknown status message: ${key}`);
  return typeof entry.text === 'function' ? entry.text(values) : entry.text;
}

// An Error that carries a status key, for code that throws before the status line is written.
export function statusError(key, values) {
  const error = new Error(statusText(key, values));
  error.statusKey = key;
  error.statusValues = values;
  return error;
}

export function isStatusKey(value) {
  return typeof value === 'string' && Object.hasOwn(STATUS_MESSAGES, value);
}
