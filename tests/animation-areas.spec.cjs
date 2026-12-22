// Animation areas (docs/selective-animation-plan.md): marking where Movement and Color play.
const {GifReader}=require('omggif');
const {ui,test,expect,download,loadProject,project}=require('./helpers.cjs');
const W=8,H=4;
const GRID=Array.from({length:W*H},(_,i)=>160+i%W);
const INKS=Array.from({length:W*H},(_,i)=>1+i%W);
const moving={effect:'scroll-x',seconds:1,scale:1,background:'dark',scrollDirection:'left'};
const picture=(animation=moving)=>project(GRID,W,H,{cellColors:INKS,animation});
const saved=async page=>JSON.parse(await download(page,'#saveProject'));
const savedArea=async(page,key='motionArea')=>(await saved(page)).animation[key];
const pixels=(page,selector='#canvas')=>page.locator(selector).evaluate(c=>c.toDataURL());

async function openTab(page,name){
 if(await page.locator('#motionTray').isHidden())await page.locator('#openAnimationSettings').click();
 await page.getByRole('tab',{name:new RegExp('^'+name)}).click();
}
const part=page=>page.getByRole('button',{name:'Part of it'});
const whole=page=>page.getByRole('button',{name:'Whole picture'});
const bar=page=>page.getByRole('region',{name:'Mark an animation area'});
const barKey=(page,name)=>bar(page).getByRole('button',{name,exact:true});
async function cellPoint(page,[x,y]){
 const box=await page.locator('#canvas').boundingBox();
 return [box.x+(x+.5)*box.width/W,box.y+(y+.5)*box.height/H];
}
async function drag(page,...cells){
 await page.mouse.move(...await cellPoint(page,cells[0]));await page.mouse.down();
 for(const cell of cells.slice(1))await page.mouse.move(...await cellPoint(page,cell));
 await page.mouse.up();
}

test.beforeEach(async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();
 await loadProject(page,picture());
});

test('a box marks where Movement plays; the canvas keeps its size and each mark is one Undo step',async({page})=>{
 await openTab(page,'Movement');
 await expect(whole(page)).toHaveAttribute('aria-pressed','true');
 const before=await page.locator('#canvas').boundingBox();
 await part(page).click();
 await expect(bar(page)).toBeVisible();await expect(page.locator('#motionTray')).toBeHidden();
 expect(await page.locator('#canvas').boundingBox()).toEqual(before);
 await drag(page,[1,1],[4,2]);await drag(page,[6,0],[6,0]);
 await page.locator('#undo').click();
 await barKey(page,'Done').click();
 await expect(bar(page)).toBeHidden();await expect(page.getByRole('tab',{name:/^Movement/})).toContainText('part');
 await expect(part(page)).toHaveAttribute('aria-pressed','true');
 const data=await saved(page);
 expect(data.animation.motionArea).toEqual({on:true,rows:['........','.####...','.####...','........']});
 expect(data.animation.colorArea).toBeUndefined();
 expect(data.grid).toEqual(GRID);expect(data.cellColors).toEqual(INKS);
});

test('the brush paints every crossed cell, and Remove takes cells away',async({page})=>{
 await openTab(page,'Color');await part(page).click();
 await barKey(page,'Brush').click();
 await drag(page,[0,0],[7,0]);await drag(page,[2,0],[2,3]);
 await barKey(page,'Remove').click();await drag(page,[5,0],[7,0]);
 await barKey(page,'Done').click();
 expect(await savedArea(page,'colorArea')).toEqual({on:true,rows:['#####...','..#.....','..#.....','..#.....']});
});

test('touch marks an area, and a second finger drops the mark in progress',async({page})=>{
 await openTab(page,'Movement');await part(page).click();
 // Pointer events, as the other touch tests use: they work in WebKit too.
 await page.locator('#canvas').evaluate((c,{W,H})=>{
  const box=c.getBoundingClientRect();
  const touch=(type,id,x,y)=>c.dispatchEvent(new PointerEvent(type,{pointerId:id,pointerType:'touch',isPrimary:id===1,bubbles:true,cancelable:true,clientX:box.left+(x+.5)*box.width/W,clientY:box.top+(y+.5)*box.height/H}));
  touch('pointerdown',1,1,1);touch('pointermove',1,3,2);touch('pointerup',1,3,2);
  touch('pointerdown',1,5,0);touch('pointermove',1,6,1);touch('pointerdown',2,7,3);
  touch('pointermove',1,7,1);touch('pointerup',2,7,3);touch('pointerup',1,7,1);
 },{W,H});
 await barKey(page,'Done').click();
 expect(await savedArea(page)).toEqual({on:true,rows:['........','.###....','.###....','........']});
});

test('Whole picture keeps the area for later, and a selection becomes the area at once',async({page})=>{
 await ui(page,'#tool-select');await drag(page,[2,1],[5,2]);
 await openTab(page,'Movement');await part(page).click();
 await expect(bar(page)).toBeHidden();await expect(page.locator('#motionTray')).toBeVisible();
 const rows=['........','..####..','..####..','........'];
 expect(await savedArea(page)).toEqual({on:true,rows});
 await openTab(page,'Movement');await whole(page).click();
 expect(await savedArea(page)).toEqual({on:false,rows});
 await openTab(page,'Movement');await expect(page.locator('#areaChange')).toBeDisabled();
 await part(page).click();
 expect(await savedArea(page)).toEqual({on:true,rows});
});

