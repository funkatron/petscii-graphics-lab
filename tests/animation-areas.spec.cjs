// Animation areas (docs/selective-animation-plan.md): marking where Movement and Color play.
const {GifReader}=require('omggif');
const {ui,test,expect,download,gotoApp,loadProject,project,expectStatus}=require('./helpers.cjs');
const W=8,H=4;
const GRID=Array.from({length:W*H},(_,i)=>160+i%W);
const INKS=Array.from({length:W*H},(_,i)=>1+i%W);
const moving={effect:'scroll-x',seconds:1,scale:1,background:'dark',scrollDirection:'left'};
const picture=(animation=moving)=>project(GRID,W,H,{cellColors:INKS,animation});
const saved=async page=>JSON.parse(await download(page,'#saveProject'));
const savedArea=async(page,key='motionArea')=>(await saved(page)).animation[key];
const pixels=(page,selector='#canvas')=>page.locator(selector).evaluate(c=>c.toDataURL());

async function openKind(page,name){
 if(await page.locator('#motionTray').isHidden())await page.locator('#openAnimationSettings').click();
 // The row that is already chosen stays chosen, so a further effect stays open.
 const kind=page.getByRole('group',{name:name==='Movement'?'Which movement':'Which color effect'}),chosen=kind.getByRole('button',{pressed:true});
 await (await chosen.count()?chosen:kind.getByRole('button').first()).click();
}
const part=page=>page.getByRole('button',{name:'Marked area'});
const whole=page=>page.getByRole('button',{name:'Whole picture'});
const bar=page=>page.getByRole('region',{name:'Mark an animation area'});
const barKey=(page,name)=>bar(page).getByRole('button',{name,exact:true});
const copyKey=page=>barKey(page,'Copy from another area');
const copyList=page=>page.getByRole('group',{name:'Copy from another area'});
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
 await openKind(page,'Movement');
 await expect(whole(page)).toHaveAttribute('aria-pressed','true');
 const before=await page.locator('#canvas').boundingBox();
 await part(page).click();
 await expect(bar(page)).toBeVisible();await expect(page.locator('#motionTray')).toBeHidden();
 expect(await page.locator('#canvas').boundingBox()).toEqual(before);
 await drag(page,[1,1],[4,2]);await drag(page,[6,0],[6,0]);
 await page.locator('#undo').click();
 await barKey(page,'Done').click();
 await expect(bar(page)).toBeHidden();
 await expect(part(page)).toHaveAttribute('aria-pressed','true');
 const data=await saved(page);
 expect(data.animation.motionArea).toEqual({on:true,rows:['........','.####...','.####...','........']});
 expect(data.animation.colorArea).toBeUndefined();
 expect(data.grid).toEqual(GRID);expect(data.cellColors).toEqual(INKS);
});

test('the brush paints every crossed cell, and Remove takes cells away',async({page})=>{
 await loadProject(page,picture({...moving,colorEffect:'color-wave'}));
 await openKind(page,'Color');await part(page).click();
 await barKey(page,'Brush').click();
 await drag(page,[0,0],[7,0]);await drag(page,[2,0],[2,3]);
 await barKey(page,'Remove').click();await drag(page,[5,0],[7,0]);
 await barKey(page,'Done').click();
 expect(await savedArea(page,'colorArea')).toEqual({on:true,rows:['#####...','..#.....','..#.....','..#.....']});
});

test('touch marks an area, and a second finger drops the mark in progress',async({page})=>{
 await openKind(page,'Movement');await part(page).click();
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
 await openKind(page,'Movement');await part(page).click();
 await expect(bar(page)).toBeHidden();await expect(page.locator('#motionTray')).toBeVisible();
 const rows=['........','..####..','..####..','........'];
 expect(await savedArea(page)).toEqual({on:true,rows});
 await openKind(page,'Movement');await whole(page).click();
 expect(await savedArea(page)).toEqual({on:false,rows});
 await openKind(page,'Movement');await expect(page.locator('#areaChange')).toBeDisabled();
 await part(page).click();
 expect(await savedArea(page)).toEqual({on:true,rows});
});

