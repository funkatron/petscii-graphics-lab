// Expanded memory: the editor downloads a multi-file D64 whose player shows the editor's own
// planned frames in order — REU under py65 with an emulated REU (c64-emulate.py), and C128 bank 1
// (extra RAM) under py65 with MMU banking (c128-emulate.py), in 40 columns (VIC) and 80 columns (VDC model),
// and the Plus/4 256 KB expansion under py65 with its bank register (plus4-emulate.py).
const {expectStatus,test,expect,ui,download,contents,loadProject,project}=require('./helpers.cjs');
const {glyphRows}=require('./glyph-reference.cjs');
const fern=require('../assets/examples/gentle-fern.json');
const {spawnSync}=require('node:child_process');

// Test-only bridge to the editor's native frame builder (module scope is not global).
async function reuPage(page){
 await page.route('**/',async route=>{
  const response=await route.fetch();
  const body=(await response.text()).replace('(async()=>{','(async()=>{\n window.reuPlannedFrames=moving=>buildNativeExportFrames(animationSource(),moving);\n');
  await route.fulfill({response,body});
 });
 await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();
}

// Independent D64 reader: every directory entry and its sector chain.
function readFiles(disk){
 expect(disk.length).toBe(174848);
 const sectors=t=>t<18?21:t<25?19:t<31?18:17;
 const block=(t,s)=>{let preceding=0;for(let n=1;n<t;n++)preceding+=sectors(n);return disk.subarray((preceding+s)*256,(preceding+s+1)*256)};
 const dir=block(18,1),files=[];
 for(let e=0;e<8;e++){
  const entry=dir.subarray(e*32+2,e*32+32);if(entry[0]!==0x82)continue;
  const name=entry.subarray(3,19).toString('latin1').replace(/\xa0+$/,''),parts=[];let [t,s]=[entry[1],entry[2]],blocks=0;
  while(t){const b=block(t,s);blocks++;parts.push(b[0]?b.subarray(2):b.subarray(2,b[1]+1));[t,s]=[b[0],b[1]]}
  expect(blocks).toBe(entry.readUInt16LE(28));files.push({name,bytes:Buffer.concat(parts)});
 }
 return files;
}

// The 80-column chip counts colors with intensity as the lowest bit (vdcHardwareInk in vdc-colors.js).
const vdcInk=ink=>((ink&7)<<1)|(ink>>3);

// 80 columns: VDC screen code, then attribute = lowercase bank (bit 7) | reverse (bit 6) | ink.
function expectVdcPicture(shot,frame,W,H,label){
 const offset=Math.floor((25-H)/2)*80+Math.floor((80-W)/2),got=[],want=[];
 for(let i=0;i<W*H;i++){
  const at=offset+Math.floor(i/W)*80+i%W,glyph=frame.cells[i],code=glyph===''?32:glyph&255;
  got.push([shot.screen[at],glyph===''?null:shot.colors[at]]);
  want.push([code&127,glyph===''?null:(glyph>255?128:0)|(code>=128?64:0)|vdcInk(frame.inks[i])]);
 }
 expect(got,label).toEqual(want);
}

// 80 columns with characters of its own: the shape and ink each cell shows, not its character number.
function expectVdcShapes(shot,frame,W,H,label){
 const blank='0,0,0,0,0,0,0,0',offset=Math.floor((25-H)/2)*80+Math.floor((80-W)/2),got=[],want=[];
 for(let i=0;i<W*H;i++){
  const at=offset+Math.floor(i/W)*80+i%W,slot=shot.screen[at],glyph=frame.cells[i];
  const shown=shot.characters.slice(slot*16,slot*16+8).join(','),shape=glyph===''?blank:[...glyphRows(glyph)].join(',');
  got.push([shown,shown===blank?null:shot.colors[at]]);want.push([shape,shape===blank?null:vdcInk(frame.inks[i])]);
 }
 expect(got,label).toEqual(want);
}

