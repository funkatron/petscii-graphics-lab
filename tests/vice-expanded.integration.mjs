// Optional full-machine checks for the expanded-memory players (docs/expanded-memory.md, phase 4).
// C64 + REU in x64sc (-reu) and C128 extra RAM in x128 (40 and 80 columns), PAL and NTSC, D64s through the
// emulated 1541-II drive (true drive, no virtual device). ROMs and VICE stay outside this repo.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {ViceMonitor,freePort} from './vice-monitor.mjs';
import {c128RomOptions} from './vice-c128-roms.mjs';

const {createC64ReuDisk,createC128Bank1Disk,createC128VdcExtraDisk,REU_MISSING_TEXT}=await import(new URL('../c64-reu-export.js',import.meta.url));
const {createC128VdcProgram,createD64Disk}=await import(new URL('../c128-vdc-export.js',import.meta.url));
const {animationCells}=await import(new URL('../animation-frames.js',import.meta.url));
const {animationSource,exportFrameTimes,glyphBits:readGlyphBits,loadProject,nativeProgram}=await import(new URL('../agents/petscii-preview/pgl-shared.mjs',import.meta.url));
const executable=process.env.VICE_EXECUTABLE;
const data=process.env.VICE_DATA_DIR;
assert.ok(executable&&data,'Set VICE_EXECUTABLE and VICE_DATA_DIR; see docs/vice-validation.md');
const x128=process.env.C128_EXECUTABLE||join(dirname(executable),'x128');
const rom=async relative=>{try{return await readFile(join(data,relative))}catch(e){throw Error('Missing '+join(data,relative)+' ('+e.code+'). See docs/vice-validation.md')}};
for(const path of ['C64/kernal-901227-03.bin','C64/basic-901226-01.bin','C64/chargen-901225-01.bin','DRIVES/dos1541ii-251968-03.bin',
 'C128/kernal-318020-05.bin','C128/basiclo-318018-04.bin','C128/basichi-318019-04.bin','C128/chargen-390059-01.bin','C128/kernal64-901227-03.bin','C128/basic64-901226-01.bin'])await rom(path);
const READY=Buffer.from([18,5,1,4,25,46]);
const PAL_TICK_HZ=60;

const drive=['-dos1541II',join(data,'DRIVES/dos1541ii-251968-03.bin'),'-drive8type','1542','-drive8truedrive','+virtualdev8'];
const machines={
 c64:model=>[executable,['-model',model,'-kernal',join(data,'C64/kernal-901227-03.bin'),'-basic',join(data,'C64/basic-901226-01.bin'),'-chargen',join(data,'C64/chargen-901225-01.bin')]],
 c128:(model,columns=40)=>[x128,['-model',model,'-'+columns+'col',...c128RomOptions(data)]],
};

