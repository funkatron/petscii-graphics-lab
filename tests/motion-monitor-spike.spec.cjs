const {test,expect,ui,loadProject,project,download}=require('./helpers.cjs');
// Redesign phase 6 spike: opt-in monitor that plays while the canvas stays editable.
const monitorPixels=page=>page.locator('#motionMonitorCanvas').evaluate(c=>Array.from(c.getContext('2d').getImageData(0,0,c.width,c.height).data).join(','));

test('without the switch, no monitor loads',async({page})=>{
 await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();
 await expect(page.locator('#motionMonitorSpike')).toHaveCount(0);
});

test('the monitor animates while drawing stays live and one stroke is one Undo step',async({page})=>{
 await page.goto('/?monitorSpike=1');await page.locator('.app[data-ready=true]').waitFor();
 // One glyph in one corner, so a scroll in any direction changes the picture.
 await loadProject(page,project([160,'','','','','','',''],4,2));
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

test('Copy results reports the build, device, picture and how it was drawn',async({page,context,browserName})=>{
 test.skip(browserName!=='chromium','Clipboard reads need Chromium permissions');
 await context.grantPermissions(['clipboard-read','clipboard-write']);
 await page.goto('/?monitorSpike=1');await page.locator('.app[data-ready=true]').waitFor();
 await loadProject(page,project([160,'',160,''],2,2));
 await ui(page,'#animationEffect','selectOption','scroll');
 const box=await page.locator('#canvas').boundingBox();
 await page.mouse.move(box.x+5,box.y+5);await page.mouse.down();await page.mouse.move(box.x+box.width-5,box.y+box.height-5,{steps:6});await page.mouse.up();
 await page.locator('#motionMonitorCopy').click();
 await expect(page.locator('#motionMonitorReadout')).toContainText('Copied.');
 const {APP_VERSION}=await import('../app-version.js');
 const text=await page.evaluate(()=>navigator.clipboard.readText());
 expect(text).toContain('App '+APP_VERSION+' · build not published');
 expect(text).toMatch(/Picture 2 × 2 · C64 · Pepto · Movement Scroll/);
 expect(text).toMatch(/Drawn with mouse \(\d+ moves\)/);
 expect(text).toMatch(/Screen \d+ × \d+ at [\d.]+× · window \d+ × \d+/);
 expect(text).toContain('Monitor ');
 expect(text).toContain('Browser string Mozilla/');
});

test('the monitor can be hidden and shown again, and keeps playing hidden',async({page})=>{
 await page.goto('/?monitorSpike=1');await page.locator('.app[data-ready=true]').waitFor();
 await page.locator('#motionMonitorHide').click();
 await expect(page.locator('#motionMonitorSpike')).toBeHidden();
 await expect(page.locator('#motionMonitorShow')).toBeFocused();
 await page.locator('#motionMonitorShow').click();
 await expect(page.locator('#motionMonitorSpike')).toBeVisible();
 await expect(page.locator('#motionMonitorShow')).toBeHidden();
 await expect(page.locator('#motionMonitorHide')).toBeFocused();
});

test('stroke lag is still reported after drawing stops',async({page})=>{
 await page.goto('/?monitorSpike=1');await page.locator('.app[data-ready=true]').waitFor();
 const box=await page.locator('#canvas').boundingBox();
 await page.mouse.move(box.x+5,box.y+5);await page.mouse.down();await page.mouse.move(box.x+box.width-5,box.y+box.height-5,{steps:12});await page.mouse.up();
 // Longer than the 2-second window of the other readings.
 await page.waitForFunction(()=>new Promise(r=>setTimeout(()=>r(true),2600)));
 await expect(page.locator('#motionMonitorReadout')).toContainText(/While drawing \(last 30 s\): stroke lag \d+ ms \(worst \d+\) · longest pause [1-9]\d* ms/);
});

// Native controls follow the interface look, so selects in light themes are drawn light.
test('the page color scheme matches the interface theme',async({page})=>{
 await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();
 await expect.poll(()=>page.evaluate(()=>document.documentElement.style.colorScheme)).toBe('light');
 await ui(page,'#workspaceMachine','selectOption','plus4');
 await expect.poll(()=>page.evaluate(()=>document.documentElement.style.colorScheme)).toBe('dark');
 await ui(page,'#workspaceMachine','selectOption','c64');
 await ui(page,'#interfaceTheme','selectOption','dark');
 await expect.poll(()=>page.evaluate(()=>document.documentElement.style.colorScheme)).toBe('dark');
});
