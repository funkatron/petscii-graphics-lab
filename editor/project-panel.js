// The Project panel opens under the project key in the top strip. It holds the project's name,
// machine and size, its save state, and second doors to the rows in Commands → Project (like the
// strip's Download key, each door runs the same row, so every action still has one handler).
import { keyIconSvg } from './tool-icons.js';
import { t } from '../i18n/catalog.js';

/** Words shown by the panel and the project key, kept together for later translation. */
export const PROJECT_PANEL_TEXT = Object.freeze({
  keyName: (name, machine) => t('ui', 'project.keyName', { name, machine }),
  untitled: 'Untitled',
  details: (machine, size) => `${machine} · ${size}`,
});

/**
 * Each door names the Commands row (or rows, where only one is shown at a time) it forwards to.
 * Save a copy is `saveProject` or, where the browser can share files, `shareProject`.
 */
export const PROJECT_DOORS = Object.freeze({
  newProject: ['newProject'],
  loadProject: ['loadProject'],
  openTextGrid: ['openTextGrid'],
  saveProject: ['shareProject', 'saveProject'],
  openReferenceImage: ['openReferenceImage'],
});

/** The row a door forwards to: the first of its rows that is shown, or null. */
export function doorTarget(door, lookup) {
  const ids = PROJECT_DOORS[door] ?? [];
  for (const id of ids) {
    const row = lookup(id);
    if (row && !row.hidden) return row;
  }
  return null;
}

/**
 * Wire the panel.
 * @param {object} options
 * @param {(id: string) => HTMLElement} options.$ element lookup by id
 * @param {() => void} [options.beforeOpen] closes other surfaces before the panel opens
 */
export function initProjectPanel({ $, beforeOpen = () => {} }) {
  const panel = $('projectPanel');
  const key = $('projectIdentity');
  const name = $('projectPanelName');
  const source = $('projectFilename');
  const doors = [...panel.querySelectorAll('[data-project-door]')];

  for (const door of doors) door.insertAdjacentHTML('afterbegin', keyIconSvg(door.dataset.icon));

  const isOpen = () => panel.matches(':popover-open');

  function refresh() {
    if (document.activeElement !== name) name.value = source.value;
    if (source.getAttribute('aria-invalid') === 'true') name.setAttribute('aria-invalid', 'true');
    else name.removeAttribute('aria-invalid');
    $('projectPanelDetails').textContent = PROJECT_PANEL_TEXT.details($('machineSummary').textContent, $('dimensions').textContent);
    const save = $('saveStatus');
    $('projectPanelSave').textContent = save.textContent;
    $('projectPanelSave').dataset.state = save.dataset.state ?? '';
    for (const door of doors) {
      const row = doorTarget(door.dataset.projectDoor, $);
      door.disabled = !row || row.disabled;
    }
  }

  function position() {
    const rect = key.getBoundingClientRect();
    const width = panel.offsetWidth || Math.min(320, innerWidth - 16);
    panel.style.left = Math.max(8, Math.min(rect.left, innerWidth - width - 8)) + 'px';
    panel.style.top = rect.bottom + 6 + 'px';
  }

  panel.addEventListener('beforetoggle', (event) => {
    const open = event.newState === 'open';
    key.setAttribute('aria-expanded', String(open));
    if (open) {
      beforeOpen();
      refresh();
      requestAnimationFrame(position);
    }
  });
  addEventListener('resize', () => { if (isOpen()) position(); });

  // The panel's name edits the same field as Commands → Rename, so naming rules, autosave and the
  // key's label stay in one place.
  name.addEventListener('input', () => {
    source.value = name.value;
    source.dispatchEvent(new Event('input', { bubbles: true }));
    refresh();
  });
  $('projectPanelRegenerate').addEventListener('click', () => {
    $('regenerateProjectName').click();
    name.value = source.value;
    refresh();
  });

  // A door closes the panel first, so a file picker or dialog it opens is not hidden behind it.
  for (const door of doors) {
    door.addEventListener('click', () => {
      const row = doorTarget(door.dataset.projectDoor, $);
      if (!row || row.disabled) return;
      panel.hidePopover();
      row.click();
    });
  }

  // Autosave can change the save state while the panel is open.
  new MutationObserver(() => { if (isOpen()) refresh(); })
    .observe($('saveStatus'), { childList: true, characterData: true, subtree: true, attributes: true });

  return { refresh, isOpen, close: () => { if (isOpen()) panel.hidePopover(); } };
}
