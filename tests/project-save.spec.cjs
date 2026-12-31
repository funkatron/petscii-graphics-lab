const {expectStatus,test,expect,ui,project,loadProject,download,contents}=require('./helpers.cjs');
// iPad Safari identifies itself as a Mac unless it asks for the mobile site; only the touch points tell them apart.
const DEVICES={
 ipad:{platform:'iPad',userAgent:'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',maxTouchPoints:5},
 ipadAsMac:{platform:'MacIntel',userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15',maxTouchPoints:5},
 mac:{platform:'MacIntel',userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/159.0.0.0 Safari/537.36',maxTouchPoints:0},
 windowsTouch:{platform:'Win32',userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/159.0.0.0 Safari/537.36',maxTouchPoints:10},
};
async function openAs(page,device){
 await page.addInitScript(device=>{
  for(const [key,value] of Object.entries(device))Object.defineProperty(navigator,key,{value,configurable:true});
  Object.defineProperty(navigator,'canShare',{value:()=>true,configurable:true});
  Object.defineProperty(navigator,'share',{value:async()=>{},configurable:true});
 },device);
 await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();
}
for(const [name,shares] of [['ipad',true],['ipadAsMac',true],['mac',false],['windowsTouch',false]])
 test(`Save a copy ${shares?'offers the share sheet':'downloads'} on ${name}, and its hint says so`,async({page})=>{
  await openAs(page,DEVICES[name]);
  await expect(page.locator('#shareProject')).toHaveJSProperty('hidden',!shares);
  await expect(page.locator('#saveProject')).toHaveJSProperty('hidden',shares);
  const hint=await page.evaluate(async key=>(await import('/i18n/en/ui.js')).UI_EN[key],shares?'project.saveHintShare':'project.saveHintDownload');
  await expect(page.locator('#projectSaveHint')).toHaveText(hint);
 });
for(const native of [false,true]){
 const action=native?'#shareProject':'#saveProject';
 test.describe(native?'native project saving':'download fallback',()=>{
  test.beforeEach(async({page})=>{
   await page.addInitScript(native=>{
    crypto.getRandomValues=values=>{values.fill(0);return values};window.savedFiles=[];
    Object.defineProperty(navigator,'canShare',{value:()=>native,configurable:true});
    Object.defineProperty(navigator,'share',{value:async({files})=>{
     if(window.shareError)throw new DOMException('test',window.shareError);
     window.savedFiles.push({name:files[0].name,type:files[0].type,text:await files[0].text()});
    },configurable:true});
   },native);
   if(native)await page.addInitScript(device=>{for(const [key,value] of Object.entries(device))Object.defineProperty(navigator,key,{value,configurable:true})},DEVICES.ipad);
   await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();
  });
  async function save(page){
   if(native){
    const nextIndex=await page.evaluate(()=>window.savedFiles.length);
    await ui(page,action);
    await expect.poll(()=>page.evaluate(()=>window.savedFiles.length)).toBe(nextIndex+1);
    await expectStatus(page,'projectShared');
    return page.evaluate(index=>window.savedFiles[index],nextIndex);
   }
   const waiting=page.waitForEvent('download');await ui(page,action);const file=await waiting;return {name:file.suggestedFilename(),text:(await contents(file)).toString()};
  }
  test('one save action, fixed JSON suffix and editable memorable name',async({page})=>{
   await ui(page,'#projectFilename','focus');await expect(page.locator('#projectFilename')).toHaveValue('amber-otter');
   await expect(page.locator(native?'#saveProject':'#shareProject')).toBeHidden();
   await expect(page.locator('#projectExtension')).toHaveText('.json');
   const first=await save(page);expect(first.name).toBe('amber-otter.json');
   await expect(page.locator('#projectFilename')).toHaveValue('amber-otter');
   for(const [input,wanted]of [['  Evening waves  ','Evening waves.json'],['art/work.JSON','art_work.json'],['art.json.json','art.json'],['art.txt','art.txt.json']]){
    await ui(page,'#projectFilename','fill',input);expect((await save(page)).name).toBe(wanted);
   }
  });
  test('saving preserves full data and repeated save/open round trips',async({page})=>{
   await loadProject(page,project([160,257,'',0],2,2,{cellColors:[2,3,4,5],animation:{effect:'ripple',colorEffect:'plasma',seconds:2,scale:1,background:'dark'}}));
   await page.evaluate(()=>{URL.createObjectURL=()=>{throw Error('Blob URLs unavailable')};window.downloadLinks=[];document.addEventListener('click',e=>{if(e.target.tagName==='A')window.downloadLinks.push({href:e.target.href,target:e.target.target,rel:e.target.rel})},true)});
   const first=await save(page),saved=JSON.parse(first.text);if(native)expect(first.type).toBe('application/json');else{const link=await page.evaluate(()=>window.downloadLinks[0]);expect(link).toMatchObject({target:'_blank',rel:'noopener'});expect(link.href).toMatch(/^data:application\/octet-stream;base64,/);expect(Buffer.from(link.href.split(',')[1],'base64').toString()).toBe(first.text)}expect(saved.grid).toEqual([160,257,'',0]);expect(saved.cellColors).toEqual([2,3,4,5]);expect(saved.animation.effect).toBe('ripple');
   expect((await save(page)).text).toBe(first.text);await loadProject(page,project([0],1,1));await loadProject(page,saved);expect((await save(page)).text).toBe(first.text);
  });
  test('invalid names keep focus and can be corrected without file handoff',async({page})=>{
   let requests=0;page.on('download',()=>requests++);
   for(const value of [' ','.','...','.json']){
    await ui(page,'#projectFilename','fill',value);await ui(page,action);
    await expect(page.locator('#renameForm')).toBeVisible();await expect(page.locator('#projectFilename')).toBeFocused();await expect(page.locator('#projectFilename')).toHaveAttribute('aria-invalid','true');
   }
   expect(requests).toBe(0);expect(await page.evaluate(()=>window.savedFiles)).toEqual([]);
   await ui(page,'#projectFilename','fill','Corrected');expect((await save(page)).name).toBe('Corrected.json');await expect(page.locator('#projectFilename')).not.toHaveAttribute('aria-invalid','true');
  });
  if(native)test('canceling the share sheet saves nothing and allows a retry',async({page})=>{
   let downloads=0;page.on('download',()=>downloads++);
   await page.evaluate(()=>window.shareError='AbortError');await ui(page,action);await expect(page.locator(action)).toBeEnabled();await expectStatus(page,'projectShareCanceled');
   await page.evaluate(()=>window.shareError=null);expect((await save(page)).name).toBe('amber-otter.json');expect(downloads).toBe(0);
  });
  // Chrome and Edge answer yes to canShare() for a JSON file, then refuse to share it.
  if(native)test('a refused share downloads the project instead',async({page})=>{
   await loadProject(page,project([160,257,'',0],2,2,{cellColors:[2,3,4,5]}));
   const expected=await save(page);
   for(const error of ['NotAllowedError','InvalidStateError']){
    await page.evaluate(error=>window.shareError=error,error);
    const waiting=page.waitForEvent('download');await ui(page,action);const file=await waiting;
    expect(file.suggestedFilename()).toBe(expected.name);expect((await contents(file)).toString()).toBe(expected.text);
    await expectStatus(page,'projectDownloadRequested');await expect(page.locator(action)).toBeEnabled();
   }
  });
 });
}
