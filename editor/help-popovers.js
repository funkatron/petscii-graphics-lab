/** Help popovers (modularization slice 5). Help copy stays in index.html. */

/**
 * Where a help button is attached.
 * A disclosure gets a wrapper so the control sits beside the summary.
 * Any other section gets a heading row.
 */
export function helpAnchorPlan(tagName) {
  if (tagName === 'DETAILS') return 'disclosure';
  return 'heading';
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
  help.innerHTML = '<button id="closeHelp" aria-label="Close help">✕</button><h3 id="contextHelpTitle"></h3><div id="contextHelpBody"></div>';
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
      button.setAttribute('aria-label', 'Help about ' + title.toLowerCase());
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
