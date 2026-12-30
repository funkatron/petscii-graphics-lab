// The frame-rate rule on the standard native programs: the editor's timing first; 30 then 20 frames
// a second (then 15 in C128 80 columns) only when the animation cannot be built any other way, and the panel and status say so.
const {expectStatus,test,expect,ui,download,loadProject,project}=require('./helpers.cjs');
const fern=require('../assets/examples/gentle-fern.json');

const dense=Array.from({length:40*25},(_,i)=>(i*7)%128);
const scroll=(machine,seconds)=>project(dense,40,25,{machine,animation:{effect:'scroll-x',motionCycles:1,seconds,scale:1,background:'dark'}});

test.beforeEach(async({page})=>{await page.goto('/');await page.locator('.app[data-ready=true]').waitFor()});

for(const [machine,host,limit] of [['c64','C64',38911],['c128','C128',58109],['plus4','Plus/4',60671]]){
 test(`${host}: a program too large at the editor's timing is built at 30 frames a second, and says so`,async({page})=>{
  await loadProject(page,scroll(machine,1));await ui(page,'#c64Mode','selectOption','animation');
  const panel=page.locator('#c64Readiness');
  await expect(panel).toContainText('Ready — exporter checks passed');
  await expect(panel).toContainText('Frame rate: 30 frames a second, lower than in the editor');
  await expect(panel).toContainText('of '+limit.toLocaleString('en-US')+' bytes');
  const bytes=await download(page,'#exportC64');
  expect(bytes.length).toBeLessThanOrEqual(limit+2);
  await expectStatus(page,'nativeReady',{host,format:'prg',frames:30,framesPerSecond:30});
 });
}

// 360 cells that all change, 20 times a second: too much for the plain 80-column player, not for the one that stores row changes.
const busy=machine=>project(dense.slice(0,40*9),40,9,{machine,cellColors:Array.from({length:40*9},(_,i)=>i%16),animation:{effect:'scroll-x',motionCycles:2,seconds:2,scale:1,background:'dark'}});

test('C128 80-col: a program too busy for the plain player stores row changes, and keeps the higher frame rate',async({page})=>{
 await loadProject(page,busy('c128-80'));await ui(page,'#c64Mode','selectOption','animation');
 const panel=page.locator('#c64Readiness');
 await expect(panel).toContainText('Ready — exporter checks passed');
 await expect(panel).toContainText('Smaller frames.');
 await expect(panel).not.toContainText('Frame rate: 15');
 const bytes=await download(page,'#exportC64');expect(bytes.length).toBeLessThanOrEqual(58109+2);
});

test('C128 80-col: the Complex abstract example downloads as one program at 15 frames a second, and says so',async({page})=>{
 await loadProject(page,fern);await ui(page,'#c64Mode','selectOption','animation');
 const panel=page.locator('#c64Readiness');
 // Trying every rate takes seconds, and until then the panel still describes the drawing before it.
 await expect(panel).toContainText('Smaller frames.',{timeout:60000});
 await expect(panel).toContainText('Ready — exporter checks passed');
 await expect(panel).toContainText('Frame rate: 15 frames a second, lower than in the editor');
 await expect(panel).toContainText('some frames appear up to about');
 const bytes=await download(page,'#exportC64');expect(bytes.length).toBeLessThanOrEqual(58109+2);
 await expectStatus(page,'nativeReady',{host:'C128 80-col',format:'prg',frames:120,framesPerSecond:15});
});

test('no lower rate is offered when the editor timing plays, or when a lower rate would not help',async({page})=>{
 const panel=page.locator('#c64Readiness');
 // Plus/4 holds this scroll at two seconds with the editor's own 50 ms frames.
 await loadProject(page,scroll('plus4',2));await ui(page,'#c64Mode','selectOption','animation');
 await expect(panel).toContainText('Ready — exporter checks passed');await expect(panel).not.toContainText('Frame rate:');
 // The C64 cannot hold it, and frames are already at 20 frames a second, so no rate removes any.
 await loadProject(page,scroll('c64',2));await ui(page,'#c64Mode','selectOption','animation');
 await expect(panel).toContainText('Program memory exceeded');await expect(panel).not.toContainText('Frame rate:');
 await ui(page,'#exportC64');await expectStatus(page,'nativeExportFailed',{host:'C64'});
});
