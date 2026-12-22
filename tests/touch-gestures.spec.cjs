const {expectStatus,test,expect,ui,openCommands,loadProject,project,download}=require('./helpers.cjs');
// Redesign Phase 7: hold a finger still to pick, two-finger tap to undo, three-finger tap to redo.
// Touches are dispatched as touch PointerEvents so the same steps run on Chromium and WebKit.

// Loading a project is itself one undo step, so tests count undo steps by what Undo restores.
async function ready(page,data){
 await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();
 await loadProject(page,data);
}
const saved=async page=>JSON.parse(await download(page,'#saveProject'));
// Fire touch pointer events at cell centres: steps are [type, pointerId, column, row, dx?].
async function touch(page,columns,rows,steps){
 await page.locator('#canvas').evaluate((c,{columns,rows,steps})=>{
  const r=c.getBoundingClientRect();
  for(const [type,id,x,y,dx=0] of steps)c.dispatchEvent(new PointerEvent(type,{pointerId:id,pointerType:'touch',isPrimary:id===1,bubbles:true,cancelable:true,clientX:r.left+(x+.5)*r.width/columns+dx,clientY:r.top+(y+.5)*r.height/rows}));
 },{columns,rows,steps});
}

test('holding one finger still picks the cell, paints nothing and keeps Draw selected',async({page})=>{
 // A fake clock: the hold and the pick ring's short life are driven by time, not waited for.
 await page.clock.install();
 await ready(page,project([81,''],2,1,{cellColors:[5,1],selectedGlyph:160}));
 const before=await saved(page),timings=await page.evaluate(()=>window.PGL_TIMINGS),ring=page.getByTestId('pick-ring');
 await page.clock.pauseAt(await page.evaluate(()=>Date.now()+1000));
 await touch(page,2,1,[['pointerdown',1,0,0],['pointermove',1,0,0,3]]);
 await page.clock.runFor(timings.HOLD_MS);
 await expectStatus(page,'pickedGlyphAndInk');await expect(page.locator('#quickInkPalette button[data-ink="5"]')).toHaveAttribute('aria-pressed','true');
 await expect(ring).toHaveCount(1);
 await page.clock.runFor(timings.PICK_RING_MS);await expect(ring).toHaveCount(0);
 await touch(page,2,1,[['pointerup',1,0,0,3]]);
 expect((await saved(page)).grid).toEqual(before.grid);
 await expect(page.locator('#paint')).toHaveAttribute('aria-pressed','true');
 // The brush now carries the picked glyph and ink.
 await touch(page,2,1,[['pointerdown',1,1,0],['pointerup',1,1,0]]);
 const after=await saved(page);
 expect(after.grid).toEqual([81,81]);expect(after.cellColors).toEqual([5,5]);
 // One Undo removes the tap, and the next one undoes the load: the hold added no undo step.
 await ui(page,'#undo');
 expect((await saved(page)).grid).toEqual(before.grid);
 await ui(page,'#undo');
 expect((await saved(page)).columns).not.toBe(2);
});

test('a hold with Erase keeps Erase, and a hold on an empty cell does not turn Draw into an eraser',async({page})=>{
 await ready(page,project([81,''],2,1,{cellColors:[5,3],selectedGlyph:160}));
 await ui(page,'#erase');
 await touch(page,2,1,[['pointerdown',1,0,0]]);
 await expectStatus(page,'pickedGlyphAndInk');
 await touch(page,2,1,[['pointerup',1,0,0]]);
 await expect(page.locator('#erase')).toHaveAttribute('aria-pressed','true');
 expect((await saved(page)).grid).toEqual([81,'']);
 await ui(page,'#paint');
 await touch(page,2,1,[['pointerdown',1,1,0]]);
 await expectStatus(page,'pickedInk');
 await touch(page,2,1,[['pointerup',1,1,0]]);
 await expect(page.locator('#paint')).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('#erase')).toHaveAttribute('aria-pressed','false');
});

