const {test,expect}=require('@playwright/test');
// This spec uses Playwright's own fixture, so it turns the welcome sheet off itself (see tests/helpers.cjs).
test.beforeEach(async({page})=>{await page.addInitScript(()=>localStorage.setItem('petscii-welcome-at-start','off'))});
const {expectStatus,ui}=require('./helpers.cjs');

async function closeChromeForMachineMenu(page){
 if(await page.locator('#glyphPicker').isVisible()){
  await page.locator('#glyphToggle').click();
 }
}

async function themeTokens(page){
 return page.evaluate(()=>{
  const style=getComputedStyle(document.documentElement);
  return {
   theme:document.documentElement.dataset.uiTheme,
   caseBg:style.getPropertyValue('--case-bg').trim(),
   caseText:style.getPropertyValue('--case-text').trim(),
   artInk:style.getPropertyValue('--art-ink').trim(),
   artBg:style.getPropertyValue('--art-bg').trim()
  };
 });
}

// Machine owns appearance: data-ui-theme is mapped from the header Machine control (c64->c64c).
test('default C64C look matches ivory baseline; machine switches map to themes without recoloring VIC artwork',async({page},testInfo)=>{
 test.setTimeout(120000);
 page.on('dialog',dialog=>dialog.accept());
 await page.goto('/');
 await page.evaluate(()=>{localStorage.removeItem('petscii-workspace-prefs');localStorage.removeItem('petscii-graphics-project-v3')});
 await page.reload();
 await page.locator('.app[data-ready=true]').waitFor();
 const before=await themeTokens(page);
 expect(before.theme).toBe('c64c');
 expect(before.caseBg).toBe('#d3c9b5');
 await expect(page.locator('#machineSummary')).toHaveText('C64 · Pepto');
 await page.locator('#canvas').click({position:{x:24,y:24}});
 const painted=await themeTokens(page);
 expect(painted.artInk).toBeTruthy();
 expect(painted.artBg).toBeTruthy();

 await ui(page,'#workspaceMachine','selectOption','plus4');
 const plus4=await themeTokens(page);
 expect(plus4.theme).toBe('plus4');
 expect(plus4.caseBg).toBe('#262626');
 // Plus/4 remaps inks into TED space (undoable); it must still publish artwork tokens.
 expect(plus4.artInk).toBeTruthy();
 expect(plus4.artBg).toBeTruthy();
 await expect(page.locator('#machineSummary')).toHaveText('Plus/4 · TED');
 const plus4Header=await page.locator('header').evaluate(el=>{
  const c=getComputedStyle(el).backgroundColor;
  const m=c.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if(!m)return c;
  return Number(m[1])+Number(m[2])+Number(m[3]);
 });
 expect(plus4Header).toBeLessThan(220);

 // Export status + glyph keys follow charcoal tokens (not ivory hex locks).
 await ui(page,'#downloadOpen');
 await expect(page.locator('#downloadDialog')).toBeVisible();
 const plus4Status=await page.evaluate(()=>{
  const root=getComputedStyle(document.documentElement);
  const status=getComputedStyle(document.querySelector('#downloadStatus'));
  const badge=getComputedStyle(document.querySelector('#exportBadge'));
  return {
   textStatus:root.getPropertyValue('--text-status').trim(),
   statusColor:status.color,
   badgeColor:badge.color
  };
 });
 expect(plus4Status.textStatus).toBe('#f0f0f0');
 expect(plus4Status.statusColor).toMatch(/rgb\(\s*240,\s*240,\s*240\s*\)/);
 expect(plus4Status.badgeColor).toMatch(/rgb\(\s*240,\s*240,\s*240\s*\)/);
 await testInfo.attach('theme-plus4-download-'+testInfo.project.name,{
  body:await page.screenshot({animations:'disabled',fullPage:true}),
  contentType:'image/png'
 });
 await page.locator('#downloadClose').click();
 if(await page.locator('#glyphPicker').isHidden()){
  await page.locator('#glyphToggle').click();
 }
 await expect(page.locator('#palette').getByRole('button',{name:/^C64 glyph ID /}).first()).toBeVisible();
 const plus4Glyph=await page.locator('#palette').getByRole('button',{name:/^C64 glyph ID /}).first().evaluate(el=>{
  const root=getComputedStyle(document.documentElement);
  const style=getComputedStyle(el);
  const canvas=el.querySelector('canvas');
  return {
   panel:root.getPropertyValue('--bg-panel').trim(),
   borderWidth:style.borderTopWidth,
   filter:canvas?getComputedStyle(canvas).filter:''
  };
 });
 // Glyph keys are flat panel-coloured beds with no border.
 expect(plus4Glyph.panel).toBe('#3a3a3a');
 // Glyph keys fade their background too, so wait for the settled color.
 await expect(page.locator('#palette').getByRole('button',{name:/^C64 glyph ID /}).first()).toHaveCSS('background-color','rgb(58, 58, 58)');
 expect(plus4Glyph.borderWidth).toBe('0px');
 expect(plus4Glyph.filter==='none'||plus4Glyph.filter==='').toBeTruthy();
 await testInfo.attach('theme-plus4-glyphs-'+testInfo.project.name,{
  body:await page.screenshot({animations:'disabled',fullPage:true}),
  contentType:'image/png'
 });
 await testInfo.attach('theme-plus4-'+testInfo.project.name,{
  body:await page.screenshot({animations:'disabled',fullPage:true}),
  contentType:'image/png'
 });

 await ui(page,'#workspaceMachine','selectOption','c128');
 const c128=await themeTokens(page);
 expect(c128.theme).toBe('c128');
 expect(c128.caseBg).toBe('#c5c0b4');
 expect(c128.artInk).toBe(painted.artInk);
 const c128Accent=await page.evaluate(()=>{
  const root=getComputedStyle(document.documentElement);
  return {
   keyActive:root.getPropertyValue('--accent').trim(),
   textOnAccent:root.getPropertyValue('--on-accent').trim(),
   paint:getComputedStyle(document.querySelector('#paint[aria-pressed=true]')||document.querySelector('#paint')).backgroundColor
  };
 });
 await page.locator('#paint').click();
 const c128Pressed=await page.evaluate(()=>{
  return {keyActive:getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()};
 });
 expect(c128Accent.keyActive).toBe('#4f7a34');
 expect(c128Accent.textOnAccent).toBe('#ffffff');
 expect(c128Pressed.keyActive).toBe('#4f7a34');
 // Buttons fade their background for 0.12 s (styles/shell.css), so wait for the settled colors.
 await expect(page.locator('#paint')).toHaveCSS('background-color','rgb(79, 122, 52)');
 await expect(page.locator('#paint')).toHaveCSS('color','rgb(255, 255, 255)');
 await testInfo.attach('theme-c128-'+testInfo.project.name,{
  body:await page.screenshot({animations:'disabled',fullPage:true}),
  contentType:'image/png'
 });

 await ui(page,'#downloadOpen');
 await expect(page.locator('#downloadDialog')).toBeVisible();
 await testInfo.attach('theme-c128-download-'+testInfo.project.name,{
  body:await page.screenshot({animations:'disabled',fullPage:true}),
  contentType:'image/png'
 });
 await page.locator('#downloadClose').click();

 // Desktop Chromium stand-ins when local WebKit deps are unavailable; CI still runs iPad projects.
 await page.setViewportSize({width:810,height:1080});
 await page.locator('#commandsButton').click();
 await expect(page.locator('#commandSheet')).toBeVisible();
 await testInfo.attach('theme-c128-ipad-portrait-commands-'+testInfo.project.name,{
  body:await page.screenshot({animations:'disabled',fullPage:true}),
  contentType:'image/png'
 });
 await page.locator('#commandSheetClose').click();
 await page.setViewportSize({width:1080,height:810});
 await closeChromeForMachineMenu(page);
 await ui(page,'#workspaceMachine','selectOption','c64');
 await expect(page.locator('#machineSummary')).toHaveText('C64 · Pepto');
 await testInfo.attach('theme-c64c-ipad-landscape-'+testInfo.project.name,{
  body:await page.screenshot({animations:'disabled',fullPage:true}),
  contentType:'image/png'
 });

 await page.setViewportSize({width:1280,height:800});
 await closeChromeForMachineMenu(page);
 await ui(page,'#workspaceMachine','selectOption','c128');
 await page.reload();
 await page.locator('.app[data-ready=true]').waitFor();
 expect(await page.evaluate(()=>document.documentElement.dataset.uiTheme)).toBe('c128');
 await expect(page.locator('#machineSummary')).toHaveText('C128 · Pepto');
});