// The disk is attached at launch and LOAD/RUN are typed through the monitor's keyboard feed.
// (VICE disk autostart keeps resuming the machine after breakpoints, so it is not used here.)
async function launch(t,machine,model,disk,extra=[],columns=40){
 const dir=await mkdtemp(join(tmpdir(),'petscii-vice-xm-')),port=await freePort(),image=join(dir,'animation.d64');
 await writeFile(image,disk);
 const [bin,args]=machines[machine](model,columns);
 const child=spawn(bin,['-console','-default','-directory',resolve(data),...args,...drive,'-autostartprgmode','1',
  '+sound','-warp','-binarymonitor','-binarymonitoraddress','127.0.0.1:'+port,'-8',image,...extra]);
 let log='';child.on('error',e=>{log+=e.message});child.stdout.on('data',b=>{log+=b});child.stderr.on('data',b=>{log+=b});
 let monitor;
 t.after(async()=>{monitor?.close();child.kill('SIGKILL');await rm(dir,{recursive:true,force:true})});
 try{monitor=await ViceMonitor.connect(port,child)}catch(e){throw Error(e.message+'\n'+log)}
 const banks=await monitor.banks();
 monitor.bank=name=>{if(!banks.has(name))throw Error('VICE bank '+name+' not in '+[...banks.keys()].join(', '));return banks.get(name)};
 return {monitor,dir};
}
// Stop at an address. VICE 3.7 resumes the machine as soon as a checkpoint is created, so wait for
// the hit instead of sending another resume (a late resume would restart the stopped machine).
async function at(m,address,timeout=30000){
 await m.checkpoint(address);
 const end=Date.now()+timeout;let nudged=false;
 while(!m.hits.length){
  if(Date.now()>end)throw Error('VICE did not reach breakpoint $'+address.toString(16));
  // If this build stayed stopped after the checkpoint, resume once.
  if(!nudged&&Date.now()>end-timeout+2000){nudged=true;const {body}=await m.command(0x31,Buffer.from([0]));if(body.length&&!m.hits.length)await m.command(0xaa)}
  await new Promise(r=>setTimeout(r,5));
 }
 const pc=m.hits.shift();assert.equal(pc,address,'Stopped at $'+address.toString(16));
 assert.equal((await m.registers()).get('PC'),address,'Still stopped at $'+address.toString(16));
}
async function type(m,text){const b=Buffer.from(text,'latin1');await m.command(0x72,Buffer.concat([Buffer.from([b.length]),b]))}
async function resource(m,name){const text=Buffer.from(name);const {body}=await m.command(0x51,Buffer.concat([Buffer.from([text.length]),text]));return body[0]===1?body.readUIntLE(2,body[1]):body.subarray(2,2+body[1]).toString()}
async function tick(m){const b=await m.memory(0xa0,0xa2);return b[0]*65536+b[1]*256+b[2]}
// CIA 2's two timers chained into one 32-bit count of 1 MHz cycles. A draw starts just after a jiffy, so counting whole
// jiffies would read low; nothing in the player uses these timers.
const CPU_HZ={c128:985248,ntsc:1022727};
async function startCycleTimer(m){for(const [address,bytes] of [[0xdd04,[255,255,255,255]],[0xdd0f,[0x51]],[0xdd0e,[0x11]]])await m.write(address,Buffer.from(bytes),m.bank('io'))}
async function cycles(m){
 const b=await m.memory(0xdd04,0xdd07,m.bank('io')),low=b.readUInt16LE(0),high=b.readUInt16LE(2);
 // Timer B counts down a few cycles after timer A wraps.
 return 0xffffffff-low-high*65536+(low>=0xfff0?65536:0);
}
const ioRead=async(m,a)=>(await m.memory(a,a,m.bank('io')))[0];

