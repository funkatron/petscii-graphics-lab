const {gotoApp,regions,test,expect,ui,project,loadProject,download,openMotionPanel}=require('./helpers.cjs');
const {PNG}=require('pngjs');

test.beforeEach(async({page})=>{
  await gotoApp(page);
});

test('zoom and guides live in the stage bar above the canvas',async({page})=>{
  await expect(page.locator('#stageCanvasView #zoomButton')).toBeVisible();
  await expect(page.locator('#stageCanvasView #centerGuides')).toBeVisible();
  await expect(page.locator('label',{has:page.locator('#centerGuides')})).toHaveText('Grid');
  await expect(page.locator('#stageCanvasView #symmetryMenu')).toBeVisible();
  // Tap endpoints moved to Commands → Settings and help (decision D7).
  await expect(page.locator('#stageCanvasView #tapPoints')).toHaveCount(0);
  await expect(page.locator('#commandSheet [data-column=settings] #tapPoints')).toHaveCount(1);
  await expect(page.locator('#toolRail #symmetryMenu, #brushDock #symmetryMenu')).toHaveCount(0);
  await expect(page.locator('#canvasViewGroup')).toHaveCount(0);
});

test('canvas zoom enlarges the editor surface without changing export pixels',async({page})=>{
  await loadProject(page,project([160],4,4));
  const read=()=>page.evaluate(()=>({w:document.getElementById('canvas').offsetWidth,z:Number(document.getElementById('frame').dataset.zoom||1)}));
  await ui(page,'#editorZoom','selectOption','1');
  const atFit=await read();
  await ui(page,'#editorZoom','selectOption','2');
  await expect(page.locator('#editorZoom')).toHaveValue('2');
  const zoomed=await read();
  expect(zoomed.z).toBe(2);
  expect(zoomed.w).toBeGreaterThan(atFit.w*1.9);
  await expect(page.locator('#frame')).toHaveClass(/canvas-zoomed/);
  const png1=PNG.sync.read(await download(page,'#png'));
  await ui(page,'#editorZoom','selectOption','1');
  const png2=PNG.sync.read(await download(page,'#png'));
  expect([png1.width,png1.height]).toEqual([png2.width,png2.height]);
});

test('Cell lines setting hides the cell outlines and is remembered on the device',async({page})=>{
  await expect(page.locator('#commandSheet [data-column=settings] #cellLines')).toHaveCount(1);
  await expect(page.locator('#cellLines')).toBeChecked();
  await loadProject(page,project([''],8,8,{colors:{ink:14,background:6}}));
  // The brightest pixel across the first column boundary, halfway down a cell row: an outline lightens it.
  const boundary=()=>page.locator('#canvas').evaluate(c=>{
    const px=c.getContext('2d'),x=Math.round(c.width/8),y=Math.floor(c.height/16);
    return Math.max(...[-2,-1,0,1].map(d=>{const p=px.getImageData(x+d,y,1,1).data;return p[0]+p[1]+p[2]}));
  });
  const inside=await page.locator('#canvas').evaluate(c=>{const p=c.getContext('2d').getImageData(Math.floor(c.width/16),Math.floor(c.height/16),1,1).data;return p[0]+p[1]+p[2]});
  expect(await boundary()).toBeGreaterThan(inside+20);
  await ui(page,'#cellLines','uncheck');
  await expect.poll(boundary).toBe(inside);
  await page.reload();
  await page.locator('.app[data-ready=true]').waitFor();
  await expect(page.locator('#cellLines')).not.toBeChecked();
  await expect.poll(boundary).toBe(inside);
  await ui(page,'#cellLines','check');
  await expect.poll(boundary).toBeGreaterThan(inside+20);
});

