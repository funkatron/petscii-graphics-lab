// Optional full-machine integration suite. ROMs and VICE stay outside this repo.
import test from 'node:test';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {ViceMonitor,freePort} from './vice-monitor.mjs';

const {createC64Program,createD64Disk}=await import(new URL('../c64-export.js',import.meta.url));
const {compileProceduralVicProgram,proceduralFramePicture}=await import(new URL('../c64-procedural-codegen.js',import.meta.url));
const {animationCount}=await import(new URL('../animation-frames.js',import.meta.url));
const {COLUMN_WAVE_EFFECT,FLD_BLINDS_EFFECT}=await import(new URL('../project-validation.js',import.meta.url));
const {createC64KaleidoscopeProgram}=await import(new URL('../c64-kaleidoscope-player.js',import.meta.url));
const {createC64MeltProgram}=await import(new URL('../c64-melt-player.js',import.meta.url));
const {animationCells,animationDelay}=await import(new URL('../animation-frames.js',import.meta.url));
const {buildMirrorTables}=await import(new URL('../glyph-mirror.js',import.meta.url));
const executable=process.env.VICE_EXECUTABLE;
const data=process.env.VICE_DATA_DIR;
assert.ok(executable&&data,'Set VICE_EXECUTABLE and VICE_DATA_DIR; see docs/vice-validation.md');
const rom=await readFile(join(data,'C64/chargen-901225-01.bin'));
assert.equal(createHash('sha256').update(rom).digest('hex'),'fd0d53b8480e86163ac98998976c72cc58d5dd8eb824ed7b829774e74213b420','Reference C64 character ROM');
const displayRegisters=[0xdd00,0xdd02,0xd011,0xd016,0xd018,0xd020,0xd021,0xcc,0x288];

