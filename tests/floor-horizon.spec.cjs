const {GifReader}=require('omggif'),AdmZip=require('adm-zip');
const {test,expect,project,loadProject,ui,download,waitForProjectAutosave}=require('./helpers.cjs');

function cell(gif,frame,x,y){
 const b=Buffer.alloc(gif.width*gif.height*4);
 gif.decodeAndBlitFrameRGBA(frame,b);
 const i=((y*8+4)*gif.width+x*8+4)*4;
 return [...b.subarray(i,i+3)];
}

test('still horizon keeps the top of a floor and persists',async({page})=>{
 await page.goto('/');
 await page.locator('.app[data-ready=true]').waitFor();
 const columns=4,rows=8,grid=Array(columns*rows).fill(160);
 const cellColors=Array.from({length:columns*rows},(_,i)=>Math.floor(i/columns)<4?1:(i+Math.floor(i/columns))%2?2:5);
 const loaded=project(grid,columns,rows,{cellColors,animation:{effect:'perspective-floor',floorHorizon:0.5,colorEffect:'none',seconds:2,scale:1,background:'dark'}});
 await loadProject(page,loaded);
 // Portrait starts with the sidebar closed, so open it the same way other settings checks do.
 await ui(page,'#floorHorizon','focus');
 await expect(page.locator('#floorHorizon')).toBeVisible();
 await expect(page.locator('#floorHorizon option')).toHaveText(['Top edge','1/8','1/4','3/8','1/2']);
 await expect(page.locator('#floorHorizon')).toHaveValue('0.5');
 const gif=new GifReader(await download(page,'#exportGif'));
 expect(gif.numFrames()).toBe(48);
 const sky=[],ground=[];
 for(let frame=0;frame<48;frame++){
  sky.push(cell(gif,frame,1,1).join(','));
  ground.push(cell(gif,frame,1,6).join(','));
 }
 expect(new Set(sky)).toEqual(new Set(['255,255,255']));
 expect(ground.every(rgb=>rgb!=='255,255,255')).toBe(true);
 expect(new Set(ground).size).toBeGreaterThan(1);
 const zip=new AdmZip(await download(page,'#exportFrames'));
 expect(JSON.parse(zip.readAsText('timing.json')).floorHorizon).toBe(0.5);
 const saved=JSON.parse(await download(page,'#saveProject'));
 expect(saved.animation.floorHorizon).toBe(0.5);
 await waitForProjectAutosave(page,saved);
 await page.reload();
 await page.locator('.app[data-ready=true]').waitFor();
 expect(JSON.parse(await download(page,'#saveProject'))).toEqual(saved);
 await loadProject(page,{...saved,animation:{...saved.animation,floorHorizon:0.2}});
 await expect(page.locator('#status')).toContainText('Load failed');
 expect(JSON.parse(await download(page,'#saveProject'))).toEqual(saved);
 await ui(page,'#animationEffect','selectOption','curved-road');
 await expect(page.locator('#floorHorizon')).toBeHidden();
 await expect(page.locator('#depthTravel')).toBeVisible();
 await ui(page,'#animationEffect','selectOption','none');
 await expect(page.locator('#depthOptions')).toBeHidden();
});
