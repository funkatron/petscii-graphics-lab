// Optional full-machine checks for the Plus/4 extra-memory player (docs/expanded-memory.md, phase 7).
// xplus4 with the Hannes 256 KB expansion, PAL and NTSC, D64s through the emulated 1541-II drive
// (true drive, no virtual device). ROMs and VICE stay outside this repo.
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {basicStarted} from './vice-session.mjs';
import {ViceMonitor,freePort} from './vice-monitor.mjs';
import {tedIndex,tedToAttr} from '../plus4-colors.js';

const {createPlus4ExtraDisk,PLUS4_EXPANSION_MISSING_TEXT}=await import(new URL('../plus4-extra-export.js',import.meta.url));
const executable=process.env.VICE_EXECUTABLE;
const data=process.env.VICE_DATA_DIR;
assert.ok(executable&&data,'Set VICE_EXECUTABLE and VICE_DATA_DIR; see docs/vice-validation.md');
const xplus4=process.env.PLUS4_EXECUTABLE||join(dirname(executable),'xplus4');
const roms=['PLUS4/kernal-318005-05.bin','PLUS4/basic-318006-01.bin','PLUS4/3plus1-317053-01.bin','PLUS4/3plus1-317054-01.bin','DRIVES/dos1541ii-251968-03.bin'];
for(const path of roms)await readFile(join(data,path)).catch(e=>{throw Error('Missing '+join(data,path)+' ('+e.code+'). See docs/vice-validation.md')});

const READY=Buffer.from([18,5,1,4,25,46]);
const TICK_HZ=60;
const HANNES_256K=2;
const NO_EXPANSION=0;
const BACKGROUND=tedIndex(6,3),INK=tedIndex(1,7);
const DISPLAY=[0xff06,0xff07,0xff12,0xff13,0xff14,0xff15,0xff19];

// The expansion is switched on through the monitor: this VICE build crashes when `-memoryexphack` is on the command line.
async function launch(t,model,disk,expansion){
 const dir=await mkdtemp(join(tmpdir(),'petscii-vice-p4-')),port=await freePort(),image=join(dir,'animation.d64');
 await writeFile(image,disk);
 const child=spawn(xplus4,['-console','-default','-directory',resolve(data),'-model',model,
  '-kernal',join(data,roms[0]),'-basic',join(data,roms[1]),'-functionlo',join(data,roms[2]),'-functionhi',join(data,roms[3]),
  '-dos1541II',join(data,roms[4]),'-drive8type','1542','-drive8truedrive','+virtualdev8',
  '+sound','-warp','-binarymonitor','-binarymonitoraddress','127.0.0.1:'+port,'-8',image]);
 let log='';child.on('error',e=>{log+=e.message});child.stdout.on('data',b=>{log+=b});child.stderr.on('data',b=>{log+=b});
 let monitor;
 t.after(async()=>{monitor?.close();child.kill('SIGKILL');await rm(dir,{recursive:true,force:true})});
 try{monitor=await ViceMonitor.connect(port,child)}catch(e){throw Error(e.message+'\n'+log)}
 const name=Buffer.from('MemoryHack');
 // Changing the expansion restarts the machine. Without a change, restart it here so BASIC's start-up is always seen.
 if(expansion!==NO_EXPANSION)await monitor.command(0x52,Buffer.concat([Buffer.from([1,name.length]),name,Buffer.from([1,expansion])]));
 else await monitor.command(0xcc,Buffer.from([1]));
 assert.equal(await resource(monitor,'MemoryHack'),expansion);
 return monitor;
}
// Stop at an address. VICE 3.7 resumes the machine as soon as a checkpoint is created, so wait for the hit.
async function at(m,address,timeout=30000){
 await m.checkpoint(address);
 const end=Date.now()+timeout;let nudged=false;
 while(!m.hits.length){
  if(Date.now()>end)throw Error('VICE did not reach breakpoint $'+address.toString(16));
  if(!nudged&&Date.now()>end-timeout+2000){nudged=true;const {body}=await m.command(0x31,Buffer.from([0]));if(body.length&&!m.hits.length)await m.command(0xaa)}
  await new Promise(r=>setTimeout(r,5));
 }
 const pc=m.hits.shift();assert.equal(pc,address,'Stopped at $'+address.toString(16));
}
async function type(m,text){const b=Buffer.from(text,'latin1');await m.command(0x72,Buffer.concat([Buffer.from([b.length]),b]))}
async function resource(m,name){const text=Buffer.from(name);const {body}=await m.command(0x51,Buffer.concat([Buffer.from([text.length]),text]));return body[0]===1?body.readUIntLE(2,body[1]):body.subarray(2,2+body[1]).toString()}
async function tick(m){const b=await m.memory(0xa3,0xa5);return b[0]*65536+b[1]*256+b[2]}
const peek=async(m,a)=>(await m.memory(a,a))[0];