async function launch(t,model){
 const dir=await mkdtemp(join(tmpdir(),'petscii-vice-')),port=await freePort();
 const args=['-console','-default','-directory',resolve(data),'-model',model,
  '-kernal',join(data,'C64/kernal-901227-03.bin'),'-basic',join(data,'C64/basic-901226-01.bin'),
  '-chargen',join(data,'C64/chargen-901225-01.bin'),'-dos1541II',join(data,'DRIVES/dos1541ii-251968-03.bin'),
  '-drive8type','1542','-drive8truedrive','+virtualdev8','-autostartprgmode','1',
  '+sound','-warp','-binarymonitor','-binarymonitoraddress','127.0.0.1:'+port];
 const child=spawn(executable,args);let log='';
 child.on('error',e=>{log+=e.message});child.stdout.on('data',b=>{log+=b});child.stderr.on('data',b=>{log+=b});
 let monitor;
 t.after(async()=>{monitor?.close();child.kill('SIGKILL');await rm(dir,{recursive:true,force:true});});
 try{monitor=await ViceMonitor.connect(port,child)}catch(e){throw Error(e.message+'\n'+log)}
 return {monitor,dir};
}
async function resource(m,name){const text=Buffer.from(name);const {body}=await m.command(0x51,Buffer.concat([Buffer.from([text.length]),text]));assert.equal(body[0],1);return body.readUIntLE(2,body[1])}
async function tick(m){const b=await m.memory(0xa0,0xa2);return b[0]*65536+b[1]*256+b[2]}
async function io(m,address){const value=(await m.memory(address,address,3))[0];return address===0xd011?value&127:value}
async function registers(m){return Promise.all(displayRegisters.map(a=>io(m,a)))}
// With blankInks 'any', the ink under a blank artwork cell (screen code 32, which shows only the background) is not compared.
async function picture(m,frame,columns,rows,ink,{blankInks='exact'}={}){
 const screen=Buffer.alloc(1000,32),colors=Buffer.alloc(1000,ink),actual=(await m.memory(0xd800,0xdbe7,3)).map(v=>v&15);
 for(let y=0;y<rows;y++)for(let x=0;x<columns;x++){const i=y*columns+x,d=(Math.floor((25-rows)/2)+y)*40+Math.floor((40-columns)/2)+x;screen[d]=frame.cells[i]===''?32:frame.cells[i];colors[d]=blankInks==='any'&&screen[d]===32?actual[d]:frame.inks[i]}
 assert.deepEqual(await m.memory(0x400,0x7e7),screen,'All 1000 screen codes');
 assert.deepEqual(actual,colors,'All 1000 color cells');
 assert.deepEqual(await m.memory(0x7e8,0x7ff),m.spriteTail,'Sprite pointers preserved');
 assert.deepEqual((await m.memory(0xdbe8,0xdbff,3)).map(v=>v&15),m.colorTail,'Color writes stop after 1000 cells');
}
async function load(m,dir,program,format){
 const path=join(dir,'picture.'+format);await writeFile(path,format==='d64'?createD64Disk(program.bytes,'PICTURE'):program.bytes);
 await m.checkpoint(program.debugSymbols.entry);await m.autostart(path);await m.resume(program.debugSymbols.entry);
 assert.deepEqual(await m.memory(0x801,0x801+program.bytes.length-3),Buffer.from(program.bytes.slice(2)),'KERNAL/drive loaded exact player bytes');
 if(format==='d64'){assert.equal(await resource(m,'Drive8TrueEmulation'),1);assert.equal(await resource(m,'VirtualDevice8'),0);assert.equal(await resource(m,'Drive8Type'),1542)}
 m.spriteTail=await m.memory(0x7e8,0x7ff);m.colorTail=(await m.memory(0xdbe8,0xdbff,3)).map(v=>v&15);
 const before={registers:await registers(m),scratch:await m.memory(0xfb,0xfe),sp:(await m.registers()).get('SP')};
 // SYS's return address is already on the real machine stack.
 const ret=await m.memory(0x100+before.sp+1,0x100+before.sp+2);before.returnAddress=ret.readUInt16LE()+1;
 return before;
}
async function stopAndReturn(m,p,before){
 await m.checkpoint(p.debugSymbols.exit);
 // Inject the KERNAL's RUN/STOP scan result, leaving STOP/CHROUT ROM routines intact.
 // Physical keyboard/CIA scanning remains a separate hardware interaction check.
 await m.write(0x91,Buffer.from([0x7f]));await m.resume(p.debugSymbols.exit);
 await m.checkpoint(before.returnAddress);await m.resume(before.returnAddress);
 assert.deepEqual(await registers(m),before.registers,'Display registers restored');
 assert.deepEqual(await m.memory(0xfb,0xfe),before.scratch,'Scratch bytes restored');
 assert.equal((await m.registers()).get('SP'),before.sp+2,'SYS stack balanced');
 await m.checkpoint(0xffcf);await m.resume(0xffcf); // BASIC waits for keyboard input.
 const screen=await m.memory(0x400,0x7e7);
 assert.ok(screen.includes(Buffer.from([18,5,1,4,25,46])),'BASIC printed READY.');
}
// The last raster line of the artwork area (PAL and NTSC); the rest of each video frame is bottom border.
const LAST_ARTWORK_LINE=250;
/**
 * Stop again at `address` (a loop that leaves the screen unchanged, such as the hold) once the beam is in the
 * bottom border, so the whole picture in VICE's display capture comes from the video frame just drawn. Captured
 * mid-frame, VICE 3.7 sometimes shows part of the last text row as background (seen only at raster line 209),
 * although screen and color memory are correct. A temporary checkpoint would run before the condition is set,
 * so this one is permanent and removed after the stop.
 */
