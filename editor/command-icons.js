/**
 * Commands sheet icons: one 18 px line picture in front of every row's words.
 *
 * Rows are matched by their own id, by the select a choice row stands for, or by the checkbox a
 * toggle row holds, so the ids handlers and tests already use stay the only names. Icons are
 * decoration: the row's words stay its accessible name.
 */

/** 24 × 24 stroke paths, keyed by row id, choice-list select id or toggle checkbox id. */
export const COMMAND_ICONS = {
  newProject: '<path d="M6.5 3.5h7l4 4v13h-11z"/><path d="M13.5 3.5v4h4M12 11v6M9 14h6"/>',
  loadProject: '<path d="M3.5 7.5v11h17v-9h-9l-2-2z"/><path d="M12 16.5v-5M9.5 14l2.5 2.5 2.5-2.5"/>',
  openTextGrid: '<path d="M6.5 3.5h7l4 4v13h-11z"/><path d="M9 11h6M9 14h6M9 17h4"/>',
  examplesCommand: '<rect x="3.5" y="4.5" width="17" height="15" rx="1.5"/><path d="M10 9.5v5l4.5-2.5z" fill="currentColor"/>',
  renameCommand: '<path d="M4 20h4l10.5-10.5-4-4L4 16z"/><path d="M13 7l4 4"/>',
  saveProject: '<path d="M4.5 4.5h12l3 3v12h-15z"/><path d="M8 4.5v5h7v-5M8 19.5v-5h8v5"/>',
  downloadKeptDraft: '<path d="M4.5 12a7.5 7.5 0 1 0 2.4-5.5"/><path d="M4.5 4.5v4h4M12 8v5M9.5 11l2.5 2.5 2.5-2.5"/>',
  shareProject: '<path d="M12 3.5v11M8.5 7L12 3.5 15.5 7"/><path d="M7 10.5H5.5v10h13v-10H17"/>',
  openReferenceImage: '<rect x="3.5" y="5" width="17" height="14" rx="1.5"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17l5-4.5 4 3.5 3-2.5 4 3.5"/>',
  canvasSizeCommand: '<path d="M4 9V4h5M20 15v5h-5M4 4l6 6M20 20l-6-6"/>',
  clear: '<path d="M5 7h14M9.5 7V4.5h5V7M7 7l1 13h8l1-13"/>',
  recolorDrawing: '<path d="M12 3.5c3.5 4.5 5.5 7.6 5.5 10.3a5.5 5.5 0 0 1-11 0c0-2.7 2-5.8 5.5-10.3z"/>',
  replaceInkCommand: '<circle cx="8" cy="12" r="3.5"/><circle cx="16" cy="12" r="3.5"/>',
  replaceGlyphCommand: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
  border: '<rect x="4" y="4" width="16" height="16"/><rect x="8" y="8" width="8" height="8"/>',
  checker: '<rect x="4" y="4" width="16" height="16"/><path d="M4 12h16M12 4v16"/><path d="M4 4h8v8H4zM12 12h8v8h-8z" fill="currentColor" stroke="none"/>',
  swapColors: '<path d="M7 4v13l-3-3M17 20V7l3 3"/>',
  language: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c-3 2.6-3 14.4 0 17M12 3.5c3 2.6 3 14.4 0 17"/>',
  workspaceMachine: '<rect x="3" y="9" width="18" height="9" rx="1.5"/><path d="M6 12.5h1M9 12.5h1M12 12.5h1M15 12.5h1M8 15.5h8"/>',
  workspacePalette: '<path d="M12 4a8 8 0 1 0 0 16c1.2 0 1.6-.9 1.2-1.8-.5-1-.1-2.2 1.2-2.2H17a3 3 0 0 0 3-3c0-5-3.6-9-8-9z"/><circle cx="8" cy="11" r="1.1" fill="currentColor" stroke="none"/><circle cx="11" cy="7.8" r="1.1" fill="currentColor" stroke="none"/><circle cx="15" cy="8.6" r="1.1" fill="currentColor" stroke="none"/>',
  vdcPalette: '<path d="M12 4a8 8 0 1 0 0 16c1.2 0 1.6-.9 1.2-1.8-.5-1-.1-2.2 1.2-2.2H17a3 3 0 0 0 3-3c0-5-3.6-9-8-9z"/><circle cx="8" cy="11" r="1.1" fill="currentColor" stroke="none"/><circle cx="11" cy="7.8" r="1.1" fill="currentColor" stroke="none"/><circle cx="15" cy="8.6" r="1.1" fill="currentColor" stroke="none"/>',
  tedPalette: '<path d="M12 4a8 8 0 1 0 0 16c1.2 0 1.6-.9 1.2-1.8-.5-1-.1-2.2 1.2-2.2H17a3 3 0 0 0 3-3c0-5-3.6-9-8-9z"/><circle cx="8" cy="11" r="1.1" fill="currentColor" stroke="none"/><circle cx="11" cy="7.8" r="1.1" fill="currentColor" stroke="none"/><circle cx="15" cy="8.6" r="1.1" fill="currentColor" stroke="none"/>',
  workspaceCellAspect: '<rect x="5" y="4" width="14" height="16" rx="1"/><path d="M5 12h14"/>',
  downloadOpen: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14"/>',
  downloadPng: '<rect x="3.5" y="5" width="17" height="14" rx="1.5"/><circle cx="9" cy="10" r="1.6"/><path d="M4 17l5-4.5 4 3.5 3-2.5 4 3.5"/>',
  downloadSvg: '<path d="M5 19C8 9 16 15 19 5"/><circle cx="5" cy="19" r="1.6"/><circle cx="19" cy="5" r="1.6"/>',
  downloadGif: '<rect x="3.5" y="5" width="17" height="14" rx="1.5"/><path d="M10 9.5v5l4.5-2.5z" fill="currentColor"/>',
  downloadVideo: '<rect x="3.5" y="6.5" width="12" height="11" rx="1.5"/><path d="M15.5 10.5l5-3v9l-5-3z"/>',
  downloadFrames: '<rect x="3.5" y="9" width="10" height="10"/><rect x="7" y="6.5" width="10" height="10"/><rect x="10.5" y="4" width="10" height="10"/>',
  downloadPrg: '<rect x="3.5" y="5" width="17" height="14" rx="1.5"/><path d="M7 10l3 2-3 2M12 15h5"/>',
  downloadD64: '<rect x="4" y="3.5" width="16" height="17" rx="1"/><circle cx="12" cy="12" r="3.5"/><path d="M12 3.5v3"/>',
  welcomeAtStart: '<rect x="3.5" y="4.5" width="17" height="15" rx="1.5"/><path d="M3.5 9h17M7 13h4M7 16h7"/>',
  cellLines: '<rect x="4" y="4" width="16" height="16"/><path d="M12 4v16M4 12h16"/>',
  tapPoints: '<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M7.5 16.5l9-9"/>',
  showGlyphCodes: '<path d="M9.5 4l-2 16M16.5 4l-2 16M4.5 9h15M4 15h15"/>',
  leftHanded: '<rect x="3.5" y="4.5" width="17" height="15" rx="1.5"/><path d="M15 4.5v15"/>',
  interfaceTheme: '<circle cx="12" cy="12" r="7.5"/><path d="M12 4.5v15a7.5 7.5 0 0 0 0-15z" fill="currentColor"/>',
  helpTopicsCommand: '<circle cx="12" cy="12" r="8"/><path d="M9.8 9.6a2.3 2.3 0 1 1 3.2 2.1c-.7.3-1 .8-1 1.5v.5"/><circle cx="12" cy="16.6" r="1.1" fill="currentColor" stroke="none"/>',
  shortcutsCommand: '<rect x="3" y="6.5" width="18" height="11" rx="1.5"/><path d="M6.5 10h1M10 10h1M13.5 10h1M17 10h.5M8 14h8"/>',
  aboutCommand: '<circle cx="12" cy="12" r="8"/><path d="M12 11v5.5"/><circle cx="12" cy="7.9" r="1.1" fill="currentColor" stroke="none"/>',
};

/** The icon key for a sheet row: its id, the select it chooses for, or its checkbox's id. */
export function commandIconKey(row) {
  if (row.dataset.choiceFor) return row.dataset.choiceFor;
  if (row.id) return row.id;
  return row.querySelector('input[type=checkbox]')?.id ?? '';
}

/** Put the matching icon first in every row of the sheet that does not have one yet. */
export function addCommandIcons(root) {
  for (const row of root.querySelectorAll('[data-command]')) {
    if (row.querySelector(':scope > .command-icon')) continue;
    const paths = COMMAND_ICONS[commandIconKey(row)];
    if (!paths) continue;
    row.insertAdjacentHTML('afterbegin', '<svg class="command-icon" aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + paths + '</svg>');
  }
}
