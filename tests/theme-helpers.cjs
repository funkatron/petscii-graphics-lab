const {expect,ui}=require('./helpers.cjs');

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
 // Let the first load finish: WebKit reports a reload during module loading as a failed import.
 await page.locator('.app[data-ready=true]').waitFor();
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
