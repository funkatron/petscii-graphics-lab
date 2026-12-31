const {PNG}=require('pngjs');
const {test,expect,ui,project,loadProject,download,setBrush,expectStatus}=require('./helpers.cjs');
async function drag(page,a,b,cancel=false){await page.locator('#canvas').evaluate((c,{a,b,cancel})=>{const r=c.getBoundingClientRect(),fire=(type,p)=>c.dispatchEvent(new PointerEvent(type,{pointerId:42,pointerType:'pen',isPrimary:true,bubbles:true,cancelable:true,clientX:r.left+(p[0]+.5)*r.width/4,clientY:r.top+(p[1]+.5)*r.height/4}));fire('pointerdown',a);fire('pointermove',b);fire(cancel?'pointercancel':'pointerup',b)},{a,b,cancel})}
async function saved(page){return JSON.parse(await download(page,'#saveProject'))}
async function armFill(page,mode='both'){await page.locator('#tool-fill').click();await setBrush(page,mode)}
async function armPicker(page,mode='both'){await page.locator('#tool-picker').click();await setBrush(page,mode)}
test.beforeEach(async({page})=>{await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();await loadProject(page,project(Array(16).fill(''),4,4,{selectedGlyph:160}));});
test('line and rectangle preview without changing project; cancel and undo are atomic',async({page})=>{
 await ui(page,'#tool-line');await drag(page,[0,0],[3,3],true);expect((await saved(page)).grid).toEqual(Array(16).fill(''));
 await drag(page,[0,0],[3,3]);expect((await saved(page)).grid).toEqual(Array.from({length:16},(_,i)=>i%5===0?160:''));await ui(page,'#undo');expect((await saved(page)).grid).toEqual(Array(16).fill(''));
 await ui(page,'#tool-rectangle');await drag(page,[0,0],[3,3]);expect((await saved(page)).grid.filter(g=>g===160)).toHaveLength(12);await ui(page,'#undo');expect((await saved(page)).grid).toEqual(Array(16).fill(''));
});
test('fill respects glyph/color boundaries and is one undo step',async({page})=>{
 const grid=[160,160,'','',160,160,'','',...Array(8).fill('')];await loadProject(page,project(grid,4,4,{selectedGlyph:257,cellColors:[2,3,...Array(14).fill(2)]}));await armFill(page,'both');await drag(page,[0,0],[0,0]);const p=await saved(page);expect(p.grid.slice(0,6)).toEqual([257,160,'','',257,257]);await ui(page,'#undo');expect((await saved(page)).grid).toEqual(grid);
});
test('fill glyph-only and ink-only modes respect connectivity',async({page})=>{
 const grid=[160,160,'','',...Array(12).fill('')];const inks=[2,3,2,2,...Array(12).fill(2)];
 await loadProject(page,project(grid,4,4,{selectedGlyph:257,cellColors:inks,colors:{ink:14,background:6}}));
 await armFill(page,'glyph');await drag(page,[0,0],[0,0]);
 let p=await saved(page);expect(p.grid.slice(0,2)).toEqual([257,160]);expect(p.cellColors.slice(0,2)).toEqual([2,3]);
 await ui(page,'#undo');
 await armFill(page,'ink');await drag(page,[2,0],[2,0]);
 p=await saved(page);expect(p.cellColors[2]).toBe(14);expect(p.grid[2]).toBe('');
});
test('canvas picker copies the parts the brush keys have on',async({page})=>{
 const inks=Array(16).fill(6);inks[0]=5;inks[1]=3;
 const start=()=>loadProject(page,project([160,97,...Array(14).fill('')],4,4,{cellColors:inks,colors:{ink:14,background:6},selectedGlyph:257}));
 await start();await armPicker(page,'ink');await drag(page,[0,0],[0,0]);
 let p=await saved(page);expect(p.colors.ink).toBe(5);expect(p.selectedGlyph).toBe(257);
 await start();await armPicker(page,'glyph');await drag(page,[0,0],[0,0]);
 p=await saved(page);expect(p.selectedGlyph).toBe(160);expect(p.colors.ink).toBe(14);
 await start();await armPicker(page,'both');await drag(page,[1,0],[1,0]);
 p=await saved(page);expect(p.selectedGlyph).toBe(97);expect(p.colors.ink).toBe(3);
 // Pick no longer changes the shared background.
 expect(p.colors.background).toBe(6);
});
test('selection moves overlapping cells and duplicates',async({page})=>{
 await loadProject(page,project([1,257,...Array(14).fill('')],4,4,{cellColors:[2,3,...Array(14).fill(14)]}));await ui(page,'#tool-select');await drag(page,[0,0],[1,0]);await drag(page,[0,0],[1,1]);let p=await saved(page);expect(p.grid.slice(0,7)).toEqual(['','','','','',1,257]);expect(p.cellColors.slice(5,7)).toEqual([2,3]);
 await ui(page,'#duplicateSelection');await drag(page,[1,2],[1,2]);p=await saved(page);expect(p.grid.slice(9,11)).toEqual([1,257]);expect(p.grid.slice(5,7)).toEqual([1,257]);

});
test('unfinished previews stay out of files; Escape cancels, selection delete is undoable, and tools stay on while playing',async({page})=>{
 await ui(page,'#tool-rectangle');await page.locator('#canvas').evaluate(c=>{const r=c.getBoundingClientRect();for(const [type,x] of [['pointerdown',.1],['pointermove',.9]])c.dispatchEvent(new PointerEvent(type,{pointerId:42,pointerType:'pen',isPrimary:true,bubbles:true,cancelable:true,clientX:r.left+r.width*x,clientY:r.top+r.height*x}))});
 expect((await saved(page)).grid).toEqual(Array(16).fill(''));await page.keyboard.press('Escape');await drag(page,[0,0],[3,3]);const original=(await saved(page)).grid;
 await ui(page,'#tool-select');await drag(page,[0,0],[3,3]);await ui(page,'#deleteSelection');expect((await saved(page)).grid).toEqual(Array(16).fill(''));await ui(page,'#undo');expect((await saved(page)).grid).toEqual(original);
 await ui(page,'#quickPlay');for(const tool of ['#tool-fill','#tool-picker','#paint','#brushGlyphKey','#brushInkKey','#tool-line','#tool-rectangle','#tool-select'])await expect(page.locator(tool)).toBeEnabled();
});
test('symmetry slot stays put; only active for paint and eraser',async({page})=>{
 const inactive=async()=>page.locator('#symmetryMenu').evaluate(e=>e.inert);
 await expect(page.locator('#stageCanvasView #symmetryMenu')).toBeVisible();
 await expect(page.locator('#symmetryMenu')).toBeVisible();
 await ui(page,'#tool-line');await expect(page.locator('#symmetryMenu')).toBeVisible();expect(await inactive()).toBe(true);
 await ui(page,'#erase');await expect(page.locator('#symmetryMenu')).toBeVisible();expect(await inactive()).toBe(false);
 await armFill(page,'both');await expect(page.locator('#symmetryMenu')).toBeVisible();expect(await inactive()).toBe(true);
 await ui(page,'#paint');await expect(page.locator('#symmetryMenu')).toBeVisible();expect(await inactive()).toBe(false);
 await drag(page,[0,0],[1,0]);
 await ui(page,'#quickPlay');await expect(page.locator('#symmetryMenu')).toBeVisible();expect(await inactive()).toBe(false);
 await ui(page,'#motionStop');await expect(page.locator('#symmetryMenu')).toBeVisible();expect(await inactive()).toBe(false);
});
test('undo and redo respond to standard keyboard shortcuts',async({page})=>{
 const blank=Array(16).fill('');
 await ui(page,'#tool-line');await drag(page,[0,0],[3,0]);
 const after=await saved(page);
 expect(after.grid.filter(g=>g===160).length).toBeGreaterThan(0);
 await expect(page.locator('#undo')).toBeEnabled();
 await page.locator('#canvas').focus();
 await page.keyboard.press(process.platform==='darwin'?'Meta+Z':'Control+Z');
 expect((await saved(page)).grid).toEqual(blank);
 await page.keyboard.press(process.platform==='darwin'?'Meta+Shift+Z':'Control+Shift+Z');
 expect((await saved(page)).grid).toEqual(after.grid);
});
test('palette shows one selected tool and restores saved eraser state',async({page})=>{
 await ui(page,'#tool-line');await expect(page.locator('#tool-line')).toHaveAttribute('aria-pressed','true');await expect(page.locator('#paint')).toHaveAttribute('aria-pressed','false');
 await ui(page,'#erase');await saved(page);await page.reload();await page.locator('.app[data-ready=true]').waitFor();await expect(page.locator('#erase')).toHaveAttribute('aria-pressed','true');await expect(page.locator('#paint')).toHaveAttribute('aria-pressed','false');
});

