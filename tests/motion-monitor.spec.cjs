// Phase 6a: header ▶ plays in the Motion monitor while the canvas stays editable (decision D6).
const {PNG}=require('pngjs');
const {ui,test,expect,download,loadProject,project}=require('./helpers.cjs');
test.beforeEach(async({page})=>{await page.goto('/');await page.locator('.app[data-ready=true]').waitFor()});
const grid=async page=>JSON.parse(await download(page,'#saveProject')).grid;
async function clickCell(page,x,y,columns=4,rows=1){const b=await page.locator('#canvas').boundingBox();await page.mouse.click(b.x+b.width*(x+.5)/columns,b.y+b.height*(y+.5)/rows)}
// Cells whose centre pixel differs from the background (C64 blue, the default), read from the monitor's backing
// pixels. Not sampled from the canvas: a scrolled block can sit in any column, including the first.
const BACKGROUND='53,40,121,255';
const inkedCells=page=>page.locator('#motionMonitorCanvas').evaluate((c,bg)=>{const t=c.getContext('2d'),columns=4;let n=0;for(let x=0;x<columns;x++){const d=Array.from(t.getImageData(Math.floor(c.width*(x+.5)/columns),Math.floor(c.height/2),1,1).data).join();if(d!==bg)n++}return n},BACKGROUND);
const monitorPixels=page=>page.locator('#motionMonitorCanvas').evaluate(c=>Array.from(c.getContext('2d').getImageData(0,0,c.width,c.height).data).join());
async function scrollingProject(page,cells=[160,'','','']){
 await loadProject(page,project(cells,4,1,{selectedGlyph:160,animation:{effect:'scroll-x',seconds:1,scale:1,background:'dark'}}));
}

test('drawing while the monitor plays paints the grid as one undo step, and the monitor keeps moving',async({page})=>{
 await page.clock.install();await scrollingProject(page);
 await ui(page,'#quickPlay');await expect(page.locator('#motionMonitor')).toBeVisible();
 await expect(page.locator('#motionMonitorCanvas')).toHaveJSProperty('width',32);await expect(page.locator('#motionMonitorCanvas')).toHaveJSProperty('height',8);
 // Cell 1, not 2: [160,'',160,''] repeats every two cells, so a two-cell scroll would look unchanged.
 await clickCell(page,1,0);expect(await grid(page)).toEqual([160,160,'','']);
 const first=await monitorPixels(page);await page.clock.runFor(500);expect(await monitorPixels(page)).not.toBe(first);
 await ui(page,'#undo');expect(await grid(page)).toEqual([160,'','','']);
 await expect(page.locator('#quickPlay')).toHaveAttribute('aria-pressed','true');await expect(page.locator('#motionMonitor')).toBeVisible();
});

test('a stroke made while playing appears in the monitor within one loop',async({page})=>{
 await scrollingProject(page);await ui(page,'#quickPlay');
 await expect.poll(()=>inkedCells(page)).toBe(1);
 await clickCell(page,2,0);
 await expect.poll(()=>inkedCells(page),{timeout:3000}).toBe(2);
});

test('holding the monitor shows the animation on the canvas; letting go restores the grid and tools',async({page})=>{
 await page.clock.install();await scrollingProject(page);await ui(page,'#quickPlay');
 const canvas=page.locator('#canvas'),box=await page.locator('#motionMonitorButton').boundingBox();
 const gridPixels=await canvas.evaluate(c=>c.toDataURL());
 // A short tap does not hold.
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await page.clock.runFor(100);await page.mouse.up();await page.clock.runFor(400);
 await expect(canvas).toHaveAttribute('data-animation-frame','');
 await page.mouse.down();await page.clock.runFor(350);
 await expect(canvas).toHaveAttribute('data-animation-frame',/^\d+$/);
 // The fake clock also follows real time, so any frame may come up, including frame 0 (the unmoved picture);
 // step until a moved frame shows on the canvas.
 await expect.poll(async()=>{await page.clock.runFor(250);return canvas.evaluate(c=>c.toDataURL())}).not.toBe(gridPixels);
 await page.mouse.up();
 await expect(canvas).toHaveAttribute('data-animation-frame','');
 await expect.poll(()=>canvas.evaluate(c=>c.toDataURL())).toBe(gridPixels);
 await expect(page.locator('#paint')).toBeEnabled();await clickCell(page,3,0);expect(await grid(page)).toEqual([160,'','',160]);
});

