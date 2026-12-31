// Optional full-machine checks for the expanded-memory players (docs/expanded-memory.md, phase 4).
// C64 + REU in x64sc (-reu) and C128 extra RAM in x128 (40 and 80 columns), PAL and NTSC, D64s through the
// emulated 1541-II drive (true drive, no virtual device). ROMs and VICE stay outside this repo.
import test from 'node:test';
import assert from 'node:assert/strict';
import {x128,PAL_TICK_HZ,drive,launch,at,resource,tick,CPU_HZ,startCycleTimer,cycles,ioRead,frames,expectPicture,expectVdcPicture,vdcShapeCheck,vdcRegister,start,play,stopAndReturn,ready} from './vice-session.mjs';

const {createC64ReuDisk,createC128Bank1Disk,createC128VdcExtraDisk,createC128VdcSharedPrg,REU_MISSING_TEXT}=await import(new URL('../c64-reu-export.js',import.meta.url));
const {createC128VdcProgram,createD64Disk}=await import(new URL('../c128-vdc-export.js',import.meta.url));
const {animationCells}=await import(new URL('../animation-frames.js',import.meta.url));
const {animationSource,exportFrameTimes,glyphBits:readGlyphBits,loadProject}=await import(new URL('../agents/petscii-preview/pgl-shared.mjs',import.meta.url));

for(const model of ['c64','ntsc']){
 test(`C64 ${model} + 512 KB REU: full-screen D64 loads through the 1541-II, plays every frame, RUN/STOP returns to BASIC`,{timeout:600000},async t=>{
  const planned=frames(40,25,12,100),out=createC64ReuDisk({columns:40,rows:25,background:6,frames:planned,repetitions:0,layouts:false});
  assert.equal(out.diagnostics.renderer,'reu');
  const {monitor:m}=await launch(t,'c64',model,out.disk,['-reu','-reusize','512']);
  assert.equal(await resource(m,'REU'),1);
  const before=await start(m,out.debugSymbols,0x801,out.bytes);
  const displayBefore=await Promise.all([0xd011,0xd016,0xd018,0xd020,0xd021,0xdd00].map(a=>ioRead(m,a)));
  const timing=await play(m,planned,40,25,out.debugSymbols,planned.length*2+2);
  t.diagnostic(`${planned.length*2+2} frames checked; picture ready ${timing.lateMin}..${timing.lateMax} jiffies after its scheduled start`);
  await stopAndReturn(m,out.debugSymbols,before,[]);
  const displayAfter=await Promise.all([0xd011,0xd016,0xd018,0xd020,0xd021,0xdd00].map(a=>ioRead(m,a)));
  assert.deepEqual(displayAfter.map((v,i)=>i===0?v&127:v),displayBefore.map((v,i)=>i===0?v&127:v),'Display registers restored');
  await ready(m);
 });
}

// Smaller frames (phase 6): whole layouts and change records, prepared one frame ahead.
// Three workloads share one disk format: every cell changing (whole layouts), a few cells changing (change records),
// and a mix at one jiffy a frame, the shortest frame the editor makes.
const layoutWorkloads={
 'every cell changes, 6 jiffies a frame':frames(40,25,12,100),
 'a few cells change, 2 jiffies a frame':Array.from({length:16},(_,f)=>({
  cells:Array.from({length:1000},(_,i)=>i%41===f?81:(i%7?160:'')),inks:Array.from({length:1000},(_,i)=>i%41===f?1:(i>>3)%16),durationMs:1000/30})),
 'mixed, 1 jiffy a frame':Array.from({length:16},(_,f)=>({
  cells:Array.from({length:1000},(_,i)=>f%4===3?(i+f)%200:(i<f*40?102:160)),inks:Array.from({length:1000},(_,i)=>(i>=400&&i<700?f:5)%16),durationMs:1000/60})),
};
for(const model of ['c64','ntsc'])for(const [name,planned] of Object.entries(layoutWorkloads)){
 test(`C64 ${model} + 512 KB REU, smaller frames: ${name}; every frame matches and none drifts`,{timeout:600000},async t=>{
  const out=createC64ReuDisk({columns:40,rows:25,background:6,frames:planned,repetitions:0,layouts:true});
  assert.equal(out.diagnostics.renderer,'reu-layouts');
  const {monitor:m}=await launch(t,'c64',model,out.disk,['-reu','-reusize','512']);
  const before=await start(m,out.debugSymbols,0x801,out.bytes);
  const timing=await play(m,planned,40,25,out.debugSymbols,planned.length*2+2);
  t.diagnostic(`${planned.length*2+2} frames; picture ready ${timing.lateMin}..${timing.lateMax} jiffies after its scheduled start; `+
   `${out.diagnostics.glyphLayouts}+${out.diagnostics.colorLayouts} whole layouts, ${out.diagnostics.changeBytes} change bytes`);
  // The test presses RUN/STOP by writing the KERNAL's key byte, which the next interrupt overwrites. Preparing a frame
  // can outlast a jiffy, so write it when the player is about to read the key (a held key needs no such care).
  await at(m,0xffe1);
  await stopAndReturn(m,out.debugSymbols,before,[]);
  await ready(m);
 });
}

