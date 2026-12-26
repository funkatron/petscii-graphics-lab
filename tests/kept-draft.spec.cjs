const {test,expect,ui,contents,download,gotoApp}=require('./helpers.cjs');
const AUTOSAVE_KEY='petscii-graphics-project-v3';
const artwork=async page=>JSON.parse(await download(page,'#saveProject')).grid;

test('a drawing survives a reload after a diagonal Wave is changed to Ripple',async({page})=>{
 await gotoApp(page);
 await page.locator('#canvas').click();
 await ui(page,'#animationEffect','selectOption','wave');await ui(page,'#waveDirection','selectOption','down-right');await ui(page,'#animationEffect','selectOption','ripple');
 const before=await artwork(page);
 expect(before.some(cell=>cell!=='')).toBe(true);
 await page.reload();await page.locator('.app[data-ready=true]').waitFor();
 expect(await artwork(page)).toEqual(before);
});

test('a saved draft that cannot be opened is kept and can be downloaded',async({page})=>{
 await gotoApp(page);
 await page.locator('#commandsButton').click();
 await expect(page.locator('#downloadKeptDraft')).toBeDisabled();
 // Written before the editor reads it at startup, as a draft from another version would be.
 const unreadable=JSON.stringify({format:'petscii-stencil-lab',version:99,note:'precious'});
 await page.addInitScript(([key,text])=>{if(!sessionStorage.getItem('seeded')){sessionStorage.setItem('seeded','1');localStorage.setItem(key,text)}},[AUTOSAVE_KEY,unreadable]);
 await page.reload();await page.locator('.app[data-ready=true]').waitFor();
 await expect(page.locator('#status')).toHaveAttribute('data-status-key','autosaveKept');
 // A later start, with a good draft again, still has it.
 await page.reload();await page.locator('.app[data-ready=true]').waitFor();
 await page.locator('#commandsButton').click();
 const [file]=await Promise.all([page.waitForEvent('download'),page.locator('#downloadKeptDraft').click()]);
 expect(String(await contents(file))).toBe(unreadable);
});
