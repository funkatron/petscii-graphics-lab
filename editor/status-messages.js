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