test('C64 without an REU: prints REU NOT FOUND and returns to BASIC without clearing',{timeout:300000},async t=>{
 const planned=frames(8,2,2,100),out=createC64ReuDisk({columns:8,rows:2,background:0,frames:planned,repetitions:0});
 const {monitor:m}=await launch(t,'c64','c64',out.disk,['+reu']);
 const before=await start(m,out.debugSymbols,0x801,out.bytes);
 await at(m,out.debugSymbols.noReu);
 await at(m,before.returnAddress);
 assert.equal((await m.registers()).get('SP'),before.sp+2,'SYS stack balanced');
 const screen=await m.memory(0x400,0x7e7,m.bank('ram'));
 const message=Buffer.from([...REU_MISSING_TEXT].map(c=>c===' '?32:c.charCodeAt(0)-64));
 assert.ok(screen.includes(message),'REU NOT FOUND is on screen');
 await ready(m);
});

for(const model of ['c128','c128dcr','ntsc']){
 if(model==='c128dcr')continue; // PAL and NTSC are enough; the DCR differs only in drive and case.
 for(const smaller of [false,true])test(`C128 ${model} extra RAM${smaller?', smaller frames':''}: loads into banks 1 and 0 under ROM, plays every frame, RUN/STOP returns to BASIC`,{timeout:900000},async t=>{
  // Whole pictures: 30 full-screen pictures, 24 in bank 1 and 6 in bank 0 above $4000.
  // Smaller frames: 52 full-screen frames, too many as whole pictures. 44 change everywhere (whole layouts, into
  // both banks); the last 8 change a few cells each and are stored as changes.
  const dense=frames(40,25,smaller?44:30,100);
  const planned=smaller?[...dense,...Array.from({length:8},(_,k)=>({...dense[43],cells:dense[43].cells.map((g,i)=>i%97===k?81:g),inks:dense[43].inks.map((c,i)=>Math.floor(i/40)===k?1:c)}))]:dense;
  const out=createC128Bank1Disk({columns:40,rows:25,background:6,frames:planned,repetitions:0,layouts:smaller});
  assert.equal(out.diagnostics.renderer,smaller?'c128-bank1-layouts':'c128-bank1');
  if(smaller){
   assert.ok(out.diagnostics.changeBytes>0,'some frames are stored as changes');
   assert.throws(()=>createC128Bank1Disk({columns:40,rows:25,background:6,frames:planned,repetitions:0,layouts:false}),/C128 extra RAM holds/);
  }
  const {monitor:m}=await launch(t,'c128',model,out.disk);
  assert.deepEqual(out.diagnostics.banksUsed,[1,0]);
  const before=await start(m,out.debugSymbols,0x1c01,out.bytes);
  const io=[[0xd011,'io'],[0xd016,'io'],[0xd018,'io'],[0xd020,'io'],[0xd021,'io'],[0xd506,'io']];
  const ramRegs=[[0xd8,'ram'],[0x0a2c,'ram']];
  const regsBefore=await Promise.all([...io,...ramRegs].map(([a,b])=>m.memory(a,a,m.bank(b)).then(x=>x[0])));
  const mmuBefore=(await m.memory(0xff00,0xff00,m.bank('cpu')))[0];
  // Frames stored as changes are ready sooner than whole ones, so allow that spread; a drift would exceed it.
  const timing=await play(m,planned,40,25,out.debugSymbols,planned.length*2+2,expectPicture,smaller?4:1);
  assert.ok(timing.lateMax<=5,`picture ready ${timing.lateMax} jiffies after its scheduled start`);
  t.diagnostic(`${planned.length*2+2} frames checked; picture ready ${timing.lateMin}..${timing.lateMax} jiffies after its scheduled start`);
  // Frame files are where the player put them: bank 1 and bank-0 RAM under the ROMs.
  for(const file of out.files.slice(1)){
   const address=file.bytes[0]+file.bytes[1]*256,bank=m.bank(file.bank===1?'ram01':'ram00');
   assert.deepEqual(await m.memory(address,address+file.bytes.length-3,bank),Buffer.from(file.bytes.subarray(2)),`${file.name} in bank ${file.bank}`);
  }
  await stopAndReturn(m,out.debugSymbols,before,[]);
  const regsAfter=await Promise.all([...io,...ramRegs].map(([a,b])=>m.memory(a,a,m.bank(b)).then(x=>x[0])));
  assert.deepEqual(regsAfter.map((v,i)=>i===0?v&127:v),regsBefore.map((v,i)=>i===0?v&127:v),'Display, $D506, $D8 and $0A2C restored');
  assert.equal((await m.memory(0xff00,0xff00,m.bank('cpu')))[0],mmuBefore,'$FF00 restored');
  await ready(m);
 });
}

