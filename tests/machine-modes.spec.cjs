const {DEFAULT_CANVAS,importPastedGrid,TEXT_GRID_EVENTS,test,expect,ui,loadProject,download,openCommands,expectStatus,project:baseProject}=require('./helpers.cjs');
const {PNG}=require('pngjs');
const AdmZip=require('adm-zip');

const fixture=(extra={})=>baseProject([160,''],2,1,{cellColors:[14,6],colors:{ink:14,background:6},selectedGlyph:160,...extra});

test.beforeEach(async({page})=>{
 await page.goto('/');
 await page.locator('.app[data-ready=true]').waitFor();
});

test('VIC ink palette tiles sit flush without chrome borders or gaps',async({page})=>{
 // The Background palette lives in a popover; open it so the tiles have real geometry.
 await page.locator('#backgroundKey').click();await expect(page.locator('#backgroundPopover')).toBeVisible();
 const metrics=await page.locator('#colorPalette').evaluate(grid=>{
  const style=getComputedStyle(grid),button=getComputedStyle(grid.querySelector('button'));
  const boxes=[...grid.querySelectorAll('button')].slice(0,2).map(b=>b.getBoundingClientRect());
  return {
   gap:style.gap,columnGap:style.columnGap,rowGap:style.rowGap,
   border:button.borderTopWidth,radius:button.borderTopLeftRadius,
   shadow:button.boxShadow,minHeight:button.minHeight,
   abut:boxes.length===2?Math.abs(boxes[0].right-boxes[1].left)<0.5:false,
  };
 });
 expect(metrics.gap).toBe('0px');
 expect(metrics.columnGap).toBe('0px');
 expect(metrics.rowGap).toBe('0px');
 expect(metrics.border).toBe('0px');
 expect(metrics.radius).toBe('0px');
 expect(metrics.shadow).toBe('none');
 expect(metrics.minHeight).toBe('0px');
 expect(metrics.abut).toBe(true);
 await page.keyboard.press('Escape');await expect(page.locator('#backgroundPopover')).toBeHidden();
 await expect(page.locator('#quickInkPalette')).toBeVisible();
 expect(await page.locator('#quickInkPalette').evaluate(g=>getComputedStyle(g).gap)).toBe('0px');
});

test('header machine control switches chrome and persists machine in JSON',async({page})=>{
 await expect(page.locator('#machineSummary')).toHaveText('C64 · Pepto');
 await ui(page,'#workspaceMachine','selectOption','plus4');
 await expect(page.locator('html')).toHaveAttribute('data-machine','plus4');
 await expect(page.locator('html')).toHaveAttribute('data-ui-theme','plus4');
 const chrome=await page.evaluate(()=>{
  const style=getComputedStyle(document.documentElement);
  return {
   caseBg:style.getPropertyValue('--ui-case-bg').trim(),
   textStatus:style.getPropertyValue('--text-status').trim(),
   legacyFg:style.getPropertyValue('--chrome-fg').trim()
  };
 });
 expect(chrome.caseBg).toBe('#262626');
 expect(chrome.textStatus).toBe('#f0f0f0');
 expect(chrome.legacyFg).toBe('');
 await expect(page.locator('#displayPaletteField')).toBeHidden();
 await expect(page.locator('#colorPalette')).toHaveClass(/ted-grid/);
 // Open the Background palette so its TED rows have real geometry.
 await page.locator('#backgroundKey').click();await expect(page.locator('#backgroundPopover')).toBeVisible();
 const tedMetrics=await page.locator('#colorPalette').evaluate(grid=>{
  const style=getComputedStyle(grid),btn=getComputedStyle(grid.querySelector('button'));
  const buttons=[...grid.querySelectorAll('button')];
  const black=buttons[0].getBoundingClientRect();
  // Tiles 2–9 are the first chroma row (White L0–L7); black sits alone above.
  const chromaRow=buttons.slice(1,9).map(b=>b.getBoundingClientRect());
  return {
   count:buttons.length,
   gap:style.gap,
   columns:style.gridTemplateColumns.split(' ').length,
   border:btn.borderTopWidth,
   blackBottom:Math.round(black.bottom),
   chromaRowTops:chromaRow.map(b=>Math.round(b.top)),
   paletteWidth:grid.getBoundingClientRect().width,
  };
 });
 expect(tedMetrics.count).toBe(121);
 expect(tedMetrics.gap).toBe('0px');
 expect(tedMetrics.columns).toBe(8);
 expect(tedMetrics.border).toBe('0px');
 expect(new Set(tedMetrics.chromaRowTops).size).toBe(1);
 expect(tedMetrics.blackBottom).toBeLessThanOrEqual(tedMetrics.chromaRowTops[0]);
 // Eight tiles across at touch size or close to it.
 expect(tedMetrics.paletteWidth).toBeGreaterThanOrEqual(279);
 await page.keyboard.press('Escape');
 const saved=JSON.parse(await download(page,'#saveProject'));
 expect(saved.machine).toBe('plus4');
 expect(saved.colors.background).toBeGreaterThan(15);
});