test('Copy matches the two areas, Clear empties one, and Done with nothing marked means the whole picture',async({page})=>{
 await loadProject(page,picture({...moving,colorEffect:'color-wave'}));
 await openKind(page,'Movement');await part(page).click();
 await expect(copyKey(page)).toBeDisabled();
 await drag(page,[0,0],[1,1]);await barKey(page,'Done').click();
 await openKind(page,'Color');await part(page).click();
 await copyKey(page).click();await copyList(page).getByRole('button',{name:'Movement: Scroll'}).click();await barKey(page,'Done').click();
 const {motionArea,colorArea}=(await saved(page)).animation;expect(colorArea).toEqual(motionArea);
 await openKind(page,'Color');await page.getByRole('button',{name:'Edit area'}).click();
 await barKey(page,'Clear').click();await barKey(page,'Done').click();
 await expect(whole(page)).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('#status')).toHaveAttribute('data-status-key','areaEmpty');
 expect(await savedArea(page,'colorArea')).toBeUndefined();
});

test('the keyboard marks a box, and Escape cancels it before it leaves marking',async({page})=>{
 await openKind(page,'Movement');await part(page).click();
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
 await openKind(page,'Movement');await part(page).click();
 for(const id of ['#paint','#erase','#tool-fill'])await expect(page.locator(id)).toBeDisabled();
 await expect(page.locator('#brushDock')).toHaveAttribute('inert','');await expect(page.locator('#undo')).toBeVisible();
 await drag(page,[0,0],[7,3]);
 await barKey(page,'Done').click();
 for(const id of ['#paint','#erase','#tool-fill'])await expect(page.locator(id)).toBeEnabled();
 expect((await saved(page)).grid).toEqual(GRID);
});

test('Movement and Color have a place to play; Backdrop always fills the picture',async({page})=>{
 await loadProject(page,picture({...moving,colorEffect:'color-wave',backgroundEffect:'field',motionArea:{on:true,rows:['........','.####...','........','........']}}));
 const group=page.getByRole('group',{name:'Where it animates'}),clean=await pixels(page);
 await openKind(page,'Movement');await expect(group).toBeVisible();await expect.poll(()=>pixels(page)).not.toBe(clean);
 // One outline at a time: this color effect plays everywhere, so the picture shows none.
 await openKind(page,'Color');await expect(group).toBeVisible();await expect.poll(()=>pixels(page)).toBe(clean);
 await page.locator('#backdropKey').click();await expect(group).toBeHidden();await expect.poll(()=>pixels(page)).toBe(clean);
});

test('outlines show with the tray and leave with it; the artwork is never changed',async({page})=>{
 const clean=await pixels(page);
 await loadProject(page,picture({...moving,motionArea:{on:true,rows:['........','.####...','........','........']}}));
 await openKind(page,'Movement');await expect.poll(()=>pixels(page)).not.toBe(clean);
 await page.locator('#motionTrayClose').click();await expect.poll(()=>pixels(page)).toBe(clean);
});

test('while marking, the marked area stays bright, the rest dims, and another area is tinted in its row color',async({page})=>{
 // White cells everywhere: row 0 is marked, row 1 is in no area, row 3 belongs to a color effect.
 const only=row=>({on:true,rows:Array.from({length:H},(_,y)=>(y===row?'#':'.').repeat(W))});
 await loadProject(page,project(Array(W*H).fill(160),W,H,{cellColors:Array(W*H).fill(1),animation:{...moving,motionArea:only(0),colorEffect:'color-cycle',colorArea:only(3)}}));
 await openKind(page,'Movement');
 const rowColor=await page.locator('#colorKey1 .area-map').evaluate(map=>[...map.getContext('2d').getImageData(0,3,1,1).data].slice(0,3));
 await page.getByRole('button',{name:'Edit area'}).click();await expect(bar(page)).toBeVisible();
 // The middle of a cell far from the outlines and labels at the start of each area.
 const cell=(x,y)=>page.locator('#canvas').evaluate((c,[x,y,W,H])=>[...c.getContext('2d').getImageData(Math.round((x+.5)*c.width/W),Math.round((y+.5)*c.height/H),1,1).data].slice(0,3),[x,y,W,H]);
 const light=([r,g,b])=>r+g+b;
 const marked=await cell(6,0),plain=await cell(6,1),other=await cell(6,3);
 expect(light(marked)).toBeGreaterThan(light(plain)*2);
 expect(light(marked)).toBeGreaterThan(light(other)*2);
 // The tint moves the dimmed cell toward the row's color in every channel.
 other.forEach((channel,i)=>expect(Math.sign(channel-plain[i])).toBe(Math.sign(rowColor[i]-plain[i])));
});