test('center guides render on the canvas but not in PNG export',async({page})=>{
  await loadProject(page,project([160],8,8,{colors:{ink:14,background:6}}));
  const sample=()=>page.locator('#canvas').evaluate(c=>{
    const x=Math.floor(c.width/2),y=Math.floor(c.height/2);
    const px=c.getContext('2d');
    return [px.getImageData(x,2,1,1).data[0],px.getImageData(2,y,1,1).data[0]];
  });
  const off=await sample();
  await ui(page,'#centerGuides','check');
  const on=await sample();
  expect(on[0]).toBeGreaterThan(off[0]+40);
  expect(on[1]).toBeGreaterThan(off[1]+40);
  const pngOn=PNG.sync.read(await download(page,'#png'));
  await ui(page,'#centerGuides','uncheck');
  const pngOff=PNG.sync.read(await download(page,'#png'));
  const i=(pngOn.width*Math.floor(pngOn.height/2)+Math.floor(pngOn.width/2))*4;
  expect(pngOn.data.slice(i,i+3)).toEqual(pngOff.data.slice(i,i+3));
});

test('center guides stay visible during rectangle preview drag',async({page})=>{
  await ui(page,'#centerGuides','check');
  await ui(page,'#tool-rectangle');
  const sampleGuide=()=>page.locator('#canvas').evaluate(c=>{
    const x=Math.floor(c.width/2),px=c.getContext('2d');
    return px.getImageData(x,2,1,1).data[0];
  });
  const baseline=await sampleGuide();
  expect(baseline).toBeGreaterThan(200);
  await page.locator('#canvas').evaluate(c=>{
    const r=c.getBoundingClientRect();
    const fire=(type,x,y)=>c.dispatchEvent(new PointerEvent(type,{pointerId:42,pointerType:'pen',isPrimary:true,bubbles:true,cancelable:true,clientX:r.left+r.width*x,clientY:r.top+r.height*y}));
    fire('pointerdown',.1,.1);
    fire('pointermove',.5,.5);
  });
  expect(await sampleGuide()).toBeGreaterThan(200);
  await page.locator('#canvas').evaluate(c=>{
    const r=c.getBoundingClientRect();
    c.dispatchEvent(new PointerEvent('pointerup',{pointerId:42,bubbles:true,clientX:r.left+r.width*.5,clientY:r.top+r.height*.5}));
  });
});

async function openAnimationGroup(page){
  await openMotionPanel(page);
  await page.locator('#animationDetails').evaluate(d=>{d.open=true});
}

test('animation derived frame summary appears when movement is enabled',async({page})=>{
  await openAnimationGroup(page);
  await ui(page,'#animationEffect','selectOption','wave');
  const summary=page.locator('#animationDerivedSummary');
  await ui(page,'#motionPreview','focus');
  await expect(summary).toBeVisible();
  await expect(summary).toContainText(/derived frames per loop/);
  await ui(page,'#animationEffect','selectOption','none');
  await ui(page,'#motionPreview','focus');
  await expect(summary).toBeHidden();
});

test('center guides preference survives reload',async({page})=>{
  await ui(page,'#centerGuides','check');
  await page.reload();await page.locator('.app[data-ready=true]').waitFor();
  await expect(page.locator('#centerGuides')).toBeChecked();
});

test('two-finger drag pans a zoomed canvas',async({page})=>{
  await loadProject(page,project([160],24,24));
  await ui(page,'#editorZoom','selectOption','2');
  await page.locator('#frame').evaluate(f=>{f.scrollLeft=0;f.scrollTop=0;});
  const before=await page.locator('#frame').evaluate(f=>({sl:f.scrollLeft,st:f.scrollTop,sw:f.scrollWidth,cw:f.clientWidth,sh:f.scrollHeight,ch:f.clientHeight}));
  // The stage is wide now, so a zoomed square canvas may overflow in one direction only.
  expect(before.sw>before.cw||before.sh>before.ch).toBe(true);
  await page.locator('#canvas').evaluate(c=>{
    const r=c.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
    const fire=(type,id,dx,dy)=>c.dispatchEvent(new PointerEvent(type,{pointerId:id,pointerType:'touch',isPrimary:id===1,bubbles:true,cancelable:true,clientX:cx+dx,clientY:cy+dy}));
    fire('pointerdown',1,-30,0);fire('pointerdown',2,30,0);
    fire('pointermove',1,-80,-40);fire('pointermove',2,-20,20);
    fire('pointerup',1,-80,-40);fire('pointerup',2,-20,20);
  });
  const after=await page.locator('#frame').evaluate(f=>({sl:f.scrollLeft,st:f.scrollTop}));
  expect(after.sl+after.st).toBeGreaterThan(before.sl+before.st);
});
// Redesign phase 5 follow-up: Grid and Symmetry are keys in the top strip, not disclosures.
test('Symmetry opens a popover under its key without moving the top strip',async({page})=>{
  await page.setViewportSize({width:1180,height:820});
  await expect(page.locator('header details')).toHaveCount(0);
  const key=page.locator('#symmetrySummary'),strip=regions.canvasView(page);
  const before=await strip.boundingBox();
  await expect(key).toHaveAttribute('aria-expanded','false');
  await key.click();
  const pop=page.locator('#symmetryPopover');
  await expect(pop).toBeVisible();await expect(key).toHaveAttribute('aria-expanded','true');
  const k=await key.boundingBox(),p=await pop.boundingBox();
  expect(p.y).toBeGreaterThanOrEqual(k.y+k.height);expect(p.x+p.width).toBeLessThanOrEqual(1180);
  expect(await strip.boundingBox()).toEqual(before);
  await page.locator('#sym').selectOption('horizontal');
  await expect(pop).toBeHidden();await expect(key).toHaveClass(/symmetry-on/);await expect(key).toHaveAttribute('aria-expanded','false');
  // Escape closes it too.
  await key.click();await expect(pop).toBeVisible();await page.keyboard.press('Escape');await expect(pop).toBeHidden();
});

