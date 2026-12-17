const {test,expect,ui,project,loadProject,download,setBrush}=require('./helpers.cjs');
// Redesign phase 2: every tool is a picture and a word, and Rect has a visible Outline / Filled switch.
const TOOLS={paint:'Draw',erase:'Erase','tool-picker':'Pick','tool-fill':'Fill','tool-line':'Line','tool-rectangle':'Rect','tool-select':'Select','tool-text':'Text',undo:'Undo',redo:'Redo'};
async function drag(page,a,b){await page.locator('#canvas').evaluate((c,{a,b})=>{const r=c.getBoundingClientRect(),fire=(type,p)=>c.dispatchEvent(new PointerEvent(type,{pointerId:42,pointerType:'pen',isPrimary:true,bubbles:true,cancelable:true,clientX:r.left+(p[0]+.5)*r.width/4,clientY:r.top+(p[1]+.5)*r.height/4}));fire('pointerdown',a);fire('pointermove',b);fire('pointerup',b)},{a,b})}
const saved=async page=>JSON.parse(await download(page,'#saveProject'));
// Start from default preferences without an init script, so a reload inside a test keeps what the test saved.
// The app must finish loading before the reload: WebKit reports module loads cut off by a reload as page errors.
test.beforeEach(async({page})=>{await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();await page.evaluate(()=>localStorage.removeItem('petscii-workspace-prefs'));await page.reload();await page.locator('.app[data-ready=true]').waitFor()});

test('every tool shows a word that is also its accessible name, at touch size, without overlap',async({page})=>{
 const boxes=[];
 for(const [id,word] of Object.entries(TOOLS)){
  const key=page.locator('#'+id);
  await expect(key).toBeVisible();await expect(key.locator('.tool-word')).toHaveText(word);await expect(key.locator('svg')).toHaveAttribute('aria-hidden','true');
  await expect(page.getByRole('button',{name:word,exact:true})).toHaveCount(1);
  const box=await key.boundingBox();expect(box.width).toBeGreaterThanOrEqual(44);expect(box.height).toBeGreaterThanOrEqual(44);boxes.push(box);
 }
 for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){const a=boxes[i],b=boxes[j];expect(a.x+a.width<=b.x+.5||b.x+b.width<=a.x+.5||a.y+a.height<=b.y+.5||b.y+b.height<=a.y+.5).toBe(true)}
});

test('tool keys keep their places when the tool changes',async({page})=>{
 // layout boxes ignore the 2px pressed-key transform, so this compares slots, not the pressed look.
 const places=()=>page.evaluate(ids=>Object.fromEntries(ids.map(id=>{const e=document.getElementById(id);return [id,[e.offsetLeft,e.offsetTop,e.offsetWidth,e.offsetHeight]]})),[...Object.keys(TOOLS),'rectStyle','brushGlyphKey','brushInkKey']);
 const before=await places();
 for(const id of ['tool-rectangle','tool-select','tool-text','erase','tool-fill','paint']){await ui(page,'#'+id);expect(await places()).toEqual(before)}
});

// Design system phase 6: the tool-options slot is empty unless Rect is selected, and keeps its footprint.
test('the Rect style switch shows only while Rect is selected, in a slot that never moves',async({page})=>{
 const style=page.locator('#rectStyle'),slot=page.locator('#toolOptions');
 await expect(style).toBeHidden();await expect(style).toHaveAttribute('inert','');
 const empty=await slot.boundingBox();expect(empty.width).toBeGreaterThan(0);
 await ui(page,'#tool-rectangle');
 await expect(style).toBeVisible();await expect(style).not.toHaveAttribute('inert','');
 expect(await slot.boundingBox()).toEqual(empty);
 // Two stacked 40px keys, 2px apart: the one agreed exception to 44px targets.
 const [outline,filled]=await Promise.all([page.locator('#rectOutline').boundingBox(),page.locator('#rectFilled').boundingBox()]);
 expect(outline.height).toBe(40);expect(filled.height).toBe(40);expect(filled.y-(outline.y+outline.height)).toBe(2);expect(filled.x).toBe(outline.x);
 await page.locator('#rectFilled').focus();await expect(page.locator('#rectFilled')).toBeFocused();
 await expect(page.locator('#rectOutline')).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('#stageHint')).toHaveText(/^Rect · Outline · .+ · Drag$/);
 await ui(page,'#tool-line');await expect(style).toHaveAttribute('inert','');await expect(style).toBeHidden();
 expect(await slot.boundingBox()).toEqual(empty);
});