function expectPicture(shot,frame,W,H,label){
 const offset=Math.floor((25-H)/2)*40+Math.floor((40-W)/2);
 for(let i=0;i<W*H;i++){
  const at=offset+Math.floor(i/W)*40+i%W,glyph=frame.cells[i];
  expect(shot.screen[at],label+' screen '+i).toBe(glyph===''?32:glyph&255);
  expect(shot.colors[at],label+' color '+i).toBe(frame.inks[i]&15);
 }
}

test.beforeEach(async({page})=>{await reuPage(page)});

test('Expanded memory REU downloads a disk whose player shows the planned frames',async({page})=>{
 const W=12,H=3,grid=Array.from({length:W*H},(_,i)=>i%5===0?'':[160,102,81,87,90][i%5]),cellColors=grid.map((_,i)=>(i*3)%16);
 await loadProject(page,project(grid,W,H,{cellColors,animation:{effect:'scroll-x',colorEffect:'color-wave',motionCycles:1,colorCycles:1,seconds:1,scale:1,background:'dark'}}));
 await ui(page,'#c64Mode','selectOption','animation');await ui(page,'#c64Repeats','fill','0');await ui(page,'#c64Format','selectOption','prg');
 await ui(page,'#c64Memory','selectOption','reu');
 await expect(page.locator('#c64Format')).toHaveValue('d64');await expect(page.locator('#c64Format')).toBeDisabled();
 await expect(page.locator('#exportC64')).toHaveText('Download C64 REU disk (.d64)');
 await expect(page.locator('#c64Readiness')).toContainText('Ready — REU exporter checks passed');
 await expect(page.locator('#c64Readiness')).toContainText('needs at least a 128 KB REU');
 await expect(page.locator('#c64Readiness')).toContainText('of 664 blocks');
 await expect(page.locator('#c64Readiness')).toContainText('Player');
 const wait=page.waitForEvent('download');await ui(page,'#exportC64');const file=await wait;const stem=await page.locator('#projectFilename').inputValue();
 expect(file.suggestedFilename()).toMatch(new RegExp('^'+stem+'-c64-reu-.*-'+W+'x'+H+'\\.d64$'));
 await expectStatus(page,'nativeReuReady',{host:'C64'});
 const files=readFiles(await contents(file));
 expect(files[0].name).toBe('ANIMATION');expect(files.slice(1).map(f=>f.name)).toEqual(files.slice(1).map((_,i)=>'F'+String(i).padStart(2,'0')));expect(files.length).toBeGreaterThan(1);
 expect([...files[0].bytes.subarray(0,2)]).toEqual([0x01,0x08]);
 const planned=await page.evaluate(()=>window.reuPlannedFrames(true));expect(planned.length).toBeGreaterThan(2);
 const changes=planned.filter((f,k)=>k===0||JSON.stringify([f.cells,f.inks])!==JSON.stringify([planned[k-1].cells,planned[k-1].inks]));
 const run=spawnSync('python3',['tests/c64-emulate.py'],{input:JSON.stringify({prg:[...files[0].bytes],files:Object.fromEntries(files.slice(1).map(f=>[f.name,[...f.bytes]])),reu:131072,stopAfterTicks:80,maxSteps:20000000}),encoding:'utf8',maxBuffer:1e8});
 expect(run.status,run.stderr).toBe(0);const out=JSON.parse(run.stdout);
 expect(out.loads.length).toBe(files.length-1);
 expect(out.snapshots.length).toBeGreaterThanOrEqual(changes.length);
 changes.forEach((frame,k)=>expectPicture(out.snapshots[k],frame,W,H,'frame '+k));
 // The same settings download the cached disk; None restores the standard choices.
 const url=await page.locator('#exportC64').getAttribute('data-download-url');await download(page,'#exportC64');await expect(page.locator('#exportC64')).toHaveAttribute('data-download-url',url);
 await ui(page,'#c64Memory','selectOption','none');await expect(page.locator('#c64Format')).toBeEnabled();await expect(page.locator('#exportC64')).toHaveText('Download C64 disk (.d64)');
});

