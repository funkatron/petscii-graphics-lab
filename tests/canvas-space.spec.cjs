const {test,expect,ui,project,loadProject,download,chooseInk,setTrayPinned}=require('./helpers.cjs');

// Redesign phase 3: the shell is a top strip, a tool rail, the stage and a brush dock.
// These tests cover the size of the picture and the rule that controls keep fixed slots.
const FULL_SCREEN=project(Array(40*25).fill(160),40,25);
const ready=async(page,width,height)=>{await page.setViewportSize({width,height});await page.goto('/');await page.locator('.app[data-ready=true]').waitFor()};
const overlap=(a,b)=>a.x<b.x+b.width&&b.x<a.x+a.width&&a.y<b.y+b.height&&b.y<a.y+a.height;
// Pressed keys shift 2 px with a transform, so compare layout boxes, not painted boxes.
// Text entry and the preview banner cover the view controls on purpose, and menus are transient.
const slotBoxes=page=>page.evaluate(()=>Object.fromEntries([...document.querySelectorAll('#toolRail button,#brushDock button,header button,header select,header summary')].filter(e=>e.offsetParent&&!e.closest('.text-entry,.preview-banner,.machine-menu,.project-menu,.tool-popover')).map((e,i)=>[e.id||e.getAttribute('aria-label')||e.dataset.ink||('slot'+i),[e.offsetLeft,e.offsetTop,e.offsetWidth,e.offsetHeight]])));

for(const [width,height,minimum] of [[1180,820,1000],[820,1180,780]])test(`a 40 x 25 canvas is at least ${minimum} px wide at ${width}x${height}, with nothing over it`,async({page},info)=>{
 await ready(page,width,height);await loadProject(page,FULL_SCREEN);
 const canvas=page.locator('#canvas');
 await expect.poll(async()=>(await canvas.boundingBox()).width).toBeGreaterThanOrEqual(minimum);
 const box=await canvas.boundingBox();
 // Square cells: the whole grid is visible and undistorted.
 expect(Math.abs(box.width/40-box.height/25)).toBeLessThan(0.5);
 for(const part of ['header','#toolRail','#brushDock','#stageHint']){const other=await page.locator(part).boundingBox();expect(overlap(box,other),part+' does not cover the canvas').toBe(false)}
 expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(width);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
 await info.attach('full-screen-canvas',{body:await page.screenshot(),contentType:'image/png'});
});

