/**
 * Motion tray choice buttons (redesign phase 6b).
 *
 * Each row shows a <select>'s options as buttons. The select stays the source of truth: a tap sets
 * its value and dispatches `change`, so animationSettings(), snapshots and project validation run
 * unchanged. Code that replaces the select's options (machine changes, effect-specific directions)
 * or sets its value directly calls sync(), which rebuilds the row only when the options changed.
 *
 * Buttons carry `data-choice-for` and `data-value`, like the Commands sheet's choice rows.
 */

/** Arrow pictures for direction values; the option text stays the accessible name. */
export const DIRECTION_ARROWS = Object.freeze({
  left: '←',
  right: '→',
  up: '↑',
  down: '↓',
  'up-left': '↖',
  'up-right': '↗',
  'down-left': '↙',
  'down-right': '↘',
});

/**
 * @param {HTMLSelectElement} select
 * @param {HTMLElement} container  Receives one button per shown option.
 * @param {object} [options]
 * @param {string[]|null} [options.values]  Show only these values (common choices); null shows every option.
 * @param {Record<string,string>|null} [options.pictures]  Short picture text per value; the option text becomes the accessible name.
 * @returns {{sync: () => void}}
 */
export function initMotionChoices(select, container, { values = null, pictures = null } = {}) {
  let signature = '';

  function makeButton(option) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'motion-choice';
    button.dataset.choiceFor = select.id;
    button.dataset.value = option.value;
    const picture = pictures?.[option.value];
    if (picture) {
      button.textContent = picture;
      button.setAttribute('aria-label', option.textContent);
      button.title = option.textContent;
    } else {
      button.textContent = option.textContent;
    }
    button.addEventListener('click', () => {
      if (select.value !== option.value) {
        select.value = option.value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }
      sync();
    });
    return button;
  }

  function sync() {
    const shown = [...select.options].filter((option) => !values || values.includes(option.value));
    const next = shown.map((option) => option.value + '\u0000' + option.textContent).join('\u0001');
    if (next !== signature) {
      signature = next;
      container.replaceChildren(...shown.map(makeButton));
    }
    for (const button of container.children) {
      button.setAttribute('aria-pressed', String(button.dataset.value === select.value));
      button.disabled = select.disabled;
    }
  }

  select.addEventListener('change', sync);
  sync();
  return { sync };
}
