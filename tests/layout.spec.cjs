const {test,expect,loadProject,project,download,setTrayPinned,ui}=require('./helpers.cjs');
test.beforeEach(async({page})=>{await page.goto('/');await page.locator('.app[data-ready=true]').waitFor()});
test('Commands → About shows the release version and build',async({page})=>{
 const {APP_VERSION}=await import('../app-version.js');
 const label='Version '+APP_VERSION;
 await page.locator('#commandsButton').click();
 await page.locator('#aboutCommand').click();
 await expect(page.locator('#aboutCommand')).toHaveAttribute('aria-expanded','true');
 await expect(page.locator('#appVersion')).toHaveText(label);
 await expect(page.locator('#buildStamp')).toHaveText('Not a published build');
});
test('compact disclosures and export tabs expose every format without changing artwork',async({page})=>{
 await loadProject(page,project([160,0],2,1));const before=await page.locator('#output').inputValue();
 // Commands opens with every inline form closed.
 await page.locator('#commandsButton').click();
 for(const id of ['renameForm','canvasSizeForm','replaceInkForm','replaceGlyphForm','helpTopicsForm','aboutForm'])await expect(page.locator('#'+id)).toBeHidden();
 await ui(page,'#downloadOpen');await expect(page.locator('#export-still')).toBeVisible();await expect(page.locator('#export-motion')).toBeHidden();
 await page.locator('#export-tab-still').focus();await page.keyboard.press('ArrowRight');await expect(page.locator('#export-tab-motion')).toBeFocused();await expect(page.locator('#export-tab-motion')).toHaveAttribute('aria-selected','true');
 for(const [format,id] of [['video','exportVideo'],['frames','exportFrames'],['gif','exportGif']]){
  await page.locator('#animationFormat').selectOption(format);await expect(page.locator('#'+id)).toBeVisible();
  for(const other of ['exportGif','exportFrames','exportVideo'].filter(x=>x!==id))await expect(page.locator('#'+other)).toBeHidden();
 }
 await page.locator('#editAnimation').click();await expect(page.locator('#animationEffect')).toBeFocused();await page.locator('[data-choice-for=animationSeconds][data-value="0.5"]').click();await expect(page.locator('#motionSummary')).toContainText('0.5 s / loop');
 await ui(page,'#downloadOpen');await page.locator('#export-tab-motion').focus();await page.keyboard.press('End');await expect(page.locator('#export-data')).toBeVisible();await page.keyboard.press('Home');await expect(page.locator('#export-still')).toBeVisible();
 expect(await page.locator('#output').inputValue()).toBe(before);await page.locator('#downloadClose').click();await page.locator('#undo').click();expect(JSON.parse(await download(page,'#saveProject')).grid.every(g=>g==='')).toBe(true);await expect(page.locator('#undo')).toBeDisabled();await expect(page.locator('#quickPlay')).toHaveAttribute('aria-pressed','false');
});
test('glyph picker is independent from tools, with single scrolling surface and responsive selection',async({page})=>{
 await expect(page.locator('#motionTray #palette')).toHaveCount(0);await expect(page.locator('#commandSheet #palette')).toHaveCount(0);
 // Redesign phase 3: the picker is an overlay at every width and starts closed.
 await expect(page.locator('#glyphPicker')).toBeHidden();await page.locator('#glyphToggle').click();await expect(page.locator('#glyphPicker')).toBeVisible();
 // An unpinned tray closes after a choice. Portrait starts pinned and follows orientation until the
 // person chooses, so unpin now, before the viewport changes below.
 await setTrayPinned(page,false);
 const overflow=await page.locator('#palette').evaluate(e=>getComputedStyle(e).overflowY);expect(overflow).toBe('visible');
 await page.locator('#glyphOptions > summary').click();const viewport=page.viewportSize();await page.setViewportSize({...viewport,height:480});const pageScroll=await page.evaluate(()=>document.scrollingElement.scrollTop);
 await page.locator('#glyphPicker').evaluate(e=>e.scrollBy(0,10000));expect(await page.locator('#glyphPicker').evaluate(e=>e.scrollTop)).toBeGreaterThan(0);expect(await page.evaluate(()=>document.scrollingElement.scrollTop)).toBe(pageScroll);await page.setViewportSize(viewport);
 await page.getByRole('button',{name:'C64 glyph ID 64',exact:true}).click();await expect(page.locator('#quickglyph')).toHaveText('#64');
 await expect(page.locator('#glyphPicker')).toBeHidden();await expect(page.locator('#glyphToggle')).toBeFocused();
 await expect(page.locator('#motionTray')).not.toBeVisible();await page.locator('#glyphToggle').click();await expect(page.locator('#glyphPicker')).toBeVisible();await page.keyboard.press('Escape');await expect(page.locator('#glyphPicker')).toBeHidden();await expect(page.locator('#glyphToggle')).toBeFocused();
});
test('small-screen picker dismisses without painting and header stays within viewport',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.reload();await page.locator('.app[data-ready=true]').waitFor();
 const before=await page.locator('#output').inputValue();await page.locator('#glyphToggle').click();const box=await page.locator('#glyphPicker').boundingBox();expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(390);
 await page.locator('#glyphPin').click();await expect(page.locator('#glyphPin')).toHaveAttribute('aria-pressed','false');await page.locator('#canvas').click({position:{x:4,y:4}});await expect(page.locator('#glyphPicker')).toBeHidden();expect(await page.locator('#output').inputValue()).toBe(before);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBe(390);await expect(page.locator('#quickPlay')).toBeInViewport();await expect(page.locator('#glyphToggle')).toBeInViewport();
});
test('export remains cancelable when its sheet is closed and previous completed download survives navigation',async({page})=>{
 await loadProject(page,project([160]));await download(page,'#exportGif');await expect(page.locator('#exportBadge')).toHaveText('GIF ready');const old=await page.locator('#exportGif').getAttribute('data-download-url');
 await page.locator('#export-tab-data').click();await page.locator('#export-tab-motion').click();await expect(page.locator('#exportGif')).toBeVisible();expect(await page.locator('#exportGif').getAttribute('data-download-url')).toBe(old);
 let release,started;const gate=new Promise(r=>release=r),requested=new Promise(r=>started=r);await page.route('**/video-export.js',async route=>{started();await gate;await route.continue()});
 await page.locator('#animationFormat').selectOption('video');await page.locator('#exportVideo').click();await requested;await page.locator('#downloadClose').click();await expect(page.locator('#cancelAnimationExport')).toBeVisible();await page.locator('#cancelAnimationExport').click();release();await expect(page.locator('#exportBadge')).toHaveText('Canceled');await expect(page.locator('#cancelAnimationExport')).toBeHidden();expect(await page.locator('#exportGif').getAttribute('data-download-url')).toBe(old);
});

