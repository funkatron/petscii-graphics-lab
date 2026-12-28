const {expectStatus,test,expect,ui,project,loadProject}=require('./helpers.cjs');
// Raskin review M1/M2: routine stage messages fade, problems persist, the Download
// dialog does not show drawing messages, and device save state reads as a word.
test('routine status fades, problems persist, downloads stay separate, save state has a word',async({page})=>{
 // A fake clock, so the 6-second fade is checked without waiting on the wall clock.
 await page.clock.install();
 await page.setViewportSize({width:1180,height:820});await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();
 const status=page.locator('#status'),{STATUS_FADE_MS}=await page.evaluate(()=>window.PGL_TIMINGS);
 // A problem message (Play on an empty canvas) stays until replaced.
 await ui(page,'#quickPlay');await expectStatus(page,'animationNeedsDrawing');await expect(status).toHaveAttribute('data-status-kind','problem');
 await page.clock.fastForward(STATUS_FADE_MS+1);await expectStatus(page,'animationNeedsDrawing');await expect(status).not.toBeEmpty();
 await loadProject(page,project([160,''],2,1));
 // A routine message (Undo) fades.
 await ui(page,'#undo');await expectStatus(page,'undid');await expect(status).toHaveAttribute('data-status-kind','routine');
 await page.clock.fastForward(STATUS_FADE_MS+1);await expect(status).not.toHaveAttribute('data-status-key');await expect(status).toBeEmpty();
 await ui(page,'#redo');await ui(page,'#downloadOpen');await expect(page.locator('#downloadStatus')).not.toContainText(/Redid|Undid|Ready to draw/);
 await page.keyboard.press('Escape');
 // The save state is a check mark with a name; a failure is spelled out (see the save-mark test below).
 await expect(page.locator('#projectIdentity').getByRole('img',{name:'Saved'})).toBeVisible();
});
// Design system phase 4: every message lives in the top strip, on two lines, and none sits on the picture.
test('the strip shows the last result over the tool hint, and no words sit over the canvas',async({page})=>{
 await page.setViewportSize({width:1180,height:820});await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();
 await loadProject(page,project(Array(16).fill(''),4,4));
 await ui(page,'#tool-fill');
 const canvas=await page.locator('#canvas').boundingBox();
 await page.mouse.click(canvas.x+canvas.width/2,canvas.y+canvas.height/2);
 const result=page.locator('header #status'),hint=page.locator('header #stageHint');
 await expect(result).not.toHaveText('');await expect(hint).toContainText('Fill');
 const [r,h,project_]=await Promise.all([result.boundingBox(),hint.boundingBox(),page.locator('#projectIdentity').boundingBox()]);
 expect(h.y).toBeGreaterThanOrEqual(r.y+r.height-1);
 expect(Math.abs(r.x-h.x)).toBeLessThanOrEqual(1);
 expect(r.x).toBeGreaterThan(project_.x+project_.width);
 expect(await result.evaluate((a,b)=>getComputedStyle(a).color!==getComputedStyle(b).color,await hint.elementHandle())).toBe(true);
 // Nothing with words overlaps the picture.
 const over=await page.evaluate(()=>{const c=document.getElementById('canvas').getBoundingClientRect();return [...document.querySelectorAll('.stage *')].filter(e=>e.id!=='canvas'&&e.children.length===0&&e.textContent.trim()&&e.getClientRects().length).filter(e=>{const r=e.getBoundingClientRect();return r.right>c.left&&r.left<c.right&&r.bottom>c.top&&r.top<c.bottom}).map(e=>e.id||e.className)});
 expect(over).toEqual([]);
 await expect(page.locator('#canvas')).toHaveAttribute('aria-describedby','stageHint');
});
test('the save state is a named check mark, and a failed save is spelled out',async({page})=>{
 await page.setViewportSize({width:1180,height:820});
 await page.addInitScript(()=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(window.__failSaves&&key==='petscii-graphics-project-v3')throw new DOMException('Storage full','QuotaExceededError');return original.call(this,key,value)}});
 await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();
 await loadProject(page,project(Array(16).fill(''),4,4));
 const mark=page.locator('#projectIdentity .save-mark');
 await expect(page.locator('#projectIdentity').getByRole('img',{name:'Saved'})).toBeVisible();
 await expect(mark).toHaveText('');
 await expect(page.locator('#saveStatus')).toHaveAttribute('role','status');
 await expect(page.locator('#saveStatus')).toHaveText('Saved on this device');
 await page.evaluate(()=>{window.__failSaves=true});
 const canvas=await page.locator('#canvas').boundingBox();
 await page.mouse.click(canvas.x+canvas.width/2,canvas.y+canvas.height/2);
 await expect(mark).toHaveText('Not saved');
 await expect(page.locator('#saveStatus')).toHaveText(/Not saved/);
 await expect(page.locator('#saveStatus')).toHaveAttribute('data-state','failed');
 await page.evaluate(()=>{window.__failSaves=false});
 await ui(page,'#undo');
 await expect(page.locator('#projectIdentity').getByRole('img',{name:'Saved'})).toBeVisible();
});
// Upright iPads are 744 to 834 px wide. The view keys once left the message slot 14 px there, so nobody could read it.
test('an upright iPad has room for the last result, with every strip word still showing',async({page})=>{
 // A stopped clock, so the message cannot fade between widths.
 await page.clock.install();
 await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();
 await loadProject(page,project(Array(40*25).fill(160),40,25));
 await ui(page,'#quickPlay');await ui(page,'#motionStop');await expectStatus(page,'animationStopped');
 for(const width of [744,768,820,834]){
  await page.setViewportSize({width,height:1100});
  const status=page.locator('header #status');
  expect(await status.evaluate(node=>node.scrollWidth-node.clientWidth),`message cut short at ${width}px`).toBeLessThanOrEqual(0);
  await expect(page.locator('#commandsButton')).toHaveText('Commands');await expect(page.locator('#commandsButton .commands-word')).toBeVisible();
  await expect(page.locator('#zoomButton .zoom-word')).toBeVisible();
  expect(await page.locator('header').evaluate(node=>node.scrollWidth-node.clientWidth),`strip too wide at ${width}px`).toBeLessThanOrEqual(0);
 }
});
// UI review H4 (28 December 2026): a message that does not fit its slot can be read in full.
test('a cut-off status message opens in full on a tap, and nothing in the strip moves',async({page})=>{
 await page.setViewportSize({width:820,height:1180});await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();
 const messages=page.locator('#stripMessages'),status=page.locator('#status'),whole=page.getByRole('dialog',{name:'Whole message'});
 // Play on an empty canvas leaves a problem message, which stays; it is wider than the portrait strip's slot.
 await ui(page,'#quickPlay');await expectStatus(page,'animationNeedsDrawing');
 await expect(messages).toHaveAttribute('data-cut','');
 const boxes=()=>page.locator('header button:visible').evaluateAll(all=>all.map(e=>{const r=e.getBoundingClientRect();return [e.id,r.x,r.y,r.width,r.height]}));
 const before=await boxes(),words=await status.textContent();
 await messages.click();
 await expect(whole).toBeVisible();await expect(whole).toContainText(words);
 expect(await boxes()).toEqual(before);
 const box=await whole.boundingBox();expect(box.x).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(820);
 await page.keyboard.press('Escape');await expect(whole).toBeHidden();
 // Keyboard: the group takes focus only while something is cut off.
 await messages.focus();await page.keyboard.press('Enter');await expect(whole).toBeVisible();
 await page.locator('#canvas').click({position:{x:5,y:5}});await expect(whole).toBeHidden();
});
test('a message that fits takes no tap',async({page})=>{
 await page.setViewportSize({width:1440,height:900});await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();
 const messages=page.locator('#stripMessages');
 await ui(page,'#quickPlay');await expectStatus(page,'animationNeedsDrawing');
 await expect(messages).not.toHaveAttribute('data-cut');await expect(messages).not.toHaveAttribute('tabindex');
 await messages.click();
 await expect(page.getByRole('dialog',{name:'Whole message'})).toBeHidden();
});
test('while an area is being marked, Escape closes the whole message and marking goes on',async({page})=>{
 // German in portrait: the area bar's hint is wider than its slot.
 await page.setViewportSize({width:820,height:1180});await page.goto('/?lang=de');await page.locator('.app[data-ready=true]').waitFor();
 await loadProject(page,project([160,'','',''],2,2,{animation:{effect:'wave',seconds:4,scale:2,background:'dark'}}));
 await page.locator('#openAnimationSettings').click();await page.locator('#areaPart').click();
 const words=page.locator('#areaBarWords'),whole=page.locator('#messagePopover');
 await expect(page.locator('#areaBar')).toBeVisible();await expect(words).toHaveAttribute('data-cut','');
 await words.click();await expect(whole).toBeVisible();await expect(whole).toContainText(await page.locator('#areaBarHint').textContent());
 await page.keyboard.press('Escape');
 await expect(whole).toBeHidden();await expect(page.locator('#areaBar')).toBeVisible();
});
