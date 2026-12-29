const {test,expect}=require('@playwright/test');

test('capture Commodore enclosure styling in the full editor viewport',async({page},testInfo)=>{
 await page.addInitScript(()=>{localStorage.removeItem('petscii-workspace-prefs');localStorage.setItem('petscii-welcome-at-start','off')});
 await page.goto('/');
 await page.locator('.app[data-ready=true]').waitFor();
 await expect(page.locator('#canvas')).toBeVisible();
 await expect(page.getByRole('navigation',{name:'Tools'})).toBeVisible();
 await expect(page.getByRole('toolbar',{name:'Brush'})).toBeVisible();
 const theme=await page.evaluate(()=>({
  id:document.documentElement.dataset.uiTheme,
  trim:getComputedStyle(document.documentElement).getPropertyValue('--bg-stage').trim(),
  highlight:getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()
 }));
 expect(theme).toEqual({id:'c64c',trim:'#d3c9b5',highlight:'#bf4a19'});
 await testInfo.attach('editor-viewport-'+testInfo.project.name,{body:await page.screenshot({animations:'disabled',fullPage:true}),contentType:'image/png'});
 // One tray opens at a time: capture the Motion tray, then the glyph tray (which closes it).
 if(!(await page.locator('#motionTray').isVisible())){await page.locator('#openAnimationSettings').click()}
 await expect(page.locator('#motionTray')).toBeVisible();
 await testInfo.attach('editor-motion-tray-'+testInfo.project.name,{body:await page.screenshot({animations:'disabled',fullPage:true}),contentType:'image/png'});
 if(!(await page.locator('#glyphPicker').isVisible()))await page.locator('#glyphToggle').click();
 await expect(page.locator('#glyphPicker')).toBeVisible();await expect(page.locator('#motionTray')).toBeHidden();
 await testInfo.attach('editor-panels-'+testInfo.project.name,{body:await page.screenshot({animations:'disabled',fullPage:true}),contentType:'image/png'});
 // Capture the actual animation preview, where the legacy theme previously leaked through.
 await page.locator('#glyphClose').click();
 await page.locator('#canvas').click({position:{x:30,y:30}}); // Seed a cell: empty artwork cannot preview.
 await page.locator('#quickPlay').click();
 await expect(page.locator('#motionMonitor')).toBeVisible();
 await page.locator('#quickPlay').click(); // Pause to keep the capture deterministic.
 await page.getByRole('button',{name:'Help about drawing and saving'}).click();
 await expect(page.locator('#contextHelp')).toBeVisible();
 await testInfo.attach('animation-preview-help-'+testInfo.project.name,{body:await page.screenshot({animations:'disabled',fullPage:true}),contentType:'image/png'});

});
