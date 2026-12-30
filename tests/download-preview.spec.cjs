const {test,expect,ui,download,loadProject,project,chooseFrom}=require('./helpers.cjs');
const pixels=page=>page.locator('#downloadPreview').evaluate(c=>Array.from(c.getContext('2d').getImageData(0,0,c.width,c.height).data));
test.beforeEach(async({page})=>{
 await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();
 await loadProject(page,project([160,'','',''],4,1,{cellColors:[2,3,4,5],animation:{effect:'scroll-x',colorEffect:'color-wave',seconds:1,scale:2,background:'transparent'}}));
});
test('download dialog shows the exact animation export filename for the active tab',async({page})=>{
 await ui(page,'#projectFilename','fill','quiet-river');
 await page.locator('#projectFilename').dispatchEvent('input');
 await ui(page,'#downloadOpen');
 await page.locator('#export-tab-motion').click();
 await expect(page.locator('#exportFilenameText')).toHaveText('quiet-river-scroll-x_color-wave-64x16.gif');
 await page.locator('#export-tab-data').click();
 await ui(page,'#c64Mode','selectOption','animation');
 await expect(page.locator('#exportFilenameText')).toHaveText('quiet-river-c64-scroll-x_color-wave-4x1.prg');
 await chooseFrom(page,'c64Format','d64');
 await expect(page.locator('#exportFilenameText')).toHaveText('quiet-river-c64-scroll-x_color-wave-4x1.d64');
});
test('Animation plays the output preview in the modal and Stop restores its first frame without editing the project',async({page})=>{
 await page.clock.install();
 const before=await download(page,'#saveProject');await ui(page,'#animationFormat','selectOption','gif');
 const button=page.locator('#motionPreview'),first=await pixels(page);
 await expect(button).toHaveText('▶ Play preview');await button.focus();await page.keyboard.press('Space');
 await expect(button).toHaveText('■ Stop preview');await expect(button).toHaveAttribute('aria-pressed','true');
 await expect.poll(()=>pixels(page)).not.toEqual(first);await expect(page.locator('#downloadDialog')).toBeVisible();
 // Plays only in the dialog: the editor stays in drawing mode underneath.
 await expect(page.locator('#quickPlay')).toHaveAttribute('aria-pressed','false');await expect(page.locator('#motionMonitor')).toBeHidden();
 await chooseFrom(page,'animationFormat','video');await expect(button).toHaveText('■ Stop preview');
 await chooseFrom(page,'animationFormat','gif');await button.click();
 await expect(button).toHaveText('▶ Play preview');await expect(button).toHaveAttribute('aria-pressed','false');
 expect(await pixels(page)).toEqual(first);await page.clock.runFor(2000);expect(await pixels(page)).toEqual(first);
 await expect(page.locator('#motionMonitor')).toBeHidden();expect(await download(page,'#saveProject')).toEqual(before);
});
test('C64 animation shows the same live preview with canvas colors and synchronized Play/Stop controls',async({page})=>{
 await page.clock.install();
 await ui(page,'#c64Mode','selectOption','still');await expect(page.locator('#c64Preview')).toBeHidden();await expect(page.locator('#downloadFigure')).toBeVisible();await expect(page.locator('#downloadDescription')).toContainText('Still drawing as the native program shows it');
 await chooseFrom(page,'c64Mode','animation');await expect(page.locator('#downloadFigure')).toBeVisible();
 const first=await pixels(page),button=page.locator('#c64Preview');
 await expect(page.locator('#downloadDimensions')).toContainText('320 × 200 pixels · 4 × 1 cells centered');
 expect(await page.locator('#downloadPreview').evaluate(c=>Array.from(c.getContext('2d').getImageData(18*8+4,12*8+4,1,1).data))).toEqual([104,55,43,255]);
 expect(first.slice(0,4)).toEqual([53,40,121,255]);
 expect(first.filter((_,i)=>i%4===3).every(a=>a===255)).toBe(true);
 await button.click();await expect(button).toHaveText('■ Stop preview');
 await page.clock.runFor(250);expect(await pixels(page)).not.toEqual(first);
 await chooseFrom(page,'c64Format','d64');await expect(button).toHaveText('■ Stop preview');
 await page.locator('#export-tab-motion').click();await expect(page.locator('#motionPreview')).toHaveText('■ Stop preview');
 await page.locator('#motionPreview').click();await page.locator('#export-tab-data').click();
 await expect(button).toHaveText('▶ Play preview');expect(await pixels(page)).toEqual(first);
 await page.clock.runFor(2000);expect(await pixels(page)).toEqual(first);
 // Opening Download pauses a playing monitor; the dialog's own control starts fresh.
 await page.locator('#downloadClose').click();await ui(page,'#quickPlay');await expect(page.locator('#motionMonitor')).toBeVisible();
 await ui(page,'#c64Mode','selectOption','animation');await expect(button).toHaveText('▶ Play preview');
 await expect(page.locator('#quickPlay')).toHaveAttribute('aria-pressed','false');await expect(page.locator('#motionMonitorButton')).toHaveAccessibleName(/paused/);
 // Playing in the dialog stops the paused monitor.
 await button.click();await expect(button).toHaveText('■ Stop preview');await expect(page.locator('#motionMonitor')).toBeHidden();
});
test('modal preview controls fit portrait and landscape iPad layouts',async({page},testInfo)=>{
 for(const [width,height] of [[810,1080],[1080,810]]){
  await page.setViewportSize({width,height});
  for(const selector of ['#motionPreview','#c64Preview']){
   if(selector==='#motionPreview')await ui(page,'#animationFormat','selectOption','gif');else await ui(page,'#c64Mode','selectOption','animation');
   await expect(page.locator(selector)).toBeInViewport();await expect(page.locator('#downloadPreview')).toBeInViewport();
   expect(await page.locator('#downloadDialog').evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);
   await page.screenshot({path:'/tmp/petscii-preview-'+testInfo.project.name+'-'+width+'-'+selector.slice(1)+'.png',fullPage:true});
  }
 }
});
test('Native program still drawing previews the picture centered on the C64 screen',async({page})=>{
 // 2×1 solid block (glyph 160) in white on blue: centered at columns 19–20, row 12 of 40×25.
 await loadProject(page,project([160,160],2,1,{colors:{ink:1,background:6},cellColors:[1,1]}));
 await ui(page,'#c64Mode','selectOption','still');
 await expect(page.locator('#downloadFigure')).toBeVisible();
 await expect(page.locator('#downloadDimensions')).toContainText('2 × 1 cells centered');
 const px=await page.locator('#downloadPreview').evaluate(c=>{const g=c.getContext('2d');const at=(x,y)=>[...g.getImageData(x,y,1,1).data].slice(0,3).join(',');return {w:c.width,h:c.height,corner:at(1,1),ink:at(19*8+4,12*8+4),ink2:at(20*8+4,12*8+4),beside:at(18*8+4,12*8+4)}});
 expect([px.w,px.h]).toEqual([320,200]);
 expect(px.ink).toBe(px.ink2);
 expect(px.ink).not.toBe(px.corner);
 expect(px.beside).toBe(px.corner);
});
test('dialog preview leaves the editor canvas still and stops when the dialog closes or no animation is chosen',async({page})=>{
 await page.clock.install();
 await ui(page,'#c64Mode','selectOption','animation');
 const button=page.locator('#c64Preview'),editor=()=>page.locator('#canvas').evaluate(c=>c.toDataURL());
 const editorBefore=await editor(),dialogFirst=await pixels(page);
 await button.click();await page.clock.runFor(500);
 expect(await pixels(page)).not.toEqual(dialogFirst);
 expect(await editor()).toEqual(editorBefore);
 // Choosing Still drawing stops dialog playback.
 await chooseFrom(page,'c64Mode','still');
 await chooseFrom(page,'c64Mode','animation');await expect(button).toHaveText('▶ Play preview');
 // Switching to the Image tab stops it too.
 await button.click();await expect(button).toHaveText('■ Stop preview');
 await page.locator('#export-tab-still').click();await page.locator('#export-tab-data').click();await expect(button).toHaveText('▶ Play preview');
 // Closing the dialog stops it, and the editor is back in drawing mode.
 await button.click();await expect(button).toHaveText('■ Stop preview');
 await page.locator('#downloadClose').click();
 await expect(page.locator('#motionMonitor')).toBeHidden();await expect(page.locator('#quickPlay')).toHaveAttribute('aria-pressed','false');
 await page.clock.runFor(500);expect(await editor()).toEqual(editorBefore);
 await ui(page,'#c64Mode','selectOption','animation');await expect(button).toHaveText('▶ Play preview');
});
test('download dialog heading keeps help beside the title, and every export tab reads as a button',async({page})=>{
 await page.locator('#stripDownload').click();
 await expect(page.locator('#downloadDialog')).toBeVisible();
 const title=await page.locator('#downloadTitle').boundingBox();
 const help=await page.getByRole('button',{name:'Help about download artwork'}).boundingBox();
 // Same row: the help key's middle lies within the title's height, to its right.
 expect(help.y+help.height/2).toBeGreaterThan(title.y);
 expect(help.y+help.height/2).toBeLessThan(title.y+title.height);
 expect(help.x).toBeGreaterThan(title.x+title.width-1);
 const fills=await page.locator('#exportTabs [role=tab]').evaluateAll(tabs=>tabs.map(t=>({selected:t.getAttribute('aria-selected')==='true',fill:getComputedStyle(t).backgroundColor})));
 const dialogFill=await page.locator('#downloadDialog').evaluate(d=>getComputedStyle(d).backgroundColor);
 for(const tab of fills.filter(t=>!t.selected)){
  expect(tab.fill).not.toBe('rgba(0, 0, 0, 0)');
  expect(tab.fill).not.toBe(dialogFill);
 }
});
for(const width of [null,390])test('Native program tab puts Play preview and the readiness panel under the preview'+(width?' (phone width)':''),async({page})=>{
 if(width)await page.setViewportSize({width,height:844});
 await ui(page,'#export-tab-data');
 await ui(page,'#c64Mode','selectOption','animation');
 const readiness=page.locator('#c64Readiness');
 await expect(readiness).toContainText(/Ready|Needs adjustment|Timing warning/);
 await expect(page.locator('#c64Preview')).toBeVisible();
 const figure=await page.locator('#downloadFigure').boundingBox(),play=await page.locator('#c64Preview').boundingBox(),panel=await readiness.boundingBox();
 const settings=await page.locator('#c64FormatChoices').boundingBox();
 const wide=await page.evaluate(()=>innerWidth>600);
 if(wide){
  // Same column as the preview, stacked below it, beside the settings.
  for(const box of [play,panel]){expect(box.x).toBeGreaterThanOrEqual(figure.x-1);expect(box.x).toBeGreaterThan(settings.x+settings.width)}
  expect(play.y).toBeGreaterThan(figure.y+figure.height-1);
  expect(panel.y).toBeGreaterThan(play.y+play.height-1);
 }else{
  // Narrow: the preview leads, and the key and panel follow the settings.
  expect(play.y).toBeGreaterThan(settings.y);
  expect(panel.y).toBeGreaterThan(play.y);
 }
 await ui(page,'#c64Mode','selectOption','still');
 await expect(page.locator('#c64Preview')).toBeHidden();
 await ui(page,'#export-tab-motion');
 await expect(readiness).toBeHidden();
});
test('Download and Symmetry offer their choices as buttons that follow the settings',async({page})=>{
 await ui(page,'#png','focus');
 const dialog=page.locator('#downloadDialog'),group=name=>dialog.getByRole('group',{name});
 await expect(dialog.getByRole('combobox')).toHaveCount(0);
 const resolution=group(/^PNG resolution/);await expect(resolution.getByRole('button')).toHaveText(['16','32','64','128','256']);
 await expect(resolution.getByRole('button',{pressed:true})).toHaveText('64');
 await resolution.getByRole('button',{name:'32',exact:true}).click();
 await expect(resolution.getByRole('button',{pressed:true})).toHaveText('32');await expect(page.locator('#pngScale')).toHaveValue('2');
 // An expansion always downloads a disk: the format follows, and cannot be changed until it is off again.
 await page.getByRole('tab',{name:/Native program/}).click();
 const memory=group('Expanded memory');await expect(memory.getByRole('button')).toHaveCount(2);
 await memory.getByRole('button',{name:/^REU/}).click();
 const format=group(/file format$/);await expect(format.getByRole('button',{pressed:true})).toHaveAttribute('data-value','d64');
 for(const choice of await format.getByRole('button').all())await expect(choice).toBeDisabled();
 await memory.getByRole('button',{name:'None'}).click();for(const choice of await format.getByRole('button').all())await expect(choice).toBeEnabled();
 await page.locator('#downloadClose').click();
 await page.locator('#symmetrySummary').click();const popover=page.locator('#symmetryPopover');
 await expect(popover.getByRole('combobox')).toHaveCount(0);await popover.getByRole('button',{name:'Left/right'}).click();
 await page.locator('#symmetrySummary').click();await expect(popover.getByRole('button',{pressed:true})).toHaveText('Left/right');
});
