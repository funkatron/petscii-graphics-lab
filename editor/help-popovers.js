/** Help popovers (modularization slice 5). Help copy stays in index.html. */
import { t } from '../i18n/catalog.js';

/**
 * Where a help button is attached.
 * A disclosure gets a wrapper so the control sits beside the summary.
 * Any other section gets a heading row.
 */
export function helpAnchorPlan(tagName) {
  if (tagName === 'DETAILS') return 'disclosure';
  return 'heading';
}

const HELP_EDGE = 12;
const HELP_GAP = 8;

const overlaps = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** The shortest the panel may be squeezed to before it moves to the other side instead. */
const HELP_MIN_HEIGHT = 240;

/**
 * Where the help panel goes so it never covers the ? button that opened it.
 * Order: the bottom-right corner (the usual place); then the right edge just below or above the button,
 * scrolling inside that space; then the bottom-left and top-left corners; and on a screen too small for
 * any of those, above or below the button, whichever has more room. Returns pixels for left, top and max-height.
 */
export function helpPlacement(viewport, button, panel) {
  const width = Math.min(panel.width, viewport.width - 2 * HELP_EDGE);
  const height = Math.min(panel.height, viewport.height - 2 * HELP_EDGE);
  const right = viewport.width - HELP_EDGE - width, bottom = viewport.height - HELP_EDGE - height;
  const clear = (left, top, h) => !overlaps({left, top, right: left + width, bottom: top + h}, button);
  if (clear(right, bottom, height)) return {left: right, top: bottom, maxHeight: height};
  const below = viewport.height - button.bottom - HELP_GAP - HELP_EDGE, above = button.top - HELP_GAP - HELP_EDGE;
  const enough = Math.min(height, HELP_MIN_HEIGHT);
  const under = {left: right, top: button.bottom + HELP_GAP, maxHeight: Math.min(height, below)};
  const over = {left: right, maxHeight: Math.min(height, above)};
  over.top = button.top - HELP_GAP - over.maxHeight;
  for (const side of below >= above ? [under, over] : [over, under]) if (side.maxHeight >= enough) return side;
  for (const top of [bottom, HELP_EDGE]) if (clear(HELP_EDGE, top, height)) return {left: HELP_EDGE, top, maxHeight: height};
  return below >= above ? under : over;
}

/**
 * Create the shared help popover and the button helper.
 * Callers keep the words; this module keeps the popover, the close path, and the section wrapper.
 */
