const {test,expect,ui,setTrayPinned}=require('./helpers.cjs');
// Redesign phase 4: the glyph picker is a tray that rises from the dock across the stage.
// Unpinned it overlays the stage and the canvas stays put; pinned it takes its own row and the canvas refits above it.
async function open(page,[width,height]){
 await page.setViewportSize({width,height});await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();
}
const SIZES=[[1440,900],[1180,820],[1179,820],[820,1180],[390,844]];
for(const size of SIZES)test(`glyph tray spans the stage above the dock and never sits beside the canvas at ${size.join('x')}`,async({page})=>{
 await open(page,size);
 const tray=page.locator('#glyphPicker');
 await expect(tray).toBeHidden();
 await ui(page,'#glyphToggle');await expect(tray).toBeVisible();await expect(page.locator('#glyphToggle')).toHaveAttribute('aria-expanded','true');
 for(const pinned of [false,true]){
  await setTrayPinned(page,pinned);
  const t=await tray.boundingBox(),stage=await page.locator('.stage').boundingBox(),dock=await page.locator('#brushDock').boundingBox(),canvas=await page.locator('#canvas').boundingBox();
  // Full stage width: nothing beside the tray, and it ends where the stage column ends.
  expect(Math.abs(t.x-stage.x)).toBeLessThanOrEqual(1);expect(Math.abs(t.x+t.width-(stage.x+stage.width))).toBeLessThanOrEqual(1);
  expect(t.y+t.height).toBeLessThanOrEqual(dock.y+1);
  if(pinned)expect(canvas.y+canvas.height).toBeLessThanOrEqual(t.y+1);
 }
});

test('choosing a glyph from an unpinned tray closes it, updates the Glyph key and leaves the canvas where it was',async({page})=>{
 await open(page,[1180,820]);
 const closed=await page.locator('#canvas').boundingBox();
 await setTrayPinned(page,false);
 expect(await page.locator('#canvas').boundingBox()).toEqual(closed);
 await page.getByRole('button',{name:'C64 glyph ID 83',exact:true}).click();
 await expect(page.locator('#glyphPicker')).toBeHidden();await expect(page.locator('#glyphToggle')).toBeFocused();
 await expect(page.locator('#quickglyph')).toHaveText('#83');
 expect(await page.locator('#canvas').boundingBox()).toEqual(closed);
});

for(const size of [[1180,820],[820,1180]])test(`pinning refits the canvas above the tray and unpinning restores it at ${size.join('x')}`,async({page})=>{
 await open(page,size);
 const closed=await page.locator('#canvas').boundingBox();
 await setTrayPinned(page,true);
 await expect.poll(async()=>(await page.locator('#canvas').boundingBox()).height).toBeLessThan(closed.height);
 const pinned=await page.locator('#canvas').boundingBox(),frame=await page.locator('#frame').boundingBox(),tray=await page.locator('#glyphPicker').boundingBox();
 // Fully visible inside its frame and above the tray.
 expect(pinned.x).toBeGreaterThanOrEqual(frame.x);expect(pinned.y).toBeGreaterThanOrEqual(frame.y);
 expect(pinned.x+pinned.width).toBeLessThanOrEqual(frame.x+frame.width+1);expect(pinned.y+pinned.height).toBeLessThanOrEqual(tray.y+1);
 // A pinned tray stays open after a choice.
 await page.getByRole('button',{name:'C64 glyph ID 83',exact:true}).click();await expect(page.locator('#glyphPicker')).toBeVisible();
 await setTrayPinned(page,false);
 await expect.poll(()=>page.locator('#canvas').boundingBox()).toEqual(closed);
});

test('pinned is remembered on this device; portrait starts pinned until the person chooses',async({page})=>{
 await open(page,[820,1180]);
 await ui(page,'#glyphToggle');await expect(page.locator('#glyphPin')).toHaveAttribute('aria-pressed','true');
 await page.locator('#glyphPin').click();await expect(page.locator('#glyphPin')).toHaveAttribute('aria-pressed','false');
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('petscii-glyph-browser')).pinned)).toBe(false);
 await page.reload();await page.locator('.app[data-ready=true]').waitFor();
 await expect(page.locator('#glyphPicker')).toBeHidden();
 await ui(page,'#glyphToggle');await expect(page.locator('#glyphPin')).toHaveAttribute('aria-pressed','false');
 // Landscape with no saved value starts unpinned.
 await page.evaluate(()=>localStorage.removeItem('petscii-glyph-browser'));
 await page.setViewportSize({width:1180,height:820});await page.reload();await page.locator('.app[data-ready=true]').waitFor();
 await ui(page,'#glyphToggle');await expect(page.locator('#glyphPin')).toHaveAttribute('aria-pressed','false');
});