test('repeated project and artwork downloads survive panel navigation with identical contents',async({page})=>{
 await loadProject(page,project([160,257,'',0],2,2,{cellColors:[2,3,4,5]}));
 const saved=await download(page,'#saveProject'),text=await download(page,'#text'),png=await download(page,'#png');
 expect(text.toString()).toBe('# PETSCII-GLYPHS 1 2 2\n0A0 101\n-- 000');
 const {PNG}=require('pngjs'),decoded=PNG.sync.read(png);expect(decoded.width).toBeGreaterThan(0);expect(decoded.height).toBe(decoded.width);
 for(let repeat=0;repeat<3;repeat++){
  await page.locator('#export-tab-motion').click();await page.locator('#export-tab-data').click();
  expect(await download(page,'#saveProject')).toEqual(saved);
  expect(await download(page,'#text')).toEqual(text);
  expect(await download(page,'#png')).toEqual(png);
 }
});

test('capture Commands sheet and Download artwork export states',async({page},testInfo)=>{
 test.setTimeout(60000);
 await loadProject(page,project([160,0],2,1));
 const capture=async name=>testInfo.attach(name,{body:await page.screenshot({fullPage:true}),contentType:'image/png'});
 await page.locator('#commandsButton').click();
 await expect(page.locator('#newProject')).toBeVisible();
 await capture('commands-sheet');
 await page.locator('#commandSheetClose').click();
 await ui(page,'#downloadOpen');
 await page.locator('#export-tab-motion').click();
 await page.locator('#animationFormat').selectOption('video');
 await capture('download-artwork-video-idle');
 let release,started;
 const gate=new Promise(resolve=>release=resolve);
 const requested=new Promise(resolve=>started=resolve);
 await page.route('**/video-export.js',async route=>{started();await gate;await route.continue()});
 try{
  await page.locator('#exportVideo').click();
  await Promise.race([requested,new Promise(resolve=>setTimeout(resolve,5000))]);
  await expect(page.locator('#cancelSheetDownload')).toBeVisible();
  await capture('download-artwork-video-exporting');
 }finally{
  await page.locator('#cancelSheetDownload').click();
  release();
 }
});
