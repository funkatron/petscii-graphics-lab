/**
 * A saved draft that could not be opened, kept so it is never lost.
 *
 * At startup the editor checks the autosaved drawing before opening it. When that check fails, the
 * next autosave would write over the only copy. The draft's text is put here first, unchanged.
 */
export const KEPT_DRAFT_KEY = 'petscii-graphics-kept-draft';

/** Keeps the draft's text. Returns false when storage refuses it. */
export function keepDraft(storage, json) {
  try {
    storage.setItem(KEPT_DRAFT_KEY, json);
    return true;
  } catch {
    return false;
  }
}

/** The kept draft's text, or null. */
export function readKeptDraft(storage) {
  try {
    return storage.getItem(KEPT_DRAFT_KEY);
  } catch {
    return null;
  }
}