test('Copy matches the two areas, Clear empties one, and Done with nothing marked means the whole picture',async({page})=>{
 await openTab(page,'Movement');await part(page).click();
 await expect(barKey(page,'Copy from Color')).toBeDisabled();
 await drag(page,[0,0],[1,1]);await barKey(page,'Done').click();
 await openTab(page,'Color');await part(page).click();
 await barKey(page,'Copy from Movement').click();await barKey(page,'Done').click();
 const {motionArea,colorArea}=(await saved(page)).animation;expect(colorArea).toEqual(motionArea);
 await openTab(page,'Color');await page.getByRole('button',{name:'Change area'}).click();
 await barKey(page,'Clear').click();await barKey(page,'Done').click();
 await expect(whole(page)).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('#status')).toHaveAttribute('data-status-key','areaEmpty');
 expect(await savedArea(page,'colorArea')).toBeUndefined();
});

test('the keyboard marks a box, and Escape cancels it before it leaves marking',async({page})=>{
 await openTab(page,'Movement');await part(page).click();
 await expect(page.locator('#canvas')).toBeFocused();
 const keys=async(...names)=>{for(const name of names)await page.keyboard.press(name)};
 await keys('ArrowRight','ArrowRight','ArrowDown','Enter','ArrowRight','ArrowDown','Enter');
 await keys('Enter','ArrowDown','Escape');
 await expect(bar(page)).toBeVisible();
 await keys('Escape');await expect(bar(page)).toBeHidden();
 const data=await saved(page);
 expect(data.animation.motionArea.rows).toEqual(['........','.##.....','.##.....','........']);
 expect(data.grid).toEqual(GRID);
});

test('drawing waits while an area is marked, and comes back after Done',async({page})=>{
 await openTab(page,'Movement');await part(page).click();
 for(const id of ['#paint','#erase','#tool-fill'])await expect(page.locator(id)).toBeDisabled();
 await expect(page.locator('#brushDock')).toHaveAttribute('inert','');await expect(page.locator('#undo')).toBeVisible();
 await drag(page,[0,0],[7,3]);
 await barKey(page,'Done').click();
 for(const id of ['#paint','#erase','#tool-fill'])await expect(page.locator(id)).toBeEnabled();
 expect((await saved(page)).grid).toEqual(GRID);
});

test('Where keeps its place on every tab and works on Movement and Color only',async({page})=>{
 await openTab(page,'Movement');const group=page.locator('#animationWhere'),place=await group.boundingBox();
 for(const [name,used] of [['Timing',false],['Color',true],['Backdrop',false],['Movement',true]]){
  await openTab(page,name);
  await expect(group).toBeVisible();expect((await group.boundingBox()).y).toBe(place.y);
  if(used)await expect(group).not.toHaveAttribute('inert');else await expect(group).toHaveAttribute('inert','');
 }
});

test('outlines show with the tray and leave with it; the artwork is never changed',async({page})=>{
 const clean=await pixels(page);
 await loadProject(page,picture({...moving,motionArea:{on:true,rows:['........','.####...','........','........']}}));
 await openTab(page,'Movement');await expect.poll(()=>pixels(page)).not.toBe(clean);
 await page.locator('#motionTrayClose').click();await expect.poll(()=>pixels(page)).toBe(clean);
});

test('the marked area plays on the canvas while marking, and the bar pauses it',async({page})=>{
 await page.emulateMedia({reducedMotion:'no-preference'});
 await openTab(page,'Movement');await part(page).click();
 await drag(page,[0,1],[7,1]);
 const first=await pixels(page);await expect.poll(()=>pixels(page)).not.toBe(first);
 await barKey(page,'Pause animation').click();
 await expect(barKey(page,'Play animation')).toBeVisible();
 await barKey(page,'Done').click();await expect(page.locator('#motionMonitor')).toBeHidden();
});

test('resizing crops the areas with the picture, and one Undo brings both back',async({page})=>{
 const motionArea={on:true,rows:['........','.######.','.######.','........']};
 await loadProject(page,picture({...moving,motionArea}));
 await ui(page,'#columns','selectOption','4');
 expect(await savedArea(page)).toEqual({on:true,rows:['....','.###','.###','....']});
 await page.locator('#undo').click();
 expect(await savedArea(page)).toEqual(motionArea);
});

test('a project with a broken area is refused and the open one stays',async({page})=>{
 await loadProject(page,picture({...moving,motionArea:{on:true,rows:['##']}}));
 await expect(page.locator('#status')).toHaveAttribute('data-status-key','projectLoadFailed');
 const data=await saved(page);expect(data.grid).toEqual(GRID);expect(data.animation.motionArea).toBeUndefined();
});

test('a GIF changes only inside the marked rows',async({page})=>{
 await loadProject(page,picture({...moving,motionArea:{on:true,rows:['........','########','........','........']}}));
 const gif=new GifReader(await download(page,'#exportGif')),row=gif.height/H,changed=new Set();
 const frame=f=>{const pixels=new Uint8Array(gif.width*gif.height*4);gif.decodeAndBlitFrameRGBA(f,pixels);return pixels};
 const first=frame(0);expect(gif.numFrames()).toBeGreaterThan(1);
 for(let f=1;f<gif.numFrames();f++)frame(f).forEach((value,p)=>{if(value!==first[p])changed.add(Math.floor(p/4/gif.width/row))});
 expect([...changed]).toEqual([1]);
});

test('Download says how Scroll in an area plays in a program',async({page})=>{
 await loadProject(page,picture({...moving,motionArea:{on:true,rows:['########','........','........','........']}}));
 await ui(page,'#c64Mode','selectOption','animation');
 await expect(page.locator('#exportScrollerNote')).toContainText('one character at a time');
});
