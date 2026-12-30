/**
 * The right side of the animation tray: one effect at a time, chosen from the list on the left
 * (docs/animation-tray-plan.md, "One list").
 *
 * An effect shows either its settings or its chooser. The chooser opens with Change, and by itself while
 * the effect is still, because then there is nothing to set. It stays open while choices are tried; Back,
 * Escape or a tap in the list returns to the settings.
 */

/** The three kinds an effect can be, and the panel that holds each one's chooser and settings. */
export const EFFECT_PANELS = Object.freeze({
  movement: 'animationMovement',
  color: 'animationColors',
  backdrop: 'animationBackdrop',
});

/**
 * @param {object} config
 * @param {(id: string) => HTMLElement} config.$
 * @param {string} [config.selected]  The kind to show first; anything unknown shows movement.
 * @param {(kind: string) => boolean} config.isStill  Nothing is chosen for this kind.
 * @param {(kind: string) => string} config.titleOf  Name of the chosen effect.
 * @param {Record<string, string>} config.chooserTitles
 * @param {(kind: string) => void} config.onSelect  Another kind was shown.
 * @param {() => void} config.onChooserOpen
 */
export function initEffectPane({ $, selected, isStill, titleOf, chooserTitles, onSelect, onChooserOpen }) {
  let current = Object.hasOwn(EFFECT_PANELS, selected) ? selected : 'movement';
  let chooserRequested = false;
  let wasChoosing = false;

  const choosing = () => chooserRequested || isStill(current);

  function sync() {
    const open = choosing();
    if (open && !wasChoosing) onChooserOpen();
    wasChoosing = open;
    for (const [kind, id] of Object.entries(EFFECT_PANELS)) {
      const panel = $(id);
      panel.hidden = kind !== current;
      panel.querySelector('.effect-chooser').hidden = !open;
      panel.querySelector('.motion-options').hidden = open;
    }
    $('effectTitle').textContent = open ? chooserTitles[current] : titleOf(current);
    // With nothing chosen there are no settings to go back to.
    $('effectBack').hidden = !open || isStill(current);
    $('effectChange').hidden = open;
    $('effectRemove').hidden = open;
    $('effectNote').hidden = open || current !== 'backdrop';
    // A backdrop always fills the whole picture.
    $('animationWhere').hidden = open || current === 'backdrop';
  }

  function setChooser(open) {
    chooserRequested = open;
    sync();
  }

  function select(kind) {
    const changed = kind !== current;
    current = kind;
    wasChoosing = false;
    setChooser(false);
    if (changed) onSelect(kind);
    // On phones the list, the settings and the area form one scrolling column, so bring the settings up to the header.
    const tray = $('motionTray');
    if (tray.scrollHeight > tray.clientHeight) {
      tray.scrollTop += $(EFFECT_PANELS[kind]).getBoundingClientRect().top - tray.getBoundingClientRect().top - $('effectTitle').parentElement.offsetHeight;
    }
  }

  for (const id of Object.values(EFFECT_PANELS)) {
    // Before the choice applies: it would otherwise leave the chooser as soon as something is chosen.
    $(id).querySelector('.effect-chooser').addEventListener('click', (event) => {
      if (event.target.closest('[data-choice-for]')) chooserRequested = true;
    }, true);
  }
  $('effectChange').onclick = () => {
    setChooser(true);
    $('effectBack').focus({ preventScroll: true });
  };
  function back() {
    setChooser(false);
    $('effectChange').focus({ preventScroll: true });
  }
  $('effectBack').onclick = back;

  return {
    selected: () => current,
    select,
    sync,
    closeChooser: () => setChooser(false),
    /** Escape: leaves the chooser when there are settings behind it. Returns false when there are none. */
    escape() {
      if (!chooserRequested || isStill(current)) return false;
      back();
      return true;
    },
  };
}