test('holding Space on the focused monitor shows it full size until the key is released',async({page})=>{
 await scrollingProject(page);await ui(page,'#quickPlay');
 await page.locator('#motionMonitorButton').focus();await page.keyboard.down(' ');
 await expect(page.locator('#canvas')).toHaveAttribute('data-animation-frame',/^\d+$/);
 await page.keyboard.up(' ');await expect(page.locator('#canvas')).toHaveAttribute('data-animation-frame','');
});

test('Pause freezes the monitor and resumes it; ✕ stops it and returns focus to Play',async({page})=>{
 await page.clock.install();await scrollingProject(page);await ui(page,'#quickPlay');
 const pause=page.locator('#motionPause');await expect(pause).toHaveAttribute('aria-pressed','false');
 await ui(page,'#motionPause');await expect(pause).toHaveAttribute('aria-pressed','true');await expect(page.locator('#quickPlay')).toHaveAttribute('aria-pressed','false');
 const frozen=await monitorPixels(page);await page.clock.runFor(700);expect(await monitorPixels(page)).toBe(frozen);
 await expect(page.locator('#motionMonitor')).toBeVisible();
 await ui(page,'#motionPause');await expect(pause).toHaveAttribute('aria-pressed','false');await expect(page.locator('#quickPlay')).toHaveAttribute('aria-pressed','true');
 await ui(page,'#motionStop');await expect(page.locator('#motionMonitor')).toBeHidden();await expect(page.locator('#quickPlay')).toBeFocused();
 await expect(page.locator('#motionMonitorCanvas')).toHaveAttribute('data-animation-frame','');
});

test('no playback state disables drawing tools or moves the canvas',async({page})=>{
 await scrollingProject(page);const canvasBox=await page.locator('#canvas').boundingBox();
 const toolsOn=async()=>{for(const id of ['#paint','#erase'])await expect(page.locator(id)).toBeEnabled();await expect(page.locator('#stageCanvasView')).not.toHaveAttribute('inert','')};
 await ui(page,'#quickPlay');await toolsOn();expect(await page.locator('#canvas').boundingBox()).toEqual(canvasBox);
 await ui(page,'#motionPause');await toolsOn();
 await ui(page,'#motionPause');await ui(page,'#erase');await clickCell(page,0,0);expect(await grid(page)).toEqual(['','','','']);
 await expect(page.locator('#quickPlay')).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('#previewBanner')).toHaveCount(0);await expect(page.locator('#returnDrawing')).toHaveCount(0);
});

