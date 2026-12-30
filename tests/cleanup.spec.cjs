const {regions,test,expect,ui,project,loadProject,download,openCommands,closeCommands,openMotionPanel,closeMotionPanel}=require('./helpers.cjs');
test.beforeEach(async({page})=>{await page.goto('/');await page.locator('.app[data-ready=true]').waitFor()});
test('iPad rail keeps Undo and Redo together and selection leaves canvas stationary',async({page})=>{
 for(const [width,height] of [[810,1080],[1080,810]]){await page.setViewportSize({width,height});const u=await page.locator('#undo').boundingBox(),r=await page.locator('#redo').boundingBox();
  // The rail is a column in landscape and a row in portrait; Undo and Redo are neighbors in both.
  if(width>height){expect(u.x).toBe(r.x);expect(r.y-u.y-u.height).toBeLessThanOrEqual(8)}else{expect(u.y).toBe(r.y);expect(r.x-u.x-u.width).toBeLessThanOrEqual(8)}
  for(const key of [u,r]){expect(key.x).toBeGreaterThanOrEqual(0);expect(key.x+key.width).toBeLessThanOrEqual(width);expect(key.y+key.height).toBeLessThanOrEqual(height)}
  expect(await page.locator('#tool-stamp').count()).toBe(0);expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)}
 await loadProject(page,project(Array(16).fill(160),4,4));await ui(page,'#tool-select');const before=await page.locator('#canvas').boundingBox();await ui(page,'#tapPoints','check');await page.locator('#canvas').focus();await page.keyboard.press('Enter');await page.keyboard.press('ArrowRight');await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');await expect(page.locator('#deleteSelection')).toBeVisible();expect(await page.locator('#canvas').boundingBox()).toEqual(before);
});
test('help opens by keyboard, closes without painting, and returns focus',async({page})=>{
 const button=page.getByRole('button',{name:'Help about drawing and saving'});await button.focus();await page.keyboard.press('Enter');await expect(page.locator('#contextHelp')).toBeVisible();await page.locator('#canvas').click();await expect(page.locator('#contextHelp')).toBeHidden();await expect(button).toBeFocused();expect(JSON.parse(await download(page,'#saveProject')).grid.every(g=>g==='')).toBe(true);
});
test('section help stays beside collapsed headings and selection actions never cover the selection',async({page})=>{
 await openMotionPanel(page);
 {
  const help=page.locator('#motionTray').getByRole('button',{name:/help/i}).first();
  await expect(help).toBeVisible();
  const h=await help.boundingBox(),s=await page.locator('#effectTitle').boundingBox();expect(h.width).toBeGreaterThanOrEqual(44);expect(Math.abs(h.y+h.height/2-s.y-s.height/2)).toBeLessThan(12);
  await help.click();await page.locator('#closeHelp').click();await expect(help).toBeFocused();
 }
 await closeMotionPanel(page);
 // Commands sheet: help sits beside the column headings and returns focus.
 await openCommands(page);
 for(const id of ['commandHeadingProject','commandHeadingPicture','machineHelpAnchor']){
  const help=page.locator('#'+id+' > .help-trigger'),heading=page.locator('#'+id+' h3');
  await expect(help).toBeVisible();
  const h=await help.boundingBox(),s=await heading.boundingBox();expect(h.width).toBe(30);expect(Math.abs(h.y+h.height/2-s.y-s.height/2)).toBeLessThan(12);
  await help.click();await expect(page.locator('#commandSheet #contextHelp')).toBeVisible();await page.locator('#closeHelp').click();await expect(help).toBeFocused();
 }
 await closeCommands(page);
 await loadProject(page,project(Array(16).fill(160),4,4));await ui(page,'#tool-select');await page.locator('#canvas').focus();await page.keyboard.press('Enter');await page.keyboard.press('ArrowRight');await page.keyboard.press('Enter');
 // The selection is the first two cells of the top row; the actions float clear of them, inside the stage.
 const c=await page.locator('#canvas').boundingBox(),a=await regions.selectionActions(page).boundingBox(),stage=await regions.stage(page).boundingBox();
 const selected={x:c.x,y:c.y,width:c.width/2,height:c.height/4};
 expect(a.x<selected.x+selected.width&&selected.x<a.x+a.width&&a.y<selected.y+selected.height&&selected.y<a.y+a.height).toBe(false);
 expect(a.y).toBeGreaterThanOrEqual(stage.y);expect(a.y+a.height).toBeLessThanOrEqual(stage.y+stage.height+1);
});
test('two endpoints draw one undoable line and keep Line selected after undo',async({page})=>{
 await loadProject(page,project(Array(16).fill(''),4,4,{selectedGlyph:160}));await ui(page,'#tool-line');await page.locator('#canvas').focus();await page.keyboard.press('Enter');await page.keyboard.press('ArrowRight');await page.keyboard.press('ArrowRight');await page.keyboard.press('Enter');let p=JSON.parse(await download(page,'#saveProject'));expect(p.grid.slice(0,4)).toEqual([160,160,160,'']);await ui(page,'#undo');await expect(page.locator('#tool-line')).toHaveAttribute('aria-pressed','true');expect(JSON.parse(await download(page,'#saveProject')).grid.every(g=>g==='')).toBe(true);
});
test('a secondary pointer cannot finish a pending two-tap shape',async({page})=>{
 await loadProject(page,project(Array(16).fill(''),4,4,{selectedGlyph:160}));await ui(page,'#tool-line');await page.locator('#canvas').focus();await page.keyboard.press('Enter');await page.locator('#canvas').evaluate(c=>{const r=c.getBoundingClientRect();for(const type of ['pointerdown','pointerup'])c.dispatchEvent(new PointerEvent(type,{pointerId:22,pointerType:'touch',isPrimary:false,bubbles:true,cancelable:true,clientX:r.right-4,clientY:r.bottom-4}))});expect(JSON.parse(await download(page,'#saveProject')).grid.every(g=>g==='')).toBe(true);await ui(page,'#cancelTool');
});
test('C64 preflight reports geometry before attempting a download',async({page})=>{
 await loadProject(page,project(Array(26).fill(160),1,26));await ui(page,'#c64Mode','selectOption','still');await expect(page.locator('#c64Readiness')).toContainText('Needs adjustment');await expect(page.locator('#c64Readiness')).toContainText('40 × 25');
 await loadProject(page,project([160]));await expect(page.locator('#c64Readiness')).toContainText('Ready');await expect(page.locator('#c64Readiness')).toContainText('Program memory');
});
test('keyboard export navigation checks readiness and modal help remains operable',async({page})=>{
 await ui(page,'#downloadOpen');await page.locator('#export-tab-still').focus();await page.keyboard.press('End');await expect(page.locator('#c64Readiness')).toContainText('Ready');const help=page.getByRole('button',{name:'Help about c64 exports'});await help.click();await expect(page.locator('#downloadDialog #contextHelp')).toBeVisible();await expect(page.locator('#closeHelp')).toBeFocused();await page.locator('#closeHelp').click();await expect(help).toBeFocused();
});
test('missing glyph data cannot produce a misleading Ready result',async({page})=>{
 await page.route('**/assets/c64-glyphs.svg',r=>r.abort());await page.reload();await page.locator('.app[data-ready=true]').waitFor();await ui(page,'#c64Mode','selectOption','still');await expect(page.locator('#c64Readiness')).toContainText('Unable to check');await expect(page.locator('#c64Readiness')).toContainText('Reload glyphs');
});
test('second endpoint captures a mouse release outside the canvas',async({page})=>{
 await loadProject(page,project(Array(16).fill(''),4,4,{selectedGlyph:160}));await ui(page,'#tool-line');await ui(page,'#tapPoints','check');const r=await page.locator('#canvas').boundingBox();await page.mouse.click(r.x+r.width*.1,r.y+r.height*.1);await page.mouse.move(r.x+r.width*.5,r.y+r.height*.5);await page.mouse.down();await page.mouse.move(r.x+r.width+12,r.y+r.height*.5);await page.mouse.up();const p=JSON.parse(await download(page,'#saveProject'));expect(p.grid.filter(g=>g===160).length).toBeGreaterThan(1);await expect(page.locator('#cancelTool')).toBeHidden();
});
test('selection actions keep Select indicated and cancellation preserves the selected region',async({page})=>{
 await loadProject(page,project(Array(16).fill(160),4,4));await ui(page,'#tool-select');await page.locator('#canvas').focus();await page.keyboard.press('Enter');await page.keyboard.press('ArrowRight');await page.keyboard.press('Enter');await ui(page,'#duplicateSelection');await expect(page.locator('#tool-select')).toHaveAttribute('aria-pressed','true');await ui(page,'#cancelTool');await expect(page.locator('#tool-select')).toHaveAttribute('aria-pressed','true');await expect(page.locator('#duplicateSelection')).toBeVisible();expect(JSON.parse(await download(page,'#saveProject')).grid).toEqual(Array(16).fill(160));
});
test('shared C64 analysis exposes independent memory and speed blockers without relaxing export',async({page})=>{
 const result=await page.evaluate(async()=>{const {createC64Program}=await import('./c64-export.js');const input={columns:40,rows:24,background:6,ink:14,frames:Array.from({length:40},(_,f)=>({cells:Array.from({length:960},(_,i)=>(i+f)%256),inks:Array.from({length:960},(_,i)=>(i+f)%16),durationMs:20}))};const d=createC64Program({...input,analyze:true}).diagnostics;let rejected=false;try{createC64Program(input)}catch{rejected=true}const small={columns:1,rows:1,background:6,ink:14,frames:[{cells:[160],inks:[14],durationMs:1000}]};return {d,rejected,unchanged:JSON.stringify([...createC64Program(small).bytes])===JSON.stringify([...createC64Program({...small,analyze:true}).bytes])}});
 expect(result.d.programBytes).toBeGreaterThan(result.d.memoryLimit);expect(result.d.worstUpdateRatio).toBeGreaterThan(1);expect(result.rejected).toBe(true);expect(result.unchanged).toBe(true);
});
test('a tap on another control closes help, and the control still works',async({page})=>{
 const help=page.locator('#contextHelp');
 await page.getByRole('button',{name:'Help about drawing and saving'}).click();await expect(help).toBeVisible();
 await page.locator('#erase').click();await expect(help).toBeHidden();
 await expect(page.locator('#erase')).toHaveAttribute('aria-pressed','true');
 await expect(page.getByRole('button',{name:'Help about drawing and saving'})).toHaveAttribute('aria-expanded','false');
 // A tap inside the help does not count as outside.
 await page.getByRole('button',{name:'Help about drawing and saving'}).click();await expect(help).toBeVisible();
 await help.locator('#contextHelpBody').click();await expect(help).toBeVisible();
});
test('open help never covers its own ? button, so tapping ? again closes it',async({page})=>{
 const help=page.locator('#contextHelp');
 const buttons=page.getByRole('button',{name:/^Help about /}).filter({visible:true});const count=await buttons.count();expect(count).toBeGreaterThan(0);
 for(let i=0;i<count;i++){
  const button=buttons.nth(i);await button.click();await expect(help).toBeVisible();
  const [b,h]=await Promise.all([button.boundingBox(),help.boundingBox()]);
  const clear=h.y+h.height<=b.y||h.y>=b.y+b.height||h.x+h.width<=b.x||h.x>=b.x+b.width;
  expect(clear,'help covers button '+i).toBe(true);
  expect(h.y).toBeGreaterThanOrEqual(0);expect(h.y+h.height).toBeLessThanOrEqual(page.viewportSize().height);
  await button.click();await expect(help).toBeHidden();
 }
});

