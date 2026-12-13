const {test,expect,ui,project,loadProject,download}=require('./helpers.cjs');
// Raskin review H2, revised for the Motion monitor (Phase 6a): playback never makes a drawing tool look or
// behave unavailable, and edits neither stop the monitor nor announce a mode change.
test('while the monitor plays or is paused every drawing tool stays available, and edits keep it showing',async({page})=>{
 await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();
 await loadProject(page,project([160,'',160,''],2,2,{animation:{effect:'scroll-x',seconds:2,scale:1,background:'dark'}}));
 await ui(page,'#quickPlay');await expect(page.locator('#motionMonitor')).toBeVisible();
 for(const paused of [false,true]){
  if(paused){await ui(page,'#quickPlay');await expect(page.locator('#motionMonitorButton')).toHaveAccessibleName(/paused/)}
  for(const id of ['paint','erase','tool-picker','tool-fill','tool-line','tool-rectangle','tool-select','tool-text']){
   await expect(page.locator('#'+id)).toBeEnabled();
   expect(await page.locator('#'+id).evaluate(e=>+getComputedStyle(e).opacity),id+' should look available').toBe(1);
  }
  await expect(page.locator('#stageHint')).not.toContainText('read-only');
 }
 await ui(page,'#tool-line');await expect(page.locator('#tool-line')).toHaveAttribute('aria-pressed','true');await ui(page,'#paint');
 const before=await download(page,'#saveProject');
 await page.locator('#quickInkPalette button').nth(2).click();
 await expect(page.locator('#motionMonitor')).toBeVisible();await expect(page.locator('#status')).not.toContainText('Returned to drawing');
 await ui(page,'#undo');await expect(page.locator('#motionMonitor')).toBeVisible();expect(await download(page,'#saveProject')).toEqual(before);
});
