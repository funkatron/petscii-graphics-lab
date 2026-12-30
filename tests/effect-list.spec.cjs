// Animation tray (docs/animation-tray-plan.md): the list of effects, one effect's settings or chooser, steppers,
// direction pads and backdrops. No setting opens a menu.
const {ui,test,expect,download,loadProject,project}=require('./helpers.cjs');
async function openTray(page){
 if(await page.locator('#motionTray').isHidden())await page.locator('#openAnimationSettings').click();
 await expect(page.locator('#motionTray')).toBeVisible();
}
test.beforeEach(async({page})=>{await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();await openTray(page)});
const saved=async page=>JSON.parse(await download(page,'#saveProject')).animation;
const row=(page,name)=>page.locator('#effectList').getByRole('button',{name:new RegExp('^'+name)});
const change=page=>page.getByRole('button',{name:'Change',exact:true}).click();
const back=page=>page.getByRole('button',{name:'Back to settings'}).click();
const title=page=>page.locator('#effectPane').getByRole('heading');
const moving=(animation={})=>project([160,'','',''],4,1,{animation:{effect:'wave',seconds:4,scale:1,background:'dark',...animation}});
const choice=(page,select,value)=>page.locator('[data-choice-for="'+select+'"][data-value="'+value+'"]:visible');
const recents=page=>page.locator('#animationEffectChoices button').evaluateAll(b=>b.map(e=>e.dataset.value));
const DEFAULT_RECENTS=['none','replay','scroll','parallax','wave','starfield','sine-scroll','rotating-cube'];
const wide=page=>{const {width,height}=page.viewportSize();return width>=1000&&width>height};

test('the list shows both kinds, Backdrop and Loop at once, and the chosen kind is remembered',async({page})=>{
 await loadProject(page,moving({colorEffect:'color-wave'}));await openTray(page);
 await expect(row(page,'Movement 1')).toHaveText('Wave rows / columns');await expect(row(page,'Color 1')).toHaveText('Rainbow wave');
 await expect(row(page,'Backdrop')).toContainText('Still');await expect(page.getByRole('group',{name:'Loop duration'})).toContainText('4 s');
 await expect(page.locator('#animationSecondsLabel')).toContainText('All effects');
 const pressed=page.locator('#effectList').getByRole('button',{pressed:true});
 for(const name of ['Color 1','Movement 1']){await row(page,name).click();await expect(pressed).toHaveCount(1);await expect(row(page,name)).toHaveAttribute('aria-pressed','true');await expect(row(page,name)).toBeFocused()}
 await expect(title(page)).toHaveText('Wave rows / columns');
 await row(page,'Color 1').click();await expect(title(page)).toHaveText('Rainbow wave');
 await page.reload();await page.locator('.app[data-ready=true]').waitFor();await openTray(page);
 await expect(row(page,'Color 1')).toHaveAttribute('aria-pressed','true');
});