test('display palette remaps PNG RGB without changing cell indices',async({page})=>{
 await loadProject(page,fixture());
 await ui(page,'#workspacePalette','selectOption','rgb');
 const saved=JSON.parse(await download(page,'#saveProject'));
 expect(saved.palette).toBe('rgb');
 expect(saved.cellColors).toEqual([14,6]);
 const png=PNG.sync.read(await download(page,'#png'));
 const at=(x,y)=>[...png.data.subarray((y*png.width+x)*4,(y*png.width+x)*4+3)];
 // RGB light blue is #8080ff — not Pepto #6c5eb5
 expect(at(4,4)).toEqual([128,128,255]);
});

test('Black and white palette shows grey PNG pixels, keeps cell inks, and reopens',async({page})=>{
 await loadProject(page,fixture());
 await ui(page,'#workspacePalette','selectOption','Black and white');
 // The status names the palette as the menu does, not by its id.
 await expectStatus(page,'displayPalette',{palette:'Black and white'});
 const saved=JSON.parse(await download(page,'#saveProject'));
 expect(saved.palette).toBe('mono');
 expect(saved.cellColors).toEqual([14,6]);
 const png=PNG.sync.read(await download(page,'#png'));
 const at=(x,y)=>[...png.data.subarray((y*png.width+x)*4,(y*png.width+x)*4+3)];
 // Light blue sits at Pepto brightness 108 on a black-and-white screen.
 expect(at(4,4)).toEqual([108,108,108]);
 await ui(page,'#workspacePalette','selectOption','pepto');
 await loadProject(page,saved);
 await openCommands(page);
 await expect(page.getByRole('button',{name:'Black and white',pressed:true})).toBeVisible();
});

test('undo restores VIC indices after leaving Plus/4',async({page})=>{
 const prompts=[];
 page.on('dialog',async dialog=>{prompts.push(dialog.message());await dialog.accept()});
 await loadProject(page,fixture());
 await ui(page,'#workspaceMachine','selectOption','plus4');
 expect(prompts).toHaveLength(1);
 await expect(page.locator('html')).toHaveAttribute('data-machine','plus4');
 await ui(page,'#undo');
 const saved=JSON.parse(await download(page,'#saveProject'));
 expect(saved.machine).toBe('c64');
 expect(saved.cellColors).toEqual([14,6]);
});

test('declining the VIC to TED confirmation leaves machine and inks unchanged',async({page})=>{
 const prompts=[];
 page.on('dialog',async dialog=>{prompts.push(dialog.message());await dialog.dismiss()});
 await loadProject(page,fixture());
 await ui(page,'#workspaceMachine','selectOption','plus4');
 await expect(page.locator('html')).toHaveAttribute('data-machine','c64');
 await expect(page.locator('#workspaceMachine')).toHaveValue('c64');
 expect(prompts).toHaveLength(1);
 const saved=JSON.parse(await download(page,'#saveProject'));
 expect(saved.machine).toBe('c64');
 expect(saved.cellColors).toEqual([14,6]);
});

