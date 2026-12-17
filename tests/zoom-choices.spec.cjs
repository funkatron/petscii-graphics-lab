// Design system phase 4: the Fit button replaces the visible zoom select; the select stays the source of truth.
const {test,expect,project,loadProject}=require('./helpers.cjs');
test.beforeEach(async({page})=>{await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();await loadProject(page,project([160],4,4))});
const zoom=page=>page.locator('#frame').evaluate(f=>Number(f.dataset.zoom||1));

test('choosing 200% from the Fit button zooms the canvas and names the zoom on the button',async({page})=>{
 const button=page.getByRole('button',{name:'Canvas zoom: Fit'});
 await expect(button).toHaveAttribute('aria-expanded','false');
 const width=(await page.locator('#canvas').boundingBox()).width;
 await button.click();
 await expect(page.locator('#zoomButton')).toHaveAttribute('aria-expanded','true');
 const choices=page.locator('#zoomPopover');
 await expect(choices.getByRole('button',{name:'Fit',exact:true})).toHaveAttribute('aria-pressed','true');
 await choices.getByRole('button',{name:'200%'}).click();
 await expect(choices).toBeHidden();
 await expect(page.getByRole('button',{name:'Canvas zoom: 200%'})).toBeFocused();
 await expect(page.locator('#zoomButton')).toHaveText('200%');
 expect(await zoom(page)).toBe(2);
 await expect(page.locator('#editorZoom')).toHaveValue('2');
 expect((await page.locator('#canvas').boundingBox()).width).toBeGreaterThan(width*1.9);
 await page.locator('#zoomButton').click();
 await expect(choices.getByRole('button',{name:'200%'})).toHaveAttribute('aria-pressed','true');
 await expect(choices.getByRole('button',{name:'Fit',exact:true})).toHaveAttribute('aria-pressed','false');
});

test('Escape closes the zoom choices, changes nothing and returns focus to the Fit button',async({page})=>{
 await page.locator('#zoomButton').focus();await page.keyboard.press('Enter');
 await expect(page.locator('#zoomPopover')).toBeVisible();
 await page.keyboard.press('Escape');
 await expect(page.locator('#zoomPopover')).toBeHidden();
 await expect(page.locator('#zoomButton')).toBeFocused();
 await expect(page.locator('#zoomButton')).toHaveAttribute('aria-expanded','false');
 expect(await zoom(page)).toBe(1);
});

test('zooming with Ctrl and the wheel updates the Fit button',async({page})=>{
 // A dispatched wheel event, because mobile WebKit has no mouse wheel to drive.
 const box=await page.locator('#frame').boundingBox();
 await page.locator('#frame').dispatchEvent('wheel',{deltaY:-240,ctrlKey:true,clientX:box.x+box.width/2,clientY:box.y+box.height/2,bubbles:true,cancelable:true});
 await expect.poll(()=>zoom(page)).toBeGreaterThan(1);
 const label=Math.round(await zoom(page)*100)+'%';
 await expect(page.locator('#zoomButton')).toHaveText(label);
 await expect(page.locator('#zoomButton')).toHaveAccessibleName('Canvas zoom: '+label);
});

test('the zoom choices open under the Fit button and never move the canvas',async({page})=>{
 const before=await page.locator('#canvas').boundingBox();
 await page.locator('#zoomButton').click();
 // The choices are filled in as the popover opens; measure only once they are on screen.
 await expect(page.locator('#zoomPopover')).toBeVisible();
 await expect(page.locator('#zoomPopover button').first()).toBeVisible();
 const [button,list]=await Promise.all([page.locator('#zoomButton').boundingBox(),page.locator('#zoomPopover').boundingBox()]);
 expect(list.y).toBeGreaterThanOrEqual(button.y+button.height);
 expect(list.x+list.width).toBeLessThanOrEqual(page.viewportSize().width);
 for(const choice of await page.locator('#zoomPopover button').all())expect((await choice.boundingBox()).height).toBeGreaterThanOrEqual(44);
 expect(await page.locator('#canvas').boundingBox()).toEqual(before);
});