test('a quick tap paints one cell when the finger lifts, as one undo step',async({page})=>{
 await ready(page,project(['','',''],3,1,{selectedGlyph:160}));
 // Down, a look at the grid, and up happen in one task, well inside the 450 ms hold, so a slow runner cannot turn the tap into a hold.
 const whileDown=await page.locator('#canvas').evaluate(c=>{
  const r=c.getBoundingClientRect(),fire=type=>c.dispatchEvent(new PointerEvent(type,{pointerId:1,pointerType:'touch',isPrimary:true,bubbles:true,cancelable:true,clientX:r.left+1.5*r.width/3,clientY:r.top+r.height/2}));
  fire('pointerdown');const value=document.getElementById('output').value;fire('pointerup');return value;
 });
 // Nothing is painted while the finger might still become a hold or a two-finger tap.
 expect(whileDown).not.toMatch(/0A0/);
 expect((await saved(page)).grid).toEqual(['',160,'']);
 await ui(page,'#undo');
 expect((await saved(page)).grid).toEqual(['','','']);
});

test('a finger drag starts painting at its first cell once it moves',async({page})=>{
 await ready(page,project(Array(8).fill(''),8,1,{selectedGlyph:160}));
 await touch(page,8,1,[['pointerdown',1,0,0],['pointermove',1,0,0,2],['pointermove',1,3,0],['pointermove',1,7,0],['pointerup',1,7,0]]);
 expect((await saved(page)).grid).toEqual(Array(8).fill(160));
 await ui(page,'#undo');
 expect((await saved(page)).grid).toEqual(Array(8).fill(''));
});

test('a two-finger tap undoes one stroke and a three-finger tap redoes it, leaving no stray cell',async({page})=>{
 await ready(page,project(['','','',''],4,1,{selectedGlyph:160}));
 await touch(page,4,1,[['pointerdown',1,0,0],['pointermove',1,1,0],['pointerup',1,1,0]]);
 expect((await saved(page)).grid).toEqual([160,160,'','']);
 await touch(page,4,1,[['pointerdown',1,3,0],['pointerdown',2,2,0],['pointerup',1,3,0],['pointerup',2,2,0]]);
 await expect.poll(async()=>(await saved(page)).grid).toEqual(['','','','']);
 await expect(page.locator('#redo')).toBeEnabled();
 await touch(page,4,1,[['pointerdown',1,3,0],['pointerdown',2,2,0],['pointerdown',3,1,0],['pointerup',2,2,0],['pointerup',1,3,0],['pointerup',3,1,0]]);
 await expect.poll(async()=>(await saved(page)).grid).toEqual([160,160,'','']);
 await expect(page.locator('#redo')).toBeDisabled();
});

test('a resting second finger does not stop a stroke',async({page})=>{
 await ready(page,project(Array(6).fill(''),6,1,{selectedGlyph:160}));
 await touch(page,6,1,[['pointerdown',1,0,0],['pointerdown',2,5,0],['pointermove',1,2,0],['pointermove',1,4,0],['pointerup',1,4,0],['pointerup',2,5,0]]);
 expect((await saved(page)).grid).toEqual([160,160,160,160,160,'']);
});

test('native Chromium touch hold picks and paints nothing',async({page,browserName})=>{
 test.skip(browserName!=='chromium','CDP native touch dispatch is Chromium-only');
 await ready(page,project([81,''],2,1,{cellColors:[5,1],selectedGlyph:160}));
 const session=await page.context().newCDPSession(page);await session.send('Emulation.setTouchEmulationEnabled',{enabled:true});
 const r=await page.locator('#canvas').boundingBox();
 const point={x:r.x+r.width*.25,y:r.y+r.height*.5,id:1};
 await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
 await expectStatus(page,'pickedGlyphAndInk');await expect(page.locator('#quickInkPalette button[data-ink="5"]')).toHaveAttribute('aria-pressed','true');
 await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 expect((await saved(page)).grid).toEqual([81,'']);
});

test('Commands lists the touch and keyboard shortcuts',async({page})=>{
 await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();
 await openCommands(page);
 await page.getByRole('button',{name:'Touch and keyboard shortcuts'}).click();
 const list=page.locator('#shortcutsForm');await expect(list).toBeVisible();
 for(const words of ['Hold one finger still','Tap with two fingers','Tap with three fingers','Hold Option'])await expect(list).toContainText(words);
});

