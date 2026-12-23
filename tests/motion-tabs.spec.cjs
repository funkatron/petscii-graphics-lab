// Animation tray in tabs (docs/animation-tray-plan.md): tabs, steppers, direction pads, backdrop keys,
// recent movements and All movements. No setting opens a menu.
const {ui,test,expect,download,loadProject,project}=require('./helpers.cjs');
async function openTray(page){
 if(await page.locator('#motionTray').isHidden())await page.locator('#openAnimationSettings').click();
 await expect(page.locator('#motionTray')).toBeVisible();
}
test.beforeEach(async({page})=>{await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();await openTray(page)});
const saved=async page=>JSON.parse(await download(page,'#saveProject')).animation;
const tab=(page,name)=>page.getByRole('tab',{name:new RegExp('^'+name)});
const choice=(page,select,value)=>page.locator('[data-choice-for="'+select+'"][data-value="'+value+'"]:visible');
const recents=page=>page.locator('#animationEffectChoices button').evaluateAll(b=>b.map(e=>e.dataset.value));
const DEFAULT_RECENTS=['none','replay','scroll','parallax','wave','starfield','sine-scroll','rotating-cube'];
const wide=page=>{const {width,height}=page.viewportSize();return width>=1000&&width>height};

test('four tabs show one panel at a time, carry their current value, and the open tab is remembered',async({page})=>{
 await expect(page.getByRole('tab')).toHaveCount(4);
 await expect(tab(page,'Movement')).toHaveAttribute('aria-selected','true');
 await expect(page.getByRole('tabpanel')).toHaveCount(1);
 await expect(tab(page,'Movement')).toContainText('Still drawing');await expect(tab(page,'Color')).toContainText('Still');await expect(tab(page,'Backdrop')).toContainText('Still');
 await tab(page,'Timing').click();
 await expect(page.getByRole('tabpanel',{name:/^Timing/})).toBeVisible();await expect(page.getByRole('tabpanel')).toHaveCount(1);
 await expect(tab(page,'Timing')).toContainText('2 s');
 await page.reload();await page.locator('.app[data-ready=true]').waitFor();await openTray(page);
 await expect(tab(page,'Timing')).toHaveAttribute('aria-selected','true');
});

test('arrow keys move between tabs and only the selected tab is in the Tab order',async({page})=>{
 await tab(page,'Movement').focus();
 await page.keyboard.press('ArrowRight');
 await expect(tab(page,'Color')).toBeFocused();await expect(tab(page,'Color')).toHaveAttribute('aria-selected','true');
 await page.keyboard.press('End');await expect(tab(page,'Backdrop')).toBeFocused();
 await page.keyboard.press('ArrowRight');await expect(tab(page,'Timing')).toBeFocused();
 await page.keyboard.press('ArrowLeft');await expect(tab(page,'Backdrop')).toBeFocused();
 expect(await page.getByRole('tab').evaluateAll(tabs=>tabs.filter(t=>t.tabIndex===0).length)).toBe(1);
});

test('no animation setting is a menu: the tray shows no select',async({page})=>{
 for(const name of ['Timing','Movement','Color','Backdrop']){await tab(page,name).click();await expect(page.locator('#motionTray select:visible')).toHaveCount(0)}
});

test('a stepper raises and lowers a value, stops at the ends, and saves with the project',async({page})=>{
 await loadProject(page,project([160,'','',''],4,1,{animation:{effect:'wave',seconds:4,scale:1,background:'dark'}}));
 await openTray(page);await tab(page,'Timing').click();
 const lower=page.getByRole('button',{name:'Movement cycles per loop: lower'}),higher=page.getByRole('button',{name:'Movement cycles per loop: higher'});
 await expect(lower).toBeDisabled();
 await higher.click();await higher.click();
 await expect(page.locator('#animationCycles')).toHaveValue('3');await expect(page.locator('#animationCyclesChoices output')).toHaveText('3×');
 await lower.click();await expect(page.locator('#animationCycles')).toHaveValue('2');
 expect(await saved(page)).toMatchObject({motionCycles:2});
 await ui(page,'#animationCycles','selectOption','16');
 await expect(higher).toBeDisabled();await expect(page.locator('#animationCyclesChoices output')).toHaveText('16×');
});

test('Camera orbit wraps past its last angle',async({page})=>{
 await ui(page,'#animationEffect','selectOption','rotating-cube');
 const lower=page.getByRole('button',{name:'Camera orbit: lower'});
 await expect(lower).toBeEnabled();await lower.click();
 await expect(page.locator('#cameraOrbit')).toHaveValue('315');
 await page.getByRole('button',{name:'Camera orbit: higher'}).click();
 await expect(page.locator('#cameraOrbit')).toHaveValue('0');
});

