// Read a cut-off message in full. Some lines keep a fixed slot so the controls beside them never
// move (the status and hint in the top strip, the hint in the area bar, the text position). When
// their words do not fit, the line ends in "…" and its group is marked with data-cut; a tap, or
// Enter or Space, then opens the whole text in a popover under it. Nothing in the layout moves.

/** True when the element's words are wider than its box. A line with no box at all is hidden, not cut. */
export function isCut(element) {
  return element.clientWidth > 0 && element.scrollWidth > element.clientWidth + 1;
}

/**
 * Where the popover goes: under the group, starting at its left edge, kept inside the window.
 * @param {{width: number}} viewport
 * @param {{left: number, bottom: number}} anchor  The group's box.
 * @param {number} panelWidth
 * @param {number} [margin]
 */
export function popoverPlacement(viewport, anchor, panelWidth, margin = 8) {
  const left = Math.max(margin, Math.min(anchor.left, viewport.width - panelWidth - margin));
  return {left, top: anchor.bottom + 6};
}

/**
 * @param {{popover: HTMLElement, groups: {root: HTMLElement, lines: HTMLElement[]}[]}} options
 *   Each group is tapped as one: `root` is the tap target and `lines` are the texts it shows.
 */
export function initReadWhole({popover, groups}) {
  let openFor = null;

  function close({restoreFocus = false} = {}) {
    if (!openFor) return;
    const root = openFor.root;
    openFor = null;
    popover.hidden = true;
    popover.replaceChildren();
    root.removeAttribute('aria-expanded');
    if (restoreFocus) root.focus();
  }

  function open(group) {
    close();
    // The words are copied now, so a routine message that fades stays readable until dismissed.
    popover.replaceChildren(...group.lines.filter(line => line.textContent.trim()).map(line => {
      const paragraph = document.createElement('p');
      paragraph.textContent = line.textContent;
      return paragraph;
    }));
    popover.hidden = false;
    const place = popoverPlacement({width: document.documentElement.clientWidth}, group.root.getBoundingClientRect(), popover.offsetWidth);
    popover.style.left = place.left + 'px';
    popover.style.top = place.top + 'px';
    group.root.setAttribute('aria-expanded', 'true');
    openFor = group;
  }

  function sync(group) {
    const cut = group.lines.some(isCut);
    group.root.toggleAttribute('data-cut', cut);
    if (cut) group.root.tabIndex = 0;
    else group.root.removeAttribute('tabindex');
  }

  for (const group of groups) {
    const update = () => sync(group);
    new ResizeObserver(update).observe(group.root);
    const words = new MutationObserver(update);
    for (const line of group.lines) words.observe(line, {childList: true, characterData: true, subtree: true});
    update();
    group.root.addEventListener('click', () => {
      if (openFor === group) close();
      else if (group.root.hasAttribute('data-cut')) open(group);
    });
    group.root.addEventListener('keydown', event => {
      if (event.target !== group.root || !group.root.hasAttribute('data-cut')) return;
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      if (openFor === group) close();
      else open(group);
    });
  }

  document.addEventListener('pointerdown', event => {
    if (!openFor || popover.contains(event.target) || openFor.root.contains(event.target)) return;
    close();
  }, true);
  // On the window, so that Escape closes only the popover: the editor's own Escape handlers
  // (leaving area marking, dropping a selection) sit on the document and must not run as well.
  window.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !openFor) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    close({restoreFocus: true});
  }, true);

  return {close};
}
