const { test, expect, readProjectAutosave, project, loadProject } = require('./helpers.cjs');

test('Field guide preserves the project and returns to Help topics', async ({ page }) => {
  await page.goto('/');
  await page.locator('.app[data-ready=true]').waitFor();
  const canvas = page.locator('#canvas');
  await canvas.click();
  await expect
    .poll(async () => (await readProjectAutosave(page))?.grid.some((g) => typeof g === 'number'))
    .toBe(true);
  const before = await readProjectAutosave(page);
  expect(before.grid.some((g) => typeof g === 'number')).toBe(true);
  const bounds = await canvas.boundingBox();
  await page.locator('#commandsButton').click();
  await page.locator('#helpTopicsCommand').click();
  const open = page.getByRole('button', { name: 'Field guide', exact: true });
  await open.click({ timeout: 4000 });
  const book = page.frameLocator('#guideFrame');
  const contents = book.getByRole('button', { name: 'Contents' });
  for (let i = 0; i < 14; i++) {
    if (await contents.isVisible()) await contents.click();
    await book.locator('#links button').nth(i).click();
    await expect(book.locator('#caption')).toContainText(i + 1 + ' / 14');
    if (i === 4) {
      const first = before.grid.findIndex((g) => typeof g === 'number');
      await expect(book.locator('#number')).toHaveText(String(first));
      await expect(book.locator('#values span').first()).toHaveText(String(before.grid[first]));
      await expect(book.locator('#formula')).toContainText(String(before.columns));
    }
    await book.getByRole('button', { name: 'Original plate' }).click();
    await expect
      .poll(() => book.locator('#spread img').evaluate((img) => img.naturalWidth))
      .toBeGreaterThan(0);
    await book.getByRole('button', { name: 'Study view' }).click();
  }
  await book.getByRole('button', { name: 'Back to help' }).click();
  await expect(open).toBeFocused();
  await open.click();
  await expect(book.locator('#caption')).toContainText('14 / 14');
  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();
  await page.locator('#commandSheetClose').click();
  await expect(canvas).toBeVisible();
  expect(await canvas.boundingBox()).toEqual(bounds);
  expect(await readProjectAutosave(page)).toEqual(before);
});

test('Cell inspector distinguishes empty cells, glyph IDs and screen codes', async ({ page }) => {
  await page.goto('/');
  await page.locator('.app[data-ready=true]').waitFor();
  await loadProject(page, project(['', 257, 0, ''], 2, 2));
  await page.locator('#commandsButton').click();
  await page.locator('#helpTopicsCommand').click();
  await page.getByRole('button', { name: 'Field guide', exact: true }).click();
  const book = page.frameLocator('#guideFrame');
  const contents = book.getByRole('button', { name: 'Contents' });
  if (await contents.isVisible()) await contents.click();
  await book.getByRole('searchbox').fill('cell');
  await book.getByRole('button', { name: /Inside a cell/ }).click();
  const fields = book.locator('#values span');
  await expect(fields.first()).toHaveText('257');
  await expect(fields.last()).toHaveText('$01');
  await book.getByRole('button', { name: '←', exact: true }).click();
  await expect(fields.first()).toHaveText('Empty');
  await book.getByRole('button', { name: '↓', exact: true }).click();
  await expect(fields.first()).toHaveText('0');
  await expect(fields.last()).toHaveText('$00');
});

test('German Help topics identifies the English guide and returns to the translated editor', async ({ page }) => {
  await page.goto('/?lang=de');
  await page.locator('.app[data-ready=true]').waitFor();
  await page.locator('#commandsButton').click();
  await page.locator('#helpTopicsCommand').click();
  const open = page.getByRole('button', { name: 'Bildhandbuch (Englisch)', exact: true });
  await open.click();
  await page.frameLocator('#guideFrame').getByRole('button', { name: 'Back to help' }).click();
  await expect(open).toBeFocused();
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
});