for(const model of ['c128','ntsc']){
 test(`C128 ${model} 80-col extra RAM: loads into banks 1 and 0, copies every frame to the VDC at 2 MHz, RUN/STOP returns to BASIC`,{timeout:900000},async t=>{
  // 24 full 80 × 25 pictures (96,000 bytes): 12 in bank 1, 12 in bank 0 above $4000. Every row changes
  // every frame, so each frame copies all 4,000 bytes (137.5 ms PAL, 149.6 ms NTSC): 200 ms frames keep time.
  const planned=frames(80,25,24,200),out=createC128VdcExtraDisk({columns:80,rows:25,background:0,ink:15,frames:planned,repetitions:0});
  assert.equal(out.diagnostics.renderer,'c128-vdc-extra');assert.deepEqual(out.diagnostics.banksUsed,[1,0]);assert.equal(out.diagnostics.copyTooSlow,false);
  const {monitor:m}=await launch(t,'c128',model,out.disk,[],80);
  const before=await start(m,out.debugSymbols,0x1c01,out.bytes);
  const regs=[[0xd030,'io'],[0xd506,'io'],[0xd7,'ram']];
  const regsBefore=await Promise.all(regs.map(([a,b])=>m.memory(a,a,m.bank(b)).then(x=>x[0])));
  assert.equal(regsBefore[2]&0x80,0x80,'x128 started in 80 columns');
  const mmuBefore=(await m.memory(0xff00,0xff00,m.bank('cpu')))[0];
  const timing=await play(m,planned,80,25,out.debugSymbols,planned.length*2+2,expectVdcPicture,2);
  t.diagnostic(`${planned.length*2+2} frames checked; picture ready ${timing.lateMin}..${timing.lateMax} jiffies after its scheduled start`);
  assert.equal((await ioRead(m,0xd030))&1,1,'FAST (2 MHz) during playback');
  for(const file of out.files.slice(1)){
   const address=file.bytes[0]+file.bytes[1]*256,bank=m.bank(file.bank===1?'ram01':'ram00');
   assert.deepEqual(await m.memory(address,address+file.bytes.length-3,bank),Buffer.from(file.bytes.subarray(2)),`${file.name} in bank ${file.bank}`);
  }
  await stopAndReturn(m,out.debugSymbols,before,[]);
  const regsAfter=await Promise.all(regs.map(([a,b])=>m.memory(a,a,m.bank(b)).then(x=>x[0])));
  assert.deepEqual(regsAfter,regsBefore,'$D030 (1 MHz), $D506 and 80-column mode restored');
  assert.equal((await m.memory(0xff00,0xff00,m.bank('cpu')))[0],mmuBefore,'$FF00 restored');
  await ready(m,0,'vdc');
 });
}