test('a color effect on a still drawing downloads the smaller-frames REU player, and says so',async({page})=>{
 // Only colors change, so the glyphs are stored once and each frame stores its color changes.
 const W=20,H=10,grid=Array.from({length:W*H},(_,i)=>[160,102,81,87,90][i%5]),cellColors=grid.map((_,i)=>(i*3)%15+1);
 await loadProject(page,project(grid,W,H,{cellColors,animation:{effect:'none',colorEffect:'color-wave',motionCycles:1,colorCycles:1,seconds:1,scale:1,background:'dark'}}));
 await ui(page,'#c64Mode','selectOption','animation');await ui(page,'#c64Repeats','fill','0');await ui(page,'#c64Memory','selectOption','reu');
 const readiness=page.locator('#c64Readiness');
 await expect(readiness).toContainText('Ready — REU exporter checks passed');
 await expect(readiness).toContainText('Smaller frames.');
 await expect(readiness).toContainText('1 glyph layout and');
 await expect(readiness).toContainText('bytes of changes');
 // It fits at the editor's timing, so the frame rate is not lowered and nothing says it was.
 await expect(readiness).not.toContainText('Frame rate:');
 await expect(readiness).toContainText('RUN/STOP can take up to one frame');
 const wait=page.waitForEvent('download');await ui(page,'#exportC64');const file=await wait;
 await expectStatus(page,'nativeReuReady',{smallerFrames:true});
 const files=readFiles(await contents(file));
 const planned=await page.evaluate(()=>window.reuPlannedFrames(true));expect(planned.length).toBeGreaterThan(2);
 const changes=planned.filter((f,k)=>k===0||JSON.stringify([f.cells,f.inks])!==JSON.stringify([planned[k-1].cells,planned[k-1].inks]));
 const run=spawnSync('python3',['tests/c64-emulate.py'],{input:JSON.stringify({prg:[...files[0].bytes],files:Object.fromEntries(files.slice(1).map(f=>[f.name,[...f.bytes]])),reu:131072,stopAfterTicks:80,maxSteps:20000000}),encoding:'utf8',maxBuffer:1e8});
 expect(run.status,run.stderr).toBe(0);const out=JSON.parse(run.stdout);
 expect(out.snapshots.length).toBeGreaterThanOrEqual(changes.length);
 changes.forEach((frame,k)=>expectPicture(out.snapshots[k],frame,W,H,'frame '+k));
});

test('the frame rate is lowered only when the animation does not fit at the editor\'s timing, and the panel says so',async({page})=>{
 // A full-screen scroll with a color wave that does not line up with it: 160 different frames at the editor's
 // timing, too many for one disk. At 30 frames a second it is 120 frames, which fit.
 const dense=Array.from({length:40*25},(_,i)=>(i*7)%128),animation={effect:'scroll-x',colorEffect:'color-wave',motionCycles:4,colorCycles:3,seconds:4,scale:1,background:'dark'};
 await loadProject(page,project(dense,40,25,{cellColors:dense.map((_,i)=>i%16),animation}));
 await ui(page,'#c64Mode','selectOption','animation');await ui(page,'#c64Repeats','fill','0');await ui(page,'#c64Memory','selectOption','reu');
 const readiness=page.locator('#c64Readiness');
 await expect(readiness).toContainText('Ready — REU exporter checks passed');
 await expect(readiness).toContainText(/Frames120(?!\d)/);
 await expect(readiness).toContainText('Frame rate: 30 frames a second, lower than in the editor. At the editor’s timing this animation does not fit on one disk.');
 const wait=page.waitForEvent('download');await ui(page,'#exportC64');await wait;
 await expectStatus(page,'nativeReuReady',{frames:120,framesPerSecond:30});
 // The editor's own animation is untouched: it still plans 160 frames.
 expect(await page.evaluate(()=>window.reuPlannedFrames(true).length)).toBe(160);
 // The same drawing with a longer loop already has frames of 50 ms or more: no lower rate removes any, so it is refused as before.
 await loadProject(page,project(dense,40,25,{cellColors:dense.map((_,i)=>i%16),animation:{...animation,seconds:8}}));
 await ui(page,'#c64Mode','selectOption','animation');await ui(page,'#c64Memory','selectOption','reu');
 await expect(readiness).toContainText('Needs adjustment');await expect(readiness).not.toContainText('Frame rate:');
});