async function stopInBottomBorder(m,address){
 const number=await m.checkpoint(address,{temporary:false});
 await m.condition(number,'RL > $'+LAST_ARTWORK_LINE.toString(16));
 await m.resume(address);
 await m.deleteCheckpoint(number);
 const line=(await m.memory(0xd012,0xd012,3))[0]|(((await m.memory(0xd011,0xd011,3))[0]&128)<<1);
 assert.ok(line>LAST_ARTWORK_LINE,'Stopped in the bottom border, at raster line '+line);
}
async function pixels(m,cells,inks,charset,columns,rows,background){
 const {body}=await m.command(0x84,Buffer.from([1,0]));
 const width=body.readUInt16LE(4),height=body.readUInt16LE(6),x=body.readUInt16LE(8),y=body.readUInt16LE(10);
 assert.equal(body[16],8);const buffer=body.subarray(21);// VICE 3.7 truncates four trailing border bytes in this response.
 assert.ok([width*height,width*height-4].includes(buffer.length),'Expected display buffer length');
 // VICE 3.7's inner-screen Y metadata is one raster line later than its buffer.
 // Locate the origin in the adjacent border lines, then require every artwork pixel.
 const matches=(ox,oy)=>{for(let py=0;py<rows*8;py++)for(let px=0;px<columns*8;px++){
  const i=(py>>3)*columns+(px>>3),code=cells[i]===''?32:cells[i];
  const bits=rom[charset*2048+code*8+(py&7)],expected=bits&(128>>(px&7))?inks[i]:background;
  if(buffer[(oy+py)*width+ox+px]!==expected)return false;
 }return true};
 assert.ok([y-1,y,y+1].some(oy=>matches(x+Math.floor((40-columns)/2)*8,oy+Math.floor((25-rows)/2)*8)),'VIC-II pixels match character ROM and per-cell colors');
}

for(const model of ['c64','ntsc'])for(const charset of [0,1]){
 test(`${model}, bank ${charset}: still ${charset?'D64':'PRG'}, all 256 glyphs, real VIC-II pixels and BASIC return`,{timeout:60000},async t=>{
  const {monitor:m,dir}=await launch(t,model),frame={cells:Array.from({length:256},(_,i)=>i),inks:Array.from({length:256},(_,i)=>i%15+(i%15>=6?1:0)),durationMs:500};
  const p=createC64Program({columns:16,rows:16,charset,background:6,ink:14,frames:[frame],repetitions:1});
  const before=await load(m,dir,p,charset?'d64':'prg');
  await m.checkpoint(p.debugSymbols.hold);await m.resume(p.debugSymbols.hold);
  await picture(m,frame,16,16,14);assert.equal(await io(m,0xd018),charset?0x17:0x15);
  await stopInBottomBorder(m,p.debugSymbols.hold);
  await pixels(m,frame.cells,frame.inks,charset,16,16,6);
  await stopAndReturn(m,p,before);
 });
 test(`${model}, bank ${charset}: D64 composite ${charset?'continuous':'two loops and hold'}, IRQ timing and STOP`,{timeout:60000},async t=>{
  const {monitor:m,dir}=await launch(t,model);
  const ramp=[2,8,7,13,3,14,6,4],frames=Array.from({length:8},(_,f)=>({
   cells:Array.from({length:8},(_,i)=>i%4===(4-f%4)%4?(i<4?0:160):''),
   inks:Array.from({length:8},(_,i)=>ramp[(i+f)%8]),durationMs:125}));
  const p=createC64Program({columns:4,rows:2,charset,background:6,ink:14,frames,repetitions:charset?0:2});
  const before=await load(m,dir,p,'d64');
  await m.write(0xa0,Buffer.from([0,0,245]));let first;
  for(let i=0;i<(charset?24:16);i++){
   await m.checkpoint(p.debugSymbols.frameReady);await m.resume(p.debugSymbols.frameReady);
   await picture(m,frames[i%8],4,2,14);const now=await tick(m);first??=now;
   assert.ok(Math.abs(now-first-Math.round(i*7.5))<=1,`Frame ${i} clock timing: ${now-first}`);
  }
  if(!charset){await m.checkpoint(p.debugSymbols.hold);await m.resume(p.debugSymbols.hold);assert.ok(Math.abs((await tick(m))-first-120)<=1);await picture(m,frames[7],4,2,14)}
  await stopAndReturn(m,p,before);

 });
}

