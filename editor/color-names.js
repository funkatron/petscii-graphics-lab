// Color names in the interface language. The color tables (c64-colors.js, vdc-colors.js,
// plus4-colors.js) keep English names, which exports and saved data rely on; the interface shows
// the name through colorName().
import { t, hasMessage } from '../i18n/catalog.js';

// A Plus/4 color is a hue and a brightness step, such as "Blue L3".
const TED_SHADE = /^(.+) L(\d+)$/;
const messageKey = (name) => 'color.' + name.toLowerCase().replace(/[ -]+(\w)/g, (_, letter) => letter.toUpperCase());

/** `name` from a color table, in the interface language. A name with no message is shown as it is. */
export function colorName(name) {
  const shade = TED_SHADE.exec(name);
  if (shade) return t('ui', 'color.tedShade', { hue: colorName(shade[1]), luma: shade[2] });
  const key = messageKey(name);
  return hasMessage('ui', key) ? t('ui', key) : name;
}

/** The name shown for an ink that has no entry in the color table. */
export function numberedColorName(index) {
  return t('ui', 'color.numbered', { index });
}
