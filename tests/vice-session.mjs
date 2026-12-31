// Full-machine sessions for the optional VICE tests: starts x64sc, x128 or xplus4 with a disk in the emulated 1541-II, types
// LOAD and RUN, stops at the players' debugSymbols and compares screen memory. ROMs and VICE stay outside this repo.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {ViceMonitor,freePort} from './vice-monitor.mjs';
import {c128RomOptions} from './vice-c128-roms.mjs';
import {tedToAttr} from '../plus4-colors.js';
import {vdcHardwareInk} from '../vdc-colors.js';

const executable=process.env.VICE_EXECUTABLE;
const data=process.env.VICE_DATA_DIR;
assert.ok(executable&&data,'Set VICE_EXECUTABLE and VICE_DATA_DIR; see docs/vice-validation.md');
const xplus4=process.env.PLUS4_EXECUTABLE||join(dirname(executable),'xplus4');
export const x128=process.env.C128_EXECUTABLE||join(dirname(executable),'x128');
const rom=async relative=>{try{return await readFile(join(data,relative))}catch(e){throw Error('Missing '+join(data,relative)+' ('+e.code+'). See docs/vice-validation.md')}};
for(const path of ['C64/kernal-901227-03.bin','C64/basic-901226-01.bin','C64/chargen-901225-01.bin','DRIVES/dos1541ii-251968-03.bin',
 'C128/kernal-318020-05.bin','C128/basiclo-318018-04.bin','C128/basichi-318019-04.bin','C128/chargen-390059-01.bin','C128/kernal64-901227-03.bin','C128/basic64-901226-01.bin'])await rom(path);
const READY=Buffer.from([18,5,1,4,25,46]);
export const PAL_TICK_HZ=60;

export const drive=['-dos1541II',join(data,'DRIVES/dos1541ii-251968-03.bin'),'-drive8type','1542','-drive8truedrive','+virtualdev8'];
const machines={
 c64:model=>[executable,['-model',model,'-kernal',join(data,'C64/kernal-901227-03.bin'),'-basic',join(data,'C64/basic-901226-01.bin'),'-chargen',join(data,'C64/chargen-901225-01.bin')]],
 c128:(model,columns=40)=>[x128,['-model',model,'-'+columns+'col',...c128RomOptions(data)]],
 plus4:model=>[xplus4,['-model',model,'-kernal',join(data,'PLUS4/kernal-318005-05.bin'),'-basic',join(data,'PLUS4/basic-318006-01.bin'),
  '-functionlo',join(data,'PLUS4/3plus1-317053-01.bin'),'-functionhi',join(data,'PLUS4/3plus1-317054-01.bin')]],
};

// The disk is attached at launch and LOAD/RUN are typed through the monitor's keyboard feed.
// (VICE disk autostart keeps resuming the machine after breakpoints, so it is not used here.)
export async function launch(t,machine,model,disk,extra=[],columns=40){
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
 // The zero page a standard player borrows, and the KERNAL's jiffy clock.
 monitor.scratch=machine==='plus4'?[0xd8,0xdf]:[0xfb,0xfe];monitor.clock=machine==='plus4'?0xa3:0xa0;
 return {monitor,dir};
}
const CHRIN=0xffcf;
const START_UP_MS=3000;
/**
 * Stop where BASIC first waits for a line (KERNAL CHRIN). A fast machine can be past that before the monitor connects,
 * and then waits inside CHRIN. The breakpoint is already set when that happens, so a restart cannot miss it.
 */
