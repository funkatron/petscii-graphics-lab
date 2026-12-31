// What kind of device the editor runs on. Three separate questions, because one does not answer another:
// a Windows laptop can have a touch screen, and an iPad can have a keyboard and call itself a Mac.
// `nav` is usually `navigator`.

/**
 * True on an iPad, iPhone or iPod. An iPad in Safari calls itself a Mac by default, but no Mac has a touch screen.
 * @param {{userAgent?: string, maxTouchPoints?: number}} nav
 */
export function isAppleTouchDevice(nav = {}) {
  const userAgent = nav.userAgent ?? '';
  return /iPad|iPhone|iPod/.test(userAgent) || /Macintosh/.test(userAgent) && nav.maxTouchPoints > 1;
}

/**
 * True when the person mainly uses their fingers, false for a mouse or trackpad.
 * An iPad or iPhone always counts as touch, even with a trackpad attached (Edward, 31 December 2026).
 * @param {{userAgent?: string, maxTouchPoints?: number}} nav
 * @param {boolean} coarsePointer  Whether the media query `(pointer: coarse)` matches now.
 */
export function usesTouch(nav = {}, coarsePointer = false) {
  return coarsePointer || isAppleTouchDevice(nav);
}

/**
 * True where a keyboard has Command and Option: a Mac, iPad or iPhone. Elsewhere it has Ctrl and Alt.
 * @param {{platform?: string, userAgent?: string}} nav
 */
export function hasAppleKeyboard(nav = {}) {
  return /Mac|iPhone|iPad|iPod/.test(nav.platform ?? '') || /Macintosh|iPhone|iPad/.test(nav.userAgent ?? '');
}