// Exercise the two compression extremes, short sparse updates, and unequal holds.
// Observe real KERNAL ticks around the decoder; host wall time is irrelevant.
const workloads=[
 {name:'full-screen repeated runs',frames:[0,1].map(f=>({cells:Array(1000).fill(f?81:160),inks:Array(1000).fill(f?7:2),durationMs:100}))},
 {name:'full-screen fragmented runs near the processing limit',frames:[0,1].map(f=>({cells:Array.from({length:1000},(_,i)=>(i+f)%256),inks:Array.from({length:1000},(_,i)=>(i+f)%16),durationMs:1000*8/60}))},
 {name:'sparse fast full-screen movement',frames:[0,1,2,3].map(f=>({cells:Array.from({length:1000},(_,i)=>i%40===f?160:32),inks:Array.from({length:1000},(_,i)=>i%40===f?2:14),durationMs:50}))},
 {name:'fragmented updates with unequal holds',frames:[500,400,450].map((durationMs,f)=>({cells:Array.from({length:1000},(_,i)=>(i+f)%256),inks:Array.from({length:1000},(_,i)=>(i+f)%16),durationMs}))},
];
for(const model of ['c64','ntsc'])for(const workload of workloads){
 test(`${model}: ${workload.name}, two loops without accumulated lag`,{timeout:60000},async t=>{
  const {monitor:m,dir}=await launch(t,model),frames=workload.frames;
  const p=createC64Program({columns:40,rows:25,charset:0,background:6,ink:14,frames,repetitions:2});
  const before=await load(m,dir,p,'prg');
  let origin,elapsedMs=0,maxCopyTicks=0,maxLateTicks=0;
  for(let i=0;i<frames.length*2;i++){
   const frame=frames[i%frames.length];
   await m.checkpoint(p.debugSymbols.frameStart);await m.resume(p.debugSymbols.frameStart);
   const start=await tick(m);
   await m.checkpoint(p.debugSymbols.frameReady);await m.resume(p.debugSymbols.frameReady);
   const ready=await tick(m),copyTicks=ready-start;
   await picture(m,frame,40,25,14);
   // Initial decoding is deliberately outside the playback clock.
   if(i===0)origin=ready;
   else{
    const expected=Math.round(elapsedMs*60/1000),late=ready-origin-expected;
    maxCopyTicks=Math.max(maxCopyTicks,copyTicks);maxLateTicks=Math.max(maxLateTicks,late);
    const available=Math.round((elapsedMs+frame.durationMs)*60/1000)-expected;
    assert.ok(copyTicks<=available,`Frame ${i}: copy took ${copyTicks} ticks; budget ${available}`);
    assert.ok(Math.abs(start-origin-expected)<=1,`Frame ${i}: decoder started late by ${start-origin-expected} ticks`);
   }
   elapsedMs+=frame.durationMs;
  }
  await m.checkpoint(p.debugSymbols.hold);await m.resume(p.debugSymbols.hold);
  assert.ok(Math.abs((await tick(m))-origin-Math.round(elapsedMs*60/1000))<=1,'Finite playback finishes on its cumulative deadline');
  assert.ok(maxLateTicks<=maxCopyTicks+1,'Frame-completion delay stays bounded by decoder work');
  t.diagnostic(`Maximum update: ${maxCopyTicks}/60 s; maximum frame-completion lateness: ${maxLateTicks}/60 s; PRG ${p.bytes.length} bytes`);
  await stopAndReturn(m,p,before);
 });
}