test('REU reports mixed character sets, and other machines cannot choose it',async({page})=>{
 await loadProject(page,project([1,257],2,1));await ui(page,'#c64Memory','selectOption','reu');
 await expect(page.locator('#c64Readiness')).toContainText('Needs adjustment');await expect(page.locator('#c64Readiness')).toContainText('character sets');
 await ui(page,'#exportC64');await expectStatus(page,'nativeExportFailed',{host:'C64',reason:expect.stringContaining('character sets')});
 await expect(page.locator('#c64Memory option[value="c128-bank1"]')).toBeDisabled();
 await loadProject(page,project([160],1,1,{machine:'c128'}));
 await expect(page.locator('#c64Memory')).toHaveValue('none');await expect(page.locator('#c64Memory')).toBeEnabled();await expect(page.locator('#c64Memory option[value="reu"]')).toBeDisabled();await expect(page.locator('#c64Memory option[value="c128-bank1"]')).toBeEnabled();await expect(page.locator('#c64Format')).toBeEnabled();
 await loadProject(page,project([160],1,1,{machine:'c128-80'}));
 await expect(page.locator('#c64Memory')).toBeEnabled();await expect(page.locator('#c64Memory option[value="reu"]')).toBeDisabled();await expect(page.locator('#c64Memory option[value="c128-bank1"]')).toBeEnabled();
 await expect(page.locator('#c64Memory option[value="plus4-hannes"]')).toBeDisabled();
 await loadProject(page,project([160],1,1,{machine:'plus4'}));
 await expect(page.locator('#c64Memory')).toBeEnabled();await expect(page.locator('#c64Memory')).toHaveValue('none');
 await expect(page.locator('#c64Memory option[value="reu"]')).toBeDisabled();await expect(page.locator('#c64Memory option[value="c128-bank1"]')).toBeDisabled();await expect(page.locator('#c64Memory option[value="plus4-hannes"]')).toBeEnabled();
 await expect(page.locator('#c64Format')).toBeEnabled();
});

