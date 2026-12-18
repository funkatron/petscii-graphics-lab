const {test,expect,contents,loadProject,project}=require('./helpers.cjs');
const {THEMES,openTheme}=require('./theme-helpers.cjs');

// The project key opens its own Project panel (0.52.7). Its buttons are second doors to the
// Commands → Project rows, the way the strip's Download key is a second door to Download.
const MIN_TARGET=44;
const panel=page=>page.locator('#projectPanel');
async function openPanel(page){
 await page.locator('#projectIdentity').click();
 await expect(panel(page)).toBeVisible();
 await expect(page.locator('#projectIdentity')).toHaveAttribute('aria-expanded','true');
}
async function start(page){
 page.on('dialog',dialog=>dialog.accept());
 await page.addInitScript(()=>{if(!sessionStorage.getItem('panelTestStarted')){localStorage.clear();sessionStorage.setItem('panelTestStarted','1')}});
 await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();
}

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
  const button=panel(page).getByRole('button',{name,exact:true});
  await expect(button).toBeVisible();
  const b=await button.boundingBox();
  expect(Math.min(b.width,b.height),name).toBeGreaterThanOrEqual(MIN_TARGET);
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
 await loadProject(page,project([160,'','',''],2,2));
 await expect(page.locator('#status')).toContainText('Project loaded');
 await openPanel(page);
 const toolRail=await page.locator('#toolRail').boundingBox();
 await page.mouse.click(toolRail.x+toolRail.width/2,toolRail.y+toolRail.height-4);
 await expect(panel(page)).toBeHidden();
 // Read the autosaved draft once it holds the loaded project; the outside tap must not have painted.
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('petscii-graphics-project-v3')).grid)).toEqual([160,'','','']);
});

test('the panel shows the machine, size and save state, and renaming applies everywhere',async({page})=>{
 await start(page);
 await loadProject(page,project([160,'','',''],2,2,{projectName:'Castle Quest'}));
 await expect(page.locator('#status')).toContainText('Project loaded');
 await openPanel(page);
 await expect(page.locator('#projectPanelName')).toHaveValue('Castle Quest');
 await expect(page.locator('#projectPanelDetails')).toHaveText('C64 · Pepto · 2 × 2');
 await expect(page.locator('#projectPanelSave')).toHaveText('Saved on this device');
 await page.locator('#projectPanelName').fill('Ribbon Fox');
 await expect(page.locator('#projectNameLabel')).toHaveText('Ribbon Fox');
 await expect(page.locator('#projectIdentity')).toHaveAccessibleName(/^Project Ribbon Fox · C64 · Pepto\. Project details$/);
 await expect(page.locator('#projectFilename')).toHaveValue('Ribbon Fox');
 await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('petscii-graphics-project-v3')).projectName)).toBe('Ribbon Fox');
 await page.locator('#projectPanelRegenerate').click();
 const fresh=await page.locator('#projectPanelName').inputValue();
 expect(fresh).toMatch(/^[a-z]+-[a-z]+$/);
 await expect(page.locator('#projectNameLabel')).toHaveText(fresh);
});

test('the save state follows autosave while the panel is open',async({page})=>{
 await start(page);
 await openPanel(page);
 await expect(page.locator('#projectPanelSave')).toHaveText('Saved on this device');
 await page.evaluate(()=>{Storage.prototype.setItem=function(){throw new Error('full')}});
 await page.locator('#projectPanelName').fill('No Room');
 await expect(page.locator('#projectPanelSave')).toHaveText(/^Not saved/);
 await expect(page.locator('#projectPanelSave')).toHaveAttribute('data-state','failed');
});

test('Open, Text grid and Image to trace each ask for their own kind of file',async({page})=>{
 await start(page);
 for(const [name,accept] of [['Open','.json'],['Text grid','.txt'],['Image to trace','image/']]){
  await openPanel(page);
  const chooser=page.waitForEvent('filechooser');
  await panel(page).getByRole('button',{name,exact:true}).click();
  const picked=await chooser;
  await expect(panel(page)).toBeHidden();
  expect(await picked.element().getAttribute('accept'),name).toContain(accept);
  await picked.setFiles([]);
 }
});

test('Save a copy downloads the editable project, and New starts a fresh one',async({page})=>{
 await start(page);
 await page.evaluate(()=>{Object.defineProperty(navigator,'canShare',{value:()=>false,configurable:true});document.getElementById('shareProject').hidden=true;document.getElementById('saveProject').hidden=false});
 await loadProject(page,project([160,'','',''],2,2,{projectName:'Castle Quest'}));
 await expect(page.locator('#status')).toContainText('Project loaded');
 await openPanel(page);
 const waiting=page.waitForEvent('download');
 await panel(page).getByRole('button',{name:'Save a copy',exact:true}).click();
 const file=await waiting;
 expect(file.suggestedFilename()).toBe('Castle Quest.json');
 const saved=JSON.parse(await contents(file));
 expect(saved.grid).toEqual([160,'','','']);
 expect(saved.projectName).toBe('Castle Quest');
 await openPanel(page);
 await panel(page).getByRole('button',{name:'New',exact:true}).click();
 await expect(page.locator('#status')).toContainText('New project started');
 await expect(page.locator('#dimensions')).toHaveText('16 × 16');
 await expect(page.locator('#projectNameLabel')).not.toHaveText('Castle Quest');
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
