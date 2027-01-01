const {gotoApp,expectStatus,test,expect,ui,project,loadProject,download}=require('./helpers.cjs');
const {DEVICES,describeAs}=require('./devices.cjs');
// Raskin review L1: quasimodes end when released, and a two-finger tap undoes.
test('holding Alt picks from the canvas and releasing returns to the previous tool',async({page})=>{
 await gotoApp(page);
 await loadProject(page,project([160,160],2,1,{cellColors:[5,5]}));
 await ui(page,'#tool-line');
 await page.keyboard.down('Alt');
 await expect(page.locator('#tool-picker')).toHaveClass(/active/);
 await page.locator('#canvas').click({position:{x:10,y:10}});
 await expectStatus(page,'pickedGlyphAndInk');await expect(page.locator('#quickInkPalette button[data-ink="5"]')).toHaveAttribute('aria-pressed','true');
 await page.keyboard.up('Alt');
 await expect(page.locator('#tool-line')).toHaveAttribute('aria-pressed','true');
});
test('two-finger tap undoes without leaving a stray cell',async({page,browserName},info)=>{
 await gotoApp(page);
 await loadProject(page,project(['',''],2,1));
 const before=await download(page,'#saveProject');
 const c=await page.locator('#canvas').boundingBox();
 // Paint one cell (one undo step), then two-finger tap.
 await page.mouse.click(c.x+c.width*.25,c.y+c.height*.5);
 const painted=await download(page,'#saveProject');expect(painted).not.toEqual(before);
 await page.evaluate(({x,y})=>{
  const frame=document.getElementById('frame'),canvas=document.getElementById('canvas');
  const fire=(type,id,dx,t)=>canvas.dispatchEvent(new PointerEvent(type,{pointerId:id,pointerType:'touch',isPrimary:id===11,clientX:x+dx,clientY:y,bubbles:true,cancelable:true}));
  fire('pointerdown',11,0);fire('pointerdown',12,40);fire('pointerup',11,0);fire('pointerup',12,40);
 },{x:c.x+c.width*.75,y:c.y+c.height*.5});
 await expect.poll(()=>download(page,'#saveProject')).toEqual(before);
});
test('holding Space and dragging pans a zoomed canvas without drawing',async({page})=>{
 await gotoApp(page,{viewport:{width:1180,height:820}});
 await loadProject(page,project(Array(256).fill(''),16,16));
 const before=await download(page,'#saveProject');
 await ui(page,'#editorZoom','selectOption',await page.locator('#editorZoom option').last().getAttribute('value'));
 const frame=page.locator('#frame');await expect.poll(()=>frame.evaluate(f=>f.scrollWidth>f.clientWidth)).toBe(true);
 const start=await frame.evaluate(f=>[f.scrollLeft,f.scrollTop]);
 const b=await frame.boundingBox();
 // Closing the Commands sheet returns focus to its button, where Space would press it; move focus off it first.
 await page.evaluate(()=>document.activeElement?.blur());await page.locator('#canvas').hover();await page.keyboard.down('Space');
 await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width/2-120,b.y+b.height/2-80,{steps:6});await page.mouse.up();
 await page.keyboard.up('Space');
 const end=await frame.evaluate(f=>[f.scrollLeft,f.scrollTop]);
 expect(end[0]+end[1]).toBeGreaterThan(start[0]+start[1]);
 expect(await download(page,'#saveProject')).toEqual(before);
});

// Raskin review L3/L4: help buttons have a larger touch area; animation summaries use the full width.
test('help buttons have a 40px touch area and animation summaries span their section',async({page})=>{
 await gotoApp(page,{viewport:{width:1180,height:820}});
 const hit=await page.getByRole('button',{name:'Help about drawing and saving'}).evaluate(b=>{const r=b.getBoundingClientRect(),a=getComputedStyle(b,'::after');return r.width-parseFloat(a.left)-parseFloat(a.right)});
 expect(hit).toBeGreaterThanOrEqual(38);
 await ui(page,'#animationEffect','selectOption','scroll');
 await ui(page,'#motionPreview','focus');const note=page.locator('#animationDerivedSummary');await expect(note).toBeVisible();
 // Notes are capped at a readable line length; the note must fill its column up to that cap, not be squeezed into one cell.
 const [n,s,cap]=await note.evaluate(e=>[e.getBoundingClientRect().width,e.parentElement.getBoundingClientRect().width,parseFloat(getComputedStyle(e).maxWidth)||Infinity]);
 expect(n).toBeGreaterThan(Math.min(s,cap)-1);
});