test('Plus/4 256 KB expansion downloads a disk whose player shows the planned frames',async({page})=>{
 const W=16,H=4,grid=Array.from({length:W*H},(_,i)=>i%7===0?'':[160,102,81,87,90,78,77][i%7]),cellColors=grid.map((_,i)=>(i*5)%121);
 await loadProject(page,project(grid,W,H,{machine:'plus4',cellColors,animation:{effect:'scroll-x',motionCycles:1,seconds:1,scale:1,background:'dark'}}));
 await ui(page,'#c64Mode','selectOption','animation');await ui(page,'#c64Repeats','fill','2');
 await ui(page,'#c64Memory','selectOption','plus4-hannes');
 await expect(page.locator('#c64Format')).toHaveValue('d64');await expect(page.locator('#c64Format')).toBeDisabled();
 await expect(page.locator('#exportC64')).toHaveText('Download Plus/4 expansion disk (.d64)');
 await expect(page.locator('#c64MemoryHelp')).toContainText('Needs a Hannes 256 KB memory expansion');
 const readiness=page.locator('#c64Readiness');
 await expect(readiness).toContainText('Ready — Plus/4 expansion exporter checks passed');
 await expect(readiness).toContainText('Frame data');await expect(readiness).toContainText('in 1 expansion bank, and draws straight from there');
 await expect(readiness).toContainText('Checked in the VICE emulator only');await expect(readiness).not.toContainText('Frame rate:');
 const wait=page.waitForEvent('download');await ui(page,'#exportC64');const file=await wait;const stem=await page.locator('#projectFilename').inputValue();
 expect(file.suggestedFilename()).toMatch(new RegExp('^'+stem+'-plus4-256k-.*-'+W+'x'+H+'\\.d64$'));
 await expectStatus(page,'nativeExpansionReady',{host:'Plus/4'});
 const files=readFiles(await contents(file));
 expect(files.map(f=>f.name)).toEqual(['ANIMATION','F00']);
 expect([...files[0].bytes.subarray(0,2)]).toEqual([0x01,0x10]);expect([...files[1].bytes.subarray(0,2)]).toEqual([0x00,0x40]);
 const planned=await page.evaluate(()=>window.reuPlannedFrames(true));expect(planned.length).toBeGreaterThan(2);
 // TED attribute byte for each ink, from the editor's own color module.
 const attrs=await page.evaluate(async frames=>{const {tedToAttr}=await import('./plus4-colors.js');return frames.map(f=>f.inks.map(tedToAttr))},planned);
 const pictures=planned.map((f,k)=>({cells:f.cells.map(g=>g===''?32:g&255),attrs:attrs[k]}));
 const changes=pictures.filter((f,k)=>k===0||JSON.stringify(f)!==JSON.stringify(pictures[k-1]));
 const run=spawnSync('python3',['tests/plus4-emulate.py'],{input:JSON.stringify({prg:[...files[0].bytes],files:{F00:[...files[1].bytes]},stopAfterTicks:200}),encoding:'utf8',maxBuffer:1e8});
 expect(run.status,run.stderr).toBe(0);const out=JSON.parse(run.stdout);
 expect(out.loads).toEqual([{name:'F00',address:0x4000,length:files[1].bytes.length-2,bank:0,device:8}]);
 const offset=Math.floor((25-H)/2)*40+Math.floor((40-W)/2),shown=shot=>({cells:pictures[0].cells.map((_,i)=>shot.screen[offset+Math.floor(i/W)*40+i%W]),attrs:pictures[0].cells.map((_,i)=>shot.colors[offset+Math.floor(i/W)*40+i%W])});
 // Two repetitions, then the last frame holds until RUN/STOP.
 expect(out.snapshots.length).toBeGreaterThanOrEqual(changes.length);
 changes.forEach((frame,k)=>expect(shown(out.snapshots[k]),'frame '+k).toEqual(frame));
 expect(shown(out.snapshots.at(-1)),'held frame').toEqual(pictures.at(-1));
 // Without the expansion the same disk says what is missing.
 const bare=spawnSync('python3',['tests/plus4-emulate.py'],{input:JSON.stringify({prg:[...files[0].bytes],files:{F00:[...files[1].bytes]},expansion:false,expectClears:0}),encoding:'utf8',maxBuffer:1e8});
 expect(bare.status,bare.stderr).toBe(0);expect(JSON.parse(bare.stdout).printed).toContain('MEMORY EXPANSION NOT FOUND');
});

test('Plus/4 expansion: the frame rate is lowered only when the machine cannot draw the frames in time',async({page})=>{
 // Every cell of a full screen changes in every frame of this scroll. Over four seconds each frame is on screen long enough to draw.
 const dense=Array.from({length:40*25},(_,i)=>(i*7)%128),readiness=page.locator('#c64Readiness');
 await loadProject(page,project(dense,40,25,{machine:'plus4',animation:{effect:'scroll-x',motionCycles:1,seconds:4,scale:1,background:'dark'}}));
 await ui(page,'#c64Mode','selectOption','animation');await ui(page,'#c64Memory','selectOption','plus4-hannes');
 await expect(readiness).toContainText('Ready — Plus/4 expansion exporter checks passed');await expect(readiness).toContainText(/Frames40(?!\d)/);await expect(readiness).not.toContainText('Frame rate:');
 // Over one second the same frames would each last 25 ms, too short to draw. At 30 frames a second they fit, so 20 is not used.
 await loadProject(page,project(dense,40,25,{machine:'plus4',animation:{effect:'scroll-x',motionCycles:1,seconds:1,scale:1,background:'dark'}}));
 await ui(page,'#c64Mode','selectOption','animation');await ui(page,'#c64Memory','selectOption','plus4-hannes');
 await expect(readiness).toContainText(/Frames30(?!\d)/);await expect(readiness).toContainText('Ready — Plus/4 expansion exporter checks passed');
 await expect(readiness).toContainText('Frame rate: 30 frames a second, lower than in the editor. At the editor’s timing this animation does not fit in the expansion, or changes more than the Plus/4 can draw in time.');
 const wait=page.waitForEvent('download');await ui(page,'#exportC64');await wait;
 await expectStatus(page,'nativeExpansionReady',{framesPerSecond:30});
});

