/**
 * The animation monitor's expand key: moves the monitor into a modal dialog that nearly fills the
 * screen, and back to its corner of the stage. It is the same monitor, so playback never restarts.
 *
 * @param {object} config
 * @param {(id: string) => HTMLElement} config.$
 * @param {() => void} config.onChange  The monitor was expanded or shrunk.
 */
export function initMonitorExpand({ $, onChange }) {
  const monitor = $('motionMonitor');
  const dialog = $('monitorDialog');
  const key = $('monitorExpand');
  const home = monitor.parentElement;
  const nextInHome = monitor.nextSibling;

  const isExpanded = () => dialog.contains(monitor);

  function expand() {
    if (isExpanded()) return;
    dialog.append(monitor);
    dialog.showModal();
    onChange();
    key.focus({ preventScroll: true });
  }

  function shrink() {
    if (!isExpanded()) return;
    home.insertBefore(monitor, nextInHome);
    if (dialog.open) dialog.close();
    onChange();
    if (!monitor.hidden) key.focus({ preventScroll: true });
  }

  key.addEventListener('click', () => (isExpanded() ? shrink() : expand()));
  // Keys pressed here must not reach the editor's shortcuts: the picture they would change is covered.
  dialog.addEventListener('keydown', (event) => {
    event.stopPropagation();
    if (event.key === 'Escape') {
      event.preventDefault();
      shrink();
    }
  });
  // The dialog fills itself with the monitor, so a click on the dialog element is one on its backdrop.
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) shrink();
  });
  // However the browser closes the dialog (a Back gesture, for example), the monitor returns to its corner.
  dialog.addEventListener('close', shrink);

  return { isExpanded, shrink };
}
