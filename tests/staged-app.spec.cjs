const path=require('node:path');
const {PNG}=require('pngjs');
const {test,expect,ui,download}=require('./helpers.cjs');
// Phase 1 of the packaging plan: an app shell bundles only the folder scripts/stage-app.mjs makes.
// Serve that folder alone, at an origin of its own, and use the editor; any file the copy list
// forgot shows up as a failed request.
const STAGED_ORIGIN='https://staged-app.test';

async function stage(out){
 const {stageApp,currentSha}=await import('../scripts/stage-app.mjs');
 return stageApp({out,channel:'desktop',sha:currentSha()});
}
async function serveStaged(page,folder){
 await page.route(STAGED_ORIGIN+'/**',route=>{
  const file=path.join(folder,decodeURIComponent(new URL(route.request().url()).pathname));
  if(!file.startsWith(folder+path.sep))return route.fulfill({status:404});
  return route.fulfill({path:file}).catch(()=>route.fulfill({status:404}));
 });
}

test('the staged folder alone runs the editor: drawing and PNG, GIF and C64 downloads',async({page},testInfo)=>{
 const folder=testInfo.outputPath('app');await stage(folder);
 const problems=[];
 page.on('requestfailed',request=>problems.push('failed '+request.url()));
 page.on('response',response=>{if(response.status()>=400)problems.push(response.status()+' '+response.url())});
 page.on('console',message=>{if(message.type()==='error')problems.push('console '+message.text())});
 await serveStaged(page,folder);
 await page.goto(STAGED_ORIGIN+'/index.html');await page.locator('.app[data-ready=true]').waitFor();
 await expect(page.locator('#buildStamp')).toHaveText(/ · Desktop$/);
 const box=await page.locator('#canvas').boundingBox();
 await page.mouse.move(box.x+box.width*.2,box.y+box.height*.5);await page.mouse.down();
 await page.mouse.move(box.x+box.width*.8,box.y+box.height*.5,{steps:8});await page.mouse.up();
 const png=PNG.sync.read(await download(page,'#png'));expect(png.width).toBeGreaterThan(0);expect(png.height).toBeGreaterThan(0);
 expect((await download(page,'#exportGif')).subarray(0,6).toString('ascii')).toBe('GIF89a');
 expect([...(await download(page,'#exportC64')).subarray(0,2)]).toEqual([1,8]);
 expect(problems).toEqual([]);
});