function frames(W,H,count,durationMs){
 return Array.from({length:count},(_,f)=>({
  cells:Array.from({length:W*H},(_,i)=>((i*7+f)%17?((i*3+f*5)%250):'')),
  inks:Array.from({length:W*H},(_,i)=>(i+f*3)%16),durationMs}));
}
async function expectPicture(m,frame,W,H,label){
 const screen=Buffer.alloc(1000,32),colors=Buffer.alloc(1000);
 const offset=Math.floor((25-H)/2)*40+Math.floor((40-W)/2);
 const shown=await m.memory(0x400,0x7e7,m.bank('ram')),color=(await m.memory(0xd800,0xdbe7,m.bank('io'))).map(v=>v&15);
 for(let i=0;i<W*H;i++){const at=offset+Math.floor(i/W)*40+i%W;screen[at]=frame.cells[i]===''?32:frame.cells[i];colors[at]=frame.inks[i]}
 for(let at=0;at<1000;at++){
  const inside=(()=>{const y=Math.floor(at/40)-Math.floor((25-H)/2),x=at%40-Math.floor((40-W)/2);return x>=0&&x<W&&y>=0&&y<H})();
  assert.equal(shown[at],screen[at],`${label}: screen code at cell ${at}`);
  if(inside)assert.equal(color[at],colors[at],`${label}: color at cell ${at}`);
 }
}
// 80 columns: VDC RAM screen at $0000, attributes at $0800 (ROM set: reverse = bit 6, lowercase = bit 7).
async function expectVdcPicture(m,frame,W,H,label){
 const screen=Buffer.alloc(2000,32),attrs=Buffer.alloc(2000),inside=new Uint8Array(2000);
 const offset=Math.floor((25-H)/2)*80+Math.floor((80-W)/2);
 for(let i=0;i<W*H;i++){
  const at=offset+Math.floor(i/W)*80+i%W,glyph=frame.cells[i];
  if(glyph==='')continue;
  screen[at]=glyph&127;attrs[at]=(glyph>255?128:0)|((glyph&255)>=128?64:0)|frame.inks[i];inside[at]=1;
 }
 const shown=await m.memory(0,1999,m.bank('vdc')),attr=await m.memory(0x800,0x800+1999,m.bank('vdc'));
 assert.deepEqual(shown,screen,label+': VDC screen codes');
 assert.deepEqual([...attr].map((v,at)=>inside[at]?v:0),[...attrs],label+': VDC attributes');
}
// 80 columns with the animation's own characters: compares the shape and ink of every cell, blank around the canvas.
function vdcShapeCheck(glyphBits){
 const blank='0'.repeat(16),shapeOf=glyph=>glyph===''?blank:Buffer.from(glyphBits.subarray(glyph*8,glyph*8+8)).toString('hex');
 return async(m,frame,W,H,label)=>{
  const left=Math.floor((80-W)/2),top=Math.floor((25-H)/2),bank=m.bank('vdc');
  const shown=await m.memory(0,1999,bank),attr=await m.memory(0x800,0x800+1999,bank),characters=await m.memory(0x2000,0x2fff,bank);
  for(let at=0;at<2000;at++){
   const x=at%80-left,y=Math.floor(at/80)-top,inside=x>=0&&x<W&&y>=0&&y<H,shape=shapeOf(inside?frame.cells[y*W+x]:'');
   assert.equal(characters.subarray(shown[at]*16,shown[at]*16+8).toString('hex'),shape,`${label}: shape at cell ${at}`);
   if(shape!==blank)assert.equal(attr[at],frame.inks[y*W+x],`${label}: ink at cell ${at}`);
  }
 };
}
// VDC registers are not in the monitor's memory. BASIC can call the screen editor's register read at $CDDA; its RTS
// at $CDE5 has the answer in A. The editor uses the same routine, so wait for the stop with our register in X.
async function vdcRegister(m,register){
 await at(m,0xffcf,60000);
 await type(m,`SYS52698,,${register}\r`);
 for(;;){
  await at(m,0xcde5,60000);
  const registers=await m.registers();
  if(registers.get('X')===register)return registers.get('A');
 }
}
async function start(m,debugSymbols,origin,prg){
 // Wait for BASIC's input loop (KERNAL CHRIN), then type the commands a user would.
 await at(m,0xffcf,60000);
 await type(m,'LOAD"ANIMATION",8\rRUN\r');
 await at(m,debugSymbols.entry,300000);
 assert.equal(await resource(m,'Drive8TrueEmulation'),1);assert.equal(await resource(m,'VirtualDevice8'),0);
 assert.deepEqual(await m.memory(origin,origin+prg.length-3,m.bank('ram')),Buffer.from(prg.slice(2)),'Drive and KERNAL loaded the exact player');
 const sp=(await m.registers()).get('SP'),ret=await m.memory(0x100+sp+1,0x100+sp+2);
 return {sp,returnAddress:ret.readUInt16LE()+1,scratch:await m.memory(0xfb,0xfe)};
}
async function play(m,planned,W,H,debugSymbols,count,check=expectPicture,jitter=1){
 const durationTicks=planned[0].durationMs*PAL_TICK_HZ/1000,lates=[];let first,lateMin=Infinity,lateMax=-Infinity;
 for(let k=0;k<count;k++){
  await at(m,debugSymbols.drawn,180000);
  const now=await tick(m);first??=now;
  await check(m,planned[k%planned.length],W,H,'frame '+k);
  const late=now-first-Math.round(k*durationTicks);lateMin=Math.min(lateMin,late);lateMax=Math.max(lateMax,late);lates.push(late);
 }
 // Every picture is complete within one jiffy of its schedule (two for the VDC, whose ready-bit waits
 // vary with the beam), with no drift over the loop.
 assert.ok(lateMax-lateMin<=jitter,`Frame timing drift: ${lateMin}..${lateMax} jiffies (${lates.join(',')})`);
 return {lateMin,lateMax};
}
async function stopAndReturn(m,debugSymbols,before,registers){
 const saved=await Promise.all(registers.map(([a,bank])=>m.memory(a,a,m.bank(bank)).then(b=>b[0])));
 await m.write(0x91,Buffer.from([0x7f]));await at(m,debugSymbols.exit);
 await at(m,before.returnAddress);
 assert.equal((await m.registers()).get('SP'),before.sp+2,'SYS stack balanced');
 assert.deepEqual(await m.memory(0xfb,0xfe),before.scratch,'Scratch bytes restored');
 return saved;
}
async function ready(m,screenStart=0x400,bank='ram'){
 await at(m,0xffcf,60000);
 assert.ok((await m.memory(screenStart,screenStart+1999,m.bank(bank))).includes(READY),'BASIC printed READY.');
}

