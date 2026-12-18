const {PNG}=require('pngjs');
const {nextOutcome,REFERENCE_EVENTS,test,expect,ui,download,loadProject,project}=require('./helpers.cjs');

// A 16 × 16 black-and-white checkerboard, built in memory and handed straight to
// the file input. Writing it into the source tree raced between parallel workers.
function referenceImage(){
 const png=new PNG({width:16,height:16});
 for(let y=0;y<16;y++){
  for(let x=0;x<16;x++){
   const idx=(y*16+x)*4;
   const v=(x<8)!==(y<8)?255:0;
   png.data[idx]=v;
   png.data[idx+1]=v;
   png.data[idx+2]=v;
   png.data[idx+3]=255;
  }
 }
 return {name:'reference-2x2.png',mimeType:'image/png',buffer:PNG.sync.write(png)};
}
const fixture=referenceImage();

test.beforeEach(async({page})=>{
 await page.goto('/');
 await page.locator('.app[data-ready=true]').waitFor();
});

test('reference overlay applies approximate grid and can be removed without apply',async({page})=>{
 await loadProject(page,project(['','','',''],2,2));
 const before=JSON.parse(await download(page,'#saveProject'));
 await ui(page,'#openReferenceImage');
 const {width,height}=PNG.sync.read(fixture.buffer);
 expect(await nextOutcome(page,Object.values(REFERENCE_EVENTS),()=>page.locator('#referenceImageFile').setInputFiles(fixture))).toEqual({type:REFERENCE_EVENTS.ready,detail:{width,height}});
 await expect(page.locator('#referenceOverlayBar')).toBeVisible();
 await ui(page,'#referenceCancel');
 await expect(page.locator('#referenceOverlayBar')).toBeHidden();
 expect(JSON.parse(await download(page,'#saveProject'))).toEqual(before);
});

test('apply reference updates 2×2 grid with undo restore',async({page})=>{
 await loadProject(page,project(['','','',''],2,2));
 const empty=JSON.parse(await download(page,'#saveProject'));
 await ui(page,'#openReferenceImage');
 await page.locator('#referenceImageFile').setInputFiles(fixture);
 await ui(page,'#referenceApply');
 await expect(page.locator('#referenceOverlayBar')).toBeHidden();
 const after=JSON.parse(await download(page,'#saveProject'));
 expect(after.grid.some((g)=>typeof g==='number')).toBe(true);
 expect(after).not.toEqual(empty);
 await ui(page,'#undo');
 expect(JSON.parse(await download(page,'#saveProject'))).toEqual(empty);
});
test('a file that is not an image reports a failure and leaves the drawing alone',async({page})=>{
 await loadProject(page,project([160,''],2,1));
 const before=JSON.parse(await download(page,'#saveProject'));
 await ui(page,'#openReferenceImage');
 const outcome=await nextOutcome(page,Object.values(REFERENCE_EVENTS),()=>page.locator('#referenceImageFile').setInputFiles({name:'not-an-image.png',mimeType:'image/png',buffer:Buffer.from('not a picture')}));
 expect(outcome.type).toBe(REFERENCE_EVENTS.failed);
 await expect(page.locator('#referenceOverlayBar')).toBeHidden();
 expect(JSON.parse(await download(page,'#saveProject'))).toEqual(before);
});
