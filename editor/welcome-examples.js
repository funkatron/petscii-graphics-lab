// The welcome sheet and Commands → Open an example share one list of example projects.
// Example files live in assets/examples/ (made by scripts/make-welcome-examples.mjs), so the
// website and both app shells serve them with the rest of the editor's assets.
import { t } from '../i18n/catalog.js';

/** Words shown by the welcome sheet and the example list, kept together for later translation. */
export const WELCOME_TEXT = Object.freeze({
  openExample: (title) => t('ui', 'welcome.openExample', { title }),
  loading: t('ui', 'welcome.loading'),
  open: t('ui', 'welcome.open'),
});

/** Device-local switch: 'off' once the person ticks “Don’t show this when the app starts”. */
export const WELCOME_KEY = 'petscii-welcome-at-start';

export const EXAMPLES = Object.freeze([
  {
    id: 'game-title-screen',
    title: t('ui', 'example.game-title-screen.title'),
    blurb: t('ui', 'example.game-title-screen.blurb'),
    tag: 'C64 · WAVE',
  },
  {
    id: 'bonfire',
    title: t('ui', 'example.bonfire.title'),
    blurb: t('ui', 'example.bonfire.blurb'),
    tag: 'C64 · BONFIRE',
  },
  {
    id: 'demo-screen',
    title: t('ui', 'example.demo-screen.title'),
    blurb: t('ui', 'example.demo-screen.blurb'),
    tag: 'C64 · AREAS',
  },
  {
    id: 'gentle-fern',
    title: t('ui', 'example.gentle-fern.title'),
    blurb: t('ui', 'example.gentle-fern.blurb'),
    tag: 'C128 · WIPE',
  },
  {
    id: 'chipmaker',
    title: t('ui', 'example.chipmaker.title'),
    blurb: t('ui', 'example.chipmaker.blurb'),
    tag: 'PLUS/4 · RIPPLE',
  },
]);

export function exampleById(id) {
  return EXAMPLES.find((example) => example.id === id) ?? null;
}

export function exampleUrl(id, extension) {
  return `assets/examples/${id}.${extension}`;
}

/** True unless this device has turned the welcome sheet off. Storage failures mean “show”. */
export function readWelcomeAtStart(storage) {
  try {
    return storage.getItem(WELCOME_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function writeWelcomeAtStart(storage, show) {
  try {
    if (show) storage.removeItem(WELCOME_KEY);
    else storage.setItem(WELCOME_KEY, 'off');
  } catch {
    // Private browsing can refuse storage; the sheet then shows again next time, which is harmless.
  }
}

/** Fetch an example's project JSON. Throws with a readable reason when it cannot be read. */
export async function fetchExample(id, fetchImpl = fetch) {
  if (!exampleById(id)) throw Error(t('ui', 'error.exampleUnknown', { id }));
  const response = await fetchImpl(exampleUrl(id, 'json'));
  if (!response.ok) throw Error(t('ui', 'error.exampleRead', { status: response.status }));
  return response.json();
}

const PLAY_BADGE = '<span class="example-play" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 14 14"><path d="M4 2.5v9l7.5-4.5z" fill="currentColor"/></svg></span>';
const OPEN_ARROW = '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M5 3l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/></svg>';

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function thumbnail(example) {
  const frame = element('span', 'example-thumb');
  const image = element('img');
  image.src = exampleUrl(example.id, 'png');
  image.alt = '';
  image.decoding = 'async';
  frame.append(image);
  frame.insertAdjacentHTML('beforeend', PLAY_BADGE);
  return frame;
}

/**
 * Fill `container` with one button per example. `compact` is the Commands list (thumbnail and
 * title); the welcome sheet's cards add the description, the machine tag and an Open bar.
 */
export function renderExampleButtons(container, { compact = false, onOpen }) {
  container.replaceChildren();
  for (const example of EXAMPLES) {
    const button = element('button', compact ? 'example-row' : 'example-card');
    button.type = 'button';
    button.dataset.example = example.id;
    button.setAttribute('aria-label', WELCOME_TEXT.openExample(example.title));
    button.append(thumbnail(example), element('span', 'example-title', example.title));
    if (!compact) {
      button.append(element('span', 'example-blurb', example.blurb), element('span', 'example-tag', example.tag));
      const bar = element('span', 'example-open', WELCOME_TEXT.open);
      bar.setAttribute('aria-hidden', 'true');
      bar.insertAdjacentHTML('beforeend', OPEN_ARROW);
      button.append(bar);
    }
    button.addEventListener('click', () => onOpen(example.id));
    container.append(button);
  }
}