// Switching tools, selecting, typing text, status messages, the glyph picker and preview
// never move the canvas or any rail, dock or top-strip control (Raskin review H1).
for(const [width,height] of [[810,1080],[1080,810],[1180,820],[820,1180],[1440,900]])test(`shell slots stay fixed across tools, selection, text, status, glyphs and preview at ${width}x${height}`,async({page},info)=>{
 await ready(page,width,height);
 await loadProject(page,project(Array(16).fill(160),2,8));const before=await download(page,'#saveProject');
 const canvas=page.locator('#canvas');
 await ui(page,'#paint');
 const geometry=async()=>({canvas:await canvas.boundingBox(),slots:await slotBoxes(page)});
 await expect.poll(async()=>JSON.stringify(await geometry())).toBe(JSON.stringify(await geometry()));
 const initial=await geometry();
 expect(Object.keys(initial.slots).length).toBeGreaterThan(30);
 for(const tool of ['#erase','#tool-picker','#tool-fill','#tool-text','#tool-line','#tool-rectangle','#tool-select','#paint']){await ui(page,tool);expect(await geometry(),tool).toEqual(initial)}
 // Text entry covers the view controls in the top strip; it never covers the picture.
 await ui(page,'#tool-text');const entry=await page.locator('.text-entry').boundingBox(),strip=await page.locator('header').boundingBox();
 expect(overlap(entry,initial.canvas)).toBe(false);expect(entry.y+entry.height).toBeLessThanOrEqual(strip.y+strip.height+1);
 await expect(page.locator('#typedText')).toBeVisible();await expect(page.locator('#applyText')).toBeVisible();await expect(page.locator('#cancelText')).toBeVisible();
 await canvas.click({position:{x:5,y:5}});await page.locator('#typedText').fill('HI');expect(await geometry()).toEqual(initial);
 await ui(page,'#cancelText');await ui(page,'#paint');
 // Selection actions float beside the selection, inside the stage, clear of the selected cells.
 await ui(page,'#tool-select');await canvas.focus();await page.keyboard.press('Enter');await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');
 await expect(page.locator('#deselect')).toBeVisible();expect(await geometry()).toEqual(initial);
 const actions=await page.locator('.selection-dock').boundingBox(),stage=await page.locator('.stage').boundingBox();
 const cell={w:initial.canvas.width/2,h:initial.canvas.height/8},selected={x:initial.canvas.x,y:initial.canvas.y,width:cell.w,height:cell.h*2};
 expect(overlap(actions,selected)).toBe(false);
 expect(actions.x).toBeGreaterThanOrEqual(stage.x);expect(actions.x+actions.width).toBeLessThanOrEqual(stage.x+stage.width+1);
 expect(actions.y).toBeGreaterThanOrEqual(stage.y);expect(actions.y+actions.height).toBeLessThanOrEqual(stage.y+stage.height+1);
 await info.attach('selection-actions',{body:await page.screenshot(),contentType:'image/png'});
 await ui(page,'#deselect');await ui(page,'#paint');
 // Status messages of different lengths keep every control in place.
 await page.evaluate(()=>{document.getElementById('status').textContent='A much longer status message than the controls expect to share space with'});
 expect(await geometry()).toEqual(initial);
 await page.evaluate(()=>{document.getElementById('status').textContent=''});
 // The glyph tray never moves a control. Pinned (portrait's default), the picture refits above it;
 // unpinned, it opens over the stage and closes again without moving anything.
 await setTrayPinned(page,true);await expect.poll(async()=>(await canvas.boundingBox()).height).toBeLessThan(initial.canvas.height);
 expect((await geometry()).slots).toEqual(initial.slots);
 await setTrayPinned(page,false);await expect.poll(geometry).toEqual(initial);
 await page.locator('#glyphClose').click();await expect(page.locator('#glyphPicker')).toBeHidden();expect(await geometry()).toEqual(initial);
 await ui(page,'#glyphToggle');await expect(page.locator('#glyphPicker')).toBeVisible();expect(await geometry()).toEqual(initial);
 await page.locator('#glyphClose').click();await expect(page.locator('#glyphPicker')).toBeHidden();
 // The Commands sheet and the Animation settings take no layout width.
 await page.locator('#commandsButton').click();await expect(page.locator('#commandSheet')).toBeVisible();expect(await geometry()).toEqual(initial);
 await page.locator('#commandSheetClose').click();await page.locator('#openAnimationSettings').click();await expect(page.locator('#motionTray')).toBeVisible();expect((await geometry()).canvas).toEqual(initial.canvas);
 await page.locator('#motionTrayClose').click();await expect(page.locator('#motionTray')).toBeHidden();
 // The monitor floats over the stage; the canvas and the view controls stay put and usable.
 await ui(page,'#quickPlay');await expect(page.locator('#motionMonitor')).toBeVisible();
 expect(await canvas.boundingBox()).toEqual(initial.canvas);
 await expect(page.locator('#stageCanvasView')).toHaveJSProperty('inert',false);
 await info.attach('preview',{body:await page.screenshot(),contentType:'image/png'});
 await ui(page,'#motionStop');await expect(page.locator('#motionMonitor')).toBeHidden();
 await expect(page.locator('#stageCanvasView')).toHaveJSProperty('inert',false);
 expect((await geometry()).canvas).toEqual(initial.canvas);
 expect(await download(page,'#saveProject')).toEqual(before);
});

for(const [width,height] of [[1180,820],[820,1180],[390,844]])test(`all 16 inks are visible in the dock and one tap changes the brush ink at ${width}x${height}`,async({page})=>{
 await ready(page,width,height);await loadProject(page,project([160,''],2,1));
 const inks=page.locator('#quickInkPalette button');
 await expect(inks).toHaveCount(16);
 // Phones show the inks as one row that scrolls sideways; larger screens show every ink at once.
 if(width>600)for(let index=0;index<16;index++){await expect(inks.nth(index)).toBeInViewport({ratio:1});const box=await inks.nth(index).boundingBox();expect(box.width).toBeGreaterThanOrEqual(40);expect(box.height).toBeGreaterThanOrEqual(40)}
 await expect(page.locator('#inkQuick')).toHaveCount(0);await expect(page.locator('#inkPopover')).toHaveCount(0);
 await chooseInk(page,2);
 await expect(page.locator('#quickInkPalette button[data-ink="2"]')).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('#quickInkPalette button[aria-pressed=true]')).toHaveCount(1);
 await expect(page.locator('#status')).toHaveText('Red brush ink selected');
 // Painting uses the new ink, and choosing it was one undo step.
 await page.locator('#canvas').click({position:{x:5,y:5}});
 const saved=JSON.parse((await download(page,'#saveProject')).toString());
 expect(saved.colors.ink).toBe(2);
});

