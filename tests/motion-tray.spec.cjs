// The Motion tray holds the animation settings for one effect at a time (see effect-list.spec.cjs), with warnings under the monitor.
const {expectStatus,ui,test,expect,download,loadProject,project}=require('./helpers.cjs');
test.beforeEach(async({page})=>{await page.goto('/');await page.locator('.app[data-ready=true]').waitFor()});
const grid=async page=>JSON.parse(await download(page,'#saveProject')).grid;
const saved=async page=>JSON.parse(await download(page,'#saveProject')).animation;
const choice=(page,select,value)=>page.locator('[data-choice-for="'+select+'"][data-value="'+value+'"]');
const box=async(page,selector)=>page.locator(selector).boundingBox();
async function openTray(page){
 if(await page.locator('#motionTray').isHidden())await page.locator('#openAnimationSettings').click();
 await expect(page.locator('#motionTray')).toBeVisible();
}

test('the Animation key opens the tray over the stage without moving the canvas, and Close returns focus',async({page})=>{
 const before=await box(page,'#canvas');
 await page.locator('#openAnimationSettings').click();
 await expect(page.locator('#motionTray')).toBeVisible();await expect(page.locator('#openAnimationSettings')).toHaveAttribute('aria-expanded','true');
 expect(await box(page,'#canvas')).toEqual(before);
 // The tray rises from the bottom of the stage (the dock in landscape, the tool row in portrait) across its width.
 const tray=await box(page,'#motionTray'),stage=await box(page,'.stage');
 expect(Math.abs(tray.y+tray.height-(stage.y+stage.height))).toBeLessThan(2);expect(Math.abs(tray.width-stage.width)).toBeLessThan(2);
 await page.locator('#motionTrayClose').click();
 await expect(page.locator('#motionTray')).toBeHidden();await expect(page.locator('#openAnimationSettings')).toBeFocused();
 await expect(page.locator('#openAnimationSettings')).toHaveAttribute('aria-expanded','false');
});

test('choice buttons set the backing select, show one pressed choice and save with the project',async({page})=>{
 await loadProject(page,project([160,'','',''],4,1,{selectedGlyph:160}));await openTray(page);
 await ui(page,'#animationSeconds','selectOption','4');
 await expect(page.locator('#animationSeconds')).toHaveValue('4');
 await expect(page.locator('#animationSecondsChoices output')).toHaveText('4 s');
 await ui(page,'#animationEffect','selectOption','scroll');
 await expect(page.locator('#animationEffectChoices [aria-pressed=true]')).toHaveCount(1);
 await expect(page.locator('#animationEffect')).toHaveValue('scroll');await page.getByRole('button',{name:'Back to settings'}).click();await expect(page.locator('#scrollOptions')).toBeVisible();
 // Direction buttons are arrows named by their direction.
 await page.getByRole('button',{name:'Up',exact:true}).click();await expect(page.locator('#scrollDirection')).toHaveValue('up');
 await ui(page,'#animationColor','selectOption','color-cycle');
 await expect(page.locator('#animationColor')).toHaveValue('color-cycle');
 await expect(page.locator('#motionTray')).toBeVisible(); // Choices apply at once and keep the tray open.
 expect(await saved(page)).toMatchObject({seconds:4,effect:'scroll-y',colorEffect:'color-cycle'});
});

test('a movement that is not under Recent is chosen from its kind and then has a pressed key',async({page})=>{
 await openTray(page);
 await ui(page,'#animationEffect','selectOption','ripple');
 await expect(page.locator('#animationEffect')).toHaveValue('ripple');
 await expect(page.locator('#animationEffectChoices [aria-pressed=true]')).toHaveCount(1);await expect(page.locator('#animationEffectChoices [aria-pressed=true]')).toHaveText('Ripple');
 await ui(page,'#animationEffect','selectOption','wave');
 await expect(page.locator('#animationEffect')).toHaveValue('wave');await expect(page.locator('#movementKindChoices').or(page.locator('#animationEffectChoices')).locator('visible=true').locator('[aria-pressed=true]')).toHaveText('Wave rows / columns');
});