test('every close key draws an X as large as the pin beside it, in a 44 px target',async({page})=>{
 await loadProject(page,project([160,'','',''],4,1,{animation:{effect:'scroll-x',seconds:1,scale:1,background:'dark'}}));
 const check=async name=>{
  const key=page.getByRole('button',{name,exact:true}),icon=key.locator('svg path');await expect(icon).toBeVisible();
  const [k,x]=[await key.boundingBox(),await icon.boundingBox()];
  expect.soft(k.width,name).toBeGreaterThanOrEqual(44);expect.soft(k.height,name).toBeGreaterThanOrEqual(44);
  expect.soft(x.width,name).toBeGreaterThan(16);expect.soft(x.height,name).toBeGreaterThan(16);
  expect.soft(Math.abs(x.x+x.width/2-k.x-k.width/2),name).toBeLessThan(1);expect.soft(Math.abs(x.y+x.height/2-k.y-k.height/2),name).toBeLessThan(1);
  await key.click();await expect(key).toBeHidden();
 };
 await page.locator('#quickPlay').click();await check('Stop the animation');
 await page.locator('#openAnimationSettings').click();await page.locator('#motionTray .help-trigger').click();await check('Close help');
 await check('Close animation settings');
 await page.locator('#glyphToggle').click();await check('Close glyph tray');
 await page.locator('#projectIdentity').click();await check('Close project panel');
 await page.locator('#backgroundKey').click();await check('Close background palette');
 await page.locator('#stripDownload').click();await check('Close downloads');
});

test('long help scrolls under its heading, so the close key stays in the top corner',async({page})=>{
 await page.setViewportSize({width:820,height:420});
 await page.locator('#openAnimationSettings').click();await page.locator('#motionTray .help-trigger').click();
 const panel=page.locator('#contextHelp'),close=page.getByRole('button',{name:'Close help',exact:true}),words=page.locator('#contextHelpBody');
 const corner=async()=>{const [p,k]=[await panel.boundingBox(),await close.boundingBox()];return {top:k.y-p.y,end:p.x+p.width-k.x-k.width}};
 const before=await corner();expect(before.top).toBeLessThanOrEqual(16);expect(before.end).toBeLessThanOrEqual(16);
 // Tab reaches the words, and End scrolls them without a mouse.
 await expect(close).toBeFocused();await page.keyboard.press('Tab');await expect(words).toBeFocused();await page.keyboard.press('End');
 await expect.poll(()=>words.evaluate(e=>e.scrollTop)).toBeGreaterThan(0);
 expect(await corner()).toEqual(before);
});