test('Plus/4 shows one brightness row of inks at a time, and every ink is two taps away',async({page})=>{
 await ready(page,1180,820);await ui(page,'#workspaceMachine','selectOption','plus4');
 const visible=page.locator('#quickInkPalette button:visible'),levels=page.locator('#tedLuma button');
 await expect(page.locator('#quickInkPalette button')).toHaveCount(121);
 // Black and the 15 hues at the current brightness.
 await expect(visible).toHaveCount(16);await expect(levels).toHaveCount(8);
 for(let index=0;index<16;index++)await expect(visible.nth(index)).toBeInViewport({ratio:1});
 const boxes=await slotBoxes(page);
 // Choosing a brightness changes the row shown, not the brush and not the layout.
 const inkBefore=await page.locator('#quickInkPalette button[aria-pressed=true]').getAttribute('data-ink');
 await levels.nth(7).click();await expect(levels.nth(7)).toHaveAttribute('aria-pressed','true');await expect(visible).toHaveCount(16);
 expect(await page.locator('#quickInkPalette button[aria-pressed=true]').getAttribute('data-ink')).toBe(inkBefore);
 expect(Object.keys(await slotBoxes(page)).length).toBe(Object.keys(boxes).length);
 // Hue 2 at brightness 7 is TED index 16.
 await chooseInk(page,16);
 await expect(page.locator('#quickInkPalette button[data-ink="16"]')).toHaveAttribute('aria-pressed','true');
 await chooseInk(page,3);
 await expect(page.locator('#quickInkPalette button[data-ink="3"]')).toHaveAttribute('aria-pressed','true');await expect(levels.nth(2)).toHaveAttribute('aria-pressed','true');
 // Other machines do not show the brightness row.
 await ui(page,'#workspaceMachine','selectOption','c64');await expect(page.locator('#tedLuma')).toBeHidden();await expect(page.locator('#quickInkPalette button:visible')).toHaveCount(16);
});

test('the dock Background key sets the shared background as one undo step',async({page})=>{
 await ready(page,1180,820);await loadProject(page,project([160,''],2,1));
 await page.locator('#backgroundKey').click();await expect(page.locator('#backgroundPopover')).toBeVisible();
 // The palette opens above the dock, inside the window.
 const pop=await page.locator('#backgroundPopover').boundingBox(),dock=await page.locator('#brushDock').boundingBox();
 expect(pop.y).toBeGreaterThanOrEqual(0);expect(pop.y+pop.height).toBeLessThanOrEqual(dock.y+1);
 await page.locator('#colorPalette button[data-ink="5"]').click();
 await expect(page.locator('#backgroundKey')).toHaveAttribute('aria-label','Choose background color: Green');
 expect(JSON.parse((await download(page,'#saveProject')).toString()).colors.background).toBe(5);
 await page.keyboard.press('Escape');await expect(page.locator('#backgroundPopover')).toBeHidden();
 await page.locator('#undo').click();
 expect(JSON.parse((await download(page,'#saveProject')).toString()).colors.background).toBe(6);
});

test('recent glyphs fill fixed dock slots, and a tap selects one without reordering',async({page})=>{
 await ready(page,1180,820);await loadProject(page,project([160,''],2,1));
 const slots=page.locator('#recentStrip button');await expect(slots).toHaveCount(12);
 // Two rows of five at this width, each slot a 44 px target like the inks; the row height matches the ink grid.
 const shown=await slots.evaluateAll(buttons=>buttons.filter(b=>b.offsetParent).map(b=>{const r=b.getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),w:r.width,h:r.height}}));
 expect(shown).toHaveLength(10);expect(new Set(shown.map(s=>s.y)).size).toBe(2);expect(new Set(shown.map(s=>s.x)).size).toBe(5);
 for(const slot of shown){expect(slot.w).toBeGreaterThanOrEqual(44);expect(slot.h).toBeGreaterThanOrEqual(44)}
 const strip=await page.locator('#recentStrip').boundingBox(),inks=await page.locator('#brushDock .dock-inks').boundingBox();
 expect(Math.abs(strip.height-inks.height)).toBeLessThanOrEqual(1);expect(Math.abs(strip.y-inks.y)).toBeLessThanOrEqual(1);
 for(const code of [102,160,95]){await ui(page,'#glyphToggle');await page.locator('#palette button[data-g="'+code+'"]').click()}
 await expect(page.locator('#glyphPicker')).toBeHidden();
 const order=()=>slots.evaluateAll(buttons=>buttons.map(b=>b.dataset.g??''));
 expect((await order()).slice(0,3)).toEqual(['95','160','102']);
 await expect(slots.nth(0)).toHaveAttribute('aria-pressed','true');
 const before=await slotBoxes(page);
 await slots.nth(2).click();
 await expect(slots.nth(2)).toHaveAttribute('aria-pressed','true');await expect(slots.nth(0)).toHaveAttribute('aria-pressed','false');
 expect((await order()).slice(0,3)).toEqual(['95','160','102']);expect(await slotBoxes(page)).toEqual(before);
 // The chosen glyph is the brush glyph.
 await page.locator('#canvas').click({position:{x:5,y:5}});
 expect(JSON.parse((await download(page,'#saveProject')).toString()).grid[0]).toBe(102);
});