test('choices follow loaded projects and machine-specific color lists',async({page})=>{
 await loadProject(page,project([160,'','',''],4,1,{animation:{effect:'none',colorEffect:'plasma',seconds:8,scale:1,background:'dark'}}));await openTray(page);
 await expect(page.locator('#animationSecondsChoices output')).toHaveText('8 s');
 await expect(choice(page,'animationColor','plasma')).toHaveAttribute('aria-pressed','true');
 const values=()=>page.locator('#animationColorChoices button').evaluateAll(b=>b.map(e=>e.dataset.value));
 const vic=await values();
 page.on('dialog',d=>d.accept()); // Switching machines with artwork asks first.
 await ui(page,'#workspaceMachine','selectOption','plus4');await openTray(page);
 // Plus/4 has its own color effects; the buttons are rebuilt from the select's new options.
 const ted=await values();
 expect(ted).toEqual(await page.locator('#animationColor option').evaluateAll(o=>o.map(e=>e.value)));
 expect(ted).not.toEqual(vic);
});

test('an outside tap closes the unpinned tray; a tap on the picture only closes it',async({page})=>{
 await loadProject(page,project(['','','',''],4,1,{selectedGlyph:160}));await openTray(page);
 // Tap near the top of the picture: the open tray covers the lower part of the stage.
 const c=await box(page,'#canvas');await page.mouse.click(c.x+c.width/8,c.y+c.height/8);
 await expect(page.locator('#motionTray')).toBeHidden();expect(await grid(page)).toEqual(['','','','']);
});

test('one tray at a time: the glyph tray and the Motion tray close each other',async({page})=>{
 await openTray(page);await page.locator('#glyphToggle').click();
 await expect(page.locator('#glyphPicker')).toBeVisible();await expect(page.locator('#motionTray')).toBeHidden();
 await page.locator('#openAnimationSettings').click();
 await expect(page.locator('#motionTray')).toBeVisible();await expect(page.locator('#glyphPicker')).toBeHidden();
});

test('Pin gives the tray its own row, the picture refits above it, and the choice is remembered',async({page})=>{
 await openTray(page);await page.locator('#motionPin').click();
 await expect(page.locator('#motionPin')).toHaveAttribute('aria-pressed','true');
 await expect.poll(async()=>{const c=await box(page,'#canvas'),t=await box(page,'#motionTray');return c.y+c.height<=t.y+1}).toBe(true);
 // A pinned tray stays open while drawing.
 const c=await box(page,'#canvas');await page.mouse.click(c.x+c.width/2,c.y+c.height/2);await expect(page.locator('#motionTray')).toBeVisible();
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('petscii-workspace-prefs')).motionPinned)).toBe(true);
 await page.reload();await page.locator('.app[data-ready=true]').waitFor();await openTray(page);
 await expect(page.locator('#motionPin')).toHaveAttribute('aria-pressed','true');
});

test('the monitor rises above an open, unpinned tray and keeps playing while choices change',async({page})=>{
 await loadProject(page,project([160,'','',''],4,1,{animation:{effect:'scroll-x',seconds:1,scale:1,background:'dark'}}));
 await ui(page,'#quickPlay');await openTray(page);
 const m=await box(page,'#motionMonitor'),t=await box(page,'#motionTray');expect(m.y+m.height).toBeLessThanOrEqual(t.y);
 await ui(page,'#animationSeconds','selectOption','2');
 await expect(page.locator('#quickPlay')).toHaveAttribute('aria-pressed','true');await expect(page.locator('#motionMonitor')).toBeVisible();
});

test('a setting that cannot play keeps the monitor open with the warning under it, and fixing it resumes',async({page})=>{
 await loadProject(page,project([160,'','',''],4,1,{animation:{effect:'wave',colorEffect:'none',motionCycles:16,seconds:4,scale:1,background:'dark'}}));
 await ui(page,'#quickPlay');await openTray(page);
 await ui(page,'#animationSeconds','selectOption','0.5');
 const warning=page.locator('#motionWarning');
 await expect(warning).toBeVisible();await expect(warning).toContainText('Increase Loop or lower Speed');
 await expect(page.locator('#motionMonitor')).toBeVisible();await expect(page.locator('#quickPlay')).toBeDisabled();
 await expectStatus(page,'animationPaused');
 await ui(page,'#animationSeconds','selectOption','4');
 await expect(warning).toBeHidden();await expect(page.locator('#quickPlay')).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('#motionMonitorCanvas')).not.toHaveAttribute('data-animation-frame','');
});