test('C128 80-col extra RAM: a color-only change copies only attribute rows, and copy time matches the estimate',{timeout:900000},async t=>{
 // One color row changes per frame: each copy is one attribute row (~6 ms), far under the 2-jiffy frame.
 const base=frames(80,25,1,1000/30)[0];
 const planned=Array.from({length:8},(_,f)=>({...base,inks:base.inks.map((c,i)=>(i>=80*(f*3)&&i<80*(f*3+1)?(c+f+1)%16:c))}));
 const out=createC128VdcExtraDisk({columns:80,rows:25,background:0,ink:15,frames:planned.map(f=>({...f,durationMs:f===planned[0]?200:1000/30})),repetitions:0});
 assert.equal(out.diagnostics.copyTooSlow,false,'estimate: '+out.diagnostics.copyMs+' ms');
 const {monitor:m}=await launch(t,'c128','c128',out.disk,[],80);
 const before=await start(m,out.debugSymbols,0x1c01,out.bytes);
 const spans=[];
 for(let k=0;k<20;k++){
  await at(m,out.debugSymbols.copy,180000);const a=await tick(m);
  await at(m,out.debugSymbols.drawn,180000);spans.push(await tick(m)-a);
  await expectVdcPicture(m,planned[k%planned.length],80,25,'frame '+k);
 }
 t.diagnostic('copy jiffies: '+spans.join(','));
 // After the first picture, every copy finishes within the jiffy it started in (or the next).
 assert.ok(spans.slice(1).every(s=>s<=1),spans.join(','));
 await stopAndReturn(m,out.debugSymbols,before,[]);
 await ready(m,0,'vdc');
});

const FERN=loadProject(new URL('../assets/examples/gentle-fern.json',import.meta.url).pathname);
const VDC_ANIMATIONS=[
 {name:'the fern at 15 frames a second',project:FERN,minFrameMs:1000/15},
 {name:'a full-screen Kaleidoscope at the editor\'s rate',project:{...FERN,animation:{effect:'kaleidoscope',colorEffect:'none',motionCycles:1,seconds:8,scale:1}}},
];
// The estimate counts nothing for a frame without changes; the player still needs part of a millisecond to find that out.
const UNCHANGED_FRAME_MS=1;
// Two-second loops: the estimate says some of their frames start late.
const ONE_PROGRAM_ANIMATIONS=[VDC_ANIMATIONS[0],...['ripple','wave','life'].map(effect=>(
 {name:`${effect} at the editor's rate`,project:{...FERN,animation:{effect,colorEffect:'none',motionCycles:1,seconds:2,scale:1}}}))].map(animation=>({...animation,oneProgram:true}));