test('the marked area plays on the canvas while marking, and the bar pauses it',async({page})=>{
 await page.emulateMedia({reducedMotion:'no-preference'});
 await openKind(page,'Movement');await part(page).click();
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

// Several movements, each with its own row, settings and area (docs/area-effects-plan.md).
const movementKey=(page,number)=>page.getByRole('group',{name:'Which movement'}).getByRole('button',{name:new RegExp('^Movement '+number+':')});
const movementChoice=(page,name)=>page.getByRole('group',{name:'Recent movements'}).getByRole('button',{name,exact:true});
const change=page=>page.getByRole('button',{name:'Change',exact:true}).click();
const ROW=y=>({on:true,rows:Array.from({length:H},(_,row)=>(row===y?'#':'.').repeat(W))});
const twoMore={...moving,motionArea:ROW(0),motionExtras:[{effect:'wave',area:ROW(2)},{effect:'ripple',area:ROW(3)}]};

test('a second movement gets its own row, settings and area',async({page})=>{
 await loadProject(page,picture());await openKind(page,'Movement');
 await expect(movementKey(page,1)).toHaveAccessibleName('Movement 1: Scroll');
 await expect(movementKey(page,3)).toHaveCount(0);
 await movementKey(page,2).click();
 await expect(movementKey(page,2)).toHaveAttribute('aria-pressed','true');
 await expect(movementChoice(page,'Replay drawing')).toBeDisabled();
 await movementChoice(page,'Wave rows / columns').click();
 await expect(bar(page)).toBeVisible();
 await drag(page,[1,2],[4,3]);await barKey(page,'Done').click();
 await expect(movementKey(page,2)).toHaveAccessibleName('Movement 2: Wave rows / columns');
 await expect(movementKey(page,3)).toBeEnabled();await expect(movementKey(page,4)).toHaveCount(0);
 await expect(page.getByRole('heading',{name:'Wave rows / columns'})).toBeVisible();await expect(whole(page)).toBeDisabled();
 let animation=(await saved(page)).animation;
 expect(animation.effect).toBe('scroll-x');expect(animation.motionArea).toBeUndefined();
 expect(animation.motionExtras).toEqual([expect.objectContaining({effect:'wave',area:{on:true,rows:['........','........','.####...','.####...']}})]);
 await openKind(page,'Movement');
 await movementKey(page,1).click();
 await expect(whole(page)).toBeEnabled();await change(page);
 await expect(movementChoice(page,'Scroll')).toHaveAttribute('aria-pressed','true');await expect(movementChoice(page,'Replay drawing')).toBeEnabled();
 await movementKey(page,2).click();await change(page);
 await expect(movementChoice(page,'Wave rows / columns')).toHaveAttribute('aria-pressed','true');
 expect((await saved(page)).animation).toEqual(animation);
});

test('choosing no movement removes it and the later ones move down',async({page})=>{
 await loadProject(page,picture(twoMore));await openKind(page,'Movement');
 await movementKey(page,2).click();
 await ui(page,'#animationEffect','selectOption','none');
 await expectStatus(page,'movementRemoved',{moved:1});
 await expect(movementKey(page,2)).toHaveAccessibleName('Movement 2: Ripple');
 await expect(movementKey(page,2)).toHaveAttribute('aria-pressed','true');
 await expect(movementKey(page,3)).toHaveAccessibleName('Movement 3: + Add movement');
 const animation=(await saved(page)).animation;
 expect(animation.effect).toBe('scroll-x');expect(animation.motionArea).toEqual(ROW(0));
 expect(animation.motionExtras).toEqual([expect.objectContaining({effect:'ripple',area:ROW(3)})]);
 await openKind(page,'Movement');
 await movementKey(page,1).click();
 await ui(page,'#animationEffect','selectOption','none');
 const first=(await saved(page)).animation;
 expect(first.effect).toBe('ripple');expect(first.motionArea).toEqual(ROW(3));expect(first.motionExtras).toBeUndefined();
 await openKind(page,'Movement');
 await expect(movementKey(page,1)).toHaveAccessibleName('Movement 1: Ripple');
});

test('Undo brings back a removed movement with its area',async({page})=>{
 await loadProject(page,picture(twoMore));
 await openKind(page,'Movement');
 await movementKey(page,2).click();
 await ui(page,'#animationEffect','selectOption','none');
 expect((await saved(page)).animation.motionExtras).toHaveLength(1);
 await page.locator('#undo').click();
 // Opening a movement fills in its other settings, so only what was chosen is compared.
 expect((await saved(page)).animation.motionExtras).toEqual(twoMore.motionExtras.map(extra=>expect.objectContaining(extra)));
});

test('a further movement with nothing marked is not kept',async({page})=>{
 await loadProject(page,picture());await openKind(page,'Movement');
 await movementKey(page,2).click();
 await movementChoice(page,'Wave rows / columns').click();
 await barKey(page,'Done').click();
 await expectStatus(page,'areaEmpty');
 await expect(movementKey(page,2)).toHaveAccessibleName('Movement 2: Still drawing');
 await expect(movementChoice(page,'Still drawing')).toHaveAttribute('aria-pressed','true');
 expect((await saved(page)).animation.motionExtras).toBeUndefined();
});

test('Undo takes back a further movement\'s area, and Redo brings it back',async({page})=>{
 await loadProject(page,picture());await openKind(page,'Movement');
 await movementKey(page,2).click();
 await movementChoice(page,'Wave rows / columns').click();
 await drag(page,[0,3],[7,3]);await barKey(page,'Done').click();
 const marked=(await saved(page)).animation;
 expect(marked.motionExtras).toHaveLength(1);
 await page.locator('#undo').click();
 expect((await saved(page)).animation.motionExtras).toBeUndefined();
 await page.locator('#redo').click();
 expect((await saved(page)).animation).toEqual(marked);
});

test('resizing removes a further movement whose area is cropped away, and Undo brings it back',async({page})=>{
 await loadProject(page,picture(twoMore));
 await ui(page,'#rows','selectOption','3');
 const cropped=(await saved(page)).animation;
 expect(cropped.motionExtras).toEqual([expect.objectContaining({effect:'wave',area:{on:true,rows:['........','........','########']}})]);
 await page.locator('#undo').click();
 expect((await saved(page)).animation.motionExtras).toEqual(twoMore.motionExtras.map(extra=>expect.objectContaining(extra)));
});

test('a GIF with two movements changes only inside their rows',async({page})=>{
 await loadProject(page,picture({...moving,motionArea:ROW(0),motionExtras:[{effect:'scroll-x',scrollDirection:'right',area:ROW(2)}]}));
 const gif=new GifReader(await download(page,'#exportGif')),row=gif.height/H,changed=new Set();
 const frame=f=>{const pixels=new Uint8Array(gif.width*gif.height*4);gif.decodeAndBlitFrameRGBA(f,pixels);return pixels};
 const first=frame(0);
 for(let f=1;f<gif.numFrames();f++)frame(f).forEach((value,p)=>{if(value!==first[p])changed.add(Math.floor(p/4/gif.width/row))});
 expect([...changed].sort()).toEqual([0,2]);
});

test('a project with a broken further movement is refused and the open one stays',async({page})=>{
 await loadProject(page,picture(twoMore));
 const before=await saved(page);
 await loadProject(page,picture({...moving,motionExtras:[{effect:'replay',area:ROW(1)}]}));
 await expectStatus(page,'projectLoadFailed');
 expect((await saved(page)).animation).toEqual(before.animation);
});

// Several color effects: the same four rows under Color.
const colorKey=(page,number)=>page.getByRole('group',{name:'Which color effect'}).getByRole('button',{name:new RegExp('^Color '+number+':')});
const colored={effect:'none',colorEffect:'color-wave',seconds:1,scale:1,background:'dark'};
const twoMoreColors={...colored,colorArea:ROW(0),colorExtras:[{colorEffect:'inverse',area:ROW(2)},{colorEffect:'plasma',area:ROW(3)}]};

test('a second color effect gets its own row, settings and area, apart from the movements',async({page})=>{
 await loadProject(page,picture({...moving,colorEffect:'color-wave'}));await openKind(page,'Color');
 await expect(colorKey(page,1)).toHaveAccessibleName('Color 1: Rainbow wave');
 await expect(colorKey(page,3)).toHaveCount(0);
 await colorKey(page,2).click();
 await expect(colorKey(page,2)).toHaveAttribute('aria-pressed','true');
 await ui(page,'#animationColor','selectOption','inverse');
 await expect(bar(page)).toBeVisible();
 await drag(page,[1,2],[4,3]);await barKey(page,'Done').click();
 await expect(colorKey(page,2)).toHaveAccessibleName('Color 2: Inverse pulse');
 await expect(colorKey(page,3)).toBeEnabled();await expect(colorKey(page,4)).toHaveCount(0);
 await expect(whole(page)).toBeDisabled();
 const animation=(await saved(page)).animation;
 expect(animation.colorEffect).toBe('color-wave');expect(animation.colorArea).toBeUndefined();
 expect(animation.colorExtras).toEqual([expect.objectContaining({colorEffect:'inverse',area:{on:true,rows:['........','........','.####...','.####...']}})]);
 expect(animation.effect).toBe('scroll-x');expect(animation.motionExtras).toBeUndefined();
 await openKind(page,'Movement');
 await expect(movementKey(page,1)).toHaveAttribute('aria-pressed','true');
 await expect(movementKey(page,3)).toHaveCount(0);
 // Both lists stay in view, and one row is chosen in all.
 await expect(colorKey(page,2)).toBeVisible();await expect(page.locator('#effectList').getByRole('button',{pressed:true})).toHaveCount(1);
});

test('choosing no color effect removes it, the later ones move down, and Undo brings it back',async({page})=>{
 await loadProject(page,picture(twoMoreColors));await openKind(page,'Color');
 await colorKey(page,2).click();
 await ui(page,'#animationColor','selectOption','none');
 await expectStatus(page,'colorRemoved',{moved:1});
 await expect(colorKey(page,2)).toHaveAccessibleName('Color 2: Plasma field');
 const animation=(await saved(page)).animation;
 expect(animation.colorEffect).toBe('color-wave');expect(animation.colorArea).toEqual(ROW(0));
 expect(animation.colorExtras).toEqual([expect.objectContaining({colorEffect:'plasma',area:ROW(3)})]);
 await page.locator('#undo').click();
 expect((await saved(page)).animation.colorExtras).toEqual(twoMoreColors.colorExtras.map(extra=>expect.objectContaining(extra)));
});

test('a further color effect with nothing marked is not kept',async({page})=>{
 await loadProject(page,picture(colored));await openKind(page,'Color');
 await colorKey(page,2).click();
 await ui(page,'#animationColor','selectOption','inverse');
 await barKey(page,'Done').click();
 await expectStatus(page,'areaEmpty');
 await expect(colorKey(page,2)).toHaveAccessibleName('Color 2: Original colors');
 expect((await saved(page)).animation.colorExtras).toBeUndefined();
});

test('resizing removes a further color effect whose area is cropped away, and Undo brings it back',async({page})=>{
 await loadProject(page,picture(twoMoreColors));
 await ui(page,'#rows','selectOption','3');
 expect((await saved(page)).animation.colorExtras).toEqual([expect.objectContaining({colorEffect:'inverse',area:{on:true,rows:['........','........','########']}})]);
 await page.locator('#undo').click();
 expect((await saved(page)).animation.colorExtras).toEqual(twoMoreColors.colorExtras.map(extra=>expect.objectContaining(extra)));
});

test('a GIF with two color effects changes only inside their rows',async({page})=>{
 await loadProject(page,picture({...colored,colorArea:ROW(0),colorExtras:[{colorEffect:'inverse',area:ROW(2)}]}));
 const gif=new GifReader(await download(page,'#exportGif')),row=gif.height/H,changed=new Set();
 const frame=f=>{const pixels=new Uint8Array(gif.width*gif.height*4);gif.decodeAndBlitFrameRGBA(f,pixels);return pixels};
 const first=frame(0);
 for(let f=1;f<gif.numFrames();f++)frame(f).forEach((value,p)=>{if(value!==first[p])changed.add(Math.floor(p/4/gif.width/row))});
 expect([...changed].sort()).toEqual([0,2]);
});

test('a project with a broken further color effect is refused and the open one stays',async({page})=>{
 await loadProject(page,picture(twoMoreColors));
 const before=await saved(page);
 await loadProject(page,picture({...colored,colorExtras:[{colorEffect:'none',area:ROW(1)}]}));
 await expectStatus(page,'projectLoadFailed');
 expect((await saved(page)).animation).toEqual(before.animation);
});

test('changing to a machine without a further color effect removes it',async({page})=>{
 await loadProject(page,picture({...colored,colorExtras:[{colorEffect:'plasma',area:ROW(2)}]}));
 page.once('dialog',dialog=>dialog.accept());
 await ui(page,'#workspaceMachine','selectOption','plus4');
 const changed=await saved(page);
 expect(changed.machine).toBe('plus4');expect(changed.animation.colorExtras).toBeUndefined();
 await page.locator('#undo').click();
 expect((await saved(page)).animation.colorExtras).toEqual([expect.objectContaining({colorEffect:'plasma',area:ROW(2)})]);
});

test('Download names every movement and color effect, and says how Scroll plays in a program',async({page})=>{
 await loadProject(page,picture({...moving,colorEffect:'color-wave',motionExtras:[{effect:'wave',area:ROW(2)}],colorExtras:[{colorEffect:'inverse',area:ROW(3)}]}));
 await openKind(page,'Movement');await movementKey(page,2).click();
 await ui(page,'#c64Mode','selectOption','animation');
 const summary=page.locator('#motionSummary');
 for(const name of ['Scroll left','Wave rows / columns','Rainbow wave','Inverse pulse'])await expect(summary).toContainText(name);
 await expect(page.locator('#exportScrollerNote')).toContainText('more than one movement');
});

test('every effect has a named row, in view with Backdrop and Loop',async({page})=>{
 await gotoApp(page);
 await loadProject(page,JSON.parse(require('fs').readFileSync(require('path').join(__dirname,'../assets/examples/demo-screen.json'),'utf8')));
 await openKind(page,'Movement');
 for(const [number,name] of [[1,'Wave rows / columns'],[2,'Space warp'],[3,'Reassemble'],[4,'+ Add']])await expect(movementKey(page,number)).toHaveText(name);
 for(const [number,name] of [[1,'Raster-style bars'],[2,'Rainbow wave'],[3,'Color cycle'],[4,'+ Add']])await expect(colorKey(page,number)).toHaveText(name);
 for(const part of [colorKey(page,4),page.getByRole('button',{name:/^Backdrop/}),page.getByRole('group',{name:'Loop duration'})])await expect(part).toBeInViewport({ratio:1});
 const cut=await page.locator('#effectList').getByRole('button').evaluateAll(rows=>rows.filter(row=>row.scrollWidth>row.clientWidth||[...row.children].some(part=>part.scrollHeight>part.clientHeight+1)).length);
 expect(cut).toBe(0);
});

// The marking view's labels (docs/maintainer-reference.md, "Animation areas"): tap one to edit its area, drag the white one to move its area.
const introScreen=()=>JSON.parse(require('fs').readFileSync(require('path').join(__dirname,'../assets/examples/demo-screen.json'),'utf8'));
const AREA_NAMES=['motionArea','colorArea','motionExtras','colorExtras'];
const areasOf=({animation})=>AREA_NAMES.map(key=>key.endsWith('Extras')?(animation[key]??[]).map(({area})=>area.rows):animation[key]?.rows);
/** A point on an area's label. Labels are drawn on the canvas, so no element names them. */
async function labelPoint(page,{column,row,columns,rows,above}){
 const box=await page.locator('#canvas').boundingBox();
 // Just inside the label: it starts at the area's first column and touches its top or bottom edge.
 return [box.x+column*box.width/columns+16,box.y+row*box.height/rows+(above?-12:12)];
}
const press=async(page,point)=>{await page.mouse.move(...point);await page.mouse.down();await page.mouse.up()};
const block={on:true,rows:['........','........','.###....','.#......']};
const blockLabel={column:1,row:2,columns:W,rows:H,above:true};
async function markBlock(page){
 await loadProject(page,picture({...moving,motionArea:block}));
 await openKind(page,'Movement');await page.getByRole('button',{name:'Edit area'}).click();await expect(bar(page)).toBeVisible();
}
async function dragLabel(page,columns,rows){
 const [x,y]=await labelPoint(page,blockLabel),box=await page.locator('#canvas').boundingBox();
 await page.mouse.move(x,y);await page.mouse.down();
 for(const part of [.5,1])await page.mouse.move(x+columns*part*box.width/W,y+rows*part*box.height/H);
 await page.mouse.up();
}

test('tapping another area\'s label edits that area and changes no cells',async({page})=>{
 await loadProject(page,introScreen());
 const before=areasOf(await saved(page));
 await openKind(page,'Movement');await page.getByRole('button',{name:'Edit area'}).click();
 await expect(page.locator('#areaBarTitle')).toHaveText('Movement area');
 // One mark first: a single Undo after the switch must take back this mark, not the switch.
 const [x,y]=await (async()=>{const box=await page.locator('#canvas').boundingBox();return [box.x+20.5*box.width/40,box.y+21.5*box.height/25]})();
 await press(page,[x,y]);
 await press(page,await labelPoint(page,{column:9,row:10,columns:40,rows:25,above:true}));
 await expect(page.locator('#areaBarTitle')).toHaveText('Color area');
 await page.locator('#undo').click();
 await barKey(page,'Done').click();
 await expect(colorKey(page,2)).toHaveAttribute('aria-pressed','true');
 expect(areasOf(await saved(page))).toEqual(before);
});

test('a drag that starts on another label and ends elsewhere does nothing',async({page})=>{
 await loadProject(page,introScreen());
 const before=areasOf(await saved(page));
 await openKind(page,'Movement');await page.getByRole('button',{name:'Edit area'}).click();
 const [x,y]=await labelPoint(page,{column:9,row:10,columns:40,rows:25,above:true});
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x,y+200,{steps:3});await page.mouse.up();
 await expect(page.locator('#areaBarTitle')).toHaveText('Movement area');
 await barKey(page,'Done').click();
 expect(areasOf(await saved(page))).toEqual(before);
});

test('switching away from a further effect with nothing marked drops it',async({page})=>{
 await loadProject(page,picture({...moving,motionArea:ROW(3)}));await openKind(page,'Movement');
 await movementKey(page,2).click();await movementChoice(page,'Wave rows / columns').click();
 await expect(bar(page)).toBeVisible();
 await press(page,await labelPoint(page,{column:0,row:3,columns:W,rows:H,above:true}));
 await drag(page,[2,0],[3,0]);await barKey(page,'Done').click();
 const {animation}=await saved(page);
 expect(animation.effect).toBe('scroll-x');expect(animation.motionExtras).toBeUndefined();
 expect(animation.motionArea.rows).toEqual(['..##....','........','........','########']);
});

test('dragging the label moves the area in one Undo step, and stops at the edge',async({page})=>{
 await markBlock(page);
 await dragLabel(page,3,-1);await barKey(page,'Done').click();
 expect((await savedArea(page)).rows).toEqual(['........','....###.','....#...','........']);
 await page.locator('#undo').click();expect(await savedArea(page)).toEqual(block);
 await openKind(page,'Movement');await page.getByRole('button',{name:'Edit area'}).click();
 await dragLabel(page,7,1);await barKey(page,'Done').click();
 expect((await savedArea(page)).rows).toEqual(['........','........','.....###','.....#..']);
});

test('a second finger drops a move, and a press without a drag changes nothing',async({page})=>{
 await markBlock(page);
 const [x,y]=await labelPoint(page,blockLabel);
 await page.locator('#canvas').evaluate((c,[x,y])=>{
  const touch=(type,id,dx)=>c.dispatchEvent(new PointerEvent(type,{pointerId:id,pointerType:'touch',isPrimary:id===1,bubbles:true,cancelable:true,clientX:x+dx,clientY:y}));
  touch('pointerdown',1,0);touch('pointermove',1,200);touch('pointerdown',2,260);touch('pointerup',2,260);touch('pointerup',1,200);
 },[x,y]);
 await press(page,[x,y]);
 await barKey(page,'Done').click();
 expect(await savedArea(page)).toEqual(block);
});

test('Shift and an arrow key move the area by one cell',async({page})=>{
 await markBlock(page);await expect(page.locator('#canvas')).toBeFocused();
 await page.keyboard.press('Shift+ArrowRight');await page.keyboard.press('Shift+ArrowUp');
 await page.locator('#undo').click();await barKey(page,'Done').click();
 expect((await savedArea(page)).rows).toEqual(['........','........','..###...','..#.....']);
});

test('Copy lists every other area, copies one in one Undo step, and Escape closes only the list',async({page})=>{
 await loadProject(page,picture({...twoMore,colorEffect:'color-wave',colorArea:ROW(1)}));
 await openKind(page,'Movement');await page.getByRole('button',{name:'Edit area'}).click();
 await copyKey(page).click();
 await expect(copyList(page).getByRole('button')).toHaveText(['Movement: Wave rows / columns','Movement: Ripple','Color: Rainbow wave']);
 for(const choice of await copyList(page).getByRole('button').all())await expect(choice).toBeInViewport({ratio:1});
 expect(await copyList(page).getByRole('button').evaluateAll(rows=>rows.filter(row=>row.scrollWidth>row.clientWidth).length)).toBe(0);
 await page.keyboard.press('Escape');
 await expect(copyList(page)).toBeHidden();await expect(bar(page)).toBeVisible();await expect(copyKey(page)).toBeFocused();
 await copyKey(page).click();await copyList(page).getByRole('button',{name:'Movement: Ripple'}).click();
 await barKey(page,'Done').click();
 expect(await savedArea(page)).toEqual(ROW(3));
 await page.locator('#undo').click();expect(await savedArea(page)).toEqual(ROW(0));
});

test('the map of an effect that fills the picture is a frame with a faint fill, unlike a marked area',async({page})=>{
 await openKind(page,'Movement');
 const alpha=(key,x,y)=>page.locator(key+' .area-map').evaluate((map,[x,y])=>map.getContext('2d').getImageData(x,y,1,1).data[3],[x,y]);
 expect(await alpha('#movementKey1',0,0)).toBe(255);
 const inside=await alpha('#movementKey1',4,2);expect(inside).toBeGreaterThan(0);expect(inside).toBeLessThan(200);
 await loadProject(page,picture({...moving,motionArea:{on:true,rows:Array(H).fill('.'.repeat(4)+'#'.repeat(4))}}));
 expect(await alpha('#movementKey1',4,2)).toBe(255);expect(await alpha('#movementKey1',0,0)).toBe(0);
});