// Owner decision D5: dark neutral is a fourth interface look, chosen in Commands → Interface theme.
test('dark neutral interface theme overrides the machine look, keeps artwork and persists',async({page})=>{
 page.on('dialog',dialog=>dialog.accept());
 await page.goto('/');
 await page.evaluate(()=>{localStorage.removeItem('petscii-workspace-prefs');localStorage.removeItem('petscii-graphics-project-v3')});
 await page.reload();
 await page.locator('.app[data-ready=true]').waitFor();
 await page.locator('#canvas').click({position:{x:24,y:24}});
 const before=await themeTokens(page);
 await page.locator('#commandsButton').click();
 await page.locator('#interfaceTheme-choice-dark').click();
 // A choice applies at once and keeps the sheet open, marked On.
 await expect(page.locator('#commandSheet')).toBeVisible();
 await expect(page.locator('#interfaceTheme-choice-dark')).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('#interfaceTheme-choice-machine')).toHaveAttribute('aria-pressed','false');
 const dark=await themeTokens(page);
 expect(dark.theme).toBe('dark');
 expect(dark.caseBg).toBe('#101116');
 expect(dark.artInk).toBe(before.artInk);
 expect(dark.artBg).toBe(before.artBg);
 await expect(page.locator('html')).toHaveAttribute('data-machine','c64');
 // Changing the machine keeps the dark look.
 await page.locator('#workspaceMachine-choice-plus4').click();
 await expect(page.locator('html')).toHaveAttribute('data-machine','plus4');
 expect((await themeTokens(page)).theme).toBe('dark');
 await page.reload();
 await page.locator('.app[data-ready=true]').waitFor();
 expect((await themeTokens(page)).theme).toBe('dark');
 // Back to the machine look.
 await ui(page,'#interfaceTheme','selectOption','machine');
 expect((await themeTokens(page)).theme).toBe('plus4');
});