async function start(m,out){
 // Wait for BASIC's input loop (KERNAL CHRIN), then type the commands a user would.
 await basicStarted(m);
 await type(m,'LOAD"ANIMATION",8\rRUN\r');
 await at(m,out.debugSymbols.entry,300000);
 assert.equal(await resource(m,'Drive8TrueEmulation'),1);assert.equal(await resource(m,'VirtualDevice8'),0);
 assert.deepEqual(await m.memory(0x1001,0x1001+out.bytes.length-3),Buffer.from(out.bytes.slice(2)),'Drive and KERNAL loaded the exact player');
 const sp=(await m.registers()).get('SP'),ret=await m.memory(0x100+sp+1,0x100+sp+2);
 return {sp,returnAddress:ret.readUInt16LE()+1,scratch:await m.memory(0xd8,0xdf),display:await Promise.all(DISPLAY.map(a=>peek(m,a)))};
}
async function expectPicture(m,frame,W,H,label,glyphOf=g=>g===''?32:g){
 const offset=Math.floor((25-H)/2)*40+Math.floor((40-W)/2);
 const screen=Buffer.alloc(1000,glyphOf('')),attrs=Buffer.alloc(1000,tedToAttr(INK));
 for(let i=0;i<W*H;i++){const cell=offset+Math.floor(i/W)*40+i%W;screen[cell]=glyphOf(frame.cells[i]);attrs[cell]=tedToAttr(frame.inks[i])}
 assert.deepEqual(await m.memory(0x0c00,0x0fe7),screen,label+': TED screen');
 assert.deepEqual(await m.memory(0x0800,0x0be7),attrs,label+': TED attributes');
}
async function play(m,planned,W,H,out,count,jitter,check=expectPicture){
 const durationTicks=planned[0].durationMs*TICK_HZ/1000,lates=[];let first;
 for(let k=0;k<count;k++){
  await at(m,out.debugSymbols.frameReady,180000);
  const now=await tick(m);first??=now;
  assert.equal(await peek(m,0xfd16),0xff,'the built-in memory is selected between frames');
  await check(m,planned[k%planned.length],W,H,'frame '+k);
  lates.push(now-first-Math.round(k*durationTicks));
 }
 const lateMin=Math.min(...lates),lateMax=Math.max(...lates);
 assert.ok(lateMin>=0&&lateMax-lateMin<=jitter,`Frame timing drift: ${lateMin}..${lateMax} jiffies (${lates.join(',')})`);
 return {lateMin,lateMax};
}
async function stopAndReturn(m,out,before){
 // The next interrupt overwrites the key byte, so write it when the player is about to read the key.
 await at(m,0xffe1);
 await m.write(0x91,Buffer.from([0x7f]));await at(m,out.debugSymbols.exit);
 await at(m,before.returnAddress);
 assert.equal((await m.registers()).get('SP'),before.sp+2,'SYS stack balanced');
 assert.deepEqual(await m.memory(0xd8,0xdf),before.scratch,'Scratch bytes restored');
 assert.deepEqual(await Promise.all(DISPLAY.map(a=>peek(m,a))),before.display,'Display registers restored');
 assert.equal(await peek(m,0xfd16),0xff,'Built-in memory selected');
 await at(m,0xffcf,60000);
 assert.ok((await m.memory(0x0c00,0x0fe7)).includes(READY),'BASIC printed READY.');
}