test('a direction pad always shows eight arrows; ones a movement cannot use are disabled',async({page})=>{
 await ui(page,'#animationEffect','selectOption','wave');
 const pad=page.getByRole('group',{name:'Wave direction'});
 await expect(pad.getByRole('button')).toHaveCount(8);await expect(pad.locator('button:disabled')).toHaveCount(0);
 await pad.getByRole('button',{name:'Up',exact:true}).click();
 await expect(page.locator('#waveDirection')).toHaveValue('up');await expect(pad.getByRole('button',{name:'Up',exact:true})).toHaveAttribute('aria-pressed','true');
 await ui(page,'#animationEffect','selectOption','diagonal-wave');
 await expect(pad.getByRole('button')).toHaveCount(8);
 expect(await pad.locator('button:disabled').evaluateAll(b=>b.map(e=>e.dataset.value).sort())).toEqual(['down','left','right','up']);
 await expect(pad.locator('[aria-pressed=true]')).toHaveCount(1);
});

test('Backdrop is chosen with keys: a ramp turns it on and Still turns it off',async({page})=>{
 await loadProject(page,project([160,'','',''],4,1));await openTray(page);await tab(page,'Backdrop').click();
 const keys=page.getByRole('group',{name:'Backdrop animation'});
 await expect(keys.locator('[aria-pressed=true]')).toHaveText('Still');
 await expect(page.locator('#fieldWaveOptions')).toBeHidden();
 await keys.getByRole('button',{name:'Plasma field'}).click();
 await expect(page.locator('#backdropEffect')).not.toHaveValue('none');await expect(page.locator('#fieldRamp')).toHaveValue('plasma');
 await expect(keys.locator('[aria-pressed=true]')).toHaveText('Plasma field');
 await expect(tab(page,'Backdrop')).toContainText('Plasma field');
 await expect(page.locator('#fieldWaveOptions')).toBeVisible();
 expect(await saved(page)).toMatchObject({backgroundEffect:'field',fieldRamp:'plasma'});
 await openTray(page);
 await keys.getByRole('button',{name:'Still'}).click();
 await expect(page.locator('#backdropEffect')).toHaveValue('none');await expect(keys.locator('[aria-pressed=true]')).toHaveText('Still');
});

test('waveform keys show a picture and a word',async({page})=>{
 await ui(page,'#animationEffect','selectOption','wave');
 const keys=page.locator('#waveShapeChoices button');
 await expect(keys).toHaveCount(5);
 for(const key of await keys.all()){await expect(key.locator('svg')).toHaveCount(1);expect((await key.textContent()).trim().length).toBeGreaterThan(2)}
 await keys.filter({hasText:'Triangle'}).click();await expect(page.locator('#waveShape')).toHaveValue('triangle');
});

test('Recent movements keep their slots; a movement from All movements takes the oldest slot',async({page})=>{
 expect(await recents(page)).toEqual(DEFAULT_RECENTS);
 await choice(page,'animationEffect','scroll').click();await choice(page,'animationEffect','replay').click();
 expect(await recents(page)).toEqual(DEFAULT_RECENTS); // Picking a key that is shown moves nothing.
 await page.getByRole('button',{name:'All movements'}).click();
 await page.getByRole('button',{name:'Waves',exact:true}).click();
 await page.getByRole('button',{name:'Ripple',exact:true}).click();
 await expect(page.locator('#animationEffect')).toHaveValue('ripple');
 await page.getByRole('button',{name:'Back',exact:true}).click();
 await expect(page.locator('#movementBrowser')).toBeHidden();
 const after=await recents(page);
 expect(after).toHaveLength(8);
 // 'none' was the current movement when the page opened, so the oldest untouched slot is Parallax.
 expect(after).toEqual(DEFAULT_RECENTS.map(value=>value==='parallax'?'ripple':value));
 await expect(choice(page,'animationEffect','ripple')).toHaveAttribute('aria-pressed','true');await expect(choice(page,'animationEffect','ripple')).toBeFocused();
 await page.reload();await page.locator('.app[data-ready=true]').waitFor();await openTray(page);
 expect(await recents(page)).toEqual(after);
});

test('All movements stays open while movements are tried, and its highlight follows the choice',async({page})=>{
 await page.getByRole('button',{name:'All movements'}).click();
 await page.getByRole('button',{name:'Waves',exact:true}).click();
 const list=page.locator('#movementKindChoices'),ripple=list.getByRole('button',{name:'Ripple',exact:true}),other=list.locator('button:not([data-value=ripple])').first();
 await other.click();await expect(other).toHaveAttribute('aria-pressed','true');
 await ripple.click();
 await expect(list).toBeVisible();await expect(ripple).toBeFocused();
 await expect(ripple).toHaveAttribute('aria-pressed','true');await expect(other).toHaveAttribute('aria-pressed','false');
 await expect(tab(page,'Movement')).toContainText('Ripple');
});