test('a tap on the picture closes an unpinned tray without painting',async({page})=>{
 await open(page,[1180,820]);
 const before=await page.locator('#output').inputValue();
 await setTrayPinned(page,false);
 await page.locator('#canvas').click({position:{x:6,y:6}});
 await expect(page.locator('#glyphPicker')).toBeHidden();
 expect(await page.locator('#output').inputValue()).toBe(before);
 await expect(page.locator('#undo')).toBeDisabled();
});

test('family tabs show one family at a time, All shapes holds every allowed glyph once, and arrow keys move between tabs',async({page})=>{
 await open(page,[1180,820]);
 await ui(page,'#glyphToggle');
 const tabs=page.getByRole('tab');
 await expect(tabs).toHaveText(['All shapes','Recent','Favorites','Blocks','Lines','Corners','Diagonals','Symbols']);
 await expect(page.locator('#glyphFamilyTab-similar')).toHaveAttribute('aria-selected','true');
 const all=await page.locator('#palette button').evaluateAll(buttons=>buttons.map(b=>b.dataset.g));
 expect(all.length).toBe(190);expect(new Set(all).size).toBe(all.length);
 for(const family of ['blocks','lines','corners','diagonals','symbols']){
  await page.locator('#glyphFamilyTab-'+family).click();
  await expect(page.locator('#glyphFamilyTab-'+family)).toHaveAttribute('aria-selected','true');
  await expect(page.locator('#palette')).toHaveAttribute('aria-labelledby','glyphFamilyTab-'+family);
  const families=await page.locator('#palette button').evaluateAll(buttons=>[...new Set(buttons.map(b=>b.dataset.family))]);
  expect(families).toEqual([family]);
 }
 // Keyboard: only the selected tab is in the tab order; arrows wrap.
 await page.locator('#glyphFamilyTab-symbols').focus();
 await page.keyboard.press('ArrowRight');
 await expect(page.locator('#glyphFamilyTab-similar')).toBeFocused();await expect(page.locator('#glyphFamilyTab-similar')).toHaveAttribute('aria-selected','true');
 await page.keyboard.press('ArrowLeft');await expect(page.locator('#glyphFamilyTab-symbols')).toHaveAttribute('aria-selected','true');
 await page.keyboard.press('Home');await expect(page.locator('#glyphFamilyTab-similar')).toBeFocused();
 expect(await tabs.evaluateAll(t=>t.filter(tab=>tab.tabIndex===0).length)).toBe(1);
 // Letters & numbers sits in the tab row and leaves the selected tab alone.
 await page.locator('#showAlphanumerics').check();await expect(page.locator('#glyphFamilyTab-similar')).toHaveAttribute('aria-selected','true');
 await expect(page.locator('#palette button[data-family="alphanumerics"]').first()).toBeVisible();
});

test('the palette is not a scroller of its own inside the tray',async({page})=>{
 await open(page,[1180,820]);
 await ui(page,'#glyphToggle');
 expect(await page.locator('#palette').evaluate(e=>getComputedStyle(e).overflowY)).toBe('visible');
 await page.locator('#glyphPicker').evaluate(e=>e.scrollBy(0,10000));
 expect(await page.locator('#glyphPicker').evaluate(e=>e.scrollTop)).toBeGreaterThan(0);
});