// Both sets of keys work everywhere; the help names only the ones on this device's keyboard.
const APPLE_KEYS=/⌘|⇧|Option/,OTHER_KEYS=/Ctrl|Strg|\bAlt\b/;
const LANGUAGES={
 en:{commands:'Commands',help:'Help about drawing and saving',topic:'Drawing and saving',ctrl:'Ctrl',zoomByTouch:/^Zoom: Pinch/,zoomByMouse:/^Zoom: Choose zoom in the top strip/},
 de:{commands:'Befehle',help:'Hilfe zu Zeichnen und Speichern',topic:'Zeichnen und Speichern',ctrl:'Strg',zoomByTouch:/^Zoom: Ziehe zwei Finger/,zoomByMouse:/^Zoom: Wähle den Zoom in der oberen Leiste/},
};
for(const [language,words] of Object.entries(LANGUAGES))for(const [name,apple] of [['mac',true],['ipadAsMac',true],['windows',false],['linux',false]])
 test(`shortcuts and help name only the keys of this keyboard: ${name}, ${language}`,async({page})=>{
  await describeAs(page,DEVICES[name]);
  await page.goto('/?lang='+language);await page.locator('.app[data-ready=true]').waitFor();
  const absent=apple?OTHER_KEYS:APPLE_KEYS;
  await page.getByRole('button',{name:words.help}).click();
  const help=page.getByRole('dialog',{name:words.topic});
  await expect(help).toContainText(apple?'⌘':words.ctrl);
  await expect(help).not.toContainText(absent);
  await page.keyboard.press('Escape');
  await expect(page.locator('#commandsButton')).toHaveAttribute('title',`${words.commands} (${apple?'⌘K':words.ctrl+'+K'})`);
  await ui(page,'#shortcutsCommand');
  const list=page.locator('#shortcutsForm');
  await expect(list).toBeVisible();
  await expect(list).toContainText(apple?'⌘Z':words.ctrl+'+Z');
  await expect(list).toContainText(apple?'⌘K':words.ctrl+'+K');
  await expect(list).toContainText(apple?'Option':'Alt');
  await expect(list).not.toContainText(absent);
 });

// The controls of this device come first; the others stay listed, for an iPad with a keyboard or a laptop with a touch screen (#383).
const TOUCH_TERMS=['holdOneFingerStill','tapWithTwoFingers','tapWithThreeFingers','pinchOrDragWithTwo'];
const KEYBOARD_TERM_COUNT=5;
for(const [language,words] of Object.entries(LANGUAGES))for(const name of ['mac','windows','ipadAsMac'])
 test(`shortcuts and help lead with the controls of this device: ${name}, ${language}`,async({page},info)=>{
  const {catalogFor}=await import('../i18n/catalog.js');
  const catalog=catalogFor(language).page,touch=catalog['shortcutsForm.touch'],keyboard=catalog['shortcutsForm.keyboardAndMouse'];
  // The iPad projects have a coarse pointer, so there even a computer is used by touch.
  const touchFirst=name==='ipadAsMac'||Boolean(info.project.use.isMobile);
  const headings=touchFirst?[touch,keyboard]:[keyboard,touch];
  await describeAs(page,DEVICES[name]);
  await page.goto('/?lang='+language);await page.locator('.app[data-ready=true]').waitFor();

  await page.getByRole('button',{name:words.help}).click();
  const help=page.getByRole('dialog',{name:words.topic});
  await expect(help.getByRole('heading',{name:new RegExp(`^(${touch}|${keyboard})$`)})).toHaveText(headings);
  await expect(help.getByRole('list',{name:touch}).getByRole('listitem')).toHaveCount(2);
  await expect(help.getByRole('list',{name:keyboard}).getByRole('listitem')).toHaveCount(5);
  const zoom=help.getByRole('listitem').filter({hasText:/^Zoom:/});
  await expect(zoom).toHaveText(touchFirst?words.zoomByTouch:words.zoomByMouse);
  await page.keyboard.press('Escape');

  await ui(page,'#shortcutsCommand');
  const list=page.locator('#shortcutsForm');
  await expect(list.getByRole('heading')).toHaveText(headings);
  await expect(list.getByRole('group',{name:touch}).getByRole('term')).toHaveText(TOUCH_TERMS.map(term=>catalog['shortcutsForm.'+term]));
  await expect(list.getByRole('group',{name:keyboard}).getByRole('term')).toHaveCount(KEYBOARD_TERM_COUNT);
 });

for(const language of Object.keys(LANGUAGES))test(`no shortcut is cut off at the edge of the list: ${language}`,async({page})=>{
 await page.goto('/?lang='+language);await page.locator('.app[data-ready=true]').waitFor();
 await ui(page,'#shortcutsCommand');
 const list=page.locator('#shortcutsForm');
 await expect(list.getByRole('term').first()).toBeVisible();
 expect(await list.evaluate(form=>{
  const edge=form.getBoundingClientRect().right,text=document.createRange();
  return [...form.querySelectorAll('dt,dd')].filter(item=>{text.selectNodeContents(item);return text.getBoundingClientRect().right>edge}).map(item=>item.textContent);
 })).toEqual([]);
});