test('a machine look can be chosen without changing the machine, and paints before modules load',async({page})=>{
 page.on('dialog',dialog=>dialog.accept());
 await page.goto('/');
 await page.evaluate(()=>{localStorage.removeItem('petscii-workspace-prefs');localStorage.removeItem('petscii-graphics-project-v3')});
 await page.reload();
 await page.locator('.app[data-ready=true]').waitFor();
 await page.locator('#canvas').click({position:{x:24,y:24}});
 const before=await themeTokens(page);
 await page.locator('#commandsButton').click();
 // One row per look, in this order.
 // Each row also holds a hidden "On" mark, so match the start of its text.
 await expect(page.locator('#interfaceThemeChoices button')).toHaveText([/^Match the machine/,/^Commodore 64/,/^Commodore 128/,/^Plus\/4/,/^Dark neutral/]);
 await page.locator('#interfaceTheme-choice-c128').click();
 await expect(page.locator('#interfaceTheme-choice-c128')).toHaveAttribute('aria-pressed','true');
 await expectStatus(page,'interfaceTheme');
 const chosen=await themeTokens(page);
 expect(chosen.theme).toBe('c128');
 // The machine, its inks and the artwork stay as they were.
 await expect(page.locator('html')).toHaveAttribute('data-machine','c64');
 await expect(page.locator('#workspaceMachine-choice-c64')).toHaveAttribute('aria-pressed','true');
 expect(chosen.artInk).toBe(before.artInk);
 expect(chosen.artBg).toBe(before.artBg);
 // Changing the machine keeps the chosen look.
 await page.locator('#workspaceMachine-choice-plus4').click();
 await expect(page.locator('html')).toHaveAttribute('data-machine','plus4');
 expect((await themeTokens(page)).theme).toBe('c128');
 // On reload the early script paints the chosen look before any module runs.
 await page.route('**/ui-themes.js',()=>{});
 await page.reload({waitUntil:'domcontentloaded'});
 await expect(page.locator('html')).toHaveAttribute('data-ui-theme','c128');
 await page.unroute('**/ui-themes.js');
 await page.reload();
 await page.locator('.app[data-ready=true]').waitFor();
 expect((await themeTokens(page)).theme).toBe('c128');
 await ui(page,'#interfaceTheme','selectOption','machine');
 expect((await themeTokens(page)).theme).toBe('plus4');
});

