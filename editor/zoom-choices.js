/**
 * Fit button (design system phase 4): the canvas zoom levels as a popover of buttons.
 * The `<select>` stays the source of truth, like the Motion tray's choice rows.
 */

/**
 * @param {object} options
 * @param {HTMLSelectElement} options.select Zoom select; its options are the choices
 * @param {HTMLButtonElement} options.button Strip button that opens the popover
 * @param {HTMLElement} options.popover `popover="auto"` element that holds the choices
 * @param {(zoom: string) => string} options.buttonName The button's accessible name for a zoom label, for example "Canvas zoom: Fit"
 */
export function initZoomChoices({select, button, popover, buttonName}) {
  const word = button.querySelector('.zoom-word');

  function sync() {
    const label = select.selectedOptions[0]?.textContent ?? '';
    word.textContent = label;
    button.setAttribute('aria-label', buttonName(label));
    for (const choice of popover.querySelectorAll('button[data-value]')) {
      choice.setAttribute('aria-pressed', String(choice.dataset.value === select.value));
    }
  }

  function choose(value) {
    select.value = value;
    select.dispatchEvent(new Event('change', {bubbles: true}));
    popover.hidePopover();
    button.focus({preventScroll: true});
  }

  function build() {
    popover.replaceChildren(
      ...[...select.options].map((option) => {
        const choice = document.createElement('button');
        choice.type = 'button';
        choice.className = 'zoom-choice';
        choice.dataset.choiceFor = select.id;
        choice.dataset.value = option.value;
        choice.textContent = option.textContent;
        choice.addEventListener('click', () => choose(option.value));
        return choice;
      }),
    );
    sync();
  }

  select.addEventListener('change', sync);
  select.addEventListener('input', sync);
  popover.addEventListener('beforetoggle', (event) => {
    button.setAttribute('aria-expanded', String(event.newState === 'open'));
  });
  build();
  return {sync, build};
}