for(const model of ['c128','ntsc'])for(const {name,project,minFrameMs,oneProgram} of [...VDC_ANIMATIONS,...ONE_PROGRAM_ANIMATIONS]){
 test(`C128 ${model} 80-col shared row changes${oneProgram?' in one program, no extra RAM':''}: ${name} plays two loops and keeps time, and RUN/STOP puts the ROM characters back`,{timeout:900000},async t=>{
  const glyphBits=readGlyphBits('c64');
  const source={...animationSource(project,{}),minFrameMs};
  const planned=exportFrameTimes(source).map(({index,durationMs})=>({...animationCells(index,source),durationMs}));
  const input={columns:source.W,rows:source.H,background:0,ink:15,glyphBits,frames:planned,repetitions:0};
  const out=oneProgram?createC128VdcSharedPrg(input):createC128VdcExtraDisk(input);
  if(oneProgram)out.disk=createD64Disk(out.bytes,'ANIMATION');
  assert.equal(out.diagnostics.renderer,oneProgram?'c128-vdc-shared-prg':'c128-vdc-shared');assert.equal(out.diagnostics.copyTooSlow,false);
  const {monitor:m}=await launch(t,'c128',model,out.disk,[],80);
  const registers=[10,26,28],registersBefore=[];
  for(const register of registers)registersBefore.push(await vdcRegister(m,register));
  const characters=await m.memory(0x2000,0x3fff,m.bank('vdc'));
  const before=await start(m,out.debugSymbols,0x1c01,out.bytes);
  await startCycleTimer(m);
  const check=vdcShapeCheck(glyphBits),lates=[],draws=[];let first,scheduled=0;
  for(let k=0;k<planned.length*2+2;k++){
   await at(m,out.debugSymbols.copy,180000);const begun=await tick(m),begunAt=await cycles(m);first??=begun;
   lates.push(begun-first-Math.round(scheduled*PAL_TICK_HZ/1000));
   await at(m,out.debugSymbols.drawn,180000);draws.push((await cycles(m)-begunAt)*1000/CPU_HZ[model]);
   await check(m,planned[k%planned.length],source.W,source.H,'frame '+k);
   scheduled+=planned[k%planned.length].durationMs;
  }
  const average=draws.slice(1).reduce((sum,ms)=>sum+ms,0)/(draws.length-1);
  t.diagnostic(`${draws.length} frames; average draw ${average.toFixed(1)} ms, estimate ${out.diagnostics.averageCopyMs}; first picture ${draws[0].toFixed(0)} ms; `+
   `frames start 0..${Math.max(...lates)} jiffies late, ${Math.max(...lates.slice(planned.length))} in the second loop; estimate ${out.diagnostics.lateMs} ms`);
  assert.ok(average<=out.diagnostics.averageCopyMs+UNCHANGED_FRAME_MS,`average draw ${average} ms`);
  assert.ok(Math.max(...lates)<=9,'never more than 0.15 s late: '+lates.join(','));
  assert.ok(lates.at(-1)<=4,'the delay does not build up: '+lates.join(','));
  await at(m,0xffe1);
  await stopAndReturn(m,out.debugSymbols,before,[]);
  const registersAfter=[];for(const register of registers)registersAfter.push(await vdcRegister(m,register));
  assert.deepEqual(registersAfter,registersBefore,'VDC registers 10, 26 and 28 restored');
  await ready(m,0,'vdc');
  assert.deepEqual(await m.memory(0x2000,0x3fff,m.bank('vdc')),characters,'ROM characters are back in VDC RAM');
 });
}

for(const model of ['c128','ntsc']){
 test(`C128 ${model} 80-col standard program with its own characters: RUN/STOP puts the ROM characters back`,{timeout:300000},async t=>{
  const glyphBits=readGlyphBits('c64');
  // 250 characters from both sets, so most of a ROM set in VDC RAM is overwritten while the picture shows.
  const picture={cells:Array.from({length:250},(_,i)=>i*2+1),inks:Array.from({length:250},(_,i)=>1+i%15),durationMs:1000};
  const program=createC128VdcProgram({columns:50,rows:5,background:6,ink:14,glyphBits,frames:[picture],repetitions:0});
  const {monitor:m}=await launch(t,'c128',model,createD64Disk(program.bytes,'ANIMATION'),[],80);
  const registers=[10,26,28],registersBefore=[];
  for(const register of registers)registersBefore.push(await vdcRegister(m,register));
  const characters=await m.memory(0x2000,0x3fff,m.bank('vdc'));
  const before=await start(m,program.debugSymbols,0x1c01,program.bytes);
  await at(m,program.debugSymbols.frameReady,180000);
  await vdcShapeCheck(glyphBits)(m,picture,50,5,'picture');
  await at(m,0xffe1);
  await stopAndReturn(m,program.debugSymbols,before,[]);
  const registersAfter=[];for(const register of registers)registersAfter.push(await vdcRegister(m,register));
  assert.deepEqual(registersAfter,registersBefore,'VDC registers 10, 26 and 28 restored');
  await ready(m,0,'vdc');
  const left=await m.memory(0x2000,0x3fff,m.bank('vdc')),changed=left.filter((byte,i)=>byte!==characters[i]).length;
  assert.equal(changed,0,`${changed} bytes of the ROM characters in VDC RAM are different after exit`);
 });
}