for(const model of ['c64','ntsc']){
 test(`C64 ${model} + 512 KB REU: full-screen D64 loads through the 1541-II, plays every frame, RUN/STOP returns to BASIC`,{timeout:600000},async t=>{
  const planned=frames(40,25,12,100),out=createC64ReuDisk({columns:40,rows:25,background:6,frames:planned,repetitions:0,layouts:false});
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
  if(smaller){
   assert.equal(out.diagnostics.renderer,'c128-bank1-layouts');assert.ok(out.diagnostics.changeBytes>0,'some frames are stored as changes');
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
  assert.deepEqual(out.diagnostics.banksUsed,[1,0]);assert.equal(out.diagnostics.copyTooSlow,false);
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
for(const model of ['c128','ntsc'])for(const {name,project,minFrameMs} of VDC_ANIMATIONS){
 test(`C128 ${model} 80-col shared row changes: ${name} plays two loops and keeps time, and RUN/STOP puts the ROM characters back`,{timeout:900000},async t=>{
  const glyphBits=readGlyphBits('c64');
  const source={...animationSource(project,{}),minFrameMs};
  const planned=exportFrameTimes(source).map(({index,durationMs})=>({...animationCells(index,source),durationMs}));
  const out=createC128VdcExtraDisk({columns:source.W,rows:source.H,background:0,ink:15,glyphBits,frames:planned,repetitions:0});
  assert.equal(out.diagnostics.renderer,'c128-vdc-shared');assert.equal(out.diagnostics.copyTooSlow,false);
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
  assert.ok(average<=out.diagnostics.averageCopyMs,`average draw ${average} ms`);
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
// The rate rule's unit test (tests/c128-vdc-choice.unit.mjs) uses the same drawing.
const BUSY_CELLS=40*9;
const BUSY={...FERN,columns:40,rows:9,animation:undefined,drawingReplay:undefined,animationAreas:undefined,
 grid:Array.from({length:BUSY_CELLS},(_,i)=>(i*7)%128),cellColors:Array.from({length:BUSY_CELLS},(_,i)=>i%16)};
for(const model of ['c128','ntsc']){
 test(`C128 ${model} 80-col standard program at 15 frames a second: every picture of two loops matches and none is late`,{timeout:600000},async t=>{
  const settings={effect:'scroll-x',seconds:2,motionCycles:2};
  const {result:program,framesPerSecond}=await nativeProgram(BUSY,{mode:'animation',repetitions:0,settings});
  assert.equal(framesPerSecond,15);
  const source={...animationSource(BUSY,settings),minFrameMs:1000/15};
  const planned=exportFrameTimes(source).map(({index,durationMs})=>({...animationCells(index,source),durationMs}));
  assert.equal(planned.length,program.frameCount);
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
