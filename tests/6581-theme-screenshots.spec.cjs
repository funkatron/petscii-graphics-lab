const {test,expect}=require('@playwright/test');

test('capture Commodore enclosure styling in the full editor viewport',async({page},testInfo)=>{
 await page.addInitScript(()=>localStorage.removeItem('petscii-workspace-prefs'));
 await page.goto('/');
 await page.locator('.app[data-ready=true]').waitFor();
 await expect(page.locator('#canvas')).toBeVisible();
 await expect(page.getByRole('navigation',{name:'Tools'})).toBeVisible();
 await expect(page.getByRole('toolbar',{name:'Brush'})).toBeVisible();
 const theme=await page.evaluate(()=>({
  id:document.documentElement.dataset.uiTheme,
  trim:getComputedStyle(document.documentElement).getPropertyValue('--case-trim').trim(),
  highlight:getComputedStyle(document.documentElement).getPropertyValue('--case-highlight').trim()
 }));
 expect(theme).toEqual({id:'c64c',trim:'#d4cbb7',highlight:'#c94e1a'});
 await testInfo.attach('editor-viewport-'+testInfo.project.name,{body:await page.screenshot({animations:'disabled',fullPage:true}),contentType:'image/png'});
 // Show the Animation settings and the glyph tray together where space allows.
 if(!(await page.locator('#motionPanel').isVisible())){await page.locator('#commandsButton').click();await page.locator('#openAnimationSettings').click()}
 if(!(await page.locator('#glyphPicker').isVisible()))await page.locator('#glyphToggle').click();
 await expect(page.locator('#glyphPicker')).toBeVisible();
 await testInfo.attach('editor-panels-'+testInfo.project.name,{body:await page.screenshot({animations:'disabled',fullPage:true}),contentType:'image/png'});
 // Capture the actual animation preview, where the legacy theme previously leaked through.
 await page.locator('#glyphClose').click();
 await page.locator('#motionPanelClose').click(); // Close the panel: it covers this part of the canvas.
 await page.locator('#canvas').click({position:{x:30,y:30}}); // Seed a cell: empty artwork cannot preview.
 await page.locator('#quickPlay').click();
 await expect(page.locator('#previewBanner')).toBeVisible();
 await page.locator('#quickPlay').click(); // Pause to keep the capture deterministic.
 await page.locator('.strip-view .help-trigger').click();
 await expect(page.locator('#contextHelp')).toBeVisible();
 await testInfo.attach('animation-preview-help-'+testInfo.project.name,{body:await page.screenshot({animations:'disabled',fullPage:true}),contentType:'image/png'});

});
