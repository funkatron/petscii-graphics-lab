# Interface languages

The editor's interface can be shown in more than one language. English is complete. **German is a draft in progress** and is not offered to anyone automatically.

## See the German draft

1. Open the editor with `?lang=de` at the end of the address, for example `https://funkatron.github.io/petscii-graphics-lab/?lang=de`.
2. The editor remembers the choice on this device.
3. To go back, open the editor with `?lang=en`.

There is no Language row in **Commands** yet. It is added when the German text is complete.

## What is German now

| Part | State |
| --- | --- |
| Text written in the page itself: the top strip, **Commands**, the animation tray, the glyph tray, the dock labels, the **Download artwork** dialog, the welcome sheet | German draft (668 messages) |
| Text a script writes while you work: tool names in the rail, messages in the top strip, the canvas hint, color names, help popovers, On/Off marks | Still English (next step) |
| The user guide and other documents | English only |
| Downloaded files, format headers such as `PETSCII-GLYPHS`, generated project names, and text shown by programs on the Commodore | Never translated |

Nobody fluent has reviewed the German text yet. Treat every German message as a suggestion.

## Terms used below

- **Message:** one piece of interface text, such as a button label or a sentence of help.
- **Key:** the name a message is found by, such as `saveStatus`. A key never changes with the language.
- **Catalog:** the list of all messages of one language.

## How it works

- `i18n/en/page.js` and `i18n/de/page.js` are the catalogs for text in the page markup. They have the same keys.
- English stays in `index.html`. Each element that holds text names its message:
  - `data-i18n="key"` for an element's own text.
  - `data-i18n-attr="aria-label:key;title:key"` for `aria-label`, `title`, `placeholder`, `data-keywords` and `alt`.
  - `data-i18n-rich="key"` for a sentence with elements inside it. In the message, `{0}`, `{1}` and so on stand for those elements in order, so a translation can move them.
- `i18n/catalog.js` puts the chosen language into the page (`translatePage()`), before any other script reads it. In English it changes nothing.
- `i18n/locale.js` chooses the language once per page load: `?lang=` in the address, then the stored choice (`petscii-locale` in `localStorage`), then the browser's languages, then English. Only languages in `AUTOMATIC_LOCALES` are chosen from the browser's settings; German is not in that list yet.
- `i18n/format.js` fills values into a message. It supports `{name}`, plurals (`{count, plural, one {# cell} other {# cells}}`) and choices (`{tool, select, draw {…} other {…}}`). It has no dependency, because the editor has no build step.

## Change or add page text

1. Edit the text in `index.html`.
2. If the element is new, give it a `data-i18n` key (or one of the other two attributes above).
3. Put the same English text in `i18n/en/page.js` and a translation in every other catalog.
4. Run `npx playwright test tests/i18n.spec.cjs` and `node --test tests/i18n.unit.mjs`.

The tests fail when markup text has no message, when the English catalog and the markup differ, when a catalog is missing a key, when a translation drops a `{0}` or a value, and when a sentence of five words or more is left in English.

## German wording

The notes at the top of `i18n/de/page.js` are the rules for the translator. In short:

| English | German | Note |
| --- | --- | --- |
| you | du | Informal address |
| glyph | Zeichen | |
| ink | Farbe; Zeichenfarbe | The longer word where a sentence must tell it from the background |
| Background | Hintergrund | The one shared background color |
| Backdrop | Kulisse | The animated paper behind the glyphs; needs a reviewer's opinion |
| loop / cycles | Schleife / Durchläufe | |
| frame | Einzelbild | |
| Machine | Rechner | |

Product, machine and format names stay as they are: PETSCII Graphics Lab, C64, Plus/4, PRG, REU.

## Planned next

1. Move the text scripts write (status messages, tool names, hints, help) into catalogs.
2. Check that the longer German text fits at every supported screen size.
3. Add a **Language** row to **Commands → Settings and help**, and choose German from the browser's settings.
4. Ask a German speaker to review the text. Then Dutch.
