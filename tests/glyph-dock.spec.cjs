const {test,expect,ui}=require('./helpers.cjs');
// Redesign phase 3: the glyph picker never docks, so the canvas keeps the width at every size.
// It opens over the stage and closing it leaves the canvas where it was. (Phase 4 turns it into a tray.)
for(const [width,height] of [[1440,900],[1180,820],[1179,820],[820,1180]])test(`glyph picker overlays the stage without resizing the canvas at ${width}x${height}`,async({page})=>{
 await page.setViewportSize({width,height});await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();
 const picker=page.locator('.glyph-picker'),canvas=page.locator('#canvas');
 await expect(picker).toBeHidden();
 const closed=await canvas.boundingBox();
 await ui(page,'#glyphToggle');
 await expect(picker).toBeVisible();await expect(page.locator('#glyphToggle')).toHaveAttribute('aria-expanded','true');
 expect(await canvas.boundingBox()).toEqual(closed);
 const p=await picker.boundingBox(),stage=await page.locator('.layout').boundingBox();
 expect(p.x).toBeGreaterThanOrEqual(stage.x);expect(p.x+p.width).toBeLessThanOrEqual(stage.x+stage.width);
 expect(p.y).toBeGreaterThanOrEqual(stage.y);expect(p.y+p.height).toBeLessThanOrEqual(stage.y+stage.height);
 await page.locator('#glyphClose').click();await expect(picker).toBeHidden();
 expect(await canvas.boundingBox()).toEqual(closed);
});