const proceduralV2Fixtures=[
 {
  name:'column-wave 8×5 sparse',
  columns:8,rows:5,ink:2,
  motionSource:{
   W:8,H:5,
   grid:Array.from({length:40},(_,i)=>(i%(8+1)===0?160:'')),
   inks:Array.from({length:40},(_,i)=>(i+2)%16),
   colors:{background:6,ink:2},
   effect:COLUMN_WAVE_EFFECT,
   scrollDirection:'left',
   waveShape:'sine',waveAmplitude:50,waveLength:50,
   seconds:2,motionCycles:1,colorEffect:'none',backgroundEffect:'none',
  },
 },
 {
  name:'fld-blinds 8×6 sparse',
  columns:8,rows:6,ink:2,
  motionSource:{
   W:8,H:6,
   grid:Array.from({length:48},(_,i)=>(i%2===0?160:'')),
   inks:Array.from({length:48},(_,i)=>i%16),
   colors:{background:6,ink:2},
   effect:FLD_BLINDS_EFFECT,
   waveShape:'sine',waveAmplitude:50,waveLength:50,
   seconds:2,motionCycles:1,colorEffect:'none',backgroundEffect:'none',
  },
 },
];
for(const model of ['c64','ntsc'])for(const fixture of proceduralV2Fixtures){
 test(`${model}: procedural-v2 ${fixture.name}, full loop and BASIC return`,{timeout:90000},async t=>{
  const {monitor:m,dir}=await launch(t,model);
  const {columns,rows,ink,motionSource}=fixture;
  const p=compileProceduralVicProgram({
   columns,rows,background:6,ink,charset:0,repetitions:1,motionSource,
  });
  assert.equal(p.diagnostics.renderer,'procedural-v2');
  const frameCount=animationCount(motionSource);
  const before=await load(m,dir,p,'prg');
  for(let i=0;i<frameCount;i++){
   await m.checkpoint(p.debugSymbols.frameReady);await m.resume(p.debugSymbols.frameReady);
   const framePicture=proceduralFramePicture(motionSource,i);
   await picture(m,{cells:framePicture.cells,inks:framePicture.inks},columns,rows,ink);
  }
  await m.checkpoint(p.debugSymbols.hold);await m.resume(p.debugSymbols.hold);
  const finalPicture=proceduralFramePicture(motionSource,frameCount-1);
  await picture(m,{cells:finalPicture.cells,inks:finalPicture.inks},columns,rows,ink);
  await stopAndReturn(m,p,before);
  t.diagnostic(`procedural-v2 ${fixture.name}: ${frameCount} frames, PRG ${p.bytes.length} bytes`);
 });
}