test('left-handed layout moves the rail to the right and is remembered',async({page})=>{
 await ready(page,1180,820);await loadProject(page,FULL_SCREEN);
 const rail=page.locator('#toolRail'),canvas=page.locator('#canvas');
 const width=(await canvas.boundingBox()).width;
 expect((await rail.boundingBox()).x).toBe(0);
 await ui(page,'#leftHanded','check');
 await expect.poll(async()=>(await rail.boundingBox()).x).toBe(1180-76);
 await expect.poll(async()=>(await canvas.boundingBox()).width).toBe(width);
 expect(overlap(await canvas.boundingBox(),await rail.boundingBox())).toBe(false);
 await page.reload();await page.locator('.app[data-ready=true]').waitFor();
 expect((await rail.boundingBox()).x).toBe(1180-76);
 await ui(page,'#leftHanded','uncheck');
 await expect.poll(async()=>(await rail.boundingBox()).x).toBe(0);
});

test('animation settings float over the stage, start closed, and close when drawing starts',async({page})=>{
 await ready(page,1180,820);await loadProject(page,FULL_SCREEN);
 const panel=page.locator('#motionTray'),canvas=page.locator('#canvas');
 await expect(panel).toBeHidden();
 const box=await canvas.boundingBox();
 await page.locator('#openAnimationSettings').click();
 await expect(panel).toBeVisible();await expect(page.locator('#openAnimationSettings')).toHaveAttribute('aria-expanded','true');await expect(page.getByRole('tab',{selected:true})).toBeFocused();
 expect(await canvas.boundingBox()).toEqual(box);
 // A stroke outside the panel closes it and still draws.
 await page.mouse.click(box.x+box.width-10,box.y+10);
 await expect(panel).toBeHidden();
 await expect(page.locator('#undo')).toBeEnabled();
});


test('selection actions stay inside the stage on a short phone screen without resizing the canvas',async({page},info)=>{
 await ready(page,568,320);
 await loadProject(page,project(Array(16).fill(160),2,8));const before=await download(page,'#saveProject');
 const dock=page.locator('.selection-dock'),canvas=page.locator('#canvas');
 for(const tool of ['#paint','#erase','#tool-fill','#tool-text']){await ui(page,tool);await expect(dock).toBeHidden()}
 await ui(page,'#tool-select');const initial=await canvas.boundingBox();
 await canvas.focus();await page.keyboard.press('Enter');await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');
 await expect(page.locator('#deselect')).toBeVisible();expect(await canvas.boundingBox()).toEqual(initial);
 const actions=await dock.boundingBox(),stage=await page.locator('.stage').boundingBox();
 expect(actions.y).toBeGreaterThanOrEqual(stage.y);expect(actions.y+actions.height).toBeLessThanOrEqual(stage.y+stage.height+1);
 await info.attach('selection-actions',{body:await page.screenshot(),contentType:'image/png'});
 await ui(page,'#deselect');await ui(page,'#paint');await expect(dock).toBeHidden();expect(await download(page,'#saveProject')).toEqual(before);
});

test('download dialog keeps tabs and Close in place when switching tabs',async({page})=>{
 await ready(page,1180,820);
 await loadProject(page,project([160,''],2,1));
 await ui(page,'#downloadOpen');await expect(page.locator('#downloadDialog')).toBeVisible();
 const boxes=async()=>({dialog:await page.locator('#downloadDialog').boundingBox(),tabs:await page.locator('#exportTabs').boundingBox(),close:await page.locator('#downloadClose').boundingBox()});
 const first=await boxes();
 for(const tab of ['#export-tab-motion','#export-tab-data','#export-tab-still']){await ui(page,tab);expect(await boxes()).toEqual(first)}
});
test('the strip has a Download key that opens the Download dialog and takes focus back when it closes',async({page})=>{
 await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();
 const key=page.getByRole('banner').getByRole('button',{name:'Download artwork'});
 await expect(key).toBeVisible();
 const box=await key.boundingBox();expect(box.width).toBeGreaterThanOrEqual(44);expect(box.height).toBeGreaterThanOrEqual(44);
 const play=await page.locator('#quickPlay').boundingBox();expect(box.x).toBeGreaterThanOrEqual(play.x+play.width);
 await key.click();await expect(page.locator('#downloadDialog')).toBeVisible();
 await page.keyboard.press('Escape');await expect(page.locator('#downloadDialog')).toBeHidden();await expect(key).toBeFocused();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize().width);
});