test('Expanded memory C128 extra RAM downloads a disk whose player shows the planned frames',async({page})=>{
 const W=16,H=4,grid=Array.from({length:W*H},(_,i)=>i%7===0?'':[160,102,81,87,90,78,77][i%7]),cellColors=grid.map((_,i)=>(i*5)%16);
 await loadProject(page,project(grid,W,H,{machine:'c128',cellColors,animation:{effect:'scroll-x',colorEffect:'color-wave',motionCycles:1,colorCycles:1,seconds:1,scale:1,background:'dark'}}));
 await ui(page,'#c64Mode','selectOption','animation');await ui(page,'#c64Repeats','fill','2');
 await ui(page,'#c64Memory','selectOption','c128-bank1');
 await expect(page.locator('#c64Format')).toHaveValue('d64');await expect(page.locator('#c64Format')).toBeDisabled();
 await expect(page.locator('#exportC64')).toHaveText('Download C128 extra RAM disk (.d64)');
 await expect(page.locator('#c64Readiness')).toContainText('Ready — C128 extra RAM exporter checks passed');
 await expect(page.locator('#c64Readiness')).toContainText('Extra RAM');await expect(page.locator('#c64Readiness')).toContainText('Whole pictures.');
 const wait=page.waitForEvent('download');await ui(page,'#exportC64');const file=await wait;const stem=await page.locator('#projectFilename').inputValue();
 expect(file.suggestedFilename()).toMatch(new RegExp('^'+stem+'-c128-ram-.*-'+W+'x'+H+'\\.d64$'));
 await expectStatus(page,'nativeExtraRamReady',{host:'C128'});
 const files=readFiles(await contents(file));
 expect(files.map(f=>f.name)).toEqual(['ANIMATION','F00']);
 expect([...files[0].bytes.subarray(0,2)]).toEqual([0x01,0x1c]);expect([...files[1].bytes.subarray(0,2)]).toEqual([0x00,0x40]);
 const planned=await page.evaluate(()=>window.reuPlannedFrames(true));expect(planned.length).toBeGreaterThan(2);
 const changes=planned.filter((f,k)=>k===0||JSON.stringify([f.cells,f.inks])!==JSON.stringify([planned[k-1].cells,planned[k-1].inks]));
 const run=spawnSync('python3',['tests/c128-emulate.py'],{input:JSON.stringify({prg:[...files[0].bytes],files:{F00:[...files[1].bytes]},stopAfterTicks:200}),encoding:'utf8',maxBuffer:1e8});
 expect(run.status,run.stderr).toBe(0);const out=JSON.parse(run.stdout);
 expect(out.loads).toEqual([{name:'F00',address:0x4000,length:files[1].bytes.length-2,bank:1}]);
 // Two repetitions, then the last frame holds until RUN/STOP.
 expect(out.snapshots.length).toBeGreaterThanOrEqual(changes.length);
 changes.forEach((frame,k)=>expectPicture(out.snapshots[k],frame,W,H,'frame '+k));
 expectPicture(out.snapshots.at(-1),planned.at(-1),W,H,'held frame');
 // A full-screen 40 × 25 scroll has 40 different pictures (80,000 bytes whole). Its colors never change, so the smaller-frames player stores them once.
 const dense=Array.from({length:40*25},(_,i)=>(i*7)%128);
 await loadProject(page,project(dense,40,25,{machine:'c128',animation:{effect:'scroll-x',motionCycles:2,seconds:8,scale:1,background:'dark'}}));
 await ui(page,'#c64Mode','selectOption','animation');await ui(page,'#c64Memory','selectOption','c128-bank1');
 await expect(page.locator('#c64Readiness')).toContainText('Ready — C128 extra RAM exporter checks passed');await expect(page.locator('#c64Readiness')).toContainText('40 glyph layouts and 1 color layout stored whole');await expect(page.locator('#c64Readiness')).toContainText('Smaller frames.');await expect(page.locator('#c64Readiness')).toContainText('41,000 of 97,790 bytes');
 // A color wave that does not line up with the scroll makes 78 different pictures with 78 different color layouts: too many for either player.
 // Its frames already last 100 ms, so no lower frame rate removes any. Wait for this case's own text; the panel still shows the last case until the check finishes.
 await loadProject(page,project(dense,40,25,{machine:'c128',cellColors:dense.map((_,i)=>i%16),animation:{effect:'scroll-x',colorEffect:'color-wave',motionCycles:2,colorCycles:3,seconds:8,scale:1,background:'dark'}}));
 await ui(page,'#c64Mode','selectOption','animation');await ui(page,'#c64Memory','selectOption','c128-bank1');
 await expect(page.locator('#c64Readiness')).toContainText('Needs adjustment');await expect(page.locator('#c64Readiness')).toContainText(/Frames78(?!\d)/);await expect(page.locator('#c64Readiness')).toContainText('C128 extra RAM holds 96,000');await expect(page.locator('#c64Readiness')).not.toContainText('Frame rate:');
});