// Trackpads: Chrome and Firefox send a pinch as small ctrl+wheel steps, Safari as gesture events.
const zoomNow=page=>page.locator('#frame').evaluate(f=>Number(f.dataset.zoom));
for(const source of ['wheel','gesture'])test(`a trackpad pinch (${source} events) zooms smoothly around the pointer`,async({page})=>{
  await loadProject(page,project([160],40,25));
  const send=(steps)=>page.locator('#canvas').evaluate((c,{source,steps})=>{
    const f=document.getElementById('frame').getBoundingClientRect(),clientX=f.left+f.width*.4,clientY=f.top+f.height*.5;
    const across=()=>{const r=c.getBoundingClientRect();return (clientX-r.left)/r.width};
    const before=across(),seen=[];
    const gesture=(type,scale)=>c.dispatchEvent(Object.assign(new Event(type,{bubbles:true,cancelable:true}),{clientX,clientY,scale}));
    if(source==='gesture')gesture('gesturestart',1);
    let total=0;
    for(const delta of steps){
      total+=delta;
      if(source==='wheel')c.dispatchEvent(new WheelEvent('wheel',{deltaY:delta,ctrlKey:true,clientX,clientY,bubbles:true,cancelable:true}));
      else gesture('gesturechange',Math.exp(-total/100));
      seen.push(Number(document.getElementById('frame').dataset.zoom));
    }
    if(source==='gesture')gesture('gestureend',Math.exp(-total/100));
    return {seen,drift:Math.abs(across()-before)};
  },{source,steps});
  // Steps under half a percent still add up.
  const {seen,drift}=await send(Array(150).fill(-.4));
  expect(new Set(seen).size).toBeGreaterThan(40);
  expect(seen.at(-1)).toBeCloseTo(Math.exp(.6),1);expect(drift).toBeLessThan(.01);
  // When it settles, the picture is drawn sharp at the new size.
  await expect.poll(()=>page.locator('#canvas').evaluate(c=>Math.abs(c.width-c.clientWidth*Math.min(devicePixelRatio,3)))).toBeLessThan(3);
  await expect(page.locator('#zoomButton')).toHaveText(Math.round(seen.at(-1)*100)+'%');
  await send(Array(30).fill(3));
  await expect(page.locator('#zoomButton')).toHaveText('Fit');expect(await zoomNow(page)).toBe(1);
});

test('a mouse wheel with Ctrl still steps through the zoom levels',async({page})=>{
  await loadProject(page,project([160],40,25));
  const turn=deltaY=>page.locator('#canvas').evaluate((c,deltaY)=>c.dispatchEvent(new WheelEvent('wheel',{deltaY,ctrlKey:true,bubbles:true,cancelable:true})),deltaY);
  await turn(-120);expect(await zoomNow(page)).toBe(1.25);
  await turn(-120);expect(await zoomNow(page)).toBe(1.5);
  await turn(120);expect(await zoomNow(page)).toBe(1.25);
});