// Kaleidoscope player: a dense full-screen picture that the sampled replay player cannot fit (42 KB).
function kaleidoscopeFixture(layout,scrollDirection){
 const grid=Array.from({length:1000},(_,i)=>i%5===0?'':[233,95,105,223,78,77,160,81][(i*7)%8]);
 const inks=Array.from({length:1000},(_,i)=>(i*3)%16);
 const mirrorTables=buildMirrorTables(rom);
 const source={W:40,H:25,grid,inks,mirrorTables,colors:{background:6,ink:14},effect:'kaleidoscope',kaleidoLayout:layout,scrollDirection,
  seconds:2,motionCycles:1,colorEffect:'none',backgroundEffect:'none',scale:1,background:'dark',events:[],base:grid,baseColors:inks,machine:'c64'};
 let elapsed=0;
 const frames=Array.from({length:animationCount(source)},(_,index)=>{
  const startMs=Math.round(elapsed/10)*10;elapsed+=animationDelay(index,source);
  return {...animationCells(index,source),durationMs:Math.round(elapsed/10)*10-startMs};
 });
 return {frames,kaleidoscope:{grid,inks,layout,mirrorTables}};
}
for(const model of ['c64','ntsc'])for(const [layout,direction] of [['four','left'],['sides','down-right']]){
 test(`${model}: Kaleidoscope ${layout} ${direction} 40 × 25, two loops on time, VIC-II pixels and BASIC return`,{timeout:120000},async t=>{
  const {monitor:m,dir}=await launch(t,model);
  const {frames,kaleidoscope}=kaleidoscopeFixture(layout,direction);
  const p=createC64KaleidoscopeProgram({columns:40,rows:25,charset:0,background:6,ink:14,frames,repetitions:2,kaleidoscope});
  assert.equal(p.diagnostics.renderer,'c64-kaleidoscope');
  assert.ok(p.diagnostics.programBytes<=p.diagnostics.memoryLimit,'Fits in C64 BASIC memory');
  const before=await load(m,dir,p,'prg');
  let origin,elapsedMs=0,maxCopyTicks=0;
  for(let i=0;i<frames.length*2;i++){
   const frame=frames[i%frames.length];
   await m.checkpoint(p.debugSymbols.frameStart);await m.resume(p.debugSymbols.frameStart);
   const start=await tick(m);
   await m.checkpoint(p.debugSymbols.frameReady);await m.resume(p.debugSymbols.frameReady);
   const ready=await tick(m),copyTicks=ready-start;
   await picture(m,frame,40,25,14);
   if(i===0)origin=ready;
   else{
    const expected=Math.round(elapsedMs*60/1000);
    maxCopyTicks=Math.max(maxCopyTicks,copyTicks);
    const available=Math.round((elapsedMs+frame.durationMs)*60/1000)-expected;
    assert.ok(copyTicks<=available,`Frame ${i}: drawing took ${copyTicks} ticks; budget ${available}`);
    assert.ok(Math.abs(start-origin-expected)<=1,`Frame ${i}: drawing started late by ${start-origin-expected} ticks`);
   }
   elapsedMs+=frame.durationMs;
  }
  await m.checkpoint(p.debugSymbols.hold);await m.resume(p.debugSymbols.hold);
  assert.ok(Math.abs((await tick(m))-origin-Math.round(elapsedMs*60/1000))<=1,'Two loops finish on their cumulative deadline');
  await picture(m,frames.at(-1),40,25,14);
  // The hold has shown the last picture for whole video frames, so the VIC-II output is settled (no half-drawn frame).
  await stopInBottomBorder(m,p.debugSymbols.hold);
  await pixels(m,frames.at(-1).cells,frames.at(-1).inks,0,40,25,6);
  t.diagnostic(`Kaleidoscope ${layout}: ${frames.length} frames, longest draw ${maxCopyTicks}/60 s, PRG ${p.bytes.length} bytes`);
  await stopAndReturn(m,p,before);
 });
}
// Screen melt player (c64-melt-player.js): random glyphs and inks, which the standard players cannot draw in time at 2 seconds.
function meltFixture(meltPattern,scrollDirection){
 const grid=Array.from({length:1000},(_,i)=>((i*2654435761)>>>7)%256);
 const inks=Array.from({length:1000},(_,i)=>((i*40503)>>>3)%16);
 const source={W:40,H:25,grid,inks,colors:{background:6,ink:14},effect:'screen-melt',meltPattern,scrollDirection,waveAmplitude:100,
  seconds:2,motionCycles:1,colorEffect:'none',backgroundEffect:'none',scale:1,background:'dark',events:[],base:grid,baseColors:inks,machine:'c64'};
 let elapsed=0;
 const frames=Array.from({length:animationCount(source)},(_,index)=>{
  const startMs=Math.round(elapsed/10)*10;elapsed+=animationDelay(index,source);
  return {...animationCells(index,source),durationMs:Math.round(elapsed/10)*10-startMs};
 });
 return {frames,melt:{grid,inks}};
}
for(const model of ['c64','ntsc'])for(const [pattern,direction] of [['drips','down'],['sweep','up']]){
 test(`${model}: Screen melt ${pattern} ${direction} 40 × 25, two loops on time, VIC-II pixels and BASIC return`,{timeout:120000},async t=>{
  const {monitor:m,dir}=await launch(t,model);
  const {frames,melt}=meltFixture(pattern,direction);
  const p=createC64MeltProgram({columns:40,rows:25,charset:0,background:6,ink:14,frames,repetitions:2,melt});
  assert.equal(p.diagnostics.renderer,'c64-melt');
  assert.ok(p.diagnostics.programBytes<=p.diagnostics.memoryLimit,'Fits in C64 BASIC memory');
  const before=await load(m,dir,p,'prg');
  let origin,elapsedMs=0,maxCopyTicks=0;
  for(let i=0;i<frames.length*2;i++){
   const frame=frames[i%frames.length];
   await m.checkpoint(p.debugSymbols.frameStart);await m.resume(p.debugSymbols.frameStart);
   const start=await tick(m);
   await m.checkpoint(p.debugSymbols.frameReady);await m.resume(p.debugSymbols.frameReady);
   const ready=await tick(m),copyTicks=ready-start;
   await picture(m,frame,40,25,14,{blankInks:'any'});
   if(i===0)origin=ready;
   else{
    const expected=Math.round(elapsedMs*60/1000);
    maxCopyTicks=Math.max(maxCopyTicks,copyTicks);
    const available=Math.round((elapsedMs+frame.durationMs)*60/1000)-expected;
    assert.ok(copyTicks<=available,`Frame ${i}: drawing took ${copyTicks} ticks; budget ${available}`);
    assert.ok(Math.abs(start-origin-expected)<=1,`Frame ${i}: drawing started late by ${start-origin-expected} ticks`);
   }
   elapsedMs+=frame.durationMs;
  }
  await m.checkpoint(p.debugSymbols.hold);await m.resume(p.debugSymbols.hold);
  assert.ok(Math.abs((await tick(m))-origin-Math.round(elapsedMs*60/1000))<=1,'Two loops finish on their cumulative deadline');
  await picture(m,frames.at(-1),40,25,14,{blankInks:'any'});
  // The hold has shown the last picture for whole video frames, so the VIC-II output is settled.
  await stopInBottomBorder(m,p.debugSymbols.hold);
  await pixels(m,frames.at(-1).cells,frames.at(-1).inks,0,40,25,6);
  t.diagnostic(`Screen melt ${pattern}: ${frames.length} frames, longest draw ${maxCopyTicks}/60 s, PRG ${p.bytes.length} bytes`);
  await stopAndReturn(m,p,before);
 });
}