// Pinch zoom. Fingers start either side of a cell and move apart or together; offsets are in pixels.
async function pinch(page,from,to,{lift=true}={}){
 await page.locator('#canvas').evaluate((c,{from,to,lift})=>{
  const r=c.getBoundingClientRect(),x=r.left+r.width/4,y=r.top+r.height/2;
  const fire=(type,id,dx)=>c.dispatchEvent(new PointerEvent(type,{pointerId:id,pointerType:'touch',isPrimary:id===1,bubbles:true,cancelable:true,clientX:x+dx,clientY:y}));
  fire('pointerdown',1,-from);fire('pointerdown',2,from);
  for(let step=1;step<=4;step++){const d=from+(to-from)*step/4;fire('pointermove',1,-d);fire('pointermove',2,d)}
  if(lift){fire('pointerup',1,-to);fire('pointerup',2,to)}
 },{from,to,lift});
}
const zoomOf=page=>page.locator('#frame').evaluate(f=>Number(f.dataset.zoom));
const art=()=>project(Array(40*25).fill('').map((_,i)=>i%7?'':81),40,25,{selectedGlyph:160});

test('a pinch zooms around the fingers, names the zoom and is remembered; pinching back returns to Fit',async({page})=>{
 await ready(page,art());
 const before=await page.locator('#canvas').boundingBox(),data=await saved(page);
 await pinch(page,50,110);
 // 100 px apart to 220 px, less the 20 px that recognizes the pinch.
 await expect(page.getByRole('button',{name:'Canvas zoom: 200%'})).toBeVisible();
 const after=await page.locator('#canvas').boundingBox();
 expect(after.width/before.width).toBeCloseTo(2,1);
 // The picture's quarter point was between the fingers and still is.
 expect(Math.abs(after.x+after.width/4-(before.x+before.width/4))).toBeLessThan(3);
 await pinch(page,100,82);
 await expect(page.locator('#zoomButton')).toHaveText('184%');
 await page.reload();await page.locator('.app[data-ready=true]').waitFor();
 expect(await zoomOf(page)).toBe(1.84);
 await pinch(page,150,60);
 await expect(page.locator('#zoomButton')).toHaveText('Fit');
 await expect.poll(async()=>Math.round((await page.locator('#canvas').boundingBox()).width)).toBe(Math.round(before.width));
 expect((await saved(page)).grid).toEqual(data.grid);
});

for(const tool of ['paint','tool-fill','tool-line'])test(`a pinch with ${tool} leaves no mark and no Undo step`,async({page})=>{
 await ready(page,art());await ui(page,'#'+tool);
 const before=await saved(page);
 await pinch(page,50,110);
 expect(await zoomOf(page)).toBeGreaterThan(1);
 expect((await saved(page)).grid).toEqual(before.grid);
 await ui(page,'#undo');expect((await saved(page)).grid).not.toEqual(before.grid);
});

test('at Fit a second finger that does not pinch never stops a stroke',async({page})=>{
 await ready(page,project(Array(8).fill(''),8,1,{selectedGlyph:160}));
 await touch(page,8,1,[['pointerdown',1,0,0],['pointermove',1,1,0],['pointerdown',2,7,0],['pointermove',1,1,0,8],['pointerup',2,7,0],['pointermove',1,4,0],['pointerup',1,4,0]]);
 expect((await saved(page)).grid).toEqual([160,160,160,160,160,'','','']);
 expect(await zoomOf(page)).toBe(1);
});

test('native Chromium touch pinches and then pans in one movement',async({page,browserName})=>{
 test.skip(browserName!=='chromium','CDP native touch dispatch is Chromium-only');
 await ready(page,art());const before=await saved(page);
 const session=await page.context().newCDPSession(page);await session.send('Emulation.setTouchEmulationEnabled',{enabled:true});
 const r=await page.locator('#canvas').boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2;
 const fingers=(type,...xs)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:xs.map((dx,id)=>({x:x+dx,y,id}))});
 await fingers('touchStart',-50);await fingers('touchStart',-50,50);
 for(const d of [65,80,95,110])await fingers('touchMove',-d,d);
 const zoomed=await zoomOf(page);expect(zoomed).toBeGreaterThan(1.8);
 const left=await page.locator('#frame').evaluate(f=>f.scrollLeft);
 for(const d of [20,40,60])await fingers('touchMove',-110-d,110-d);
 expect(await page.locator('#frame').evaluate(f=>f.scrollLeft)).toBeGreaterThan(left+40);
 await fingers('touchEnd');
 expect(await zoomOf(page)).toBeCloseTo(zoomed,1);
 expect((await saved(page)).grid).toEqual(before.grid);
});