test('machine maps to the interface theme and drives contextual animation colors',async({page})=>{
 await ui(page,'#workspaceMachine','selectOption','c128');
 await expect(page.locator('html')).toHaveAttribute('data-ui-theme','c128');
 await expect(page.locator('#machineSummary')).toHaveText('C128 · Pepto');
 await ui(page,'#workspaceMachine','selectOption','plus4');
 await expect(page.locator('html')).toHaveAttribute('data-ui-theme','plus4');
 await expect(page.locator('#machineSummary')).toHaveText('Plus/4 · TED');
 await expect(page.locator('#uiThemeMenu')).toHaveCount(0);
 const values=await page.locator('#animationColor option').evaluateAll(o=>o.map(e=>e.value));
 expect(values).toContain('plus4-cycle');
 expect(values).not.toContain('color-cycle');
 await ui(page,'#workspaceMachine','selectOption','c64');
 await expect(page.locator('html')).toHaveAttribute('data-ui-theme','c64c');
 const vic=await page.locator('#animationColor option').evaluateAll(o=>o.map(e=>e.value));
 expect(vic).toContain('color-cycle');
 expect(vic).not.toContain('plus4-cycle');
});

test('Plus/4 keeps native program and gates color RAM; color text stays available',async({page})=>{
 await ui(page,'#workspaceMachine','selectOption','plus4');
 await expect(page.locator('#exportC64')).toBeEnabled();
 await expect(page.locator('#colorRam')).toBeDisabled();
 await expect(page.locator('#textColors')).toBeEnabled();
 await ui(page,'#workspaceMachine','selectOption','c64');
 await expect(page.locator('#exportC64')).toBeEnabled();
 await expect(page.locator('#colorRam')).toBeEnabled();
 await expect(page.locator('#textColors')).toBeEnabled();
});

