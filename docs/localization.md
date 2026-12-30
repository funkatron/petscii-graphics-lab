# Interface languages

The editor's interface can be shown in more than one language. English is complete. **German is a draft in progress** and is not offered to anyone automatically.

## See the German draft

1. Open the editor with `?lang=de` at the end of the address, for example `https://funkatron.github.io/petscii-graphics-lab/?lang=de`.
2. The editor remembers the choice on this device.
3. To go back, open the editor with `?lang=en`.

You can also choose it in the editor: open **Commands**, find **Language** under **Settings and help**, and tap **Deutsch**. The page loads again in German and comes back to **Commands**. Your drawing is kept; the Undo history is not.

## What is German now

| Part | State |
| --- | --- |
| Text written in the page itself: the top strip, **Commands**, the animation tray, the glyph tray, the dock labels, the **Download artwork** dialog, the welcome sheet | German draft (668 messages) |
| Tool names in the rail, the canvas hint, messages in the top strip (status line), the zoom and Symmetry keys, the animation tray's tab summaries, and color names in the hint and messages | German draft |
| Ink keys and palettes, the glyph tray's families, On marks in **Commands**, animation choices and their summaries, the area-marking bar, text entry, selection actions, the Project key, the welcome examples, and the lines under the Download preview | German draft |
| Long help text a script writes: help popovers and **Help topics**, the notes under each movement, the machine and expanded-memory notes, the readiness panel in **Download artwork**, and the questions before replacing a drawing | German draft |
| Reasons given by the exporters when a download fails, by project checking when a file is rejected, and by the timing check when an animation is too fast (`i18n/*/reason.js`) | German draft |
| Errors that only a bug in the editor can cause, such as a broken player program | English only |
| The user guide and other documents | English only |
| Downloaded files, format headers such as `PETSCII-GLYPHS`, generated project names, and text shown by programs on the Commodore | Never translated |

Nobody fluent has reviewed the German text yet. Treat every German message as a suggestion.

## Terms used below

- **Message:** one piece of interface text, such as a button label or a sentence of help.
- **Key:** the name a message is found by, such as `saveStatus`. A key never changes with the language.
- **Catalog:** the list of all messages of one language.

## How it works

- Each language has four catalogs with the same keys: `page.js` for text in the page markup, `status.js` for the status line, `reason.js` for why something could not be done, and `ui.js` for other text scripts write (tool names, the canvas hint, color names).
- A script gets its text with `t(group, key, values)` from `i18n/catalog.js`, for example `t('ui', 'tool.fill')`. An unknown key or a missing value is an error, so a mistake is not shown as blank text.
- English stays in `index.html`. Each element that holds text names its message:
  - `data-i18n="key"` for an element's own text.
  - `data-i18n-attr="aria-label:key;title:key"` for `aria-label`, `title`, `placeholder`, `data-keywords` and `alt`.
  - `data-i18n-rich="key"` for a sentence with elements inside it. In the message, `{0}`, `{1}` and so on stand for those elements in order, so a translation can move them.
- `i18n/catalog.js` puts the chosen language into the page (`translatePage()`), before any other script reads it. In English it changes nothing.
- `i18n/locale.js` chooses the language once per page load: `?lang=` in the address, then the stored choice (`petscii-locale` in `localStorage`), then the browser's languages, then English. Only languages in `AUTOMATIC_LOCALES` are chosen from the browser's settings; German is not in that list yet.
- `i18n/format.js` fills values into a message. It supports `{name}`, numbers in the language's format (`{bytes, number}`), plurals (`{count, plural, one {# cell} other {# cells}}`) and choices (`{tool, select, draw {…} other {…}}`). It has no dependency, because the editor has no build step.

## Change or add page text

1. Edit the text in `index.html`.
2. If the element is new, give it a `data-i18n` key (or one of the other two attributes above).
3. Put the same English text in `i18n/en/page.js` and a translation in every other catalog.
4. Run `npx playwright test tests/i18n.spec.cjs` and `node --test tests/i18n.unit.mjs`.

The tests fail when markup text has no message, when the English catalog and the markup differ, when a catalog is missing a key, when a translation drops a `{0}` or a value, and when a sentence of five words or more is left in English.

## Change or add text a script writes

1. Add the message to `i18n/en/ui.js` (or `status.js` for the status line) and to every other language.
2. Use `t('ui', 'your.key', {values})` in the script. Do not join pieces of a sentence in code; put the whole sentence in one message and let it choose its wording with `select` or `plural`.
3. For a status message, add the key and its kind to `editor/status-messages.js`.
4. Color names come from the color tables in English. Show one with `colorName()` from `editor/color-names.js`.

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

1. Choose German from the browser's settings (the **Language** row in **Commands → Settings and help** is done).
2. Ask a German speaker to review the text, with the review sheet below. Then Dutch.

## Have a translation reviewed

1. Run `node scripts/translation-review-sheet.mjs de`. It writes `translation-review-de.csv`.
2. Send the file to the reviewer, with the address of the draft (`?lang=de`) so they can see each text in place. The file opens in any spreadsheet app.
3. The reviewer fills in **Better wording** and **Comment** only where something should change.
4. Copy each change into the message named in the **Key** column, then run the tests under [Change or add page text](#change-or-add-page-text).

Do not commit the file; make a new one whenever the text has changed.