// Glyph pictures took their color from the machine's palette, where color 1 is dark blue on the C128 in 80 columns:
// yellow on beige in the glyph tray, and dark blue on black among the recent glyphs.
const READABLE_CONTRAST=4.5;
// Runs in the page: contrast between a picture's most solid pixel, as shown, and the color behind it.
const definePictureContrast=()=>{
 const channels=color=>color.match(/[\d.]+/g).map(Number);
 const light=([r,g,b])=>{const f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(r)+.7152*f(g)+.0722*f(b)};
 window.pictureContrast=selector=>{
  const tile=document.querySelector(selector),style=getComputedStyle(tile),own=channels(style.backgroundColor);
  const pixels=tile.getContext('2d').getImageData(0,0,tile.width,tile.height).data;
  let solid=3;for(let i=3;i<pixels.length;i+=4)if(pixels[i]>pixels[solid])solid=i;
  if(!pixels[solid])return 0;
  const inverted=style.filter==='invert(1)',ink=[...pixels.slice(solid-3,solid)].map(v=>inverted?255-v:v);
  const [x,y]=[light(ink),light(own[3]===0?channels(getComputedStyle(tile.parentElement).backgroundColor):own)].sort((m,n)=>n-m);
  return (x+.05)/(y+.05);
 };
};
for(const machine of ['c64','c128','c128-80','plus4'])test(`glyph pictures are easy to see on every theme and palette: ${machine}`,async({page})=>{
 await page.emulateMedia({reducedMotion:'reduce'});
 page.on('dialog',dialog=>dialog.accept());
 await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();
 await page.addStyleTag({content:'*{transition:none!important}'});
 if(machine!=='c64')await ui(page,'#workspaceMachine','selectOption',machine);
 await page.evaluate(()=>{document.querySelector('#palette .glyph[data-g="102"]').click()});
 await page.evaluate(definePictureContrast);
 const paletteMenu={c64:'workspacePalette',c128:'workspacePalette','c128-80':'vdcPalette',plus4:'tedPalette'}[machine];
 const low=await page.evaluate(({paletteMenu,readable})=>{
  const shown=selector=>window.pictureContrast(selector+' canvas');
  const choose=(id,value)=>{const menu=document.getElementById(id);menu.value=value;menu.dispatchEvent(new Event('change'))};
  const values=id=>[...document.getElementById(id).options].map(option=>option.value),out=[];
  for(const palette of values(paletteMenu)){choose(paletteMenu,palette);
   for(const theme of values('interfaceTheme')){choose('interfaceTheme',theme);
    for(const place of ['#palette .glyph[data-g="102"]','#recentStrip .glyph[data-g="102"]']){const contrast=shown(place);if(!(contrast>=readable))out.push(`${palette}, ${theme}, ${place}: ${contrast.toFixed(2)}`)}
   }
  }
  return out;
 },{paletteMenu,readable:READABLE_CONTRAST});
 expect(low).toEqual([]);
});

// The Replace glyph previews took the brush ink, so White on the C64 theme's beige could hardly be seen.
test('Replace glyph previews are easy to see on every theme with any brush ink',async({page})=>{
 await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();
 await page.addStyleTag({content:'*{transition:none!important}'});
 await page.evaluate(definePictureContrast);
 const low=await page.evaluate(readable=>{
  const menu=document.getElementById('interfaceTheme'),out=[];
  for(const {value:theme} of menu.options){
   menu.value=theme;menu.dispatchEvent(new Event('change'));
   for(const ink of document.querySelectorAll('#quickInkPalette button')){
    ink.click();
    for(const preview of ['#replaceGlyphFromPreview','#replaceGlyphToPreview']){const contrast=window.pictureContrast(preview);if(!(contrast>=readable))out.push(`${theme}, ${ink.getAttribute('aria-label')}, ${preview}: ${contrast.toFixed(2)}`)}
   }
  }
  return out;
 },READABLE_CONTRAST);
 expect(low).toEqual([]);
});