// Several movements and several color effects, each in its own area (docs/area-effects-plan.md).
for(const model of ['c64','ntsc'])test(`${model}: two movements and two color effects in their own areas, every frame on the real screen`,{timeout:90000},async t=>{
 const {monitor:m,dir}=await launch(t,model),W=12,H=6;
 const rows=marked=>({on:true,rows:Array.from({length:H},(_,y)=>(marked.includes(y)?'#':'.').repeat(W))});
 const grid=Array.from({length:W*H},(_,i)=>1+i%26),inks=Array.from({length:W*H},(_,i)=>1+i%7);
 const source={W,H,grid,inks,base:Array(W*H).fill(''),baseColors:Array(W*H).fill(1),events:[],eventColors:[],colors:{ink:1,background:0},machine:'c64',palette:'pepto',mirrorTables:buildMirrorTables(new Uint8Array(4096)),
  seconds:2,backgroundEffect:'none',
  effect:'scroll-x',scrollDirection:'left',motionArea:rows([0]),motionExtras:[{effect:'scroll-x',scrollDirection:'right',area:rows([2])}],
  colorEffect:'color-cycle',colorArea:rows([3]),colorExtras:[{colorEffect:'inverse',area:rows([5])}]};
 const count=animationCount(source),frames=Array.from({length:count},(_,f)=>{const {cells,inks}=animationCells(f,source);return {cells,inks,durationMs:animationDelay(f,source)}});
 const still=[1,4].flatMap(y=>Array.from({length:W},(_,x)=>y*W+x));
 for(const frame of frames)for(const i of still)assert.ok(frame.cells[i]===grid[i]&&frame.inks[i]===inks[i],'Unmarked rows keep the drawing');
 for(const y of [0,2,3,5])assert.ok(frames.some(frame=>Array.from({length:W},(_,x)=>y*W+x).some(i=>frame.cells[i]!==grid[i]||frame.inks[i]!==inks[i])),'Row '+y+' animates');
 const p=createC64Program({columns:W,rows:H,charset:0,background:0,ink:1,frames,repetitions:0});
 const before=await load(m,dir,p,'prg');
 for(let i=0;i<count+2;i++){
  await m.checkpoint(p.debugSymbols.frameReady);await m.resume(p.debugSymbols.frameReady);
  await picture(m,frames[i%count],W,H,1);
 }
 await stopAndReturn(m,p,before);
});
