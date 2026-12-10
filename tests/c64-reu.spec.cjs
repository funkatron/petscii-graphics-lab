// Expanded memory → REU: the editor downloads a multi-file D64 whose player, run under py65
// with an emulated REU, shows the editor's own planned frames in order.
const {test,expect,ui,download,contents,loadProject,project}=require('./helpers.cjs');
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
 await expect(page.locator('#c64Readiness')).toContainText('/ 664 blocks');
 const wait=page.waitForEvent('download');await ui(page,'#exportC64');const file=await wait;const stem=await page.locator('#projectFilename').inputValue();
 expect(file.suggestedFilename()).toMatch(new RegExp('^'+stem+'-c64-reu-.*-'+W+'x'+H+'\\.d64$'));
 await expect(page.locator('#status')).toContainText('C64 REU disk:');await expect(page.locator('#status')).toContainText('REU bytes');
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

test('REU reports mixed character sets, and other machines cannot choose it',async({page})=>{
 await loadProject(page,project([1,257],2,1));await ui(page,'#c64Memory','selectOption','reu');
 await expect(page.locator('#c64Readiness')).toContainText('Needs adjustment');await expect(page.locator('#c64Readiness')).toContainText('character sets');
 await ui(page,'#exportC64');await expect(page.locator('#status')).toContainText('C64 export failed');await expect(page.locator('#status')).toContainText('character sets');
 await expect(page.locator('#c64Memory option[value="c128-bank1"]')).toBeDisabled();
 await loadProject(page,project([160],1,1,{machine:'c128'}));
 await expect(page.locator('#c64Memory')).toHaveValue('none');await expect(page.locator('#c64Memory')).toBeEnabled();await expect(page.locator('#c64Memory option[value="reu"]')).toBeDisabled();await expect(page.locator('#c64Format')).toBeEnabled();
 await loadProject(page,project([160],1,1,{machine:'plus4'}));
 await expect(page.locator('#c64Memory')).toBeDisabled();await expect(page.locator('#c64Memory')).toHaveValue('none');
});
