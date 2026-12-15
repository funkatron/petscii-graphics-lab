const {expectOffered,reveal,test,expect,ui,project,loadProject,download}=require('./helpers.cjs');
test('animation settings sit in four tabs, pair their amounts and preserve projects at iPad sizes',async({page})=>{
 for(const [width,height]of [[810,1080],[1080,810]]){
  await page.setViewportSize({width,height});await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();
  await loadProject(page,project([160,0],2,1,{animation:{effect:'wave',colorEffect:'color-wave',seconds:2,scale:1,background:'dark',waveAmplitude:75,colorWaveAmplitude:25}}));
  await expect(page.locator('#canvasSizeGroup #columns')).toHaveCount(1);await expect(page.locator('#backgroundPopover #colorPalette')).toHaveCount(1);await expect(page.locator('#backgroundGroup #recolorDrawing')).toHaveCount(0);
  const before=JSON.parse(await download(page,'#saveProject'));await ui(page,'#waveAmplitude','selectOption','75');
  // Each section is a tab panel named by its tab; the cycle counts sit together on Timing.
  for(const [id,name]of [['animationTimeline','Timing'],['animationMovement','Movement'],['animationColors','Color'],['animationBackdrop','Backdrop']]){
   await page.getByRole('tab',{name:new RegExp('^'+name)}).click();await expect(page.locator('#'+id)).toBeVisible();await expect(page.locator('#'+id)).toHaveAccessibleName(new RegExp('^'+name));
   await expect(page.locator('#motionTray [role=tabpanel]:visible')).toHaveCount(1);
  }
  for(const id of ['animationCycles','animationColorCycles','animationBackgroundCycles'])await expect(page.locator('#animationTimeline #'+id)).toHaveCount(1);
  // Wavelength and Height share a row on the Movement and Color tabs.
  for(const [tab,left,right]of [['Movement','waveLength','waveAmplitude'],['Color','colorWaveLength','colorWaveAmplitude']]){
   await page.getByRole('tab',{name:new RegExp('^'+tab)}).click();
   const a=await page.locator('#'+left+'Choices').boundingBox(),b=await page.locator('#'+right+'Choices').boundingBox();expect(Math.abs(a.y-b.y)).toBeLessThan(2);expect(b.x).toBeGreaterThan(a.x+a.width-1);
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  expect(JSON.parse(await download(page,'#saveProject'))).toEqual(before);
  await ui(page,'#animationEffect','selectOption','none');await expectOffered(page,'#waveAmplitude',false);await expectOffered(page,'#colorWaveAmplitude');
  await ui(page,'#animationColor','selectOption','color-glow');await expectOffered(page,'#colorWaveAmplitude',false);
 }
});
test('canvas and paint-color groups preserve staged edits in both iPad layouts',async({page})=>{
 for(const [width,height]of [[810,1080],[1080,810]]){
  await page.setViewportSize({width,height});await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();await loadProject(page,project([160,257],2,1));const before=JSON.parse(await download(page,'#saveProject'));await ui(page,'#columns','focus');
  await page.locator('#columns').selectOption('3');await expect(page.locator('#canvasSizeGroup #resizeDraft')).toBeVisible();await ui(page,'#cancelResize');await reveal(page,'#swapColors');
  await expect(page.locator('#canvasSizeGroup')).toHaveAccessibleName('Canvas size');await expect(page.locator('#screenGroup')).toHaveAccessibleName('Screen look');
  const overflow=await page.locator('#commandSheet .command-columns').evaluate(e=>e.scrollWidth-e.clientWidth);expect(overflow).toBeLessThanOrEqual(1);expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);expect(JSON.parse(await download(page,'#saveProject'))).toEqual(before);
 }
});
