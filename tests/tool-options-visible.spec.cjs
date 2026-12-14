const {test,expect,ui,setBrush}=require('./helpers.cjs');
// Raskin review H3, redesign phase 1: what the brush changes is always visible as two keys,
// no drawing tool has an option menu, and the canvas hint names the tool first.
test('brush keys are visible, tools have no menus, and the hint names the tool',async({page})=>{
 await page.addInitScript(()=>localStorage.removeItem('petscii-workspace-prefs'));
 await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();
 await expect(page.locator('details.tool-mode-menu')).toHaveCount(0);
 const icon=id=>page.locator('#'+id+' > svg path').getAttribute('d');
 await expect(page.locator('#tool-fill .tool-word')).toHaveText('Fill');
 expect(await icon('paint')).not.toBe(await icon('tool-fill'));
 for(const id of ['brushGlyphKey','brushInkKey']){
  const key=page.locator('#'+id);await expect(key).toBeVisible();
  // Each key shows its word and its state, with a preview of the glyph or ink above them.
  await expect(key.locator('.brush-key-word')).toHaveText(id==='brushGlyphKey'?'Glyph':'Ink');await expect(key.locator('.brush-key-state')).toHaveCount(0);
  const box=await key.boundingBox();expect(box.width).toBeGreaterThanOrEqual(44);expect(box.height).toBeGreaterThanOrEqual(44);
 }
 await expect(page.locator('#stageHint')).toHaveText(/^Draw · Glyph and ink · /);
 // The keys keep their place when their state changes.
 const before=await page.locator('#brushInkKey').boundingBox();
 await setBrush(page,'ink');
 expect(await page.locator('#brushInkKey').boundingBox()).toEqual(before);
 // The name says what is loaded; the tooltip says what the key does now.
 await expect(page.locator('#brushGlyphKey')).toHaveAttribute('title','Brush keeps each cell’s glyph');
 await expect(page.locator('#brushGlyphKey')).toHaveAccessibleName(/^Glyph: ID \d+$/);await expect(page.locator('#brushInkKey')).toHaveAccessibleName(/^Ink: .+/);
 await expect(page.locator('#stageHint')).toHaveText(/^Draw · Ink only · .+ · Drag to draw$/);
 // One pair of keys governs Paint, Fill and Pick.
 await ui(page,'#tool-fill');await expect(page.locator('#stageHint')).toHaveText(/^Fill · Ink only · .+ · Tap a matching region$/);
 await ui(page,'#tool-picker');await expect(page.locator('#stageHint')).toHaveText('Pick · Ink only · Tap a cell');
 await ui(page,'#tool-line');await expect(page.locator('#stageHint')).toHaveText(/^Line · .+ · Drag$/);
 await setBrush(page,'both');await ui(page,'#paint');
 await expect(page.locator('#stageHint')).toHaveText(/^Draw · Glyph and ink · /);
});
