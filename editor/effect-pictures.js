/** Small pictures for the animation tray's choosers: line drawings for movements, color bands for the rest. */

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

/** SVG path data in a 24 × 24 box, one per movement. */
export const MOVEMENT_PICTURES = Object.freeze({
  none: 'M4 5h16v14H4z',
  replay: 'M4 20l1-5L16 4l4 4L9 19zM13 7l4 4',
  scroll: 'M4 8h13M4 16h13M14 5l3 3-3 3M14 13l3 3-3 3',
  parallax: 'M3 18h18M6 13h12M9 8h6',
  wave: 'M3 7q3-4 6 0t6 0 6 0M3 13q3-4 6 0t6 0 6 0M3 19q3-4 6 0t6 0 6 0',
  'diagonal-wave': 'M3 13q1-5 5-5t5-5M5 19q1-5 6-6t6-6M11 21q1-5 5-5t5-5',
  'column-wave': 'M5 4v10M9 7v10M13 10v10M17 7v10M21 4v10',
  'fld-blinds': 'M4 4h16M4 7h16M4 13h16M4 16h16M12 20v-1M12 11v-1',
  'sine-scroll': 'M3 12q4.500-10 9 0t9 0M17 9l4 3',
  ripple: 'M10 12a2 2 0 1 0 4 0a2 2 0 1 0-4 0M6 12a6 6 0 1 0 12 0a6 6 0 1 0-12 0M2 12a10 10 0 1 0 20 0a10 10 0 1 0-20 0',
  'screen-melt': 'M4 4h16M5 4v9M9 4v15M13 4v7M17 4v13',
  kaleidoscope: 'M12 3v18M3 12h18M6 6l12 12M18 6L6 18',
  reassemble: 'M9 9h6v6H9zM4 4l2 2M20 4l-2 2M4 20l2-2M20 20l-2-2',
  life: 'M10 4h4v4h-4zM14 10h4v4h-4zM6 16h4v4H6zM10 16h4v4h-4zM14 16h4v4h-4z',
  'page-flip': 'M4 5h16v14H4zM12 5v14M12 5l5 3v14l-5-3',
  wipe: 'M4 5h16v14H4zM8 19L16 5M4 17l7-12M4 10l3-5',
  bonfire: 'M12 21c-4 0-6-3-6-6 0-4 4-5 4-11 4 2 4 5 4 7 1-1 1-2 1-3 2 2 3 4 3 7 0 3-2 6-6 6z',
  'logo-bounce': 'M3 5l5 13 5-9 4 9 4-6',
  'logo-stretch': 'M7 9h10v6H7zM12 6V2M10 4l2-2 2 2M12 18v4M10 20l2 2 2-2',
  starfield: 'M12 12L4 5M12 12l8-7M12 12l-7 7M12 12l8 6M12 3v3M12 18v3',
  'space-warp': 'M9 9L3 3M15 9l6-6M9 15l-6 6M15 15l6 6M12 8V3M12 16v5M8 12H3M16 12h5',
  'perspective-floor': 'M4 9h16M9 9L3 20M15 9l6 11M12 9v11M6 14h12',
  'curved-road': 'M5 21c0-8 10-6 6-17M17 21c0-8 2-8-3-17M4 4h16',
  'tunnel-flight': 'M3 3h18v18H3zM8 8h8v8H8zM3 3l5 5M21 3l-5 5M3 21l5-5M21 21l-5-5',
  'rotating-cube': 'M12 3l8 4.500v9L12 21l-8-4.500v-9zM12 12l8-4.500M12 12v9M12 12L4 7.500',
  'spinning-globe': 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M3 12h18M12 3c-5 5-5 13 0 18M12 3c5 5 5 13 0 18',
  'rolling-drum': 'M4 6h16M4 18h16M4 6q-3 6 0 12M20 6q3 6 0 12M4 10h16M4 14h16',
});

/** @returns {SVGElement} The line drawing for one movement. */
export function movementPicture(value) {
  const svg = document.createElementNS(SVG_NAMESPACE, 'svg');
  for (const [name, setting] of Object.entries({
    'aria-hidden': 'true', width: '28', height: '28', viewBox: '0 0 24 24', fill: 'none',
    stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
  })) svg.setAttribute(name, setting);
  const path = document.createElementNS(SVG_NAMESPACE, 'path');
  path.setAttribute('d', MOVEMENT_PICTURES[value] ?? MOVEMENT_PICTURES.none);
  svg.append(path);
  return svg;
}

/** @returns {HTMLElement} A box that shows color bands once paintSwatch() gives it colors. */
export function colorSwatch() {
  const swatch = document.createElement('span');
  swatch.className = 'effect-swatch';
  swatch.setAttribute('aria-hidden', 'true');
  return swatch;
}

/** Fills a swatch with equal bands of the given CSS colors, top to bottom. */
export function paintSwatch(swatch, colors) {
  const share = 100 / colors.length;
  const bands = colors.map((color, index) => `${color} ${index * share}% ${(index + 1) * share}%`).join(',');
  swatch.style.backgroundImage = `linear-gradient(${bands})`;
}
