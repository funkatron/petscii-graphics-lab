const {test:base,expect}=require('@playwright/test');
const test=base.extend({page:async({page},use)=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await use(page);expect(errors,'No uncaught application exceptions').toEqual([]);
}});
async function contents(download){const chunks=[];for await(const c of await download.createReadStream())chunks.push(c);return Buffer.concat(chunks)}
async function reveal(page,selector){
 const target=page.locator(selector).first();
 const location=await target.evaluate(e=>({dialog:!!e.closest('#downloadDialog'),picker:!!e.closest('#glyphPicker'),sidebar:!!e.closest('#sidebar'),canvas:!!e.closest('#canvasPopover'),background:!!e.closest('#backgroundPopover'),mode:e.closest('[data-export-mode]')?.dataset.exportMode,format:e.closest('[data-motion-format]')?.dataset.motionFormat}));
 const opensCanvas=selector==='#canvasTool';
 // The settings panel floats over the stage and rail; close it before using a control outside it.
 if(!location.sidebar&&selector!=='#toggle'&&await page.locator('#sidebar').evaluate(e=>!e.classList.contains('closed')))await page.locator('#toggle').click();
 if(!location.canvas&&!opensCanvas&&await page.locator('#canvasPopover').evaluate(el=>el.matches(':popover-open')))await page.evaluate(()=>document.getElementById('canvasPopover').hidePopover());
 if(location.dialog){if(!await page.locator('#downloadDialog').evaluate(e=>e.open)){
  // An open Project menu can cover Download artwork where the header wraps (Chromium at iPad
  // portrait); dismiss it first, as a user would.
  await page.locator('#projectMenu').evaluate(e=>{if(e.open)e.open=false});
  await page.locator('#downloadOpen').click()}}
 else if(await page.locator('#downloadDialog').evaluate(e=>e.open)){
  // Prefer the dialog API: WebKit can keep the ✕ control unstable while the
  // readiness panel reflows and recenters the modal.
  await page.evaluate(()=>document.getElementById('downloadDialog').close());
 }
 if(location.picker){
  if(await page.locator('#canvasPopover').evaluate(el=>el.matches(':popover-open')))await page.evaluate(()=>document.getElementById('canvasPopover').hidePopover());
  if(await page.locator('#glyphPicker').isHidden())await page.locator('#glyphToggle').click();
 }
 else if(location.canvas){
  if(!await page.locator('#canvasPopover').evaluate(el=>el.matches(':popover-open')))await page.locator('#canvasTool').click();
 }
 else if(location.background){
  if(!await page.locator('#backgroundPopover').evaluate(el=>el.matches(':popover-open')))await page.locator('#backgroundKey').click();
 }
 else if(location.sidebar){
  if(await page.locator('#sidebar').evaluate(e=>e.classList.contains('closed')))await page.locator('#toggle').click();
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
 if(selector==='#png'||selector==='#svg')await page.locator('#stillFormat').selectOption(selector.slice(1));
 if(location.format)await page.locator('#animationFormat').selectOption(location.format);
}
// The settings panel floats over the stage. reveal() closes it before using a control outside it.
// Call this before drawing on a part of the canvas the panel would cover, as a person would.
async function openSettings(page){
 if(await page.locator('#sidebar').evaluate(sidebar=>sidebar.classList.contains('closed')))await page.locator('#toggle').click();
}
async function closeSettings(page){
 if(await page.locator('#sidebar').evaluate(sidebar=>!sidebar.classList.contains('closed')))await page.locator('#toggle').click();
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
async function ui(page,selector,method='click',...args){
 await reveal(page,selector);
 const result=await page.locator(selector).first()[method](...args);
 if(method==='selectOption'&&['#columns','#rows'].includes(selector))await page.locator('#applyResize').click();
 return result;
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
    return {selector,status:document.querySelector('#status')?.textContent,dialogOpen:document.querySelector('#downloadDialog')?.open,projectOpen:document.querySelector('#projectMenu')?.open,activeTab:document.querySelector('[data-export-tab][aria-selected="true"]')?.getAttribute('data-export-tab'),animationFormat:document.querySelector('#animationFormat')?.value,target:target?{disabled:target.disabled,hidden:target.hidden,rect:target.getBoundingClientRect().toJSON()}:null};
   },selector);
   await base.info().attach('download-navigation-state',{body:JSON.stringify(state,null,2),contentType:'application/json'});
  }catch{}
  throw error;
 }
}
// Wait for observable state, not a runner-speed-dependent sleep.
async function waitForPreviewAdvance(page){await expect.poll(async()=>Number(await page.locator('#canvas').getAttribute('data-animation-frame')||0)).toBeGreaterThan(0)}
// Capture the frame marker and its rendered pixels in one browser task.
// Keep sampling geometry explicit: mixed glyph tests need an exact ROM pixel.
async function previewSample(page,columns,rows,offset=.5){
 const sample=await page.locator('#canvas').evaluate((c,{columns,rows,offset})=>{
  const marker=c.dataset.animationFrame;
  if(!/^(0|[1-9]\d*)$/.test(marker||''))throw new Error('Expected an active animation preview frame');
  const ctx=c.getContext('2d');
  return {f:Number(marker),pixels:Array.from({length:columns*rows},(_,i)=>[...ctx.getImageData(Math.floor((i%columns+offset)*c.width/columns),Math.floor((Math.floor(i/columns)+offset)*c.height/rows),1,1).data].slice(0,3))};
 },{columns,rows,offset});
 return sample;
}
async function waitForProjectAutosave(page,expected){await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('petscii-graphics-project-v3')))).toEqual(expected)}
async function loadProject(page,data){await page.locator('#projectFile').setInputFiles({name:'project.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});await expect(page.locator('#projectFile')).toHaveValue('')}
// Keep historical fixtures at an explicit four-second baseline; new-project speed is tested separately.
function project(grid,columns=grid.length,rows=1,extra={}){
 const p={format:'petscii-stencil-lab',version:3,columns,rows,grid,selectedGlyph:0,symmetry:'none',animation:{effect:'replay',seconds:4,scale:2,background:'dark'},...extra};
 // Existing test vectors describe source ROM banks; fixtures encode them as absolute atlas IDs.
 if(p.charset===1){const id=g=>g===''?g:g+256;p.grid=p.grid.map(id);p.selectedGlyph=id(p.selectedGlyph);if(p.drawingReplay)p.drawingReplay={...p.drawingReplay,base:p.drawingReplay.base.map(id),events:p.drawingReplay.events.map(([i,g])=>[i,id(g)])}}
 delete p.charset;return p;
}
// Brush ink has one control: the ink swatches in the dock.
const TED_LUMA_LEVELS=8;
async function chooseInk(page,index){
 // reveal() closes a dialog, popover or the settings panel that would cover the dock.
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
module.exports={chooseInk,closeSettings,closeUnpinnedTray,setTrayPinned,openSettings,previewSample,waitForPreviewAdvance,waitForProjectAutosave,reveal,ui,test,expect,contents,download,loadProject,project,setBrush};
