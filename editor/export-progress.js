/** Animation download progress: the dialog and stage bars, and their status lines (boot-script slice 6). */
import { saveFile } from '../platform/save-file.js';
import { t } from '../i18n/catalog.js';

/** Words for each animation download kind, used inside progress messages. */
export const EXPORT_PROGRESS_LABELS = Object.freeze({ gif: 'GIF', video: 'video', zip: 'PNG frames' });
const FALLBACK_LABEL = 'animation';

const MESSAGES = Object.freeze({
  working: t('ui', 'export.working'),
  preparing: (kind) => t('ui', 'export.progressPreparing', { kind }),
  rendering: (kind, current, total) => t('ui', 'export.progressRendering', { kind, current, total }),
});

/** The word for a download kind, or "animation" for any other kind. */
export function exportProgressLabel(kind) {
  return Object.hasOwn(EXPORT_PROGRESS_LABELS, kind) ? EXPORT_PROGRESS_LABELS[kind] : FALLBACK_LABEL;
}

/** Whole percent done, from 0 to 100. Zero while the amount of work is unknown. */
export function progressPercent(current, total, indeterminate) {
  if (indeterminate || !(total > 0)) return 0;
  return Math.min(100, Math.round((current / total) * 100));
}

/**
 * Wire the progress bars and status lines shown while an animation downloads.
 * The dialog (#exportProgress) and the stage (#stageExportProgress) show the same
 * progress, so the person sees it whether or not the dialog is open.
 *
 * @param {object} deps
 * @param {(id: string) => HTMLElement | null} deps.$
 */
export function initExportProgress({ $ }) {
  const bars = () => [$('exportProgress'), $('stageExportProgress')];

  function setBars(percent, indeterminate) {
    for (const bar of bars()) {
      if (!bar) continue;
      if (indeterminate) {
        bar.removeAttribute('value');
        bar.classList.add('export-progress-indeterminate');
      } else {
        bar.classList.remove('export-progress-indeterminate');
        bar.max = 100;
        bar.value = percent;
      }
    }
  }

  function show(visible) {
    $('exportProgressWrap').hidden = !visible;
    $('stageExportProgressWrap').hidden = !visible;
    if (!visible) {
      $('downloadStatus').textContent = '';
      $('stageExportStatus').textContent = '';
      setBars(0, false);
    }
  }

  function report(text, current, total, indeterminate) {
    for (const id of ['downloadStatus', 'stageExportStatus', 'status']) $(id).textContent = text;
    setBars(progressPercent(current, total, indeterminate), indeterminate);
  }

  return {
    begin(kind) {
      $('exportBadge').textContent = MESSAGES.working;
      show(true);
      report(MESSAGES.preparing(kind), 0, 0, true);
    },
    frame(kind, current, total) {
      report(MESSAGES.rendering(kind, current, total), current, total, false);
    },
    phase(message, indeterminate = true) {
      report(message, 0, 0, indeterminate);
    },
    end() {
      show(false);
    },
  };
}

/** Save a finished file ({url, name}) the way this build saves files. Resolves to a SAVE_RESULT. */
export function downloadReadyFile(file, save = saveFile) {
  return save({name: file.name, url: file.url});
}
