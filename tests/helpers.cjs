const {test:base,expect}=require('@playwright/test');
// The welcome sheet opens at start until a device turns it off. Specs about other features start
// with it off, as a returning person would; tests/welcome.spec.cjs opts in with test.use({welcomeSheet:true}).
// A spec whose own init script clears localStorage must set petscii-welcome-at-start to 'off' again.
const test=base.extend({welcomeSheet:[false,{option:true}],page:async({page,welcomeSheet},use)=>{
 if(!welcomeSheet)await page.addInitScript(()=>{try{localStorage.setItem('petscii-welcome-at-start','off')}catch{}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await use(page);expect(errors,'No uncaught application exceptions').toEqual([]);
}});
async function contents(download){const chunks=[];for await(const c of await download.createReadStream())chunks.push(c);return Buffer.concat(chunks)}
// Close a surface the way a person would before using a control outside it.
async function closeCommands(page){
 if(await page.locator('#commandSheet').evaluate(e=>e.open))await page.locator('#commandSheetClose').click();
}
async function openCommands(page){
 if(!await page.locator('#commandSheet').evaluate(e=>e.open))await page.locator('#commandsButton').click();
 await expect(page.locator('#commandSheet')).toBeVisible();
}
// Presses one of the buttons that stand for a hidden select's option, where that row is already in view.
async function chooseFrom(page,selectId,value){
 await page.locator('[data-choice-for="'+selectId+'"][data-value="'+value+'"]').click();
}
async function reveal(page,selector){
 const target=page.locator(selector).first();
 const location=await target.evaluate(e=>({dialog:!!e.closest('#downloadDialog'),picker:!!e.closest('#glyphPicker'),sheet:!!e.closest('#commandSheet'),motion:!!e.closest('#motionTray'),background:!!e.closest('#backgroundPopover'),symmetry:!!e.closest('#symmetryPopover'),form:e.closest('.command-form')?.id,mode:e.closest('[data-export-mode]')?.dataset.exportMode,format:e.closest('[data-motion-format]')?.dataset.motionFormat}));
 // The Motion tray (animation settings) overlays the stage; close it before using a control outside it.
 if(!location.motion&&await page.locator('#motionTray').isVisible())await page.locator('#motionTrayClose').click();
 if(!location.sheet)await closeCommands(page);
 if(location.dialog){if(!await page.locator('#downloadDialog').evaluate(e=>e.open)){
  // Download artwork lives in Commands → Download.
  await openCommands(page);
  await page.locator('#downloadOpen').click()}}
 else if(await page.locator('#downloadDialog').evaluate(e=>e.open)){
  // Prefer the dialog API: WebKit can keep the ✕ control unstable while the
  // readiness panel reflows and recenters the modal.
  await page.evaluate(()=>document.getElementById('downloadDialog').close());
 }
 if(location.picker){
  if(await page.locator('#glyphPicker').isHidden())await page.locator('#glyphToggle').click();
 }
 else if(location.sheet){
  await openCommands(page);
  // Inline forms (Canvas size, Replace one ink, Replace glyph, Rename) open from their row.
  if(location.form&&await page.locator('#'+location.form).isHidden())await page.locator('[data-form="'+location.form+'"]').click();
 }
 else if(location.motion){
  if(await page.locator('#motionTray').isHidden()){await page.locator('#openAnimationSettings').click()}
  // The tray shows one effect at a time: its settings, or the chooser that changes it.
  const place=await target.evaluate(e=>({panel:e.closest('.effect-panel')?.id??null,chooser:!!e.closest('.effect-chooser'),settings:!!e.closest('.motion-options')}));
  if(place.panel){
   const row={animationMovement:'#movementKey1',animationColors:'#colorKey1',animationBackdrop:'#backdropKey'}[place.panel];
   if(await page.locator('#'+place.panel).isHidden())await page.locator(row).click();
   if(place.chooser&&await page.locator('#'+place.panel+' .effect-chooser').isHidden())await page.locator('#effectChange').click();
   if(place.settings&&await page.locator('#effectBack').isVisible())await page.locator('#effectBack').click();
  }
 }
 else if(location.symmetry){
  if(!await page.locator('#symmetryPopover').evaluate(el=>el.matches(':popover-open')))await page.locator('#symmetrySummary').click();
 }
 else if(location.background){
  if(!await page.locator('#backgroundPopover').evaluate(el=>el.matches(':popover-open')))await page.locator('#backgroundKey').click();
 }
 if(location.mode){
  const tab=page.locator('[data-export-tab="'+location.mode+'"]');
  if(await tab.getAttribute('aria-selected')!=='true')await tab.click();
 }
 // Open disclosures from outside in. Prefer the open property: WebKit can keep
 // summary controls unstable while the header/toolbar reflows around Machine.
 const details=await target.evaluate(e=>{const ids=[];for(let p=e.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS'&&p.id)ids.unshift(p.id);return ids});
 for(const id of details){
  await page.locator('#'+id).evaluate(e=>{if(!e.open)e.open=true});
 }
 if(selector==='#png'||selector==='#svg')await chooseFrom(page,'stillFormat',selector.slice(1));
 if(location.format)await chooseFrom(page,'animationFormat',location.format);
}
// The Motion tray (phase 6b) overlays the stage unless pinned. reveal() closes it
// before using a control outside it. Call these before drawing where the tray would cover the canvas.
async function openMotionPanel(page){
 if(await page.locator('#motionTray').isHidden()){await page.locator('#openAnimationSettings').click()}
 await expect(page.locator('#motionTray')).toBeVisible();
}
async function closeMotionPanel(page){
 if(await page.locator('#motionTray').isVisible())await page.locator('#motionTrayClose').click();
}
// The glyph tray (phase 4): an unpinned tray closes on an outside tap, and a tap on the picture only closes it.
// Close it first, as a person would, before drawing on the part of the canvas it covers.
async function closeUnpinnedTray(page){
 if(await page.locator('#glyphPicker').isVisible()&&await page.locator('#glyphPin').getAttribute('aria-pressed')!=='true')await page.locator('#glyphClose').click();
}
// Pin or unpin the tray, opening it first. Portrait starts pinned until the person chooses.
async function setTrayPinned(page,pinned){
 if(await page.locator('#glyphPicker').isHidden())await page.locator('#glyphToggle').click();
 if((await page.locator('#glyphPin').getAttribute('aria-pressed')==='true')!==pinned)await page.locator('#glyphPin').click();
 await expect(page.locator('#glyphPin')).toHaveAttribute('aria-pressed',String(pinned));
}
// Choices and settings in the Commands sheet apply at once and leave it open; ui() then returns to
// drawing, as a person would. Inline forms (Canvas size, Replace…) stay open for their next step.
async function returnFromCommands(page,selector){
 const settled=await page.locator(selector).first().evaluate(e=>!!e.closest('#commandSheet')&&!e.closest('.command-form'));
 if(settled)await closeCommands(page);
}
async function ui(page,selector,method='click',...args){
 await reveal(page,selector);
 // Machine, palette, cell shape, screen look and interface theme are choice rows backed by a hidden select;
 if(method==='selectOption'&&typeof args[0]==='string'){
  // The animation tray's choice buttons work the same way. Tests may name an option by its value or its label.
  const forValue=value=>page.locator('[data-choice-for="'+selector.slice(1)+'"][data-value="'+value+'"]');
  let value=args[0],choice=forValue(value);
  const byLabel=await page.locator(selector).first().evaluate((select,label)=>[...(select.options||[])].some(o=>o.value===label)?null:[...(select.options||[])].find(o=>o.label===label)?.value??null,value);
  if(byLabel!==null){value=byLabel;choice=forValue(value)}
  // Animation tray steppers: press − or + until the value shows, as a person would.
  const steps=page.locator('[data-stepper-for="'+selector.slice(1)+'"]');
  if(await steps.count()){
   const delta=await page.locator(selector).evaluate((select,wanted)=>[...select.options].findIndex(o=>o.value===wanted)-select.selectedIndex,value);
   const button=steps.and(page.locator('[data-step="'+(delta<0?-1:1)+'"]'));
   for(let i=0;i<Math.abs(delta);i++)await button.click();
   return [value];
  }
  // Screen look: Show a screen look turns it on or off; a look can be chosen only while it is on.
  if(selector==='#screenLook'){
   const on=page.locator('#screenLookOn');
   if((value==='none')===await on.isChecked())await on.click();
   if(value!=='none'&&await page.locator(selector).inputValue()!==value)await choice.click();
   await returnFromCommands(page,selector);return [value];
  }
  // Backdrop has one key per ramp and a Still key; turning it on presses the current ramp's key.
  if(selector==='#backdropEffect'&&value!=='none'){
   const ramp=await page.locator('#fieldRamp').inputValue();
   await page.locator('[data-choice-for="fieldRamp"][data-value="'+ramp+'"]').click();return [value];
  }
  // A movement that is not under Recent is chosen from its kind.
  if(selector==='#animationEffect'&&!await choice.locator('visible=true').count()){
   const inKind=page.locator('#movementKindChoices [data-value="'+value+'"]');
   for(const kind of await page.locator('#movementKinds button').all()){if(await inKind.count())break;await kind.click()}
   await inKind.click();return [value];
  }
  if(await choice.count()>1)choice=choice.locator('visible=true');
  // The canvas zoom choices live in the Fit button's popover.
  if(await choice.count()&&selector==='#editorZoom')await page.locator('#zoomButton').click();
  if(await choice.count()){await choice.click();await returnFromCommands(page,selector);return [value]}
 }
 const result=await page.locator(selector).first()[method](...args);
 if(method==='selectOption'&&['#columns','#rows'].includes(selector))await page.locator('#applyResize').click();
 if(method!=='click'||await page.locator(selector).first().evaluate(e=>e.matches('input')))await returnFromCommands(page,selector);
 return result;
}
// An animation setting is offered when neither its control nor a group around it is hidden. Its tab need
// not be open, and its <select> is always hidden: the control drawn from it is what a person sees.
// The backdrop ramps are keys in the Backdrop animation row, which is always offered.
async function expectOffered(page,selector,offered=true){
 const control=selector==='#fieldRamp'?'#backdropEffectChoices':selector+'Choices';
 await expect.poll(()=>page.locator(control).evaluate(e=>{for(let n=e;n&&!n.matches('.effect-chooser,.motion-options');n=n.parentElement)if(n.hidden)return false;return true}),{message:selector+' offered'}).toBe(offered);
}
const SAVE_PROJECT_SELECTOR = '#saveProject';

async function clickDownloadTrigger(page, selector) {
  const useDomClick = await page.locator(selector).first().evaluate((el) => {
    // Share hides the project save control on iPad; WebKit can also block Playwright
    // clicks on download-sheet controls after tab switches and long help reflow.
    return el.id === 'saveProject' || !!el.closest('#downloadDialog');
  });
  if (useDomClick) {
    await page.evaluate((sel) => document.querySelector(sel)?.click(), selector);
    return;
  }
  await page.locator(selector).first().click();
}
async function download(page,selector){
 try{
  await reveal(page,selector);
  const [file]=await Promise.all([page.waitForEvent('download'),clickDownloadTrigger(page,selector)]);
  return await contents(file);
 }catch(error){
  // Preserve the original failure; diagnostics must never replace it.
  try{
   const state=await page.evaluate(selector=>{
    const target=document.querySelector(selector);
    return {selector,status:document.querySelector('#status')?.textContent,dialogOpen:document.querySelector('#downloadDialog')?.open,sheetOpen:document.querySelector('#commandSheet')?.open,activeTab:document.querySelector('[data-export-tab][aria-selected="true"]')?.getAttribute('data-export-tab'),animationFormat:document.querySelector('#animationFormat')?.value,target:target?{disabled:target.disabled,hidden:target.hidden,rect:target.getBoundingClientRect().toJSON()}:null};
   },selector);
   await base.info().attach('download-navigation-state',{body:JSON.stringify(state,null,2),contentType:'application/json'});
  }catch{}
  throw error;
 }
}
// Wait for observable state, not a runner-speed-dependent sleep.
// Header ▶ plays in the Motion monitor (#motionMonitorCanvas); the editor canvas stays editable.
async function waitForPreviewAdvance(page,target='#motionMonitorCanvas'){await expect.poll(async()=>Number(await page.locator(target).getAttribute('data-animation-frame')||0)).toBeGreaterThan(0)}
// Capture the frame marker and its rendered pixels in one browser task.
// Keep sampling geometry explicit: mixed glyph tests need an exact ROM pixel.
// Samples the Motion monitor, which draws eight device pixels per cell (one per ROM bit).
async function previewSample(page,columns,rows,offset=.5,target='#motionMonitorCanvas'){
 const sample=await page.locator(target).evaluate((c,{columns,rows,offset})=>{
  const marker=c.dataset.animationFrame;
  if(!/^(0|[1-9]\d*)$/.test(marker||''))throw new Error('Expected an active animation preview frame');
  const ctx=c.getContext('2d');
  return {f:Number(marker),pixels:Array.from({length:columns*rows},(_,i)=>[...ctx.getImageData(Math.floor((i%columns+offset)*c.width/columns),Math.floor((Math.floor(i/columns)+offset)*c.height/rows),1,1).data].slice(0,3))};
 },{columns,rows,offset});
 return sample;
}
// The autosave draft is written on its own schedule. Read it only to test autosave itself;
// to check artwork, download the project (#saveProject) instead.
const PROJECT_AUTOSAVE_KEY='petscii-graphics-project-v3';
function readProjectAutosave(page){return page.evaluate(key=>JSON.parse(localStorage.getItem(key)),PROJECT_AUTOSAVE_KEY)}
async function waitForProjectAutosave(page,expected){await expect.poll(()=>readProjectAutosave(page)).toEqual(expected)}
// The app fires one of these document events when an opened project file has been applied or rejected.
const PROJECT_EVENTS={loaded:'project-loaded',loadFailed:'project-load-failed'};
const TEXT_GRID_EVENTS={imported:'text-grid-imported',importFailed:'text-grid-import-failed'};
const REFERENCE_EVENTS={ready:'reference-image-ready',failed:'reference-image-failed'};
const EXPORT_EVENTS={finished:'export-finished'};
const EXPORT_OUTCOME={done:'done',failed:'failed',canceled:'canceled'};
// Open a project file the way Open project does, and wait for the app's outcome event.
// Returns 'project-loaded' or 'project-load-failed'.
// Runs action, then returns the first of these document events to fire: {type, detail}.
// index.html announces work that finishes later this way (PROJECT_EVENTS, TEXT_GRID_EVENTS, …).
async function nextOutcome(page,types,action){
 await page.evaluate(types=>{
  window.__pglOutcome=null;window.__pglListening??=new Set();
  for(const type of types){if(window.__pglListening.has(type))continue;window.__pglListening.add(type);document.addEventListener(type,e=>{window.__pglOutcome={type,detail:e.detail??null}})}
 },types);
 await action();
 return (await page.waitForFunction(()=>window.__pglOutcome)).jsonValue();
}
async function loadProject(page,data){
 const buffer=Buffer.from(JSON.stringify(data));
 return (await nextOutcome(page,Object.values(PROJECT_EVENTS),()=>page.locator('#projectFile').setInputFiles({name:'project.json',mimeType:'application/json',buffer}))).type;
}
// Opens text as a text-grid file; returns {type, detail} from TEXT_GRID_EVENTS.
async function openTextGrid(page,text,name='drawing.txt'){
 return nextOutcome(page,Object.values(TEXT_GRID_EVENTS),()=>page.locator('#textGridFile').setInputFiles({name,mimeType:'text/plain',buffer:Buffer.from(text)}));
}
// Pastes text into the text box and presses Import; returns {type, detail} from TEXT_GRID_EVENTS.
async function importPastedGrid(page,text){
 return nextOutcome(page,Object.values(TEXT_GRID_EVENTS),async()=>{await ui(page,'#output','fill',text);await ui(page,'#import')});
}
// Runs action (usually a click on a download button) and returns export-finished's detail: {format, outcome}.
async function waitForExport(page,action){
 return (await nextOutcome(page,[EXPORT_EVENTS.finished],action)).detail;
}
// Keep historical fixtures at an explicit four-second baseline; new-project speed is tested separately.
// Waits for the status line to show the message with this key from editor/status-messages.js,
// and optionally the values it was built from. Checks keys and values, not the words, so copy
// edits do not break tests.
async function expectStatus(page,key,values){
 const status=page.locator('#status');await expect(status).toHaveAttribute('data-status-key',key);
 // Values the message was built from (frames, host, reason…), as data-status-values JSON.
 if(values)await expect.poll(async()=>JSON.parse(await status.getAttribute('data-status-values')||'{}')).toMatchObject(values);
}
function project(grid,columns=grid.length,rows=1,extra={}){
 const p={format:'petscii-stencil-lab',version:3,columns,rows,grid,selectedGlyph:0,symmetry:'none',animation:{effect:'replay',seconds:4,scale:2,background:'dark'},...extra};
 // Existing test vectors describe source ROM banks; fixtures encode them as absolute atlas IDs.
 if(p.charset===1){const id=g=>g===''?g:g+256;p.grid=p.grid.map(id);p.selectedGlyph=id(p.selectedGlyph);if(p.drawingReplay)p.drawingReplay={...p.drawingReplay,base:p.drawingReplay.base.map(id),events:p.drawingReplay.events.map(([i,g])=>[i,id(g)])}}
 delete p.charset;return p;
}
// New drawings start at the full 40 × 25 screen (DEFAULT_COLUMNS × DEFAULT_ROWS in index.html).
const DEFAULT_CANVAS={columns:40,rows:25};
// Tests whose cell positions are worked out for another size start from a blank canvas of that size.
// It is seeded as the autosave draft, so it opens like a returning visit and adds no undo step.
// Call before page.goto.
async function seedBlankCanvas(page,columns,rows){
 const draft=JSON.stringify(project(Array(columns*rows).fill(''),columns,rows));
 // Only on the first load: a reload must show what the test drew, not the seed again.
 await page.addInitScript(([key,json])=>{if(sessionStorage.getItem('pgl-test-seeded'))return;sessionStorage.setItem('pgl-test-seeded','1');localStorage.setItem(key,json)},[PROJECT_AUTOSAVE_KEY,draft]);
}
// Brush ink has one control: the ink swatches in the dock.
const TED_LUMA_LEVELS=8;
async function chooseInk(page,index){
 // reveal() closes a dialog, popover, the Commands sheet or the Animation panel that would cover the dock.
 await reveal(page,'#quickInkPalette');
 const swatch=page.locator('#quickInkPalette button[data-ink="'+index+'"]');
 // Plus/4 shows one brightness row at a time; choose the row first, as a person would.
 if(await swatch.isHidden())await page.locator('#tedLuma button[data-luma="'+((index-1)%TED_LUMA_LEVELS)+'"]').click();
 await swatch.click();
}
/**
 * Set the two brush keys. `mode` is 'both', 'glyph' or 'ink'.
 * Keys that must be on are switched first, because the editor never allows both off.
 */
async function setBrush(page, mode) {
  const want = { brushGlyphKey: mode !== 'ink', brushInkKey: mode !== 'glyph' };
  const ids = Object.keys(want).sort((a, b) => Number(want[b]) - Number(want[a]));
  for (const id of ids) {
    const key = page.locator('#' + id);
    const on = (await key.getAttribute('aria-pressed')) === 'true';
    if (on !== want[id]) await key.click();
  }
}
// Open the editor, optionally at a viewport size, and wait until it is ready to draw.
async function gotoApp(page,{viewport}={}){
 if(viewport)await page.setViewportSize(viewport);
 await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();
}
// Workspace regions, found the way a user finds them: by role and accessible name.
const regions=Object.freeze({
 stage:page=>page.getByRole('main'),
 canvasView:page=>page.getByRole('group',{name:'Canvas view',exact:true}),
 selectionActions:page=>page.getByRole('group',{name:'Selection actions',exact:true}),
 textEntry:page=>page.getByRole('region',{name:'Type C64 text',exact:true}),
});
module.exports={chooseFrom,DEFAULT_CANVAS,seedBlankCanvas,gotoApp,regions,readProjectAutosave,PROJECT_EVENTS,TEXT_GRID_EVENTS,REFERENCE_EVENTS,EXPORT_EVENTS,EXPORT_OUTCOME,nextOutcome,openTextGrid,importPastedGrid,waitForExport,expectStatus,expectOffered,chooseInk,closeCommands,openCommands,closeMotionPanel,openMotionPanel,closeUnpinnedTray,setTrayPinned,previewSample,waitForPreviewAdvance,waitForProjectAutosave,reveal,ui,test,expect,contents,download,loadProject,project,setBrush};
