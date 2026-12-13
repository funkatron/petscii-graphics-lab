const {test,expect,ui,loadProject,project,download}=require('./helpers.cjs');
// Redesign phase 6 spike: opt-in monitor that plays while the canvas stays editable.
const monitorPixels=page=>page.locator('#motionMonitorCanvas').evaluate(c=>Array.from(c.getContext('2d').getImageData(0,0,c.width,c.height).data).join(','));

test('without the switch, no monitor loads',async({page})=>{
 await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();
 await expect(page.locator('#motionMonitorSpike')).toHaveCount(0);
});

test('the monitor animates while drawing stays live and one stroke is one Undo step',async({page})=>{
 await page.goto('/?monitorSpike=1');await page.locator('.app[data-ready=true]').waitFor();
 await loadProject(page,project([160,'',160,'',160,'',160,''],4,2));
 await ui(page,'#animationEffect','selectOption','scroll');await ui(page,'#animationSeconds','selectOption','1');
 const monitor=page.locator('#motionMonitorCanvas');
 await expect(monitor).toBeVisible();
 await expect(monitor).toHaveAttribute('width','32');await expect(monitor).toHaveAttribute('height','16');
 // Scrolling art: the monitor picture changes over time.
 const first=await monitorPixels(page);
 await expect.poll(()=>monitorPixels(page)).not.toBe(first);
 await expect(page.locator('#motionMonitorReadout')).toContainText('needed');
 // Draw a stroke on the editable canvas: the tools are not locked, and Undo removes the whole stroke.
 const before=JSON.parse(await download(page,'#saveProject'));
 const box=await page.locator('#canvas').boundingBox();
 await page.mouse.move(box.x+box.width*.4,box.y+box.height*.75);await page.mouse.down();
 await page.mouse.move(box.x+box.width*.9,box.y+box.height*.75,{steps:5});await page.mouse.up();
 const after=JSON.parse(await download(page,'#saveProject'));
 expect(after.grid.slice(4)).not.toEqual(before.grid.slice(4));
 await expect(page.locator('#paint')).toBeEnabled();
 await ui(page,'#undo');
 expect(JSON.parse(await download(page,'#saveProject')).grid).toEqual(before.grid);
 // Pause stops the monitor.
 await page.locator('#motionMonitorPause').click();
 await expect(page.locator('#motionMonitorPause')).toHaveAttribute('aria-pressed','true');
 const paused=await monitorPixels(page);
 await page.waitForFunction(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
 expect(await monitorPixels(page)).toBe(paused);
});
