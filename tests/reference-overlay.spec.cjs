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

// A wide 64 × 32 picture: white paper with a black band along its top and bottom edge.
function bandedPicture(){
 const png=new PNG({width:64,height:32});
 for(let y=0;y<32;y++){
  for(let x=0;x<64;x++){
   const v=(y<6||y>=26)?0:255;
   const idx=(y*64+x)*4;
   png.data[idx]=v;png.data[idx+1]=v;png.data[idx+2]=v;png.data[idx+3]=255;
  }
 }
 return {name:'banded.png',mimeType:'image/png',buffer:PNG.sync.write(png)};
}
const rowCells=(saved,row,columns)=>saved.grid.slice(row*columns,(row+1)*columns);

test('Fit keeps the picture shape and leaves the rows outside it empty; Fill covers every row',async({page})=>{
 await loadProject(page,project(Array(16).fill(''),4,4));
 await ui(page,'#openReferenceImage');
 await page.locator('#referenceImageFile').setInputFiles(bandedPicture());
 await expect(page.locator('#referenceFit')).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('#referenceFill')).toHaveAttribute('aria-pressed','false');
 await ui(page,'#referenceApply');
 const fit=JSON.parse(await download(page,'#saveProject'));
 expect(rowCells(fit,0,4).every((c)=>c==='')).toBe(true);
 expect(rowCells(fit,3,4).every((c)=>c==='')).toBe(true);
 expect(rowCells(fit,1,4).some((c)=>typeof c==='number')).toBe(true);
 await ui(page,'#undo');

 await ui(page,'#openReferenceImage');
 await page.locator('#referenceImageFile').setInputFiles(bandedPicture());
 await ui(page,'#referenceFill');
 await expect(page.locator('#referenceFill')).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('#referenceFit')).toHaveAttribute('aria-pressed','false');
 await ui(page,'#referenceApply');
 const fill=JSON.parse(await download(page,'#saveProject'));
 expect(rowCells(fill,0,4).some((c)=>typeof c==='number')).toBe(true);
});

test('apply takes the background from the picture, and one undo restores it',async({page})=>{
 await loadProject(page,project(Array(16).fill(''),4,4));
 const before=JSON.parse(await download(page,'#saveProject'));
 await ui(page,'#openReferenceImage');
 await page.locator('#referenceImageFile').setInputFiles(bandedPicture());
 await ui(page,'#referenceApply');
 const after=JSON.parse(await download(page,'#saveProject'));
 expect(after.colors.background).not.toBe(before.colors.background);
 await ui(page,'#undo');
 expect(JSON.parse(await download(page,'#saveProject'))).toEqual(before);
});

test('the Fit and Fill keys stay inside the overlay bar and are touch sized',async({page})=>{
 await ui(page,'#openReferenceImage');
 await page.locator('#referenceImageFile').setInputFiles(bandedPicture());
 const bar=await page.locator('#referenceOverlayBar').boundingBox();
 for(const id of ['#referenceFit','#referenceFill']){
  const box=await page.locator(id).boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.x).toBeGreaterThanOrEqual(bar.x-1);
  expect(box.x+box.width).toBeLessThanOrEqual(bar.x+bar.width+1);
 }
});
