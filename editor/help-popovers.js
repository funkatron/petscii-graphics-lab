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
export function initHelpPopovers({$}) {
  const help = document.createElement('section');
  help.id = 'contextHelp';
  help.className = 'context-help';
  help.setAttribute('popover', 'manual');
  help.setAttribute('role', 'dialog');
  help.setAttribute('aria-labelledby', 'contextHelpTitle');
  help.innerHTML = '<button id="closeHelp" aria-label="Close help">✕</button><h3 id="contextHelpTitle"></h3><div id="contextHelpBody"></div>';
  document.body.append(help);
  let helpButton;

  function closeHelp() {
    if (!help.matches(':popover-open')) return;
    help.hidePopover();
    if (helpButton) helpButton.setAttribute('aria-expanded', 'false');
    if (helpButton) helpButton.focus({preventScroll: true});
  }

  $('closeHelp').onclick = closeHelp;

  function helpFor(anchor, title, body) {
    const button = document.createElement('button');
    button.className = 'help-trigger';
    button.textContent = '?';
    button.setAttribute('aria-label', 'Help about ' + title.toLowerCase());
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

  return {help, helpFor, closeHelp, attachSection};
}
