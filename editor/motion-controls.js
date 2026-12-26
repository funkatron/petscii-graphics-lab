/**
 * Animation tray controls that replace menus (see docs/animation-tray-plan.md).
 *
 * Each control is drawn from a hidden <select>, which stays the source of truth: a tap sets the
 * select's value and dispatches `change`, so animationSettings(), snapshots and project validation
 * run unchanged. Code that replaces a select's options or sets its value directly calls sync().
 */
import { t } from '../i18n/catalog.js';

/** Waveform pictures for choice buttons (SVG path data in a 20 × 14 box). */
export const WAVEFORM_ICONS = Object.freeze({
  sine: 'M1 7C4 -1 7 -1 10 7S16 15 19 7',
  triangle: 'M1 7L5.5 2 14.5 12 19 7',
  square: 'M1 11V3H10V11H19V3',
  sawtooth: 'M1 11L10 3V11L19 3V11',
  'reverse-sawtooth': 'M1 3V11L10 3V11L19 3',
});

const STRINGS = Object.freeze({
  lower: 'lower',
  higher: 'higher',
  directions: Object.freeze(Object.fromEntries(
    ['up-left', 'up', 'up-right', 'left', 'right', 'down-left', 'down', 'down-right'].map((value) => [value, t('ui', 'pad.' + value)]),
  )),
});

/** Pad cells in reading order, with each arrow's rotation; null is the centre. */
const PAD_CELLS = Object.freeze([
  ['up-left', -45], ['up', 0], ['up-right', 45],
  ['left', -90], null, ['right', 90],
  ['down-left', -135], ['down', 180], ['down-right', 135],
]);
const ARROW_SVG = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';

function choose(select, value) {
  if (select.value === value) return;
  select.value = value;
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

/**
 * A − | value | + control over an ordered <select>.
 * @param {HTMLSelectElement} select
 * @param {HTMLElement} container  Its aria-label names the setting.
 * @param {object} [options]
 * @param {(option: HTMLOptionElement) => string} [options.format]  Shorter text for the shown value.
 * @param {boolean} [options.wrap]  Step past the last value to the first (angles).
 * @returns {{sync: () => void}}
 */
export function initStepper(select, container, { wrap = false, format = (option) => option.textContent } = {}) {
  const fallbackName = container.getAttribute('aria-label') ?? '';
  const output = document.createElement('output');
  output.className = 'motion-stepper-value';
  output.setAttribute('aria-live', 'polite');

  function stepButton(step, picture, word) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'motion-step';
    button.dataset.stepperFor = select.id;
    button.dataset.step = String(step);
    button.textContent = picture;
    button.dataset.word = word;
    button.addEventListener('click', () => {
      const count = select.options.length;
      let index = select.selectedIndex + step;
      if (wrap) index = (index + count) % count;
      if (index >= 0 && index < count) choose(select, select.options[index].value);
      sync();
    });
    return button;
  }

  const lower = stepButton(-1, '−', STRINGS.lower);
  const higher = stepButton(1, '+', STRINGS.higher);
  container.classList.add('motion-stepper');
  container.replaceChildren(lower, output, higher);

  function sync() {
    const options = [...select.options];
    // Some settings are renamed per movement (Height, Stagger, Travel); the select's own name leads.
    const name = select.getAttribute('aria-label') || fallbackName;
    container.setAttribute('aria-label', name);
    for (const button of [lower, higher]) button.setAttribute('aria-label', t('ui', 'stepper.' + button.dataset.word, { name }));
    // A fixed width, from the longest value, keeps the buttons still while the value changes.
    output.style.minWidth = Math.max(...options.map((option) => format(option).length), 3) + 1 + 'ch';
    output.textContent = select.selectedOptions[0] ? format(select.selectedOptions[0]) : '';
    lower.disabled = select.disabled || (!wrap && select.selectedIndex <= 0);
    higher.disabled = select.disabled || (!wrap && select.selectedIndex >= options.length - 1);
  }

  select.addEventListener('change', sync);
  sync();
  return { sync };
}

/**
 * Eight arrows in a 3 × 3 grid. Arrows whose value is not among the select's options stay in place, disabled.
 * @param {HTMLSelectElement} select
 * @param {HTMLElement} container
 * @returns {{sync: () => void}}
 */
