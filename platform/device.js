// What kind of device the editor runs on, for choices the browser's feature checks cannot settle.

/**
 * True on an iPad, iPhone or iPod. An iPad in Safari calls itself a Mac by default, but no Mac has a touch screen.
 * @param {{userAgent?: string, maxTouchPoints?: number}} nav  Usually `navigator`.
 */
export function isAppleTouchDevice(nav = {}) {
  const userAgent = nav.userAgent ?? '';
  return /iPad|iPhone|iPod/.test(userAgent) || /Macintosh/.test(userAgent) && nav.maxTouchPoints > 1;
}