test('Plus/4 color text writes version 3 and restores a TED ink above 15',async({page})=>{
 page.on('dialog',dialog=>dialog.accept());
 await ui(page,'#workspaceMachine','selectOption','plus4');
 await expect(page.locator('#textColors')).toBeEnabled();
 await ui(page,'#textColors','check');
 await expect(page.locator('#output')).toHaveValue(/^# PETSCII-GLYPHS 3 /);
 expect(await importPastedGrid(page,'# PETSCII-GLYPHS 3 2 1 50\n0A0:50 --:00')).toEqual({type:TEXT_GRID_EVENTS.imported,detail:{source:'paste',columns:2,rows:1}});
 const saved=JSON.parse(await download(page,'#saveProject'));
 expect(saved.machine).toBe('plus4');
 expect(saved.grid).toEqual([160,'']);
 expect(saved.cellColors).toEqual([80,0]);
 expect(saved.colors.background).toBe(80);
});

test('a version 3 text grid imported on C64 collapses TED inks to VIC',async({page})=>{
 await ui(page,'#output','fill','# PETSCII-GLYPHS 3 1 1 50\n0A0:50');
 await ui(page,'#import');
 const saved=JSON.parse(await download(page,'#saveProject'));
 expect(saved.machine).toBe('c64');
 expect(saved.cellColors).toEqual([10]);
 expect(saved.colors.background).toBe(10);
});

test('top strip holds Commands, the project and Play; occasional commands live in the Commands sheet',async({page})=>{
 await expect(page.locator('header .header-brand')).toHaveAttribute('aria-label','Commands');
 await expect(page.locator('header .header-project')).toHaveAttribute('aria-label','Project');
 await expect(page.locator('header .header-actions')).toHaveAttribute('aria-label','Animation');
 await expect(page.locator('#sidebar')).toHaveCount(0);
 await expect(page.locator('header details')).toHaveCount(0);
 await expect(page.locator('#motionTray')).toHaveAttribute('aria-label','Animation settings');
 for(const id of ['commandsButton','projectIdentity','openAnimationSettings','quickPlay'])await expect(page.locator('#'+id)).toBeVisible();
 for(const id of ['newProject','workspaceMachineChoices','downloadOpen','recolorDrawing'])await expect(page.locator('#commandSheet #'+id)).toHaveCount(1);
 await expect(page.locator('#saveStatus')).toHaveText('Saved on this device');
 await expect(page.locator('#projectIdentity').getByRole('img',{name:'Saved'})).toBeVisible();
});

test('opening a project without machine keeps the current host',async({page})=>{
 page.on('dialog',dialog=>dialog.accept());
 await ui(page,'#workspaceMachine','selectOption','c128');
 await expect(page.locator('html')).toHaveAttribute('data-machine','c128');
 const legacy={format:'petscii-stencil-lab',version:3,columns:2,rows:1,grid:[160,''],cellColors:[13,11],colors:{ink:13,background:11},selectedGlyph:160};
 await loadProject(page,legacy);
 await expect(page.locator('html')).toHaveAttribute('data-machine','c128');
 const saved=JSON.parse(await download(page,'#saveProject'));
 expect(saved.machine).toBe('c128');
});

test('New Project keeps the current machine in the saved file',async({page})=>{
 page.on('dialog',dialog=>dialog.accept());
 await ui(page,'#workspaceMachine','selectOption','c128');
 await ui(page,'#newProject');
 const saved=JSON.parse(await download(page,'#saveProject'));
 expect(saved.machine).toBe('c128');
 expect(saved.columns).toBe(DEFAULT_CANVAS.columns);
});

test('the Animation key opens settings while the monitor plays, without stopping it',async({page})=>{
 await loadProject(page,fixture());
 await ui(page,'#animationDetails');
 await ui(page,'#animationEffect','selectOption','scroll');
 await page.locator('#motionTrayClose').click();
 await ui(page,'#quickPlay');
 await expect(page.locator('#motionMonitor')).toBeVisible();
 await page.locator('#openAnimationSettings').click();
 await expect(page.locator('#animationDetails')).toBeVisible();
 await expect(page.locator('#motionTray')).not.toBeHidden();
 await expect(page.locator('#motionMonitor')).toBeVisible();await expect(page.locator('#quickPlay')).toHaveAttribute('aria-pressed','true');
});

test('C128 80-col enables VDC width, RGBI drawing, and native download',async({page})=>{
 page.on('dialog',dialog=>dialog.accept());
 await ui(page,'#workspaceMachine','selectOption','c128-80');
 await expect(page.locator('html')).toHaveAttribute('data-machine','c128-80');
 await expect(page.locator('html')).toHaveAttribute('data-ui-theme','c128');
 await expect(page.locator('html')).toHaveAttribute('data-palette','vdc');
 await expect(page.locator('#displayPaletteField')).toBeHidden();
 await expect(page.locator('#machineSummary')).toHaveText('C128-80 · RGBI');
 // The blank canvas widens with the switch (Edward, 30 December 2026: 80 columns is the default here).
 await expect(page.locator('#dimensions')).toHaveText('80 × 25');
 // The preset brings a smaller canvas back to the full screen. ui() opens Commands → Canvas size first.
 await ui(page,'#columns','selectOption','40');
 await expect(page.locator('#dimensions')).toHaveText('40 × 25');
 await ui(page,'#c64CanvasPreset');
 await expect(page.locator('#c64CanvasPreset')).toHaveText('VDC screen · 80 × 25');
 await expect(page.locator('#columns')).toHaveValue('80');
 await expect(page.locator('#rows')).toHaveValue('25');
 await ui(page,'#applyResize');
 await expect(page.locator('#dimensions')).toHaveText('80 × 25');
 await ui(page,'#downloadOpen');
 await page.locator('#export-tab-data').click();
 await expect(page.locator('#exportC64')).toBeEnabled();
 await expect(page.locator('#exportC64')).toContainText('C128 80-col');
 await expect(page.locator('#colorRam')).toBeDisabled();
 await expect(page.locator('#textColors')).toBeEnabled();
});

test('Plus/4 animation exports stay TED-tagged and native Plus/4 program stays enabled',async({page})=>{
 page.on('dialog',dialog=>dialog.accept());
 await loadProject(page,fixture());
 await ui(page,'#workspaceMachine','selectOption','plus4');
 const zip=new AdmZip(await download(page,'#exportFrames'));
 const timing=JSON.parse(zip.readAsText('timing.json'));
 expect(timing).toMatchObject({colorPalette:'ted-pal',machine:'plus4'});
 await expect(page.locator('#exportC64')).toBeEnabled();
 await expect(page.locator('#exportGif')).toBeEnabled();
});

test('download readiness shows host memory ceilings for Plus/4 and C128 80-col',async({page})=>{
 page.on('dialog',dialog=>dialog.accept());
 await loadProject(page,fixture());
 const panel=page.locator('#c64Readiness');
 await ui(page,'#workspaceMachine','selectOption','plus4');
 await ui(page,'#c64Mode','selectOption','still');
 await expect(panel).toContainText('Ready — exporter checks passed');
 await expect(panel).toContainText('Plus/4');
 await expect(panel).toContainText('of 60,671 bytes');
 // Close the modal before Machine chrome — open dialog intercepts header clicks.
 await page.evaluate(()=>document.getElementById('downloadDialog').close());
 await ui(page,'#workspaceMachine','selectOption','c128-80');
 await ui(page,'#c64Mode','selectOption','still');
 await expect(panel).toContainText('Ready — exporter checks passed');
 await expect(panel).toContainText('C128 80-col');
 await expect(panel).toContainText('of 58,109 bytes');
});

test('CRT cell shape stretches the editor canvas but leaves native PRG bytes unchanged',async({page})=>{
 page.on('dialog',dialog=>dialog.accept());
 await loadProject(page,baseProject([160,0],2,1,{cellColors:[2,14]}));
 await ui(page,'#c64CanvasPreset');
 await ui(page,'#applyResize');
 await expect(page.locator('#dimensions')).toHaveText('40 × 25');
 const box=()=>page.locator('#canvas').evaluate(el=>({w:el.clientWidth,h:el.clientHeight,styleH:el.style.height}));
 const square=await box();
 await ui(page,'#workspaceCellAspect','selectOption','crt');
 await expect(page.locator('#machineSummary')).toContainText('CRT');
 // CRT cells are 5∶6 (taller than wide), so the 40×25 canvas gets narrower relative to its
 // height (ratio × 5/6). Compare shape, not pixels: the frame's height limit varies by viewport.
 await expect.poll(async()=>{const b=await box();return b.w/b.h}).toBeLessThan(square.w/square.h*0.9);
 await ui(page,'#workspaceCellAspect','selectOption','square');
 const squarePrg=await download(page,'#exportC64');
 // Export leaves #downloadDialog open; close it before reopening Machine.
 await page.keyboard.press('Escape');
 await expect(page.locator('#downloadDialog')).not.toBeVisible();
 await ui(page,'#workspaceCellAspect','selectOption','crt');
 const crtPrg=await download(page,'#exportC64');
 expect([...crtPrg]).toEqual([...squarePrg]);
});

test('CRT rasters match full-screen presets and square PNG stays 16 px/cell',async({page})=>{
 test.setTimeout(60000);
 page.on('dialog',dialog=>dialog.accept());
 await loadProject(page,baseProject([160],1,1,{cellColors:[2]}));
 await ui(page,'#c64CanvasPreset');
 await ui(page,'#applyResize');
 await expect(page.locator('#dimensions')).toHaveText('40 × 25');
 await ui(page,'#pngScale','selectOption','1');
 await ui(page,'#stillFormat','selectOption','png');
 await expect(page.locator('#downloadDimensions')).toContainText('640 × 400 pixels');
 const squarePng=PNG.sync.read(await download(page,'#png'));
 expect([squarePng.width,squarePng.height]).toEqual([640,400]);
 await page.keyboard.press('Escape');
 await expect(page.locator('#downloadDialog')).not.toBeVisible();
 await ui(page,'#workspaceCellAspect','selectOption','crt');
 await ui(page,'#pngScale','selectOption','1');
 await expect(page.locator('#downloadDimensions')).toContainText('400 × 300 pixels');
 const crtPng=PNG.sync.read(await download(page,'#png'));
 expect([crtPng.width,crtPng.height]).toEqual([400,300]);
 const svg=(await download(page,'#svg')).toString();
 expect(svg).toContain('viewBox="0 0 400 300"');
 await ui(page,'#animationEffect','selectOption','none');
 await ui(page,'#animationColor','selectOption','none');
 await ui(page,'#animationSeconds','selectOption','1');
 await ui(page,'#gifScale','selectOption','1');
 await expect(page.locator('#downloadDimensions')).toContainText('200 × 150 pixels');
 const zip=new AdmZip(await download(page,'#exportFrames'));
 const timing=JSON.parse(zip.readAsText('timing.json'));
 expect(timing.width).toBe(200);
 expect(timing.height).toBe(150);
 expect(timing.pixelsPerCell).toEqual({width:5,height:6});
 const frame=PNG.sync.read(zip.readFile(timing.frames[0].file));
 expect([frame.width,frame.height]).toEqual([200,150]);
 await page.keyboard.press('Escape');
 await ui(page,'#workspaceMachine','selectOption','c128-80');
 await ui(page,'#c64CanvasPreset');
 await ui(page,'#applyResize');
 await expect(page.locator('#dimensions')).toHaveText('80 × 25');
 await ui(page,'#stillFormat','selectOption','png');
 await ui(page,'#pngScale','selectOption','1');
 await expect(page.locator('#downloadDimensions')).toContainText('800 × 600 pixels');
 const vdcPng=PNG.sync.read(await download(page,'#png'));
 expect([vdcPng.width,vdcPng.height]).toEqual([800,600]);
});

test('CRT still PNG is crisp: only project colors, glyph pixels sampled like GIF/ZIP',async({page})=>{
 test.setTimeout(60000);
 page.on('dialog',dialog=>dialog.accept());
 // C64 checker $66 and solid $A0 rows; the PNG must reproduce them with nearest sampling, no blended edges.
 const checker=[0xcc,0xcc,0x33,0x33,0xcc,0xcc,0x33,0x33];
 const rgbOf=png=>(x,y)=>Array.from(png.data.subarray((y*png.width+x)*4,(y*png.width+x)*4+4));
 const expectCrisp=(png,cellW,cellH,ink,paper)=>{
  const at=rgbOf(png),colors=new Set();
  for(let y=0;y<png.height;y++)for(let x=0;x<png.width;x++)colors.add(at(x,y).join());
  expect([...colors].sort()).toEqual([[...ink,255].join(),[...paper,255].join()].sort());
  for(let y=0;y<cellH;y++)for(let x=0;x<cellW;x++){
   expect(at(x,y)).toEqual([...ink,255]);
   const lit=checker[Math.floor(y*8/cellH)]&(0x80>>Math.floor(x*8/cellW));
   expect(at(cellW+x,y)).toEqual([...(lit?ink:paper),255]);
  }
 };
 const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
 await loadProject(page,baseProject([160,102],2,1,{cellColors:[7,7],colors:{ink:7,background:6}}));
 await ui(page,'#pngScale','selectOption','1');
 const square=PNG.sync.read(await download(page,'#png'));
 expect([square.width,square.height]).toEqual([32,16]);
 expectCrisp(square,16,16,hex('#b8c76f'),hex('#352879'));
 await page.keyboard.press('Escape');
 await ui(page,'#workspaceCellAspect','selectOption','crt');
 await ui(page,'#pngScale','selectOption','1');
 const crt=PNG.sync.read(await download(page,'#png'));
 expect([crt.width,crt.height]).toEqual([20,12]);
 expectCrisp(crt,10,12,hex('#b8c76f'),hex('#352879'));
 await ui(page,'#pngScale','selectOption','2');
 const crt2=PNG.sync.read(await download(page,'#png'));
 expectCrisp(crt2,20,24,hex('#b8c76f'),hex('#352879'));
 await page.keyboard.press('Escape');
 await ui(page,'#workspaceMachine','selectOption','c128-80');
 await expect(page.locator('#machineSummary')).toContainText('C128-80');
 await ui(page,'#pngScale','selectOption','1');
 const vdc=PNG.sync.read(await download(page,'#png'));
 expect([vdc.width,vdc.height]).toEqual([20,24]);
 const vdcColors=new Set();const at=rgbOf(vdc);
 for(let y=0;y<vdc.height;y++)for(let x=0;x<vdc.width;x++)vdcColors.add(at(x,y).join());
 expect(vdcColors.size).toBe(2);
});

test('raster export offers larger cell sizes and labels CRT pixels',async({page})=>{
 await loadProject(page,baseProject([160],1,1));
 await ui(page,'#downloadOpen');
 await expect(page.locator('#pngScale option[value="16"]')).toHaveText('256 px/cell');
 await expect(page.locator('#gifScale option[value="8"]')).toHaveText('64 px/cell');
 await page.keyboard.press('Escape');
 await expect(page.locator('#downloadDialog')).not.toBeVisible();
 await ui(page,'#workspaceCellAspect','selectOption','crt');
 await ui(page,'#downloadOpen');
 await expect(page.locator('#pngScale option[value="16"]')).toHaveText('160 × 192 px/cell');
 await expect(page.locator('#gifScale option[value="8"]')).toHaveText('40 × 48 px/cell');
});

test('a project saved with the old amber screen look opens in its plain colors and saves without it',async({page})=>{
 await loadProject(page,{...baseProject([160],1,1,{cellColors:[2],colors:{ink:2,background:6}}),palette:'pepto',screen:'amber'});
 const pixel=await page.evaluate(()=>{const c=document.querySelector('#canvas');return [...c.getContext('2d').getImageData(Math.floor(c.width/2),Math.floor(c.height*.95),1,1).data].slice(0,3)});
 const red=await page.evaluate(async()=>{const {inkHex}=await import('./c64-colors.js');const hex=inkHex(2,'pepto');return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))});
 expect(pixel).toEqual(red);
 expect(JSON.parse(await download(page,'#saveProject'))).not.toHaveProperty('screen');
});