export function initHelpPopovers({$, frame}) {
  const help = document.createElement('section');
  help.id = 'contextHelp';
  help.className = 'context-help';
  help.setAttribute('popover', 'manual');
  help.setAttribute('role', 'dialog');
  help.setAttribute('aria-labelledby', 'contextHelpTitle');
  help.innerHTML = '<div class="help-heading"><h3 id="contextHelpTitle"></h3><button id="closeHelp" class="close-key"><svg class="close-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 4l16 16M20 4L4 20"/></svg></button></div><div id="contextHelpBody" role="group" aria-labelledby="contextHelpTitle"></div>';
  help.querySelector('#closeHelp').setAttribute('aria-label', t('ui', 'help.close'));
  document.body.append(help);
  let helpButton;
  // Every help title and its words, so Commands → Help topics can list them; extras run after a topic shows.
  const topics = new Map();
  const extras = new Map();

  function closeHelp() {
    if (!help.matches(':popover-open')) return;
    help.hidePopover();
    if (helpButton) helpButton.setAttribute('aria-expanded', 'false');
    if (helpButton) helpButton.focus({preventScroll: true});
  }

  $('closeHelp').onclick = closeHelp;

  /** Move the open panel clear of its ? button; the stylesheet's corner is the starting size. */
  function placeHelp() {
    if (!helpButton || !help.matches(':popover-open')) return;
    help.style.left = help.style.top = help.style.maxHeight = '';
    help.style.inset = '';
    const panel = help.getBoundingClientRect();
    const place = helpPlacement({width: innerWidth, height: innerHeight}, helpButton.getBoundingClientRect(), {width: panel.width, height: help.scrollHeight + (panel.height - help.clientHeight)});
    help.style.inset = 'auto';
    help.style.left = place.left + 'px';
    help.style.top = place.top + 'px';
    help.style.maxHeight = place.maxHeight + 'px';
    // Words too long for the panel scroll by keyboard too, so they take a Tab stop only then.
    const words = $('contextHelpBody');
    if (words.scrollHeight > words.clientHeight) words.tabIndex = 0;
    else words.removeAttribute('tabindex');
  }
  window.addEventListener('resize', placeHelp);

  // A tap anywhere outside the help closes it, as with every other pop-up. Its own ? buttons toggle it
  // instead. Focus stays where the person tapped. A tap elsewhere in the picture frame only closes help.
  document.addEventListener('pointerdown', (event) => {
    if (!help.matches(':popover-open') || !(event.target instanceof Element)) return;
    // The canvas has its own handler in index.html: it closes help, returns focus and swallows the tap.
    if (help.contains(event.target) || event.target.closest('.help-trigger, .help-topic, #canvas')) return;
    help.hidePopover();
    if (helpButton) helpButton.setAttribute('aria-expanded', 'false');
    if (frame?.contains(event.target)) { event.preventDefault(); event.stopPropagation(); }
  }, true);

  /**
   * Add a help button to `anchor`. By default it is a small "?" named "Help about <title>".
   * With `label`, it is a full-width row showing that word instead (Commands → Help topics).
   */
  function helpFor(anchor, title, body, { label } = {}) {
    topics.set(title, body);
    const button = document.createElement('button');
    button.type = 'button';
    if (label) {
      button.className = 'help-topic';
      button.textContent = label;
    } else {
      button.className = 'help-trigger';
      button.textContent = '?';
      button.setAttribute('aria-label', t('ui', 'help.about', { title: t('ui', 'help.lowercaseTitle') === 'yes' ? title.toLowerCase() : title }));
    }
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', 'contextHelp');
    button.onclick = () => {
      if (helpButton === button && help.matches(':popover-open')) {
        closeHelp();
        return;
      }
      if (helpButton) helpButton.setAttribute('aria-expanded', 'false');
      helpButton = button;
      $('contextHelpTitle').textContent = title;
      $('contextHelpBody').innerHTML = body;
      const parent = button.closest('dialog') || document.body;
      if (help.parentElement !== parent) {
        if (help.matches(':popover-open')) help.hidePopover();
        parent.append(help);
      }
      help.showPopover();
      $('contextHelpBody').scrollTop = 0;
      placeHelp();
      for (const extra of extras.get(title) ?? []) extra();
      button.setAttribute('aria-expanded', 'true');
      $('closeHelp').focus({preventScroll: true});
    };
    anchor.append(button);
  }

  function attachSection(section, title, body) {
    const anchor = document.createElement('div');
    if (helpAnchorPlan(section.tagName) === 'disclosure') {
      anchor.className = 'help-section';
      section.before(anchor);
      anchor.append(section);
    } else {
      anchor.className = 'section-heading';
      const heading = document.createElement('h3');
      heading.textContent = title;
      anchor.append(heading);
      section.prepend(anchor);
    }
    helpFor(anchor, title, body);
  }

  /** Run `fn` each time the topic `title` opens, to add notes kept elsewhere on the page. */
  function onShow(title, fn) {
    extras.set(title, [...(extras.get(title) ?? []), fn]);
  }

  /** Record a topic that has no button of its own; it can still be listed with topicButtons(). */
  function addTopic(title, body) {
    topics.set(title, body);
  }

  /** One labeled row per known title, in the order given. */
  function topicButtons(container, titles) {
    for (const title of titles) if (topics.has(title)) helpFor(container, title, topics.get(title), { label: title });
  }

  return {help, helpFor, closeHelp, attachSection, onShow, addTopic, topicButtons};
}
