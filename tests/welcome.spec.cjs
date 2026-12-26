// Welcome sheet (#welcomeSheet) and Commands → Open an example.
const fs=require('node:fs');
const path=require('node:path');
const {test,expect,gotoApp,expectStatus,readProjectAutosave,openCommands,project,DEFAULT_CANVAS}=require('./helpers.cjs');

test.use({welcomeSheet:true});

const EXAMPLE_IDS=['game-title-screen','bonfire','demo-screen','gentle-fern','chipmaker'];
const example=id=>JSON.parse(fs.readFileSync(path.join(__dirname,'..','assets','examples',id+'.json'),'utf8'));
const sheet=page=>page.getByRole('dialog',{name:'Welcome to PETSCII Graphics Lab'});
const card=(page,title)=>sheet(page).getByRole('button',{name:'Open the '+title+' example'});
const painted=data=>data.grid.filter(cell=>cell!=='').length;
// A returning visit: a 4 × 2 draft with one painted cell, seeded on the first load only.
async function seedDrawing(page){
 const draft=JSON.stringify(project([81,'','','','','','',''],4,2));
 await page.addInitScript(json=>{if(sessionStorage.getItem('pgl-test-seeded'))return;sessionStorage.setItem('pgl-test-seeded','1');localStorage.setItem('petscii-graphics-project-v3',json)},draft);
}

test('the welcome sheet opens at start with five examples and Start blank',async({page})=>{
 await gotoApp(page);
 await expect(sheet(page)).toBeVisible();
 const titles=['Game title screen','Bonfire','Intro screen','Checkerboard wipe','Chipmaker'];
 for(const title of titles)await expect(card(page,title)).toBeVisible();
 // On tablets and desktops the examples share one row, and the sheet shows whole without scrolling.
 if(page.viewportSize().width>760){
  const tops=await Promise.all(titles.map(async title=>Math.round((await card(page,title).boundingBox()).y)));
  expect(new Set(tops).size).toBe(1);
  expect(await sheet(page).evaluate(dialog=>dialog.scrollHeight<=dialog.clientHeight)).toBe(true);
 }
 // A blank first visit has nothing to keep, so Start blank is the one way on and has focus.
 await expect(sheet(page).getByRole('button',{name:'Keep drawing'})).toBeHidden();
 const blank=sheet(page).getByRole('button',{name:/Start blank/});
 await expect(blank).toBeFocused();
 await expect(blank).toContainText(DEFAULT_CANVAS.columns+' × '+DEFAULT_CANVAS.rows);
 await blank.click();
 await expect(sheet(page)).toBeHidden();
 await expect.poll(async()=>{const d=await readProjectAutosave(page);return [d.columns,d.rows,painted(d)]}).toEqual([DEFAULT_CANVAS.columns,DEFAULT_CANVAS.rows,0]);
});

test('every example thumbnail loads',async({page})=>{
 await gotoApp(page);
 const images=sheet(page).locator('img');
 await expect(images).toHaveCount(EXAMPLE_IDS.length);
 for(const image of await images.all())await expect.poll(()=>image.evaluate(img=>img.complete&&img.naturalWidth)).toBe(400);
});

test('the sheet keeps showing at start until it is turned off, and Settings turns it back on',async({page})=>{
 await gotoApp(page);
 await expect(sheet(page)).toBeVisible();
 await page.keyboard.press('Escape');
 await expect(sheet(page)).toBeHidden();
 await page.reload();await page.locator('.app[data-ready=true]').waitFor();
 await expect(sheet(page)).toBeVisible();
 await sheet(page).getByRole('checkbox',{name:'Don’t show this when the app starts'}).check();
 await page.keyboard.press('Escape');
 await page.reload();await page.locator('.app[data-ready=true]').waitFor();
 await expect(sheet(page)).toBeHidden();
 await openCommands(page);
 const setting=page.getByRole('checkbox',{name:'Welcome sheet at start'});
 await expect(setting).not.toBeChecked();
 await setting.check();
 await page.reload();await page.locator('.app[data-ready=true]').waitFor();
 await expect(sheet(page)).toBeVisible();
});

for(const [id,title] of [['game-title-screen','Game title screen'],['chipmaker','Chipmaker']]){
 test(`tapping ${title} opens that project and plays it`,async({page})=>{
  const expected=example(id);
  await gotoApp(page);
  await card(page,title).click();
  await expect(sheet(page)).toBeHidden();
  await expectStatus(page,'exampleOpened',{title});
  await expect(page.locator('#quickPlay')).toHaveAttribute('aria-pressed','true');
  await expect.poll(async()=>{const d=await readProjectAutosave(page);return {machine:d.machine,columns:d.columns,rows:d.rows,grid:d.grid,effect:d.animation.effect}})
   .toEqual({machine:expected.machine,columns:expected.columns,rows:expected.rows,grid:expected.grid,effect:expected.animation.effect});
 });
}

test('an example replaces a returning drawing only after a confirm, and Undo brings it back',async({page})=>{
 await seedDrawing(page);
 await gotoApp(page);
 await expect(sheet(page).getByRole('button',{name:'Keep drawing'})).toBeFocused();
 const prompts=[];page.on('dialog',dialog=>{prompts.push(dialog.type());dialog.accept()});
 await card(page,'Bonfire').click();
 await expectStatus(page,'exampleOpened',{title:'Bonfire'});
 expect(prompts).toEqual(['confirm']);
 await expect.poll(async()=>(await readProjectAutosave(page)).columns).toBe(example('bonfire').columns);
 await page.getByRole('button',{name:'Undo'}).click();
 await expect.poll(async()=>{const d=await readProjectAutosave(page);return [d.columns,d.rows,d.grid[0]]}).toEqual([4,2,81]);
});

test('Keep drawing leaves a returning drawing as it was',async({page})=>{
 await seedDrawing(page);
 await gotoApp(page);
 await sheet(page).getByRole('button',{name:'Keep drawing'}).click();
 await expect(sheet(page)).toBeHidden();
 await expect.poll(async()=>{const d=await readProjectAutosave(page);return [d.columns,d.rows,d.grid[0]]}).toEqual([4,2,81]);
});

test('Commands → Open an example lists the examples and opens one',async({page})=>{
 await gotoApp(page);
 await sheet(page).getByRole('button',{name:'Commands → Open an example'}).click();
 await expect(sheet(page)).toBeHidden();
 const commands=page.getByRole('dialog',{name:'Commands'});
 await expect(commands.getByRole('button',{name:'Open an example'})).toHaveAttribute('aria-expanded','true');
 const list=commands.getByRole('group',{name:'Examples'});
 await expect(list.getByRole('button')).toHaveCount(EXAMPLE_IDS.length);
 await list.getByRole('button',{name:'Open the Checkerboard wipe example'}).click();
 await expect(commands).toBeHidden();
 await expectStatus(page,'exampleOpened',{title:'Checkerboard wipe'});
 await expect.poll(async()=>{const d=await readProjectAutosave(page);return [d.machine,d.animation.effect]}).toEqual(['c128','wipe']);
});

test('an example that cannot be read leaves the drawing alone and says why',async({page})=>{
 await page.route('**/assets/examples/bonfire.json',route=>route.fulfill({status:404,body:'missing'}));
 await gotoApp(page);
 await card(page,'Bonfire').click();
 await expectStatus(page,'exampleOpenFailed');
 await expect(sheet(page)).toBeVisible();
 await expect(sheet(page).getByRole('status')).toContainText('404');
 await expect.poll(async()=>painted(await readProjectAutosave(page))).toBe(0);
});