test('line, rectangle and selection corner taps only enter two-tap mode when explicitly enabled',async({page})=>{
 const canvas=page.locator('#canvas');
 const tap=async(x,y)=>canvas.evaluate((c,p)=>{
  const r=c.getBoundingClientRect(),cx=r.left+(p.x+.5)*r.width/4,cy=r.top+(p.y+.5)*r.height/4;
  for(const type of ['pointerdown','pointerup'])c.dispatchEvent(new PointerEvent(type,{pointerId:83,pointerType:'touch',isPrimary:true,bubbles:true,cancelable:true,clientX:cx,clientY:cy}));
 },{x,y});
 const blank=Array(16).fill('');
 await expect(page.locator('#tapPoints')).not.toBeChecked();
 await ui(page,'#tool-rectangle');
 await tap(0,0);
 await expect(page.locator('#tapPoints')).not.toBeChecked();
 await tap(3,3);
 // Two independent taps must not create a rectangle or leave a pending corner.
 expect((await saved(page)).grid.filter(g=>g===160).length).toBeLessThan(12);
 // Owner decision (Raskin L2): Line also needs Mark endpoints; two taps are two separate one-cell lines.
 await loadProject(page,project(blank,4,4,{selectedGlyph:160}));
 await ui(page,'#tool-line');
 await tap(0,0);await tap(3,3);
 expect((await saved(page)).grid.filter(g=>g===160).length).toBeLessThan(4);
 await ui(page,'#tapPoints','check');
 await tap(0,0);await tap(3,3);
 expect((await saved(page)).grid.filter(g=>g===160).length).toBeGreaterThanOrEqual(4);
 await ui(page,'#tapPoints','uncheck');
 await loadProject(page,project(blank,4,4,{selectedGlyph:160}));
 await ui(page,'#tool-select');
 await tap(0,0);
 await expect(page.locator('#selectionInfo')).toHaveText('1 × 1 selected');
 await tap(3,3);
 await expect(page.locator('#tapPoints')).not.toBeChecked();
 // Two independent taps select the most recently tapped cell, not the entire diagonal.
 await expect(page.locator('#selectionInfo')).toHaveText('1 × 1 selected');
 await loadProject(page,project(blank,4,4,{selectedGlyph:160}));
 await ui(page,'#tool-rectangle');
 await ui(page,'#tapPoints','check');
 await tap(0,0);await tap(3,3);
 expect((await saved(page)).grid.filter(g=>g===160)).toHaveLength(12);
 await ui(page,'#undo');
 expect((await saved(page)).grid).toEqual(blank);
 await ui(page,'#tool-select');
 await tap(0,0);await tap(3,3);
 await expect(page.locator('#selectionInfo')).toHaveText('4 × 4 selected');
 await page.keyboard.press('Escape');
 await ui(page,'#tapPoints','uncheck');
 await tap(0,0);await tap(3,3);
 await expect(page.locator('#tapPoints')).not.toBeChecked();
});
// The darkest and lightest pixels along the top edge of a tool outline, from a screenshot of the canvas.
// The outline must show on any artwork, so it needs both a dark and a light part.
async function outlineEdgeTones(page,{x,y,w},columns,rows){
 const shot=PNG.sync.read(await page.locator('#canvas').screenshot()),cellW=shot.width/columns,cellH=shot.height/rows;
 let darkest=255,lightest=0;
 for(let py=Math.round(y*cellH);py<Math.round(y*cellH)+4;py++)for(let px=Math.round(x*cellW+cellW/4);px<Math.round((x+w)*cellW-cellW/4);px++){
  const i=(py*shot.width+px)*4,tone=.2126*shot.data[i]+.7152*shot.data[i+1]+.0722*shot.data[i+2];
  darkest=Math.min(darkest,tone);lightest=Math.max(lightest,tone);
 }
 return {darkest,lightest};
}
for(const {name,ink} of [{name:'white',ink:1},{name:'black',ink:0}])test(`the selection outline and the text cursor show on ${name} artwork`,async({page})=>{
 await loadProject(page,project(Array(16).fill(160),4,4,{selectedGlyph:160,cellColors:Array(16).fill(ink),colors:{ink,background:ink}}));
 const expectVisible=async rect=>{const tones=await outlineEdgeTones(page,rect,4,4);expect(tones.darkest).toBeLessThan(80);expect(tones.lightest).toBeGreaterThan(175)};
 await ui(page,'#tool-select');await drag(page,[1,1],[2,2]);await expect(page.locator('#deselect')).toBeVisible();
 await expectVisible({x:1,y:1,w:2});
 await ui(page,'#tool-text');await drag(page,[1,2],[1,2]);await expect(page.locator('#typedText')).toBeFocused();
 await expectVisible({x:1,y:2,w:1});
});
test('Flip turns the selection over in place, one Undo step each, and keeps it selected',async({page})=>{
 // 233 and 223 are mirrored corner triangles left to right; 233 and 95 top to bottom. 2 is the letter B, which has no mirror image.
 const grid=[233,2,'',160,...Array(12).fill('')],inks=[2,3,4,5,...Array(12).fill(14)];
 const flipX=page.getByRole('button',{name:'Flip left to right'}),flipY=page.getByRole('button',{name:'Flip top to bottom'});
 await loadProject(page,project(grid,4,4,{cellColors:inks}));await ui(page,'#tool-select');await drag(page,[0,0],[2,1]);
 await flipX.click();await expectStatus(page,'selectionFlipped',{kept:1});
 let p=await saved(page);expect(p.grid.slice(0,4)).toEqual(['',2,223,160]);expect(p.cellColors.slice(0,4)).toEqual([4,3,2,5]);
 await flipX.click();expect((await saved(page)).grid).toEqual(grid);
 await flipY.click();p=await saved(page);expect(p.grid.slice(0,8)).toEqual(['','','',160,95,2,'','']);
 await expect(page.locator('#selectionInfo')).toHaveText('3 × 2 selected');
 await ui(page,'#undo');expect((await saved(page)).grid).toEqual(grid);await ui(page,'#undo');expect((await saved(page)).grid).toEqual(['',2,223,160,...grid.slice(4)]);
});
test('a flip that changes nothing adds no Undo step',async({page})=>{
 await loadProject(page,project([160,'','',160,...Array(12).fill('')],4,4,{cellColors:Array(16).fill(2)}));
 await ui(page,'#tool-select');await drag(page,[0,0],[0,0]);await ui(page,'#deleteSelection');
 await drag(page,[1,0],[2,0]);await page.getByRole('button',{name:'Flip left to right'}).click();await expectStatus(page,'selectionFlipSame');
 // The one step to undo is still the delete.
 await ui(page,'#undo');expect((await saved(page)).grid.slice(0,4)).toEqual([160,'','',160]);
});
test('Flip keeps the keyboard on its key, so it can be pressed again',async({page})=>{
 await loadProject(page,project([233,...Array(15).fill('')],4,4));await ui(page,'#tool-select');await drag(page,[0,0],[1,0]);
 const flipX=page.getByRole('button',{name:'Flip left to right'});await flipX.focus();
 await page.keyboard.press('Enter');await expect(flipX).toBeFocused();
 await page.keyboard.press('Enter');await expect(flipX).toBeFocused();await page.keyboard.press('Enter');
 expect((await saved(page)).grid.slice(0,2)).toEqual(['',223]);
});
test('the words about a selection follow it, and the Move instruction leaves when the move is done or canceled',async({page})=>{
 await loadProject(page,project([160,...Array(15).fill('')],4,4));await ui(page,'#tool-select');
 const hint=page.locator('#stageHint'),status=page.locator('#status'),plain=await hint.textContent();
 await drag(page,[0,0],[0,0]);await expect(hint).not.toHaveText(plain);const inside=await hint.textContent();
 await ui(page,'#moveSelection');await expectStatus(page,'tapDestination',{action:'move'});
 await drag(page,[2,2],[2,2]);await expect(status).not.toHaveAttribute('data-status-key','tapDestination');await expect(hint).toHaveText(inside);
 await ui(page,'#duplicateSelection');await expectStatus(page,'tapDestination',{action:'duplicate'});
 await ui(page,'#cancelTool');await expect(status).not.toHaveAttribute('data-status-key','tapDestination');
 await ui(page,'#deleteSelection');await expect(hint).toHaveText(plain);
});
