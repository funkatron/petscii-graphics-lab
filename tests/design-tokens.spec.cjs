const {test,expect}=require('./helpers.cjs');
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
 const size=parseFloat(await page.locator('#commandsButton').evaluate(e=>getComputedStyle(e).fontSize));
 const spacing=parseFloat(await page.locator('#commandsButton').evaluate(e=>getComputedStyle(e).letterSpacing));
 expect(spacing).toBeCloseTo(-0.01*size,1);
 expect(fontRequests.length).toBeGreaterThan(0);
 for(const url of fontRequests)expect(url.host,'fonts come from the app itself').toBe(new URL(page.url()).host);
});