// Downloads the C128 80-column disk of the open project and plays it. Returns the pictures shown and the ones planned.
async function playVdcDisk(page,stopAfterTicks,options={}){
 const wait=page.waitForEvent('download');await ui(page,'#exportC64');const file=await wait;
 await expectStatus(page,'nativeExtraRamReady',{host:'C128 80-col'});
 const files=readFiles(await contents(file));
 expect(files[0].name).toBe('ANIMATION');expect([...files[0].bytes.subarray(0,2)]).toEqual([0x01,0x1c]);
 const planned=await page.evaluate(()=>window.reuPlannedFrames(true));expect(planned.length).toBeGreaterThan(2);
 const changes=planned.filter((f,k)=>k===0||JSON.stringify([f.cells,f.inks])!==JSON.stringify([planned[k-1].cells,planned[k-1].inks]));
 const data=Object.fromEntries(files.slice(1).map(f=>[f.name,[...f.bytes]]));
 const run=spawnSync('python3',['tests/c128-emulate.py'],{input:JSON.stringify({prg:[...files[0].bytes],files:data,stopAfterTicks,display:'vdc',mode80:true,expectClears:2,maxSteps:60000000,...options}),encoding:'utf8',maxBuffer:1e9});
 expect(run.status,run.stderr).toBe(0);const out=JSON.parse(run.stdout);
 expect(out.snapshots.length).toBeGreaterThanOrEqual(changes.length);
 return {file,shots:out.snapshots,changes};
}

test('C128 80-col extra RAM downloads a disk whose player draws the planned frames on the VDC, with both character sets',async({page})=>{
 test.setTimeout(60000);
 const W=60,H=6,grid=Array.from({length:W*H},(_,i)=>i%7===0?'':[160,102,81,87,256+90,256+1,77][i%7]),cellColors=grid.map((_,i)=>(i*5)%16);
 await loadProject(page,project(grid,W,H,{machine:'c128-80',cellColors,animation:{effect:'scroll-x',colorEffect:'color-wave',motionCycles:1,colorCycles:1,seconds:2,scale:1,background:'dark'}}));
 await ui(page,'#c64Mode','selectOption','animation');await ui(page,'#c64Repeats','fill','1');
 await ui(page,'#c64Memory','selectOption','c128-bank1');
 await expect(page.locator('#c64Format')).toHaveValue('d64');await expect(page.locator('#c64Format')).toBeDisabled();
 await expect(page.locator('#c64MemoryHelp')).toContainText('80-column screen at 2 MHz');
 await expect(page.locator('#exportC64')).toHaveText('Download C128 80-col extra RAM disk (.d64)');
 const readiness=page.locator('#c64Readiness');
 await expect(readiness).toContainText('Ready — C128 extra RAM exporter checks passed');
 await expect(readiness).toContainText('Smaller frames.');await expect(readiness).toContainText('different row changes');
 const {file,shots,changes}=await playVdcDisk(page,150,{customCharacters:true});const stem=await page.locator('#projectFilename').inputValue();
 expect(file.suggestedFilename()).toMatch(new RegExp('^'+stem+'-c128-80-ram-.*-'+W+'x'+H+'\\.d64$'));
 changes.forEach((frame,k)=>expectVdcShapes(shots[k],frame,W,H,'frame '+k));
 expectVdcShapes(shots.at(-1),changes.at(-1),W,H,'held frame');
});

