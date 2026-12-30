// Every message the status line shows, in one table. Each entry has a stable key and a kind; its
// words are in the language catalogs (i18n/en/status.js and the other languages). The kind decides
// behavior: routine messages fade after a few seconds, problems stay until replaced. Tests check
// the key (#status[data-status-key]), never the words, so the words can be edited without
// breaking a test.
import {t} from '../i18n/catalog.js';

export const STATUS_KIND = Object.freeze({routine: 'routine', problem: 'problem'});

// An entry may prepare the caller's values for its message, for example to say whether an
// optional value was given, so that the message can choose its wording.
const routine = prepare => Object.freeze({kind: STATUS_KIND.routine, prepare});
const problem = prepare => Object.freeze({kind: STATUS_KIND.problem, prepare});
const withRate = values => ({...values, rate: values.framesPerSecond ? 'known' : 'unknown'});
const inSelection = values => ({inSelection: Boolean(values.inSelection)});

export const STATUS_MESSAGES = Object.freeze({
  // Project files
  projectLoaded: routine(),
  projectLoadedNeedsGlyphs: problem(),
  projectLoadFailed: problem(),
  projectDownloadRequested: routine(),
  projectDownloadFailed: problem(),
  projectShared: routine(),
  projectShareCanceled: routine(),
  projectShareFailed: problem(),
  projectRenamed: routine(),
  newProjectBlockedByExport: problem(),
  newProjectStarted: routine(),
  // Examples (welcome sheet and Commands → Open an example)
  exampleOpened: routine(),
  exampleOpenFailed: problem(),
  exampleBlockedByExport: problem(),
  // Text grids
  textImported: routine(),
  textFileImported: routine(),
  textImportFailed: problem(),
  textCopied: routine(),
  textCopyNeedsSelection: problem(),
  // Reference image
  referenceReady: routine(),
  referenceFailed: problem(values => ({reason: values.reason ?? '', known: Boolean(values.reason)})),
  referenceRemoved: routine(),
  referenceNeedsGlyphs: problem(),
  referenceApplied: routine(),
  // Workspace and machine
  readyToDraw: routine(),
  interfaceMatchesMachine: routine(),
  interfaceTheme: routine(),
  screenLook: routine(),
  displayPalette: routine(),
  cellShapeCrt: routine(),
  cellShapeSquare: routine(),
  machineBlockedByExport: problem(),
  toolsOnRight: routine(),
  languageChanged: routine(),
  languageNotStored: problem(),
  toolsOnLeft: routine(),
  autosaveUnavailable: problem(),
  autosaveRestored: routine(),
  autosaveRestoredNeedsGlyphs: problem(),
  autosaveRestoreFailed: problem(),
  autosaveKept: problem(),
  // Glyphs
  glyphSelected: routine(),
  glyphsLoaded: routine(),
  glyphsLoadFailed: problem(),
  glyphsUnavailable: problem(),
  drawingNeedsGlyphs: problem(),
  // Colors
  backgroundSelected: routine(),
  brushInkSelected: routine(),
  brushAndBackgroundSwapped: routine(),
  replaceInkSlotChosen: routine(),
  recolored: routine(),
  replaceInkSame: problem(),
  replaceInkUnused: problem(inSelection),
  inkReplaced: routine(),
  replaceGlyphSame: problem(),
  replaceGlyphUnused: problem(inSelection),
  glyphReplaced: routine(),
  chooseGlyphToReplace: routine(),
  chooseNewGlyph: routine(),
  // Drawing
  drawing: routine(),
  strokeComplete: routine(),
  canvasCleared: routine(),
  undid: routine(),
  redid: routine(),
  brushMode: routine(),
  rectFilled: routine(),
  rectOutline: routine(),
  pickedEmptyCell: routine(),
  pickedEraser: routine(),
  pickedGlyphAndInk: routine(),
  pickedGlyph: routine(),
  pickedInk: routine(),
  textApplied: routine(),
  textCanceled: routine(),
  dragToMove: routine(),
  dragToCopy: routine(),
  selectionFlipped: routine(),
  selectionFlipSame: routine(),
  tapDestination: routine(),
  // Animation preview
  animationPlaying: routine(),
  animationPaused: routine(),
  areaMarked: routine(),
  areaEmpty: routine(),
  movementRemoved: routine(),
  colorRemoved: routine(),
  animationStopped: routine(),
  previewStopped: routine(),
  animationNeedsDrawing: problem(),
  animationWarning: problem(),
  // Downloads: pictures and animations
  artworkNeedsGlyphs: problem(),
  animationNeedsGlyphs: problem(),
  exportNotStarted: problem(),
  pngRendering: routine(),
  pngExported: routine(),
  pngExportFailed: problem(),
  saveFailed: problem(),
  draftBackupFailed: problem(),
  videoRepeatsInvalid: problem(),
  animationDownloadRequested: routine(),
  animationExportReady: routine(values => ({...values, repeats: values.loops === undefined ? 'none' : 'some'})),
  animationExportCanceled: routine(),
  animationExportFailed: problem(),
  colorRamVicOnly: problem(),
  colorRamDownloaded: routine(),
  glyphIdsDownloaded: routine(),
  // Downloads: programs and disks for the machine
  nativeRepeatsInvalid: problem(),
  nativeDownloadRequested: routine(),
  nativePreparing: routine(),
  nativeExpansionReady: routine(withRate),
  nativeReuReady: routine(values => ({...withRate(values), smallerFrames: Boolean(values.smallerFrames)})),
  nativeExtraRamReady: routine(values => ({...withRate(values), smallerFrames: Boolean(values.smallerFrames), late: values.copyMs ? 'yes' : 'no'})),
  nativeReady: routine(values => ({...withRate(values), timingOverridden: Boolean(values.timingOverridden)})),
  nativeExportCanceled: routine(),
  nativeExportFailed: problem(),
});

// The words for a key. Throws for an unknown key, so a typo fails loudly instead of showing nothing.
export function statusText(key, values = {}) {
  const entry = STATUS_MESSAGES[key];
  if (!entry) throw new Error(`Unknown status message: ${key}`);
  return t('status', key, entry.prepare ? entry.prepare(values) : values);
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