test('Filled draws the whole rectangle in one Undo step; Outline draws the border',async({page})=>{
 await loadProject(page,project(Array(16).fill(''),4,4,{selectedGlyph:160}));
 await ui(page,'#tool-rectangle');await drag(page,[0,0],[2,2]);
 let p=await saved(page);expect(p.grid.filter(g=>g===160).length).toBe(8);expect(p.grid[5]).toBe('');
 await ui(page,'#undo');await ui(page,'#tool-rectangle');await ui(page,'#rectFilled');
 await expect(page.locator('#stageHint')).toHaveText(/^Rect · Filled · /);
 await drag(page,[0,0],[2,2]);
 p=await saved(page);expect(p.grid.filter(g=>g===160).length).toBe(9);expect(p.grid[5]).toBe(160);
 await ui(page,'#undo');p=await saved(page);expect(p.grid.every(g=>g==='')).toBe(true);
});

test('the Rect style is remembered on this device',async({page})=>{
 await ui(page,'#tool-rectangle');await ui(page,'#rectFilled');
 await page.reload();await page.locator('.app[data-ready=true]').waitFor();
 await ui(page,'#tool-rectangle');
 await expect(page.locator('#rectFilled')).toHaveAttribute('aria-pressed','true');
});

test('Line and Rect follow the brush keys',async({page})=>{
 // Cell 0 holds glyph 97 in ink 2; the brush is glyph 160 in ink 5; the rest is empty.
 const inks=Array(16).fill(6);inks[0]=2;
 const start=()=>loadProject(page,project([97,...Array(15).fill('')],4,4,{cellColors:inks,colors:{ink:5,background:6},selectedGlyph:160}));
 await start();await ui(page,'#tool-line');await setBrush(page,'glyph');
 await expect(page.locator('#stageHint')).toHaveText('Line · Glyph only · Drag');
 await drag(page,[0,0],[2,0]);
 let p=await saved(page);expect(p.grid.slice(0,3)).toEqual([160,160,160]);expect(p.cellColors[0]).toBe(2);
 await start();await ui(page,'#tool-line');await setBrush(page,'ink');await drag(page,[0,0],[2,0]);
 // Ink only recolours the existing glyph and leaves empty cells empty.
 p=await saved(page);expect(p.grid.slice(0,3)).toEqual([97,'','']);expect(p.cellColors[0]).toBe(5);
 await start();await ui(page,'#tool-rectangle');await ui(page,'#rectFilled');await setBrush(page,'glyph');await drag(page,[0,0],[1,1]);
 p=await saved(page);expect([p.grid[0],p.grid[1],p.grid[4],p.grid[5]]).toEqual([160,160,160,160]);expect(p.cellColors[0]).toBe(2);
 await start();await setBrush(page,'both');await ui(page,'#tool-line');await drag(page,[0,0],[1,0]);
 p=await saved(page);expect(p.grid.slice(0,2)).toEqual([160,160]);expect(p.cellColors.slice(0,2)).toEqual([5,5]);
});

// Design system pass (17 December 2026): the strip and dock word keys get a picture too.
test('the zoom and Rect style keys show a picture and a word, and the word is the name',async({page},testInfo)=>{
 await page.locator('#tool-rectangle').click();
 for(const [id,word] of [['#zoomButton','Fit'],['#rectOutline','Outline'],['#rectFilled','Filled']]){
  const key=page.locator(id);
  await expect(key).toHaveAccessibleName(id==='#zoomButton'?/Fit/:word);
  await expect(key.locator('svg.key-icon')).toHaveAttribute('aria-hidden','true');
 }
 // The filled rectangle is drawn solid, the outline hollow.
 await expect(page.locator('#rectFilled svg')).not.toHaveCSS('fill','none');
 await expect(page.locator('#rectOutline svg')).toHaveCSS('fill','none');
 await expect(page.locator('#zoomButton svg')).toBeVisible();
 // The Rect style pictures show where the options slot is wide enough; the narrow phone slot keeps the word alone.
 const wide=testInfo.project.name!=='chromium-ipad-portrait'||(page.viewportSize().width>600);
 for(const id of ['#rectOutline','#rectFilled'])await expect(page.locator(id+' svg')).toBeVisible({visible:wide});
});

test('the zoom key keeps one width for every zoom word',async({page})=>{
 const key=page.locator('#zoomButton');
 const widthOf=async()=>Math.round((await key.boundingBox()).width);
 const fit=await widthOf();
 const values=await page.locator('#editorZoom option').evaluateAll(options=>options.map(o=>o.value));
 for(const value of values){
  await page.locator('#editorZoom').evaluate((select,v)=>{select.value=v;select.dispatchEvent(new Event('change',{bubbles:true}))},value);
  expect(await widthOf(),'zoom key width at '+value).toBe(fit);
 }
});
