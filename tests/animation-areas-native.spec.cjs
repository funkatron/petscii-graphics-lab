// Animation areas in native programs, run in the C64, C128 and Plus/4 CPU emulators.
const {spawnSync}=require('node:child_process');
const {ui,test,expect,download,loadProject,project}=require('./helpers.cjs');
const W=8,H=4;
const GRID=Array.from({length:W*H},(_,i)=>160+i%W);
const INKS=Array.from({length:W*H},(_,i)=>1+i%W);

test.beforeEach(async({page})=>{await page.goto('/');await page.locator('.app[data-ready=true]').waitFor()});

// Column wave has its own C64 player and Scroll has a pixel-smooth one; both draw the whole picture, so an area must not use them.
for(const [machine,emulator,effect] of [['c64','c64','scroll-x'],['c64','c64','column-wave'],['c128','c128','scroll-x'],['plus4','plus4','scroll-x']])
test(`${machine} program: ${effect} changes only the marked cells`,async({page})=>{
 const rows=['........','.######.','........','........'],marked=rows.join('').split('').map(c=>c==='#');
 const inks=machine==='plus4'?INKS.map(i=>i+48):INKS;
 await loadProject(page,project(GRID,W,H,{machine,cellColors:inks,animation:{effect,seconds:1,scale:1,background:'dark',scrollDirection:'left',motionArea:{on:true,rows}}}));
 await ui(page,'#c64Mode','selectOption','animation');
 const program=await download(page,'#exportC64');
 const run=spawnSync('python3',[`tests/${emulator}-emulate.py`],{input:JSON.stringify({prg:[...program],stopAfterTicks:70}),encoding:'utf8',maxBuffer:1e8});
 expect(run.status,run.stderr).toBe(0);
 const {snapshots}=JSON.parse(run.stdout),corner=Math.floor((25-H)/2)*40+Math.floor((40-W)/2);
 const changed=new Set();
 for(const shot of snapshots)GRID.forEach((id,i)=>{
  if(shot.screen[corner+Math.floor(i/W)*40+i%W]!==id)changed.add(i);
 });
 expect(changed.size).toBeGreaterThan(0);
 expect([...changed].filter(i=>!marked[i])).toEqual([]);
});

test('c64 program: two movements each change only their own marked cells',async({page})=>{
 const first=['########','........','........','........'],second=['........','........','.######.','........'];
 const inArea=rows=>rows.join('').split('').map(c=>c==='#');
 await loadProject(page,project(GRID,W,H,{machine:'c64',cellColors:INKS,animation:{effect:'scroll-x',seconds:1,scale:1,background:'dark',scrollDirection:'left',motionArea:{on:true,rows:first},motionExtras:[{effect:'scroll-x',scrollDirection:'right',area:{on:true,rows:second}}]}}));
 await ui(page,'#c64Mode','selectOption','animation');
 const program=await download(page,'#exportC64');
 const run=spawnSync('python3',['tests/c64-emulate.py'],{input:JSON.stringify({prg:[...program],stopAfterTicks:70}),encoding:'utf8',maxBuffer:1e8});
 expect(run.status,run.stderr).toBe(0);
 const {snapshots}=JSON.parse(run.stdout),corner=Math.floor((25-H)/2)*40+Math.floor((40-W)/2);
 const changed=new Set();
 for(const shot of snapshots)GRID.forEach((id,i)=>{
  if(shot.screen[corner+Math.floor(i/W)*40+i%W]!==id)changed.add(i);
 });
 const moved=rows=>[...changed].some(i=>inArea(rows)[i]);
 expect(moved(first)).toBe(true);expect(moved(second)).toBe(true);
 expect([...changed].filter(i=>!inArea(first)[i]&&!inArea(second)[i])).toEqual([]);
});

test('c64 program: two color effects each change only the inks of their own marked cells',async({page})=>{
 const first=['########','........','........','........'],second=['........','........','.######.','........'];
 const inArea=rows=>rows.join('').split('').map(c=>c==='#');
 await loadProject(page,project(GRID,W,H,{machine:'c64',cellColors:INKS,animation:{effect:'none',colorEffect:'color-wave',seconds:1,scale:1,background:'dark',colorArea:{on:true,rows:first},colorExtras:[{colorEffect:'color-cycle',area:{on:true,rows:second}}]}}));
 await ui(page,'#c64Mode','selectOption','animation');
 const program=await download(page,'#exportC64');
 const run=spawnSync('python3',['tests/c64-emulate.py'],{input:JSON.stringify({prg:[...program],stopAfterTicks:70}),encoding:'utf8',maxBuffer:1e8});
 expect(run.status,run.stderr).toBe(0);
 const {snapshots}=JSON.parse(run.stdout),corner=Math.floor((25-H)/2)*40+Math.floor((40-W)/2);
 const changed=new Set();
 for(const shot of snapshots)INKS.forEach((ink,i)=>{
  const at=corner+Math.floor(i/W)*40+i%W;
  expect(shot.screen[at]).toBe(GRID[i]);
  if((shot.colors[at]&15)!==ink)changed.add(i);
 });
 const touched=rows=>[...changed].some(i=>inArea(rows)[i]);
 expect(touched(first)).toBe(true);expect(touched(second)).toBe(true);
 expect([...changed].filter(i=>!inArea(first)[i]&&!inArea(second)[i])).toEqual([]);
});