const centerPixel=page=>page.evaluate(()=>{const c=document.querySelector('#canvas');return [...c.getContext('2d').getImageData(Math.floor(c.width/2),Math.floor(c.height/2),1,1).data].slice(0,3)});

for(const {machine,select,ink,palette,label,summary,before,after} of [
 {machine:'c128-80',select:'#vdcPalette',ink:6,palette:'yellow',label:'RGB, dark yellow',summary:'C128-80 · Dark yellow',before:[170,85,0],after:[170,170,0]},
 {machine:'plus4',select:'#tedPalette',ink:9,palette:'yape-pal',label:'YAPE PAL',summary:'Plus/4 · YAPE PAL',before:[82,12,6],after:[96,15,16]},
]){
 test(`${machine} has display palettes of its own: canvas, PNG and saved project follow, the program does not`,async({page})=>{
  await loadProject(page,{...baseProject([160],1,1,{cellColors:[ink],colors:{ink,background:0}}),machine});
  await expect(page.locator('#displayPaletteField')).toBeHidden();
  expect(await centerPixel(page)).toEqual(before);
  const program=await download(page,'#exportC64');
  await page.keyboard.press('Escape');await expect(page.locator('#downloadDialog')).not.toBeVisible();
  await ui(page,select,'selectOption',label);
  await expectStatus(page,'displayPalette',{palette:label});
  await expect(page.locator('#machineSummary')).toHaveText(summary);
  expect(await centerPixel(page)).toEqual(after);
  await ui(page,'#stillFormat','selectOption','png');
  const png=PNG.sync.read(await download(page,'#png')),at=(png.width*Math.floor(png.height/2)+Math.floor(png.width/2))*4;
  expect([...png.data.subarray(at,at+3)]).toEqual(after);
  expect([...await download(page,'#exportC64')]).toEqual([...program]);
  const saved=JSON.parse(await download(page,'#saveProject'));
  expect(saved[select.slice(1)]).toBe(palette);expect(saved.cellColors).toEqual([ink]);
 });
}

test('a new C128 80-column drawing is 80 columns wide, and switching with a blank canvas widens it',async({page})=>{
 await expect(page.locator('#dimensions')).toHaveText('40 × 25');
 await ui(page,'#workspaceMachine','selectOption','c128-80');
 await expect(page.locator('#dimensions')).toHaveText('80 × 25');
 await page.locator('#undo').click();
 await expect(page.locator('#dimensions')).toHaveText('40 × 25');
 await ui(page,'#workspaceMachine','selectOption','c128-80');
 await ui(page,'#newProject');
 await expect(page.locator('#dimensions')).toHaveText('80 × 25');
 await ui(page,'#workspaceMachine','selectOption','c64');
 await expect(page.locator('#dimensions')).toHaveText('40 × 25');
});

test('switching to 80 columns keeps the size of a drawing that has something in it',async({page})=>{
 page.on('dialog',dialog=>dialog.accept());
 await loadProject(page,baseProject([160,...Array(999).fill('')],40,25));
 await ui(page,'#workspaceMachine','selectOption','c128-80');
 await expect(page.locator('#dimensions')).toHaveText('40 × 25');
});