test('playing keeps Play level with its neighbours: no pressed shift or shadow',async({page})=>{
 await scrollingProject(page);await ui(page,'#quickPlay');
 const play=page.locator('#quickPlay');await expect(play).toHaveAttribute('aria-pressed','true');
 await expect(play).toHaveCSS('transform','none');await expect(play).toHaveCSS('box-shadow','none');
 const [p,a]=await Promise.all([play.boundingBox(),page.locator('#openAnimationSettings').boundingBox()]);
 expect(p.y).toBeCloseTo(a.y,1);expect(p.height).toBeCloseTo(a.height,1);
});
// Design system phase 4: Animation and Play are one joined group. Since 0.59.0 Play shows a picture and a word.
test('Play is a picture and a word, joined to Animation with a 2px gap',async({page})=>{
 await scrollingProject(page);
 const play=page.locator('#quickPlay'),animation=page.locator('#openAnimationSettings');
 await expect(page.getByRole('group',{name:'Animation'}).getByRole('button',{name:'Play animation'})).toBeVisible();
 await ui(page,'#quickPlay');
 await expect(play).toHaveAccessibleName('Pause animation');
 await expect(play).toHaveText('Pause');
 await expect(play.locator('svg')).toBeVisible();
 const [p,a]=await Promise.all([play.boundingBox(),animation.boundingBox()]);
 expect(p.y).toBeCloseTo(a.y,1);
 expect(p.x-(a.x+a.width)).toBeCloseTo(2,1);
 expect(p.width).toBeGreaterThanOrEqual(44);expect(p.height).toBeCloseTo(44,1);
});
test('the monitor stays inside the stage when a short window leaves little room above the animation tray',async({page})=>{
 await page.setViewportSize({width:1024,height:650});
 await loadProject(page,project(Array(256).fill(160),16,16,{selectedGlyph:160,animation:{effect:'scroll-x',seconds:1,scale:1,background:'dark'}}));
 await page.locator('#quickPlay').click();await expect(page.locator('#motionMonitor')).toBeVisible();
 await page.locator('#openAnimationSettings').click();await expect(page.locator('#motionTray')).toBeVisible();
 const box=id=>page.locator(id).boundingBox();
 await expect.poll(async()=>(await box('#motionMonitor')).y).toBeGreaterThanOrEqual((await box('#quickPlay')).y+(await box('#quickPlay')).height);
 const [monitor,tray,pause,picture]=await Promise.all([box('#motionMonitor'),box('#motionTray'),box('#motionPause'),box('#motionMonitorButton')]);
 expect(monitor.y+monitor.height).toBeLessThanOrEqual(tray.y);
 expect(pause.height).toBeGreaterThanOrEqual(44);
 expect(picture.height).toBeGreaterThan(40);
 // The monitor's own keys still work at the smaller size.
 await page.locator('#motionPause').click();await expect(page.locator('#motionPause')).toHaveAttribute('aria-pressed','true');
});
test('the Animation key keeps its word where the other view keys show only a picture',async({page})=>{
 for(const width of [1180,820,768,390]){
  await page.setViewportSize({width,height:844});
  const key=page.getByRole('button',{name:'Animation',exact:true}),word=key.getByText('Animation',{exact:true});
  await expect(word).toBeVisible();
  const [k,w]=[await key.boundingBox(),await word.boundingBox()];
  expect(w.x).toBeGreaterThanOrEqual(k.x);expect(w.x+w.width).toBeLessThanOrEqual(k.x+k.width);
  expect(k.height).toBeGreaterThanOrEqual(44);
 }
});
test('the expand key makes the playing preview nearly fill the screen, and the same key shrinks it',async({page})=>{
 await scrollingProject(page);await page.locator('#quickPlay').click();
 const monitor=page.locator('#motionMonitor'),small=await monitor.boundingBox(),screen=page.viewportSize();
 const expand=page.getByRole('button',{name:'Expand the preview',exact:true}),key=await expand.boundingBox(),picture=await page.locator('#motionMonitorButton').boundingBox();
 expect(key.width).toBeGreaterThanOrEqual(44);expect(key.height).toBeGreaterThanOrEqual(44);
 expect(key.x+key.width).toBeCloseTo(picture.x+picture.width,0);expect(key.y).toBeCloseTo(picture.y,0);
 await expand.click();
 const dialog=page.getByRole('dialog',{name:'Animation preview'}),shrink=dialog.getByRole('button',{name:'Shrink the preview',exact:true});
 await expect(shrink).toBeFocused();
 const big=await monitor.boundingBox();
 expect(big.width).toBeGreaterThan(screen.width*.9);expect(big.height).toBeGreaterThan(screen.height*.9);
 expect(big.x).toBeGreaterThan(0);expect(big.x+big.width).toBeLessThan(screen.width);expect(big.y+big.height).toBeLessThan(screen.height);
 // It is still playing, and Pause works in place.
 const frame=await monitorPixels(page);await expect.poll(()=>monitorPixels(page)).not.toBe(frame);
 await dialog.getByRole('button',{name:'Pause',exact:true}).click();await expect(page.locator('#motionPause')).toHaveAttribute('aria-pressed','true');
 await shrink.click();await expect(dialog).toBeHidden();
 await expect(expand).toBeFocused();expect(await monitor.boundingBox()).toEqual(small);
});
test('Escape only shrinks the expanded preview, and its keys never reach the picture or an open tray',async({page})=>{
 await scrollingProject(page);await page.locator('#openAnimationSettings').click();await page.locator('#quickPlay').click();
 await page.getByRole('button',{name:'Expand the preview',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Animation preview'});await expect(dialog).toBeVisible();
 for(const press of ['ControlOrMeta+z','e','Escape'])await page.keyboard.press(press);
 await expect(dialog).toBeHidden();await expect(page.locator('#commandSheet')).toBeHidden();
 await expect(page.locator('#motionTray')).toBeVisible();await expect(page.locator('#motionMonitor')).toBeVisible();
 await expect(page.locator('#paint')).toHaveAttribute('aria-pressed','true');
 expect(await grid(page)).toEqual([160,'','','']);
});
test('stopping the expanded preview returns to the picture',async({page})=>{
 await scrollingProject(page);await page.locator('#quickPlay').click();
 await page.getByRole('button',{name:'Expand the preview',exact:true}).click();
 await page.getByRole('button',{name:'Stop the animation',exact:true}).click();
 await expect(page.getByRole('dialog',{name:'Animation preview'})).toBeHidden();await expect(page.locator('#motionMonitor')).toBeHidden();
 await expect(page.locator('#quickPlay')).toBeFocused();
 await page.locator('#quickPlay').click();await expect(page.getByRole('button',{name:'Expand the preview',exact:true})).toBeVisible();
});
// Width over height of the picture as it is seen: the extent of the ink in a screenshot of a drawing filled with
// one ink. The canvas element's own box is not enough, because the picture can be drawn smaller inside it.
async function shownPictureShape(page){
 const ink=await page.locator('#motionMonitorCanvas').evaluate(c=>Array.from(c.getContext('2d').getImageData(0,0,1,1).data));
 const shot=PNG.sync.read(await page.locator('#motionMonitorButton').screenshot());
 let left=shot.width,right=-1,top=shot.height,bottom=-1;
 for(let y=0;y<shot.height;y++)for(let x=0;x<shot.width;x++){
  const i=(y*shot.width+x)*4;
  if([0,1,2].some(n=>Math.abs(shot.data[i+n]-ink[n])>8))continue;
  left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
 }
 return (right-left+1)/(bottom-top+1);
}
for(const {machine,columns,cellShape,shape} of [
 {machine:'c128-80',columns:80,cellShape:'crt',shape:4/3},
 {machine:'c64',columns:40,cellShape:'crt',shape:4/3},
 {machine:'c128-80',columns:80,cellShape:'square',shape:80/25},
])test(`the monitor shows a full ${machine} screen in the ${cellShape} cell shape at every size`,async({page})=>{
 const expectShape=async()=>expect.poll(async()=>Math.abs(await shownPictureShape(page)/shape-1)).toBeLessThan(.03);
 await loadProject(page,project(Array(columns*25).fill(160),columns,25,{machine,selectedGlyph:160,cellColors:Array(columns*25).fill(6),colors:{ink:6,background:0},animation:{effect:'scroll-x',seconds:1,scale:1,background:'dark'}}));
 await ui(page,'#workspaceCellAspect','selectOption',cellShape);
 await ui(page,'#quickPlay');await expect(page.locator('#motionMonitor')).toBeVisible();
 await expectShape();
 await page.getByRole('button',{name:'Expand the preview',exact:true}).click();
 await expectShape();
 await page.getByRole('button',{name:'Shrink the preview',exact:true}).click();
 // A short window with the tray open leaves the monitor less height than its picture wants.
 await page.setViewportSize({width:1024,height:650});
 await page.locator('#openAnimationSettings').click();await expect(page.locator('#motionTray')).toBeVisible();
 await expectShape();
});
