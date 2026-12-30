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

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

function choiceIcon(pathData) {
  const svg = document.createElementNS(SVG_NAMESPACE, 'svg');
  for (const [name, value] of Object.entries({
    'aria-hidden': 'true', width: '20', height: '14', viewBox: '0 0 20 14', fill: 'none',
    stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
  })) svg.setAttribute(name, value);
  const path = document.createElementNS(SVG_NAMESPACE, 'path');
  path.setAttribute('d', pathData);
  svg.append(path);
  return svg;
}

/**
 * @param {HTMLSelectElement} select
 * @param {HTMLElement} container  Receives one button per shown option.
 * @param {object} [options]
 * @param {string[]|(() => string[])|null} [options.values]  Show only these values. A function is read on
 *   every sync and sets the order (recent lists); null shows every option.
 * @param {Record<string,string>|null} [options.pictures]  Short picture text per value; the option text becomes the accessible name.
 * @param {Record<string,string>|null} [options.labels]  Shorter visible words per value; the option text becomes the title.
 * @param {Record<string,string>|null} [options.icons]  SVG path data (20 × 14 box) drawn before the word.
 * @param {((value: string) => Element)|null} [options.picture]  Makes a decorative picture shown before the word.
 * @param {HTMLElement|null} [options.nameIn]  With icons: the buttons show only their picture, and this element shows
 *   the chosen one's name.
 * @returns {{sync: () => void}}
 */
export function initMotionChoices(select, container, { values = null, pictures = null, labels = null, icons = null, picture = null, nameIn = null } = {}) {
  let signature = '';

  function makeButton(option) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'motion-choice';
    button.dataset.choiceFor = select.id;
    button.dataset.value = option.value;
    const words = pictures?.[option.value];
    if (words || nameIn) {
      if (words) button.textContent = words;
      else button.append(choiceIcon(icons[option.value]));
      button.setAttribute('aria-label', option.textContent);
      button.title = option.textContent;
    } else {
      const label = labels?.[option.value];
      if (picture) button.append(picture(option.value));
      if (icons?.[option.value]) button.append(choiceIcon(icons[option.value]));
      button.append(label ?? option.textContent);
      if (label) button.title = option.textContent;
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
    const options = [...select.options];
    const shown = typeof values === 'function'
      ? values().map((value) => options.find((option) => option.value === value)).filter(Boolean)
      : options.filter((option) => !values || values.includes(option.value));
    const next = shown.map((option) => option.value + '\u0000' + option.textContent).join('\u0001');
    if (next !== signature) {
      signature = next;
      container.replaceChildren(...shown.map(makeButton));
    }
    if (nameIn) nameIn.textContent = select.selectedOptions[0]?.textContent ?? '';
    for (const button of container.children) {
      button.setAttribute('aria-pressed', String(button.dataset.value === select.value));
      // An option can be unavailable on its own, as Replay is for a further movement.
      button.disabled = select.disabled || options.some((option) => option.value === button.dataset.value && option.disabled);
    }
  }

  select.addEventListener('change', sync);
  sync();
  return { sync };
}