export function initDirectionPad(select, container) {
  container.classList.add('direction-pad');
  const buttons = [];
  container.replaceChildren(...PAD_CELLS.map((cell) => {
    if (!cell) {
      const hub = document.createElement('span');
      hub.className = 'direction-pad-hub';
      hub.setAttribute('aria-hidden', 'true');
      return hub;
    }
    const [value, rotation] = cell;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'motion-choice';
    button.dataset.choiceFor = select.id;
    button.dataset.value = value;
    button.setAttribute('aria-label', STRINGS.directions[value]);
    button.title = STRINGS.directions[value];
    button.innerHTML = ARROW_SVG;
    button.firstElementChild.style.transform = 'rotate(' + rotation + 'deg)';
    button.addEventListener('click', () => { choose(select, value); sync(); });
    buttons.push(button);
    return button;
  }));

  function sync() {
    const allowed = new Set([...select.options].map((option) => option.value));
    for (const button of buttons) {
      button.setAttribute('aria-pressed', String(button.dataset.value === select.value));
      button.disabled = select.disabled || !allowed.has(button.dataset.value);
    }
  }

  select.addEventListener('change', sync);
  sync();
  return { sync };
}

/**
 * Backdrop keys: one "still" key and one key per ramp, over the on/off select and the ramp select.
 * @param {object} config
 * @param {HTMLSelectElement} config.effectSelect  Holds 'none' or the machine's on value.
 * @param {HTMLSelectElement} config.rampSelect
 * @param {HTMLElement} config.container
 * @param {() => string} config.onValue  The on value for the current machine.
 * @param {string} config.stillLabel
 * @param {Record<string,string>} [config.labels]  Shorter visible words per ramp value.
 * @param {() => Element} config.picture  Makes the decorative picture shown before the word.
 * @returns {{sync: () => void}}
 */
export function initBackdropChoices({ effectSelect, rampSelect, container, onValue, stillLabel, picture, labels = {} }) {
  const OFF = 'none';
  let signature = null;

  function makeButton(forSelect, value, text, title, onClick) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'motion-choice';
    button.dataset.choiceFor = forSelect.id;
    button.dataset.value = value;
    button.append(picture(), text);
    if (title && title !== text) button.title = title;
    button.addEventListener('click', () => { onClick(); sync(); });
    return button;
  }

  function sync() {
    const ramps = [...rampSelect.options];
    const next = ramps.map((option) => option.value + '\u0000' + option.textContent).join('\u0001');
    if (next !== signature) {
      signature = next;
      container.replaceChildren(
        makeButton(effectSelect, OFF, stillLabel, '', () => choose(effectSelect, OFF)),
        ...ramps.map((option) => makeButton(rampSelect, option.value, labels[option.value] ?? option.textContent, option.textContent, () => {
          choose(rampSelect, option.value);
          choose(effectSelect, onValue());
        })),
      );
    }
    const active = effectSelect.value !== OFF;
    for (const button of container.children) {
      const isStill = button.dataset.choiceFor === effectSelect.id;
      button.setAttribute('aria-pressed', String(isStill ? !active : active && button.dataset.value === rampSelect.value));
      button.disabled = effectSelect.disabled;
    }
  }

  effectSelect.addEventListener('change', sync);
  rampSelect.addEventListener('change', sync);
  sync();
  return { sync };
}

/**
 * A fixed number of slots that hold the most recently used values. A value already shown keeps its
 * slot; a new value takes the slot used longest ago. Pure data: the caller saves state().
 * @param {object} config
 * @param {string[]} config.defaults  Fills the slots on first use, in slot order.
 * @param {number} [config.size]
 * @param {(value: string) => boolean} [config.isKnown]  Drops saved values that no longer exist.
 * @param {{slots?: unknown, used?: unknown}|null} [config.saved]
 */
export function createRecentList({ defaults, size = defaults.length, isKnown = () => true, saved = null }) {
  const clean = (list) => (Array.isArray(list) ? [...new Set(list.filter((value) => typeof value === 'string' && isKnown(value)))] : []);
  let slots = clean(saved?.slots).slice(0, size);
  for (const value of defaults) if (slots.length < size && !slots.includes(value)) slots.push(value);
  // Oldest first. Saved order wins; slots it does not mention count as older still.
  const savedUse = clean(saved?.used).filter((value) => slots.includes(value));
  let used = [...slots.filter((value) => !savedUse.includes(value)), ...savedUse];

  /** Mark a value as just used. Returns true when a slot changed. */
  function touch(value) {
    if (!isKnown(value)) return false;
    if (slots.includes(value)) {
      used = [...used.filter((entry) => entry !== value), value];
      return false;
    }
    const oldest = used[0];
    slots = slots.map((entry) => (entry === oldest ? value : entry));
    used = [...used.slice(1), value];
    return true;
  }

  return { touch, slots: () => [...slots], state: () => ({ slots: [...slots], used: [...used] }) };
}