test('All movements shows the chosen movement\'s options beside the list, and they work there',async({page})=>{
 await page.getByRole('button',{name:'All movements'}).click();
 const list=page.getByRole('group',{name:'Kinds of movement'}),options=page.getByRole('group',{name:'Scroll direction'});
 await expect(options).toBeHidden();
 await list.getByRole('button',{name:'Basics',exact:true}).click();
 await page.getByRole('group',{name:'Basics',exact:true}).getByRole('button',{name:'Scroll',exact:true}).click();
 await expect(options).toBeVisible();await expect(page.locator('#movementBrowser')).toBeVisible();
 const listBox=await page.locator('#movementBrowser').boundingBox(),optionsBox=await options.boundingBox();
 // Wide trays put the options to the right of the list; narrow ones put them under it.
 if(wide(page))expect(optionsBox.x).toBeGreaterThanOrEqual(listBox.x+listBox.width);
 else expect(optionsBox.y).toBeGreaterThanOrEqual(listBox.y+listBox.height);
 await options.getByRole('button',{name:'Up',exact:true}).click();
 await expect(page.locator('#movementBrowser')).toBeVisible();
 await expect(options.getByRole('button',{name:'Up',exact:true})).toHaveAttribute('aria-pressed','true');
 // Another movement swaps the options without leaving the list.
 await list.getByRole('button',{name:'Effects',exact:true}).click();
 await page.getByRole('group',{name:'Effects',exact:true}).getByRole('button',{name:'Game of Life',exact:true}).click();
 const rule=page.getByRole('group',{name:'Game of Life rule'});
 await expect(options).toBeHidden();await expect(rule).toBeVisible();
 await rule.getByRole('button',{name:/^HighLife/}).click();
 expect(await saved(page)).toMatchObject({effect:'life',lifeRule:'highlife'});
});

test('All movements lists every movement once, in kinds, and Back or Escape returns',async({page})=>{
 const all=await page.locator('#animationEffect option').evaluateAll(o=>o.map(e=>e.value));
 await page.getByRole('button',{name:'All movements'}).click();
 await expect(page.locator('#movementBrowser')).toBeVisible();await expect(page.locator('#animationEffectChoices')).toBeHidden();
 const listed=[];
 for(const kind of await page.locator('#movementKinds button').all()){await kind.click();await expect(kind).toHaveAttribute('aria-pressed','true');listed.push(...await page.locator('#movementKindChoices button').evaluateAll(b=>b.map(e=>e.dataset.value)))}
 expect(listed.slice().sort()).toEqual(all.slice().sort());
 await page.keyboard.press('Escape');
 await expect(page.locator('#movementBrowser')).toBeHidden();await expect(page.locator('#motionTray')).toBeVisible();
 await page.getByRole('button',{name:'All movements'}).click();await page.getByRole('button',{name:'Back',exact:true}).click();
 await expect(page.locator('#movementBrowser')).toBeHidden();await expect(page.locator('#animationEffectChoices')).toBeVisible();
});

test('a loaded project shows its movement among the recents and its options as controls',async({page})=>{
 await loadProject(page,project([160,'','',''],4,1,{animation:{effect:'perspective-floor',seconds:4,scale:1,background:'dark',depthTravel:'away',floorHorizon:0.25}}));
 await openTray(page);
 await expect(choice(page,'animationEffect','perspective-floor')).toHaveAttribute('aria-pressed','true');
 await expect(tab(page,'Movement')).toContainText('Perspective floor');
 await expect(choice(page,'depthTravel','away')).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('#floorHorizonChoices output')).toHaveText('1/4');
});

test('every tab fits the tray without scrolling, with 44 px targets, for every movement',async({page})=>{
 test.skip(!wide(page),'Narrow and portrait trays stack the columns and scroll by design.');
 const check=async label=>{
  const result=await page.evaluate(()=>{const panel=document.querySelector('#motionTray [role=tabpanel]:not([hidden])');return {overflow:Math.max(panel.scrollHeight-panel.clientHeight,panel.scrollWidth-panel.clientWidth),small:[...document.querySelectorAll('#motionTray button')].filter(b=>b.offsetParent&&(b.offsetWidth<44||b.offsetHeight<44)).map(b=>b.id||b.textContent||b.getAttribute('aria-label'))}});
  expect(result,label).toEqual({overflow:0,small:[]});
 };
 const set=(id,value)=>page.evaluate(([id,value])=>{const select=document.getElementById(id);select.value=value;select.dispatchEvent(new Event('change',{bubbles:true}))},[id,value]);
 for(const value of await page.locator('#animationEffect option').evaluateAll(o=>o.map(e=>e.value))){await set('animationEffect',value);await check('movement '+value)}
 await page.getByRole('button',{name:'All movements'}).click();
 for(const kind of await page.locator('#movementKinds button').all()){
  await kind.click();
  for(const movement of await page.locator('#movementKindChoices button').all()){await movement.click();await check('all movements: '+await movement.textContent())}
 }
 await tab(page,'Color').click();
 for(const value of await page.locator('#animationColor option').evaluateAll(o=>o.map(e=>e.value))){await set('animationColor',value);await check('color '+value)}
 await tab(page,'Backdrop').click();await check('backdrop still');
 await page.getByRole('group',{name:'Backdrop animation'}).getByRole('button',{name:'Plasma field'}).click();await check('backdrop plasma');
 await tab(page,'Timing').click();await check('timing');
});