function frames(W,H,count,durationMs){
 return Array.from({length:count},(_,f)=>({
  cells:Array.from({length:W*H},(_,i)=>((i*7+f)%17?((i*3+f*5)%250):'')),
  inks:Array.from({length:W*H},(_,i)=>tedIndex(1+(i+f*3)%15,(i+f)%8)),durationMs}));
}
const workloads={
 // 70 whole pictures of about 2,100 bytes each fill the three expansion banks and reach the built-in memory.
 'every cell changes, 12 jiffies a frame, four banks':{planned:frames(40,25,70,200),jitter:3,shown:74},
 // About 100 separate runs a frame: close to the most this player draws in two jiffies.
 'a few cells change, 2 jiffies a frame':{planned:Array.from({length:16},(_,f)=>({
  cells:Array.from({length:1000},(_,i)=>i%41===f?81:(i%7?160:'')),inks:Array.from({length:1000},(_,i)=>i%41===f?INK:tedIndex(1+(i>>3)%15,4)),durationMs:1000/30})),jitter:1,shown:34},
};
for(const model of ['plus4pal','plus4ntsc'])for(const [name,{planned,jitter,shown}] of Object.entries(workloads)){
 test(`Plus/4 ${model} + Hannes 256 KB: ${name}; every frame matches and none drifts, RUN/STOP returns to BASIC`,{timeout:900000},async t=>{
  const out=createPlus4ExtraDisk({columns:40,rows:25,background:BACKGROUND,ink:INK,frames:planned,repetitions:0});
  assert.equal(out.diagnostics.renderer,'plus4-hannes');
  const m=await launch(t,model,out.disk,HANNES_256K);
  const before=await start(m,out);
  const timing=await play(m,planned,40,25,out,shown,jitter);
  t.diagnostic(`${shown} frames checked; banks ${out.diagnostics.banksUsed.join(', ')}; ${out.diagnostics.frameBytes} bytes of frames; `+
   `picture ready ${timing.lateMin}..${timing.lateMax} jiffies after its scheduled start`);
  await stopAndReturn(m,out,before);
 });
}

test('Plus/4 PAL + Hannes 256 KB: mixed character sets play from a RAM charset; three loops end on the last frame',{timeout:600000},async t=>{
 const glyphBits=Uint8Array.from({length:4096},(_,i)=>(i*37+(i>>3))&255);
 const planned=Array.from({length:5},(_,f)=>({cells:Array.from({length:160},(_,i)=>100+2*((i*5+f*31)%120)),inks:Array.from({length:160},(_,i)=>tedIndex(1+(i+f)%15,5)),durationMs:100}));
 const out=createPlus4ExtraDisk({columns:16,rows:10,background:BACKGROUND,ink:INK,frames:planned,repetitions:3,glyphBits});
 assert.equal(out.diagnostics.customCharset,true);
 const m=await launch(t,'plus4pal',out.disk,HANNES_256K);
 const before=await start(m,out);
 const offset=Math.floor((25-10)/2)*40+Math.floor((40-16)/2);
 const check=async(m,frame,W,H,label)=>{
  const screen=await m.memory(0x0c00,0x0fe7),charset=await m.memory(0x3800,0x3fff);
  frame.cells.forEach((glyph,i)=>{const slot=screen[offset+Math.floor(i/W)*40+i%W];
   assert.deepEqual([...charset.subarray(slot*8,slot*8+8)],[...glyphBits.subarray(glyph*8,glyph*8+8)],`${label} cell ${i}`)});
 };
 await play(m,planned,16,10,out,15,1,check);
 assert.equal((await peek(m,0xff12))&4,0,'characters come from RAM');
 assert.equal((await peek(m,0xff13))&0xfc,0x38,'the charset is at $3800');
 // After the third loop the player holds the last frame until RUN/STOP.
 await at(m,out.debugSymbols.hold,60000);
 await check(m,planned[4],16,10,'held frame');
 await stopAndReturn(m,out,before);
});

test('Plus/4 PAL without the expansion: the player says so and returns to BASIC',{timeout:300000},async t=>{
 const out=createPlus4ExtraDisk({columns:10,rows:6,background:BACKGROUND,ink:INK,frames:frames(10,6,3,100),repetitions:0});
 const m=await launch(t,'plus4pal',out.disk,NO_EXPANSION);
 const before=await start(m,out);
 await at(m,before.returnAddress,60000);
 await at(m,0xffcf,60000);
 const screen=await m.memory(0x0c00,0x0fe7);
 const text=Buffer.from([...PLUS4_EXPANSION_MISSING_TEXT].map(c=>c===' '?32:c.charCodeAt(0)-64));
 assert.ok(screen.includes(text),'The screen names the missing expansion');
 assert.ok(screen.includes(READY),'BASIC printed READY.');
});