// The busiest kind of animation the standard program accepts: every cell of 40 x 9 changes, 15 times a second.
const BUSY_CELLS=40*9;
const BUSY={...FERN,columns:40,rows:9,animation:undefined,drawingReplay:undefined,animationAreas:undefined,
 grid:Array.from({length:BUSY_CELLS},(_,i)=>(i*7)%128),cellColors:Array.from({length:BUSY_CELLS},(_,i)=>i%16)};
for(const model of ['c128','ntsc']){
 test(`C128 ${model} 80-col standard program at 15 frames a second: every picture of two loops matches and none is late`,{timeout:600000},async t=>{
  const settings={effect:'scroll-x',seconds:2,motionCycles:2};
  const source={...animationSource(BUSY,settings),minFrameMs:1000/15};
  const planned=exportFrameTimes(source).map(({index,durationMs})=>({...animationCells(index,source),durationMs}));
  const program=createC128VdcProgram({columns:source.W,rows:source.H,background:0,ink:15,frames:planned,repetitions:0});
  const {monitor:m}=await launch(t,'c128',model,createD64Disk(program.bytes,'ANIMATION'),[],80);
  const before=await start(m,program.debugSymbols,0x1c01,program.bytes);
  await startCycleTimer(m);
  const lates=[],draws=[];let first,scheduled=0;
  for(let k=0;k<planned.length*2+2;k++){
   await at(m,program.debugSymbols.frameStart,180000);const begunAt=await cycles(m);
   await at(m,program.debugSymbols.frameReady,180000);draws.push((await cycles(m)-begunAt)*1000/CPU_HZ[model]);
   const now=await tick(m);first??=now;
   await expectVdcPicture(m,planned[k%planned.length],source.W,source.H,'frame '+k);
   lates.push(now-first-Math.round(scheduled*PAL_TICK_HZ/1000));
   scheduled+=planned[k%planned.length].durationMs;
  }
  // The first draw also paints the empty screen; the program's clock starts after it.
  const slowest=Math.max(...draws.slice(1)),shortestMs=Math.min(...planned.map(f=>f.durationMs));
  t.diagnostic(`${draws.length} frames of ${shortestMs.toFixed(1)} ms; slowest draw ${slowest.toFixed(1)} ms, estimate ${(program.diagnostics.worstUpdateRatio*shortestMs).toFixed(1)} ms; `+
   `first picture ${draws[0].toFixed(0)} ms; frames ready ${Math.min(...lates)}..${Math.max(...lates)} jiffies after their time`);
  assert.ok(slowest<=shortestMs,`slowest draw ${slowest} ms`);
  assert.ok(lates.at(-1)-lates[1]<=1,'the delay does not build up: '+lates.join(','));
  await at(m,0xffe1);
  await stopAndReturn(m,program.debugSymbols,before,[]);
  await ready(m,0,'vdc');
 });
}

test('C128 40-col extra RAM: pictures that would fill bank 1 exactly load and play from both banks',{timeout:600000},async t=>{
 const planned=frames(32,4,200,100),out=createC128Bank1Disk({columns:32,rows:4,background:6,frames:planned,repetitions:0,layouts:false});
 const {monitor:m}=await launch(t,'c128','c128',out.disk);
 const before=await start(m,out.debugSymbols,0x1c01,out.bytes);
 // Past the 191st picture, so both banks are read.
 await play(m,planned,32,4,out.debugSymbols,planned.length);
 await stopAndReturn(m,out.debugSymbols,before,[]);
 await ready(m);
});