test('C128 80-col extra RAM uses whole pictures when there are too many characters and colors for row changes',async({page})=>{
 test.setTimeout(60000);
 // 400 cells, each a different pair of character and color; the row-change player can name 256.
 const W=40,H=10,grid=Array.from({length:W*H},(_,i)=>1+i%25),cellColors=grid.map((_,i)=>Math.floor(i/25));
 await loadProject(page,project(grid,W,H,{machine:'c128-80',cellColors,animation:{effect:'scroll-x',motionCycles:1,seconds:4,scale:1,background:'dark'}}));
 await ui(page,'#c64Mode','selectOption','animation');await ui(page,'#c64Repeats','fill','1');await ui(page,'#c64Memory','selectOption','c128-bank1');
 const readiness=page.locator('#c64Readiness');
 await expect(readiness).toContainText('Ready — C128 extra RAM exporter checks passed');await expect(readiness).toContainText('Whole pictures.');
 const {shots,changes}=await playVdcDisk(page,300);
 changes.forEach((frame,k)=>expectVdcPicture(shots[k],frame,W,H,'frame '+k));
});

test('the 80-column example downloads as a disk at 15 frames a second, and the panel says what that costs',async({page})=>{
 test.setTimeout(60000);
 await loadProject(page,fern);
 await ui(page,'#c64Mode','selectOption','animation');await ui(page,'#c64Repeats','fill','0');await ui(page,'#c64Memory','selectOption','c128-bank1');
 const readiness=page.locator('#c64Readiness');
 await expect(readiness).toContainText('Ready — C128 extra RAM exporter checks passed');
 await expect(readiness).toContainText('Frame rate: 15 frames a second, lower than in the editor.');
 await expect(readiness).toContainText('changes more than the 80-column screen can show in time');
 await expect(readiness).toContainText(/some frames appear up to about 0\.1\d? seconds late/);
 const wait=page.waitForEvent('download');await ui(page,'#exportC64');const files=readFiles(await contents(await wait));
 expect(files.map(f=>f.name)).toEqual(['ANIMATION','F00','F01','F02']);
 await expectStatus(page,'nativeExtraRamReady',{host:'C128 80-col',frames:120,framesPerSecond:15});
});

test('C128 80-col extra RAM: an animation too busy to keep time downloads with a warning; one that does not fit is refused',async({page})=>{
 test.setTimeout(60000);
 const readiness=page.locator('#c64Readiness');
 await loadProject(page,{...fern,animation:{effect:'kaleidoscope',motionCycles:1,seconds:4,scale:1,background:'dark'}});
 await ui(page,'#c64Mode','selectOption','animation');await ui(page,'#c64Memory','selectOption','c128-bank1');
 await expect(readiness).toContainText(/Drawing an average frame takes about \d+ ms; shorter frames play late\./);
 await expect(readiness).toContainText('Frame rate: 15 frames a second');await expect(readiness).not.toContainText('Needs adjustment');
 await expect(readiness).not.toContainText('does not build up');
 // Stars move in most cells on every frame, in three layers: more than 97,790 bytes at every rate.
 await loadProject(page,{...fern,animation:{effect:'starfield',motionCycles:1,seconds:8,scale:1,background:'dark'}});
 await ui(page,'#c64Mode','selectOption','animation');await ui(page,'#c64Memory','selectOption','c128-bank1');
 await expect(readiness).toContainText('Needs adjustment');await expect(readiness).toContainText('C128 extra RAM holds 97,790');
 await expect(readiness).not.toContainText('Frame rate:');
});