// Design system phases 5 and 6: rail and dock sizes, and a dock that never overflows.
const {openTheme}=require('./theme-helpers.cjs');
test('the rail keys are 68 x 60 and 4px from the outer edge in both handed layouts',async({page})=>{
 await page.setViewportSize({width:1180,height:820});await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();
 const key=()=>page.locator('#tool-fill').boundingBox();
 let box=await key();expect([box.width,box.height]).toEqual([68,60]);expect(box.x).toBe(4);
 const [undo,redo]=await Promise.all([page.locator('#undo').boundingBox(),page.locator('#redo').boundingBox()]);
 expect([undo.width,undo.height]).toEqual([68,44]);expect(redo.y-(undo.y+undo.height)).toBe(2);
 // Every tool, Undo and Redo fit without scrolling.
 expect(await page.locator('#toolRail').evaluate(r=>r.scrollHeight<=r.clientHeight)).toBe(true);
 await ui(page,'#leftHanded','check');
 box=await key();expect([box.width,box.height]).toEqual([68,60]);expect(1180-(box.x+box.width)).toBe(4);
});
for(const [name,width,height] of [['landscape',1180,820],['iPad landscape',1080,810],['iPad portrait',810,1080],['desktop',1280,720]])for(const machine of ['c64c','plus4']){
 test('the dock fits at '+name+' size on '+machine+' with labelled groups',async({page})=>{
  await page.setViewportSize({width,height});
  await openTheme(page,machine);
  const dock=page.locator('#brushDock');
  expect(await dock.evaluate(d=>d.scrollWidth<=d.clientWidth)).toBe(true);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  if(width>height)expect((await dock.boundingBox()).height).toBe(112);
  for(const id of ['brushGlyphKey','brushInkKey']){const b=await page.locator('#'+id).boundingBox();expect([b.width,b.height],id).toEqual([68,84])}
  // Every dock control sits wholly inside the dock, and every ink keeps a 44px target.
  const d=await dock.boundingBox();
  for(const control of await dock.locator('button:visible').all()){const b=await control.boundingBox();expect(b.x).toBeGreaterThanOrEqual(d.x);expect(b.x+b.width).toBeLessThanOrEqual(d.x+d.width+.5);expect(b.y+b.height).toBeLessThanOrEqual(d.y+d.height+.5)}
  for(const ink of await page.locator('#quickInkPalette button:visible').all()){const b=await ink.boundingBox();expect(b.width).toBeGreaterThanOrEqual(44);expect(b.height).toBeGreaterThanOrEqual(44)}
  await expect(dock.getByRole('group',{name:'Brush puts down'})).toBeVisible();
  for(const label of ['Brush puts down','Ink','Background'])await expect(dock.locator('.dock-label',{hasText:label}).first()).toBeVisible();
 });
}
test('the Background key is filled with the background colour and names it',async({page})=>{
 await page.setViewportSize({width:1180,height:820});await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();
 const key=page.locator('#backgroundKey');
 const box=await key.boundingBox();expect([box.width,box.height]).toEqual([76,84]);
 const before=await page.locator('#backgroundChip').evaluate(e=>getComputedStyle(e).backgroundColor);
 await key.click();await page.locator('#colorPalette button').nth(1).click();
 await expect(page.locator('#backgroundKeyName')).toHaveText('White');
 await expect(key).toHaveAccessibleName('Choose background color: White');
 const chip=await page.locator('#backgroundChip').boundingBox();expect(chip.width).toBeCloseTo(76,0);expect(chip.height).toBeCloseTo(84,0);
 expect(await page.locator('#backgroundChip').evaluate(e=>getComputedStyle(e).backgroundColor)).not.toBe(before);
 // The name is dark on a light colour.
 await expect(page.locator('#backgroundKeyName')).toHaveCSS('color','rgb(0, 0, 0)');
});

// Design system phase 7: tray keys are 44px, and Letters & numbers is a toggle key.
test('glyph tray tabs and keys are 44px tall, and Letters & numbers shows its state by its fill',async({page})=>{
 await open(page,[1180,820]);await ui(page,'#glyphToggle');
 for(const tab of await page.locator('#glyphFamilyTabs [role=tab]').all())expect((await tab.boundingBox()).height).toBe(44);
 for(const id of ['favoriteGlyph','glyphPin','glyphClose']){const b=await page.locator('#'+id).boundingBox();expect([b.width,b.height],id).toEqual([44,44])}
 const toggle=page.locator('.letters-toggle');
 expect((await toggle.boundingBox()).height).toBe(44);
 const off=await toggle.evaluate(e=>getComputedStyle(e).backgroundColor);
 await page.getByRole('checkbox',{name:'Letters & numbers'}).check();
 await expect(page.locator('#showAlphanumerics')).toBeChecked();
 expect(await toggle.evaluate(e=>getComputedStyle(e).backgroundColor)).not.toBe(off);
 // It stays the last control in the tab row, before the tray's own keys.
 expect(await page.evaluate(()=>document.querySelector('.letters-toggle').compareDocumentPosition(document.querySelector('#glyphFamilyTabs'))&Node.DOCUMENT_POSITION_PRECEDING)).toBeTruthy();
});
