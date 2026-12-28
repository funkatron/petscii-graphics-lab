const {test,expect,loadProject,project}=require('./helpers.cjs');
const {THEMES,rgb,openTheme}=require('./theme-helpers.cjs');

for(const id of Object.keys(THEMES)){
 test('theme '+id+' carries the design-system tokens and marks the current tool with the accent',async({page})=>{
  const theme=await openTheme(page,id);
  const tokens=await page.evaluate(()=>{
   const style=getComputedStyle(document.documentElement);
   const read=name=>style.getPropertyValue(name).trim();
   return {accent:read('--accent'),panel:read('--bg-panel'),dock:read('--bg-dock'),controlOn:read('--bg-control-on'),textOn:read('--text-on')};
  });
  expect(tokens).toEqual({accent:theme.accent,panel:theme.panel,dock:theme.dock,controlOn:theme.controlOn,textOn:theme.textOn});
  await expect(page.locator('#toolRail').getByRole('button',{pressed:true})).toHaveCSS('background-color',rgb(theme.accent));
 });
}

// The accent means "live now": the tool in hand, and Play while the animation plays. Nothing else is filled with it.
const accentFilled=(page,scope,accent)=>page.locator(scope).locator('*:visible').evaluateAll((all,accent)=>all.filter(e=>{
 const bar=getComputedStyle(e,'::before');
 return getComputedStyle(e).backgroundColor===accent||(bar.content!=='none'&&bar.backgroundColor===accent);
}).map(e=>e.id||e.className),accent);
test('the accent marks only the tool in hand, and Play while it plays',async({page})=>{
 const theme=await openTheme(page,'c64c'),accent=rgb(theme.accent);
 await loadProject(page,project([160,'','',''],2,2));
 expect(await accentFilled(page,'.app',accent)).toEqual(['paint']);
 await page.locator('#openAnimationSettings').click();
 await expect(page.locator('#motionTray')).toBeVisible();
 expect(await accentFilled(page,'.app',accent)).toEqual(['paint']);
 await page.locator('#quickPlay').click();
 await expect(page.locator('#quickPlay')).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('#quickPlay')).toHaveCSS('background-color',accent);
 expect(await accentFilled(page,'.app',accent)).toEqual(expect.arrayContaining(['quickPlay','paint']));
 expect(await accentFilled(page,'.app',accent)).toHaveLength(2);
 await page.locator('#quickPlay').click();
 await expect(page.locator('#quickPlay')).not.toHaveCSS('background-color',accent);
 await page.locator('#glyphToggle').click();
 await expect(page.locator('#glyphPicker')).toBeVisible();
 expect(await accentFilled(page,'.app',accent)).toEqual(['paint']);
});

const FLAT_CONTROLS=['#commandsButton','#undo','#paint','#tool-fill','#brushGlyphKey','#openAnimationSettings'];
for(const id of ['c64c','dark']){
 test('theme '+id+' controls carry no border or shadow; fill alone shows the role',async({page})=>{
  await openTheme(page,id);
  for(const selector of FLAT_CONTROLS){
   const control=page.locator(selector);
   await expect(control,selector).toHaveCSS('border-top-width','0px');
   await expect(control,selector).toHaveCSS('box-shadow','none');
  }
  await page.locator('#glyphToggle').click();
  const tab=page.locator('#glyphFamilyTabs [role=tab]:not([aria-selected=true])').first();
  await expect(tab).toHaveCSS('border-top-width','0px');
  await expect(tab).toHaveCSS('box-shadow','none');
 });

 test('theme '+id+' toggles that are on take the on fill, and focus shows a 2px outline',async({page})=>{
  const theme=await openTheme(page,id);
  const grid=page.locator('label',{has:page.locator('#centerGuides')});
  if(!await page.locator('#centerGuides').isChecked())await page.locator('#centerGuides').check({force:true});
  await expect(grid).toHaveCSS('background-color',rgb(theme.controlOn));
  await expect(grid).toHaveCSS('color',rgb(theme.textOn));
  await page.locator('#symmetrySummary').click();
  await page.locator('#sym').selectOption('horizontal');
  await page.keyboard.press('Escape');
  const symmetry=page.locator('#symmetrySummary');
  await expect(symmetry).toHaveCSS('background-color',rgb(theme.controlOn));
  await expect(symmetry).toHaveCSS('color',rgb(theme.textOn));
  await page.locator('#commandsButton').focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  await expect(page.locator('#commandsButton')).toHaveCSS('outline-width','2px');
 });
}

test('interface text is set in self-hosted IBM Plex with slightly tightened spacing',async({page})=>{
 const fontRequests=[];
 page.on('request',request=>{if(request.resourceType()==='font')fontRequests.push(new URL(request.url()))});
 await openTheme(page,'c64c');
 await page.evaluate(()=>document.fonts.ready);
 expect(await page.evaluate(()=>document.fonts.check('500 12px "IBM Plex Sans"'))).toBe(true);
 expect(await page.evaluate(()=>getComputedStyle(document.querySelector('#commandsButton')).fontFamily)).toContain('IBM Plex Sans');
 // The root sets the spacing in em and every control inherits the result, so it follows the root size, not the button's.
 const rootSize=parseFloat(await page.evaluate(()=>getComputedStyle(document.documentElement).fontSize));
 const spacing=parseFloat(await page.locator('#commandsButton').evaluate(e=>getComputedStyle(e).letterSpacing));
 expect(spacing).toBeCloseTo(-0.01*rootSize,2);
 expect(fontRequests.length).toBeGreaterThan(0);
 for(const url of fontRequests)expect(url.host,'fonts come from the app itself').toBe(new URL(page.url()).host);
});

