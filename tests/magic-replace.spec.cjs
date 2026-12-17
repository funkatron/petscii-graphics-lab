const {test, expect, ui, reveal, download, loadProject, project} = require('./helpers.cjs');

test.beforeEach(async ({page}) => {
  await page.goto('/');
  await page.locator('.app[data-ready=true]').waitFor();
});

test('replace ink and glyph with one undo each', async ({page}) => {
  await loadProject(page, project([160, 102], 2, 1, {cellColors: [1, 2]}));
  const before = JSON.parse(await download(page, '#saveProject'));
  await reveal(page, '#replaceInkFromPalette');
  await page.locator('#replaceInkFromPalette button[data-ink="1"]').click();
  await page.locator('#replaceInkToPalette button[data-ink="3"]').click();
  await ui(page, '#applyReplaceInk');
  let mid = JSON.parse(await download(page, '#saveProject'));
  expect(mid.cellColors[0]).toBe(3);
  expect(mid.cellColors[1]).toBe(2);
  // Replace glyph borrows the glyph tray: the sheet steps aside, then returns with the form open.
  await ui(page, '#replaceGlyphFromPick');
  await expect(page.locator('#commandSheet')).toBeHidden();
  await page.locator('#palette button[data-g="102"]').first().click();
  await expect(page.locator('#replaceGlyphForm')).toBeVisible();
  await expect(page.locator('#replaceGlyphFromLabel')).toHaveText('#102');
  await ui(page, '#replaceGlyphToPick');
  await page.locator('#palette button[data-g="160"]').first().click();
  await expect(page.locator('#replaceGlyphForm')).toBeVisible();
  await ui(page, '#applyReplaceGlyph');
  mid = JSON.parse(await download(page, '#saveProject'));
  expect(mid.grid).toEqual([160, 160]);
  await ui(page, '#undo');
  await ui(page, '#undo');
  expect(JSON.parse(await download(page, '#saveProject'))).toEqual(before);
});
// Raskin review M4: Picture commands sit apart from drawing tools, name their colors,
// default To ink to the brush ink, and act on the selection when there is one.
test('picture commands default to brush ink, name colors and respect a selection', async ({page}) => {
  await page.setViewportSize({width: 1180, height: 820});
  await loadProject(page, project([160, 160, 160, 160], 4, 1, {cellColors: [1, 1, 1, 1]}));
  // In Commands → Picture, apart from the drawing tools in the rail.
  await expect(page.locator('#commandSheet [data-column=picture] #recolorDrawing')).toHaveCount(1);
  await expect(page.locator('#toolRail #recolorDrawing')).toHaveCount(0);
  // Defaults: To = current brush ink, From = the most used other ink; both named.
  await page.locator('#quickInkPalette button[data-ink="5"]').click();
  await reveal(page, '#replaceInkToPalette');
  await expect(page.locator('#replaceInkToPalette button[data-ink="5"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#replaceInkFromPalette button[data-ink="1"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#replaceInkSummary')).toHaveText(/^\S.* → \S/);
  await page.keyboard.press('Escape');
  // Select the first two cells, then recolor: only the selection changes.
  await ui(page, '#tool-select');
  const canvas = page.locator('#canvas');
  await canvas.focus();
  await page.keyboard.press('Enter'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter');
  await expect(page.locator('#deselect')).toBeVisible();
  await reveal(page, '#recolorDrawing');
  await expect(page.locator('#recolorDrawing')).toHaveText('Recolor selection with brush ink');
  await ui(page, '#recolorDrawing');
  const saved = JSON.parse(await download(page, '#saveProject'));
  expect(saved.cellColors).toEqual([5, 5, 1, 1]);
});

// Closing the tray without a choice returns to the sheet with the form open, and changes nothing.
test('closing the glyph tray while choosing a Replace glyph returns to the form', async ({page}) => {
  await loadProject(page, project([160, 102], 2, 1));
  await ui(page, '#replaceGlyphFromPick');
  await expect(page.locator('#glyphPicker')).toBeVisible();
  await page.locator('#glyphClose').click();
  await expect(page.locator('#commandSheet')).toBeVisible();
  await expect(page.locator('#replaceGlyphForm')).toBeVisible();
  await expect(page.locator('#replaceGlyphFromLabel')).toHaveText('#160');
});

// Edward, 17 December 2026: From lists only the inks you can see, and starts on the brush ink.
const visibleFromInks = page => page.locator('#replaceInkFromPalette button:visible').evaluateAll(buttons => buttons.map(b => Number(b.dataset.ink)));

test('From ink lists only visible canvas inks and starts on the brush ink', async ({page}) => {
  // Ink 7 sits under a space (screen code 32) and ink 9 under a bank-two space (288): neither shows.
  await loadProject(page, project([160, 102, 32, 288, 160, ''], 6, 1, {cellColors: [1, 3, 7, 9, 3, 12]}));
  await page.locator('#quickInkPalette button[data-ink="3"]').click();
  await reveal(page, '#replaceInkFromPalette');
  expect(await visibleFromInks(page)).toEqual([1, 3]);
  await expect(page.locator('#replaceInkFromPalette button[data-ink="3"]')).toHaveAttribute('aria-pressed', 'true');
  // To offers every ink and starts on the most-used other visible ink.
  await expect(page.locator('#replaceInkToPalette button:visible')).toHaveCount(16);
  await expect(page.locator('#replaceInkToPalette button[data-ink="1"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#replaceInkFromEmpty')).toBeHidden();
  await ui(page, '#applyReplaceInk');
  const saved = JSON.parse(await download(page, '#saveProject'));
  expect(saved.cellColors).toEqual([1, 1, 7, 9, 1, 12]);
});

test('From ink falls back to the most-used ink and follows the selection', async ({page}) => {
  await loadProject(page, project([160, 160, 160, 102], 4, 1, {cellColors: [4, 4, 4, 6]}));
  await page.locator('#quickInkPalette button[data-ink="2"]').click();
  await reveal(page, '#replaceInkFromPalette');
  expect(await visibleFromInks(page)).toEqual([4, 6]);
  await expect(page.locator('#replaceInkFromPalette button[data-ink="4"]')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  // Select only the last cell: From lists that cell's ink alone.
  await ui(page, '#tool-select');
  const canvas = page.locator('#canvas');
  await canvas.focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter'); await page.keyboard.press('Enter');
  await expect(page.locator('#deselect')).toBeVisible();
  await reveal(page, '#replaceInkFromPalette');
  expect(await visibleFromInks(page)).toEqual([6]);
  await expect(page.locator('#replaceInkFromPalette button[data-ink="6"]')).toHaveAttribute('aria-pressed', 'true');
});

test('an empty canvas says there is no ink to replace', async ({page}) => {
  await loadProject(page, project(['', 32, ''], 3, 1, {cellColors: [1, 5, 1]}));
  await reveal(page, '#replaceInkFromPalette');
  await expect(page.locator('#replaceInkFromEmpty')).toBeVisible();
  expect(await visibleFromInks(page)).toEqual([]);
  await expect(page.locator('#applyReplaceInk')).toBeDisabled();
});

test('Plus/4 From ink lists only the used inks in a flowing grid', async ({page}) => {
  page.on('dialog', dialog => dialog.accept());
  await ui(page, '#workspaceMachine', 'selectOption', 'plus4');
  await loadProject(page, project([160, 160, 102], 3, 1, {cellColors: [0, 50, 113]}));
  await reveal(page, '#replaceInkFromPalette');
  expect((await visibleFromInks(page)).sort((a, b) => a - b)).toEqual([0, 50, 113]);
  await expect(page.locator('#replaceInkFromPalette')).not.toHaveClass(/ted-grid/);
  await expect(page.locator('#replaceInkToPalette')).toHaveClass(/ted-grid/);
});
