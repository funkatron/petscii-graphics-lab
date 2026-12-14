const {test,expect}=require('./helpers.cjs');
const {ui}=require('./helpers.cjs');

// Values from the design system's tokens.json. Each theme is reached the way a person reaches it:
// the machine picks the look, and Commands → Interface theme picks Dark.
const THEMES={
 c64c:{machine:'c64',accent:'#bf4a19',panel:'#e5ddcb',dock:'#d6d9d5',controlOn:'#fffaf2',textOn:'#9e3c13'},
 c128:{machine:'c128',accent:'#4f7a34',panel:'#d6d1c6',dock:'#c7cac6',controlOn:'#f7f5f1',textOn:'#3c5e27'},
 plus4:{machine:'plus4',accent:'#d65f98',panel:'#3a3a3a',dock:'#2b2f36',controlOn:'#565656',textOn:'#f7c4dc'},
 dark:{machine:'c64',dark:true,accent:'#f0b43c',panel:'#22232b',dock:'#1c1f2e',controlOn:'#444655',textOn:'#f0b43c'}
};
function rgb(hex){const n=parseInt(hex.slice(1),16);return 'rgb('+(n>>16)+', '+((n>>8)&255)+', '+(n&255)+')'}
async function openTheme(page,id){
 const theme=THEMES[id];
 page.on('dialog',dialog=>dialog.accept());
 await page.goto('/');
 await page.evaluate(()=>{localStorage.removeItem('petscii-workspace-prefs');localStorage.removeItem('petscii-graphics-project-v3')});
 await page.reload();
 await page.locator('.app[data-ready=true]').waitFor();
 if(theme.machine!=='c64')await ui(page,'#workspaceMachine','selectOption',theme.machine);
 if(theme.dark){
  await page.locator('#commandsButton').click();
  await page.locator('#interfaceTheme-choice-dark').click();
 }
 if(await page.locator('#commandSheet').evaluate(e=>e.open))await page.locator('#commandSheetClose').click();
 await expect(page.locator('html')).toHaveAttribute('data-ui-theme',id);
 return theme;
}
module.exports={THEMES,rgb,openTheme};

for(const id of Object.keys(THEMES)){
 test('theme '+id+' carries the design-system tokens and marks the current tool with the accent',async({page})=>{
  const theme=await openTheme(page,id);
  const tokens=await page.evaluate(()=>{
   const style=getComputedStyle(document.documentElement);
   const read=name=>style.getPropertyValue(name).trim();
   return {accent:read('--accent'),panel:read('--bg-panel'),dock:read('--bg-dock'),controlOn:read('--bg-control-on'),textOn:read('--text-on')};
  });
  expect(tokens).toEqual({accent:theme.accent,panel:theme.panel,dock:theme.dock,controlOn:theme.controlOn,textOn:theme.textOn});
  await expect(page.locator('.tool-key[aria-pressed=true]')).toHaveCSS('background-color',rgb(theme.accent));
 });
}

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
  const grid=page.locator('.stage-view-guides');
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
 const size=parseFloat(await page.locator('#commandsButton').evaluate(e=>getComputedStyle(e).fontSize));
 const spacing=parseFloat(await page.locator('#commandsButton').evaluate(e=>getComputedStyle(e).letterSpacing));
 expect(spacing).toBeCloseTo(-0.01*size,1);
 expect(fontRequests.length).toBeGreaterThan(0);
 for(const url of fontRequests)expect(url.host,'fonts come from the app itself').toBe(new URL(page.url()).host);
});