for(const id of Object.keys(THEMES)){
 test(`${id}: an unpinned tray lets the picture show through, and its words stay readable over any artwork`,async({page})=>{
  await openTheme(page,id);
  for(const [key,tray,pin] of [['#openAnimationSettings','#motionTray','#motionPin'],['#glyphToggle','#glyphPicker','#glyphPin']]){
   await page.locator(key).click();await expect(page.locator(tray)).toBeVisible();
   // The glyph tray starts pinned in portrait.
   if(await page.locator(pin).getAttribute('aria-pressed')==='true')await page.locator(pin).click();
   const measure=()=>page.locator(tray).evaluate(root=>{
    const c=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
    const over=(under,layers)=>{c.globalAlpha=1;for(const color of [under,...layers]){c.fillStyle=color;c.fillRect(0,0,1,1)}return [...c.getImageData(0,0,1,1).data].slice(0,3)};
    const lum=rgb=>rgb.map(v=>v/255).map(v=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);
    const ratio=(a,b)=>{const [x,y]=[lum(a),lum(b)].sort((p,q)=>q-p);return (x+.05)/(y+.05)};
    // Every fill between a word and the picture, bottom first.
    const fills=e=>{const list=[];for(let p=e;p;p=p.parentElement){list.unshift(getComputedStyle(p).backgroundColor);if(p===root)break}return list};
    let worst=Infinity,shows=0;
    for(const e of root.querySelectorAll('h2,h3,label,p,button,span,output')){
     if(!e.checkVisibility()||e.closest('.glyph,:disabled')||![...e.childNodes].some(n=>n.nodeType===3&&n.data.trim()))continue;
     const layers=fills(e),black=over('#000',layers),white=over('#fff',layers),color=over('#000',[getComputedStyle(e).color]);
     worst=Math.min(worst,ratio(color,black),ratio(color,white));
     shows=Math.max(shows,...white.map((v,i)=>v-black[i]));
    }
    return {worst,shows};
   });
   await expect.poll(async()=>(await measure()).shows,{message:tray+' shows the picture'}).toBeGreaterThan(25);
   expect((await measure()).worst,tray+' words').toBeGreaterThanOrEqual(4.5);
   // Pinned, the tray has its own row with no picture under it, so it is solid.
   await page.locator(pin).click();await expect.poll(async()=>(await measure()).shows,{message:tray+' pinned'}).toBe(0);
   await page.locator(pin).click();
  }
 });
}
// One look for "cannot be used now": half strength, in the control's own colors. Empty recent-glyph slots and the
// monitor picture are not controls waiting to be used, so they are left out.
const unavailable=page=>page.evaluate(()=>{
 const strength=e=>{let o=1;for(let p=e;p;p=p.parentElement)o*=parseFloat(getComputedStyle(p).opacity);return Math.round(o*100)/100};
 const found={};
 for(const e of document.querySelectorAll('button:disabled,button[aria-disabled=true],.tool-slot-inactive')){
  if(!e.checkVisibility({visibilityProperty:true})||e.matches('.recent-glyph,#motionMonitorButton')||e.parentElement.closest('[inert]'))continue;
  if(e.parentElement.closest('.tool-slot-inactive'))continue;
  found[e.id||e.getAttribute('aria-label')||e.textContent.trim()||e.className]=strength(e);
 }
 return found;
});
test('every control that cannot be used now is dimmed the same way',async({page})=>{
 await openTheme(page,'c64c');
 await loadProject(page,project([160,'','',''],2,2,{animation:{effect:'wave',seconds:4,scale:2,background:'dark'}}));
 const seen={};
 const collect=async()=>Object.assign(seen,await unavailable(page));
 await page.locator('#tool-select').click();await collect();            // Redo, Symmetry
 await page.locator('#paint').click();
 await page.locator('#openAnimationSettings').click();await expect(page.locator('#motionTray')).toBeVisible();await collect(); // Edit area, arrows the wave cannot use
 await page.locator('#motionTrayClose').click();
 await page.locator('#commandsButton').click();await expect(page.locator('#commandSheet')).toBeVisible();await collect();     // rows that wait for something
 for(const name of ['redo','symmetryMenu','areaChange','downloadKeptDraft','screenLook-choice-monitor'])expect(Object.keys(seen),name).toContain(name);
 expect(Object.entries(seen).filter(([,strength])=>strength!==.5)).toEqual([]);
});
test('each Download tab has one start button, in the text color',async({page})=>{
 await openTheme(page,'c64c');
 await loadProject(page,project([160,'','',''],2,2));
 await page.locator('#stripDownload').click();await expect(page.locator('#downloadDialog')).toBeVisible();
 const colors=await page.evaluate(()=>{const s=getComputedStyle(document.documentElement),probe=document.createElement('i');document.body.append(probe);
  const read=name=>{probe.style.color=s.getPropertyValue(name);return getComputedStyle(probe).color};const out={text:read('--text'),sheet:read('--bg-sheet')};probe.remove();return out});
 for(const [tab,start] of [['export-tab-still','png'],['export-tab-motion','exportGif'],['export-tab-data','exportC64']]){
  await page.locator('#'+tab).click();
  const filled=await page.locator('#downloadDialog button:visible').evaluateAll((all,text)=>all.filter(e=>getComputedStyle(e).backgroundColor===text).map(e=>e.id),colors.text);
  expect(filled,tab).toEqual([start]);
  await expect(page.locator('#'+start)).toHaveCSS('color',colors.sheet);
 }
});