export async function basicStarted(m,timeout=60000){
 await m.checkpoint(CHRIN);
 const begun=Date.now();let restarted=false;
 while(!m.hits.length){
  const waited=Date.now()-begun;
  if(waited>timeout)throw Error('BASIC did not start');
  if(!restarted&&waited>START_UP_MS){restarted=true;await m.command(0xcc,Buffer.from([1]))}
  await new Promise(r=>setTimeout(r,5));
 }
 assert.equal(m.hits.shift(),CHRIN,'Stopped where BASIC waits for a line');
}
// Stop at an address. VICE 3.7 resumes the machine as soon as a checkpoint is created, so wait for
// the hit instead of sending another resume (a late resume would restart the stopped machine).
export async function at(m,address,timeout=30000){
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
export async function resource(m,name){const text=Buffer.from(name);const {body}=await m.command(0x51,Buffer.concat([Buffer.from([text.length]),text]));return body[0]===1?body.readUIntLE(2,body[1]):body.subarray(2,2+body[1]).toString()}
export async function tick(m){const b=await m.memory(m.clock,m.clock+2);return b[0]*65536+b[1]*256+b[2]}
// CIA 2's two timers chained into one 32-bit count of 1 MHz cycles. A draw starts just after a jiffy, so counting whole
// jiffies would read low; nothing in the player uses these timers.
export const CPU_HZ={c64:985248,c128:985248,ntsc:1022727};
export async function startCycleTimer(m){for(const [address,bytes] of [[0xdd04,[255,255,255,255]],[0xdd0f,[0x51]],[0xdd0e,[0x11]]])await m.write(address,Buffer.from(bytes),m.bank('io'))}
export async function cycles(m){
 const b=await m.memory(0xdd04,0xdd07,m.bank('io')),low=b.readUInt16LE(0),high=b.readUInt16LE(2);
 // Timer B counts down a few cycles after timer A wraps.
 return 0xffffffff-low-high*65536+(low>=0xfff0?65536:0);
}
export const ioRead=async(m,a)=>(await m.memory(a,a,m.bank('io')))[0];

export function frames(W,H,count,durationMs){
 return Array.from({length:count},(_,f)=>({
  cells:Array.from({length:W*H},(_,i)=>((i*7+f)%17?((i*3+f*5)%250):'')),
  inks:Array.from({length:W*H},(_,i)=>(i+f*3)%16),durationMs}));
}
export async function expectPicture(m,frame,W,H,label){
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
// Plus/4: TED screen at $0C00, attributes at $0800.
export async function expectTedPicture(m,frame,W,H,label){
 const offset=Math.floor((25-H)/2)*40+Math.floor((40-W)/2),shown=await m.memory(0x0c00,0x0fe7),attrs=await m.memory(0x0800,0x0be7);
 for(let i=0;i<W*H;i++){
  const cell=offset+Math.floor(i/W)*40+i%W;
  assert.equal(shown[cell],frame.cells[i]===''?32:frame.cells[i],`${label}: screen code at cell ${cell}`);
  assert.equal(attrs[cell],tedToAttr(frame.inks[i]),`${label}: attribute at cell ${cell}`);
 }
}
// 40 columns with the animation's own characters: compares the shape of every cell of the canvas.
export function shapeCheck(glyphBits,screenAddress,characterAddress){
 return async(m,frame,W,H,label)=>{
  const offset=Math.floor((25-H)/2)*40+Math.floor((40-W)/2),ram=m.bank('ram');
  const shown=await m.memory(screenAddress,screenAddress+999,ram),characters=await m.memory(characterAddress,characterAddress+2047,ram);
  for(let i=0;i<W*H;i++){
   const slot=shown[offset+Math.floor(i/W)*40+i%W],glyph=frame.cells[i];
   assert.equal(characters.subarray(slot*8,slot*8+8).toString('hex'),Buffer.from(glyphBits.subarray(glyph*8,glyph*8+8)).toString('hex'),`${label}: shape at cell ${i}`);
  }
 };
}
// 80 columns: VDC RAM screen at $0000, attributes at $0800 (ROM set: reverse = bit 6, lowercase = bit 7).
export async function expectVdcPicture(m,frame,W,H,label){
 const screen=Buffer.alloc(2000,32),attrs=Buffer.alloc(2000),inside=new Uint8Array(2000);
 const offset=Math.floor((25-H)/2)*80+Math.floor((80-W)/2);
 for(let i=0;i<W*H;i++){
  const at=offset+Math.floor(i/W)*80+i%W,glyph=frame.cells[i];
  if(glyph==='')continue;
  screen[at]=glyph&127;attrs[at]=(glyph>255?128:0)|((glyph&255)>=128?64:0)|vdcHardwareInk(frame.inks[i]);inside[at]=1;
 }
 const shown=await m.memory(0,1999,m.bank('vdc')),attr=await m.memory(0x800,0x800+1999,m.bank('vdc'));
 assert.deepEqual(shown,screen,label+': VDC screen codes');
 assert.deepEqual([...attr].map((v,at)=>inside[at]?v:0),[...attrs],label+': VDC attributes');
}
// 80 columns with the animation's own characters: compares the shape and ink of every cell, blank around the canvas.
export function vdcShapeCheck(glyphBits){
 const blank='0'.repeat(16),shapeOf=glyph=>glyph===''?blank:Buffer.from(glyphBits.subarray(glyph*8,glyph*8+8)).toString('hex');
 return async(m,frame,W,H,label)=>{
  const left=Math.floor((80-W)/2),top=Math.floor((25-H)/2),bank=m.bank('vdc');
  const shown=await m.memory(0,1999,bank),attr=await m.memory(0x800,0x800+1999,bank),characters=await m.memory(0x2000,0x2fff,bank);
  for(let at=0;at<2000;at++){
   const x=at%80-left,y=Math.floor(at/80)-top,inside=x>=0&&x<W&&y>=0&&y<H,shape=shapeOf(inside?frame.cells[y*W+x]:'');
   assert.equal(characters.subarray(shown[at]*16,shown[at]*16+8).toString('hex'),shape,`${label}: shape at cell ${at}`);
   if(shape!==blank)assert.equal(attr[at],vdcHardwareInk(frame.inks[y*W+x]),`${label}: ink at cell ${at}`);
  }
 };
}
// VDC registers are not in the monitor's memory. BASIC can call the screen editor's register read at $CDDA; its RTS
// at $CDE5 has the answer in A. The editor uses the same routine, so wait for the stop with our register in X.
export async function vdcRegister(m,register){
 await at(m,0xffcf,60000);
 await type(m,`SYS52698,,${register}\r`);
 for(;;){
  await at(m,0xcde5,60000);
  const registers=await m.registers();
  if(registers.get('X')===register)return registers.get('A');
 }
}
export async function start(m,debugSymbols,origin,prg){
 // Wait for BASIC's input loop (KERNAL CHRIN), then type the commands a user would.
 await basicStarted(m);
 await type(m,'LOAD"ANIMATION",8\rRUN\r');
 await at(m,debugSymbols.entry,300000);
 assert.equal(await resource(m,'Drive8TrueEmulation'),1);assert.equal(await resource(m,'VirtualDevice8'),0);
 assert.deepEqual(await m.memory(origin,origin+prg.length-3,m.bank('ram')),Buffer.from(prg.slice(2)),'Drive and KERNAL loaded the exact player');
 const sp=(await m.registers()).get('SP'),ret=await m.memory(0x100+sp+1,0x100+sp+2);
 return {sp,returnAddress:ret.readUInt16LE()+1,scratch:await m.memory(...m.scratch)};
}
export async function play(m,planned,W,H,debugSymbols,count,check=expectPicture,jitter=1){
 const lates=[];let first,scheduledMs=0,lateMin=Infinity,lateMax=-Infinity;
 for(let k=0;k<count;k++){
  await at(m,debugSymbols.drawn,180000);
  const now=await tick(m);first??=now;
  await check(m,planned[k%planned.length],W,H,'frame '+k);
  const late=now-first-Math.round(scheduledMs*PAL_TICK_HZ/1000);scheduledMs+=planned[k%planned.length].durationMs;lateMin=Math.min(lateMin,late);lateMax=Math.max(lateMax,late);lates.push(late);
 }
 // Every picture is complete within one jiffy of its schedule (two for the VDC, whose ready-bit waits
 // vary with the beam), with no drift over the loop.
 assert.ok(lateMax-lateMin<=jitter,`Frame timing drift: ${lateMin}..${lateMax} jiffies (${lates.join(',')})`);
 return {lateMin,lateMax};
}
export async function stopAndReturn(m,debugSymbols,before,registers){
 const saved=await Promise.all(registers.map(([a,bank])=>m.memory(a,a,m.bank(bank)).then(b=>b[0])));
 await m.write(0x91,Buffer.from([0x7f]));await at(m,debugSymbols.exit);
 await at(m,before.returnAddress);
 assert.equal((await m.registers()).get('SP'),before.sp+2,'SYS stack balanced');
 assert.deepEqual(await m.memory(...m.scratch),before.scratch,'Scratch bytes restored');
 return saved;
}
export async function ready(m,screenStart=0x400,bank='ram'){
 await at(m,0xffcf,60000);
 assert.ok((await m.memory(screenStart,screenStart+1999,m.bank(bank))).includes(READY),'BASIC printed READY.');
}