test('with nothing chosen the chooser is open; Back returns to the settings once something is',async({page})=>{
 await expect(title(page)).toHaveText('Choose a movement');
 await expect(page.getByRole('button',{name:'Back to settings'})).toBeHidden();await expect(page.getByRole('button',{name:'Change',exact:true})).toBeHidden();
 await choice(page,'animationEffect','scroll').click();
 await expect(title(page)).toHaveText('Choose a movement'); // Choices stay open while they are tried.
 await back(page);
 await expect(title(page)).toHaveText('Scroll');await expect(page.getByRole('group',{name:'Scroll direction'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Change',exact:true})).toBeFocused();
 await change(page);await expect(choice(page,'animationEffect','scroll')).toHaveAttribute('aria-pressed','true');
});

test('Remove clears the chosen effect and keeps the focus in the list',async({page})=>{
 await loadProject(page,moving({colorEffect:'color-wave',backgroundEffect:'field'}));await openTray(page);
 for(const [name,after] of [['Movement 1','Movement 1: Still drawing'],['Color 1','Color 1: Original colors'],['Backdrop','Backdrop Still']]){
  await row(page,name).click();await page.getByRole('button',{name:'Remove',exact:true}).click();
  await expect(row(page,name)).toHaveAccessibleName(after);await expect(row(page,name)).toBeFocused();
 }
 expect(await saved(page)).toMatchObject({effect:'none',colorEffect:'none',backgroundEffect:'none'});
});

test('no animation setting is a menu: the tray shows no select',async({page})=>{
 await loadProject(page,moving({colorEffect:'color-wave',backgroundEffect:'field'}));await openTray(page);
 for(const name of ['Movement 1','Color 1','Backdrop']){await row(page,name).click();await expect(page.locator('#motionTray select:visible')).toHaveCount(0);await change(page);await expect(page.locator('#motionTray select:visible')).toHaveCount(0)}
});

test('a stepper raises and lowers a value, stops at the ends, and saves with the project',async({page})=>{
 await loadProject(page,moving());await openTray(page);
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
 await ui(page,'#animationEffect','selectOption','rotating-cube');await back(page);
 const lower=page.getByRole('button',{name:'Camera orbit: lower'});
 await expect(lower).toBeEnabled();await lower.click();
 await expect(page.locator('#cameraOrbit')).toHaveValue('315');
 await page.getByRole('button',{name:'Camera orbit: higher'}).click();
 await expect(page.locator('#cameraOrbit')).toHaveValue('0');
});

test('a direction pad always shows eight arrows; ones a movement cannot use are disabled',async({page})=>{
 await ui(page,'#animationEffect','selectOption','wave');await back(page);
 const pad=page.getByRole('group',{name:'Wave direction'});
 await expect(pad.getByRole('button')).toHaveCount(8);await expect(pad.locator('button:disabled')).toHaveCount(0);
 await pad.getByRole('button',{name:'Up',exact:true}).click();
 await expect(page.locator('#waveDirection')).toHaveValue('up');await expect(pad.getByRole('button',{name:'Up',exact:true})).toHaveAttribute('aria-pressed','true');
 await ui(page,'#animationEffect','selectOption','diagonal-wave');await back(page);
 await expect(pad.getByRole('button')).toHaveCount(8);
 expect(await pad.locator('button:disabled').evaluateAll(b=>b.map(e=>e.dataset.value).sort())).toEqual(['down','left','right','up']);
 await expect(pad.locator('[aria-pressed=true]')).toHaveCount(1);
});

test('Backdrop is chosen with keys: a ramp turns it on and Still turns it off',async({page})=>{
 await loadProject(page,project([160,'','',''],4,1));await openTray(page);await row(page,'Backdrop').click();
 const keys=page.getByRole('group',{name:'Backdrop animation'});
 await expect(keys.locator('[aria-pressed=true]')).toHaveText('Still');
 await expect(page.locator('#fieldWaveOptions')).toBeHidden();
 await keys.getByRole('button',{name:'Plasma field'}).click();
 await expect(page.locator('#backdropEffect')).not.toHaveValue('none');await expect(page.locator('#fieldRamp')).toHaveValue('plasma');
 await expect(keys.locator('[aria-pressed=true]')).toHaveText('Plasma field');
 await expect(row(page,'Backdrop')).toContainText('Plasma field');
 await back(page);
 await expect(page.locator('#fieldWaveOptions')).toBeVisible();
 expect(await saved(page)).toMatchObject({backgroundEffect:'field',fieldRamp:'plasma'});
 await openTray(page);await change(page);
 await keys.getByRole('button',{name:'Still'}).click();
 await expect(page.locator('#backdropEffect')).toHaveValue('none');await expect(keys.locator('[aria-pressed=true]')).toHaveText('Still');
});

test('waveform keys are pictures, and the chosen one is named beside the setting',async({page})=>{
 await loadProject(page,moving());await openTray(page);
 const keys=page.getByRole('group',{name:'Movement waveform'}).getByRole('button');
 await expect(keys).toHaveCount(5);
 for(const key of await keys.all()){await expect(key.locator('svg')).toHaveCount(1);await expect(key).toHaveAccessibleName(/\w{4,}/)}
 await keys.and(page.getByRole('button',{name:'Triangle'})).click();
 await expect(page.locator('#waveShape')).toHaveValue('triangle');await expect(page.locator('#waveOptions .chosen-name')).toHaveText('Triangle');
});

test('Recent movements keep their slots; a movement from another kind takes the oldest slot',async({page})=>{
 expect(await recents(page)).toEqual(DEFAULT_RECENTS);
 await choice(page,'animationEffect','scroll').click();await choice(page,'animationEffect','replay').click();
 expect(await recents(page)).toEqual(DEFAULT_RECENTS); // Picking a key that is shown moves nothing.
 await page.getByRole('button',{name:'Waves',exact:true}).click();
 await page.getByRole('button',{name:'Ripple',exact:true}).click();
 await expect(page.locator('#animationEffect')).toHaveValue('ripple');
 await page.getByRole('button',{name:'Recent',exact:true}).click();
 const after=await recents(page);
 // 'none' was the current movement when the page opened, so the oldest untouched slot is Parallax.
 expect(after).toEqual(DEFAULT_RECENTS.map(value=>value==='parallax'?'ripple':value));
 await expect(choice(page,'animationEffect','ripple')).toHaveAttribute('aria-pressed','true');
 await page.reload();await page.locator('.app[data-ready=true]').waitFor();await openTray(page);
 expect(await recents(page)).toEqual(after);
});

test('the chooser stays open while movements are tried, and its highlight follows the choice',async({page})=>{
 await page.getByRole('button',{name:'Waves',exact:true}).click();
 const list=page.getByRole('group',{name:'Waves',exact:true}),ripple=list.getByRole('button',{name:'Ripple',exact:true}),other=list.locator('button:not([data-value=ripple])').first();
 await other.click();await expect(other).toHaveAttribute('aria-pressed','true');
 await ripple.click();
 await expect(list).toBeVisible();await expect(ripple).toBeFocused();
 await expect(ripple).toHaveAttribute('aria-pressed','true');await expect(other).toHaveAttribute('aria-pressed','false');
 await expect(row(page,'Movement 1')).toHaveText('Ripple');
});

test('the chooser lists every movement once, in kinds, and Escape or a tap in the list returns',async({page})=>{
 await loadProject(page,moving());await openTray(page);await change(page);
 const all=await page.locator('#animationEffect option').evaluateAll(o=>o.map(e=>e.value)),listed=[];
 for(const kind of (await page.locator('#movementKinds button').all()).slice(1)){await kind.click();await expect(kind).toHaveAttribute('aria-pressed','true');listed.push(...await page.locator('#movementKindChoices button').evaluateAll(b=>b.map(e=>e.dataset.value)))}
 expect(listed.slice().sort()).toEqual(all.slice().sort());
 await page.keyboard.press('Escape');
 await expect(title(page)).toHaveText('Wave rows / columns');await expect(page.locator('#motionTray')).toBeVisible();
 await change(page);await row(page,'Movement 1').click();await expect(title(page)).toHaveText('Wave rows / columns');
});

test('a loaded project shows its movement among the recents and its options as controls',async({page})=>{
 await loadProject(page,project([160,'','',''],4,1,{animation:{effect:'perspective-floor',seconds:4,scale:1,background:'dark',depthTravel:'away',floorHorizon:0.25}}));
 await openTray(page);await expect(row(page,'Movement 1')).toHaveText('Perspective floor');
 await change(page);await expect(choice(page,'animationEffect','perspective-floor')).toHaveAttribute('aria-pressed','true');await back(page);
 await expect(choice(page,'depthTravel','away')).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('#floorHorizonChoices output')).toHaveText('1/4');
});

test('every effect fits the tray without scrolling, with 44 px targets, for every movement',async({page})=>{
 test.skip(!wide(page),'Narrow and portrait trays may scroll by design.');
 await loadProject(page,moving({colorEffect:'color-wave',backgroundEffect:'field'}));await openTray(page);
 const check=async label=>{
  const result=await page.evaluate(()=>{const over=id=>{const e=document.getElementById(id);return Math.max(e.scrollHeight-e.clientHeight,e.scrollWidth-e.clientWidth)};return {settings:over('animationDetails'),list:over('effectList'),small:[...document.querySelectorAll('#motionTray button')].filter(b=>b.offsetParent&&(b.offsetWidth<44||b.offsetHeight<44)).map(b=>b.id||b.textContent||b.getAttribute('aria-label'))}});
  expect.soft(result,label).toEqual({settings:0,list:0,small:[]});
 };
 const set=(id,value)=>page.evaluate(([id,value])=>{const select=document.getElementById(id);select.value=value;select.dispatchEvent(new Event('change',{bubbles:true}))},[id,value]);
 const values=id=>page.locator('#'+id+' option').evaluateAll(o=>o.map(e=>e.value));
 for(const value of await values('animationEffect')){await set('animationEffect',value);await check('movement '+value)}
 await change(page);
 for(const kind of await page.locator('#movementKinds button').all()){await kind.click();await check('chooser: '+await kind.textContent())}
 await row(page,'Color 1').click();
 for(const value of await values('animationColor')){await set('animationColor',value);await check('color '+value)}
 await row(page,'Backdrop').click();await check('backdrop');await change(page);await check('backdrop chooser');
});
