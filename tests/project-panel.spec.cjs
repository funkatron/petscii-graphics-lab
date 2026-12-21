const {DEFAULT_CANVAS,test,expect,contents,download,loadProject,project,PROJECT_EVENTS}=require('./helpers.cjs');
const {THEMES,openTheme}=require('./theme-helpers.cjs');

// The project key opens its own Project panel (0.52.7). Its buttons are second doors to the
// Commands → Project rows, the way the strip's Download key is a second door to Download.
// Results are checked through what a person gets (downloaded files, names, states), never the
// wording of messages, and never the autosaved draft, which is written on its own schedule.
const MIN_TARGET=44;
const panel=page=>page.locator('#projectPanel');
const door=(page,name)=>panel(page).getByRole('button',{name,exact:true});
async function openPanel(page){
 await page.locator('#projectIdentity').click();
 await expect(panel(page)).toBeVisible();
 await expect(page.locator('#projectIdentity')).toHaveAttribute('aria-expanded','true');
}
// A fresh page with an empty draft. Sharing is turned off at the browser boundary, so Save a copy
// downloads on every project (iPad emulation would otherwise offer the share sheet).
async function start(page){
 page.on('dialog',dialog=>dialog.accept());
 await page.addInitScript(()=>{
  if(!sessionStorage.getItem('panelTestStarted')){localStorage.clear();localStorage.setItem('petscii-welcome-at-start','off');sessionStorage.setItem('panelTestStarted','1')}
  Object.defineProperty(navigator,'canShare',{value:()=>false,configurable:true});
 });
 await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();
}
async function savedProject(page){return JSON.parse(await download(page,'#saveProject'))}

for(const id of Object.keys(THEMES))test(id+' theme: the key opens the panel under it, and Escape returns focus to the key',async({page})=>{
 await openTheme(page,id);
 await page.locator('#projectIdentity').focus();
 await page.keyboard.press('Enter');
 await expect(panel(page)).toBeVisible();
 await expect(page.locator('#commandSheet')).not.toBeVisible();
 const [key,box]=await Promise.all([page.locator('#projectIdentity').boundingBox(),panel(page).boundingBox()]);
 expect(box.y).toBeGreaterThanOrEqual(key.y+key.height);
 await expect(panel(page)).toBeInViewport({ratio:1});
 for(const name of ['New','Open','Save a copy','Text grid','Image to trace']){
  const button=door(page,name);
  await expect(button).toBeVisible();
  const b=await button.boundingBox();
  expect(Math.min(b.width,b.height),name).toBeGreaterThanOrEqual(MIN_TARGET);
  // Every key shows a picture beside its word (AGENTS.md).
  await expect(button.locator('svg')).toHaveCount(1);
 }
 await expect(panel(page).getByRole('group',{name:'Bring in'})).toBeVisible();
 await page.keyboard.press('Escape');
 await expect(panel(page)).toBeHidden();
 await expect(page.locator('#projectIdentity')).toBeFocused();
 await expect(page.locator('#projectIdentity')).toHaveAttribute('aria-expanded','false');
});

test('a tap outside closes the panel and leaves the artwork alone',async({page})=>{
 await start(page);
 expect(await loadProject(page,project([160,'','',''],2,2))).toBe(PROJECT_EVENTS.loaded);
 await openPanel(page);
 await page.locator('#status').click();
 await expect(panel(page)).toBeHidden();
 expect((await savedProject(page)).grid).toEqual([160,'','','']);
});

test('the panel shows the project details and save state, and renaming applies everywhere',async({page})=>{
 await start(page);
 expect(await loadProject(page,project([160,'','',''],2,2,{projectName:'Castle Quest'}))).toBe(PROJECT_EVENTS.loaded);
 await openPanel(page);
 await expect(page.locator('#projectPanelName')).toHaveValue('Castle Quest');
 // The details line carries the same machine and size the top strip shows.
 for(const source of ['#machineSummary','#dimensions'])await expect(page.locator('#projectPanelDetails')).toContainText(await page.locator(source).innerText());
 await expect(page.locator('#projectPanelSave')).toHaveAttribute('data-state','saved');
 await page.locator('#projectPanelName').fill('Ribbon Fox');
 await expect(page.locator('#projectNameLabel')).toHaveText('Ribbon Fox');
 await expect(page.locator('#projectIdentity')).toHaveAccessibleName(/Ribbon Fox/);
 await page.keyboard.press('Escape');
 expect((await savedProject(page)).projectName).toBe('Ribbon Fox');
 await openPanel(page);
 await page.locator('#projectPanelRegenerate').click();
 await expect(page.locator('#projectPanelName')).not.toHaveValue('Ribbon Fox');
 await expect(page.locator('#projectNameLabel')).toHaveText(await page.locator('#projectPanelName').inputValue());
});

test('the save state follows autosave while the panel is open',async({page})=>{
 await start(page);
 await openPanel(page);
 await expect(page.locator('#projectPanelSave')).toHaveAttribute('data-state','saved');
 // Storage is the boundary: make it refuse writes, as a full or private-mode browser would.
 await page.evaluate(()=>{Storage.prototype.setItem=function(){throw new Error('full')}});
 await page.locator('#projectPanelName').fill('No Room');
 await expect(page.locator('#projectPanelSave')).toHaveAttribute('data-state','failed');
 await expect(page.locator('#projectPanelSave')).toHaveText(await page.locator('#saveStatus').textContent());
});

test('Open, Text grid and Image to trace each ask for their own kind of file',async({page})=>{
 await start(page);
 for(const [name,accept] of [['Open','.json'],['Text grid','.txt'],['Image to trace','image/']]){
  await openPanel(page);
  const chooser=page.waitForEvent('filechooser');
  await door(page,name).click();
  const picked=await chooser;
  await expect(panel(page)).toBeHidden();
  expect(await picked.element().getAttribute('accept'),name).toContain(accept);
  await picked.setFiles([]);
 }
});

test('Save a copy downloads the editable project, and New starts a fresh one',async({page})=>{
 await start(page);
 expect(await loadProject(page,project([160,'','',''],2,2,{projectName:'Castle Quest'}))).toBe(PROJECT_EVENTS.loaded);
 await openPanel(page);
 const waiting=page.waitForEvent('download');
 await door(page,'Save a copy').click();
 const file=await waiting;
 expect(file.suggestedFilename()).toBe('Castle Quest.json');
 const saved=JSON.parse(await contents(file));
 expect(saved.grid).toEqual([160,'','','']);
 expect(saved.projectName).toBe('Castle Quest');
 await openPanel(page);
 await door(page,'New').click();
 await expect(panel(page)).toBeHidden();
 const fresh=await savedProject(page);
 expect([fresh.columns,fresh.rows]).toEqual([DEFAULT_CANVAS.columns,DEFAULT_CANVAS.rows]);
 expect(fresh.grid.every(cell=>cell==='')).toBe(true);
 expect(fresh.projectName).not.toBe('Castle Quest');
});

test('on a phone the panel fits the screen and keeps 44 px targets',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await start(page);
 await openPanel(page);
 await expect(panel(page)).toBeInViewport({ratio:1});
 for(const button of await panel(page).getByRole('button').all()){
  const b=await button.boundingBox();
  expect(Math.min(b.width,b.height)).toBeGreaterThanOrEqual(MIN_TARGET);
 }
});
