// The standard downloads (one PRG, no expanded memory) on every machine, small and large, compared picture by picture
// in screen memory. ROMs and VICE stay outside this repo; see docs/vice-validation.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import {launch,at,ioRead,start,play,expectPicture,expectVdcPicture,expectTedPicture,shapeCheck,vdcShapeCheck,stopAndReturn,ready} from './vice-session.mjs';
import {createC64Program,createC128Program,createD64Disk} from '../c64-export.js';
import {createC128VdcProgram} from '../c128-vdc-export.js';
import {createPlus4Program} from '../plus4-export.js';
import {animationCells} from '../animation-frames.js';
import {animationSource,exportFrameTimes,glyphBits as readGlyphBits,loadProject,nativeProgram} from '../agents/petscii-preview/pgl-shared.mjs';

const COLUMNS=24,ROWS=8;
// Jiffies a picture may be ready after its time; the VDC's draws take up to three.
const JITTER=3;
const glyphBits=readGlyphBits('c64');
const HOSTS={
 c64:{machine:'c64',create:createC64Program,origin:0x0801,models:['c64','ntsc'],screen:40,expect:expectPicture,own:shapeCheck(glyphBits,0xc400,0xc800),text:[0x400,'ram']},
 c128:{machine:'c128',create:createC128Program,origin:0x1c01,models:['c128','ntsc'],screen:40,expect:expectPicture,own:shapeCheck(glyphBits,0xc400,0xc800),text:[0x400,'ram']},
 'c128-80':{machine:'c128',create:createC128VdcProgram,origin:0x1c01,models:['c128','ntsc'],screen:80,expect:expectVdcPicture,own:vdcShapeCheck(glyphBits),text:[0,'vdc']},
 plus4:{machine:'plus4',create:createPlus4Program,origin:0x1001,models:['plus4pal','plus4ntsc'],screen:40,expect:expectTedPicture,own:shapeCheck(glyphBits,0x0c00,0xf000),text:[0xc00,'ram']},
};
/** Every cell changes in every picture, so a byte read from the wrong memory always shows. */
const busyFrames=(count,mixed)=>Array.from({length:count},(_,f)=>({
 // `mixed` takes characters from both sets, which gives the program characters of its own.
 cells:Array.from({length:COLUMNS*ROWS},(_,i)=>{const n=(i*7+f*3+(f*f>>3))%120;return mixed?1+n*4:1+n}),
 inks:Array.from({length:COLUMNS*ROWS},(_,i)=>1+(i+f)%15),durationMs:100}));

/** The first program that ends past `address`; its data then lies in every kind of memory below that. */
function programReaching(host,address,mixed){
 for(let count=6;;count+=2){
  const planned=busyFrames(count,mixed);
  const program=host.create({columns:COLUMNS,rows:ROWS,background:0,ink:1,charset:0,frames:planned,repetitions:0,...(mixed?{glyphBits}:{})});
  if(host.origin+program.diagnostics.programBytes>address)return {planned,program};
 }
}
// ROM covers $4000 up on a C128 and $8000 up on a Plus/4 when BASIC starts the program; $C000 up is the KERNAL, and
// $D000-$DFFF the C128's I/O. The C64's limit ends where its BASIC ROM starts.
const CASES=[
 ['c64',0],['c64',0x9000],
 ['c128',0],['c128',0x5000],['c128',0xe800],
 ['c128-80',0],['c128-80',0x5000],['c128-80',0xe800],
 ['plus4',0],['plus4',0xe000],
 ['c64',0x9000,true],['c128',0xc000,true],['c128-80',0xe800,true],['plus4',0xe000,true],
];
for(const [name,address,mixed=false] of CASES){
 const host=HOSTS[name];
 for(const model of host.models)test(`${name} (${model}) standard program ${address?'with data past $'+address.toString(16):'that is small'}${mixed?', own characters':''}: every picture of the loop is right and on time, and RUN/STOP returns to BASIC`,{timeout:900000},async t=>{
  const {planned,program}=programReaching(host,address,mixed);
  const {monitor:m}=await launch(t,host.machine,model,createD64Disk(program.bytes,'ANIMATION'),[],host.screen);
  const before=await start(m,program.debugSymbols,host.origin,program.bytes);
  const symbols={...program.debugSymbols,drawn:program.debugSymbols.frameReady};
  const timing=await play(m,planned,COLUMNS,ROWS,symbols,planned.length+2,mixed?host.own:host.expect,JITTER);
  t.diagnostic(`${program.diagnostics.programBytes} bytes, ${planned.length} pictures; ready ${timing.lateMin}..${timing.lateMax} jiffies after their time`);
  await at(m,0xffe1);
  await stopAndReturn(m,symbols,before,[]);
  await ready(m,...host.text);
 });
}

// The editor's own route: a project, its settings, and whichever player the exporter picks.
const example=name=>loadProject(new URL(`../assets/examples/${name}.json`,import.meta.url).pathname);
const REPLAYED=[
 {name:'Bonfire',project:example('bonfire'),player:'paired'},
 {name:'Intro screen',project:example('demo-screen'),player:'paired'},
];
for(const machine of ['c64','c128'])for(const {name,project,player} of REPLAYED){
 const host=HOSTS[machine];
 test(`${machine}: the ${name} example downloads with the ${player} player and shows every picture of the loop`,{timeout:900000},async t=>{
  const {result:program,framesPerSecond}=await nativeProgram({...project,machine},{mode:'animation',repetitions:0});
  assert.equal(program.diagnostics.renderer,player);
  const source={...animationSource({...project,machine},{}),...(framesPerSecond?{minFrameMs:1000/framesPerSecond}:{})};
  const planned=exportFrameTimes(source).map(({index,durationMs})=>({...animationCells(index,source),durationMs}));
  const {monitor:m}=await launch(t,host.machine,machine,createD64Disk(program.bytes,'ANIMATION'));
  const before=await start(m,program.debugSymbols,host.origin,program.bytes);
  const symbols={...program.debugSymbols,drawn:program.debugSymbols.frameReady};
  await play(m,planned,source.W,source.H,symbols,planned.length+2,host.expect,JITTER);
  await at(m,0xffe1);
  await stopAndReturn(m,symbols,before,[]);
  await ready(m,...host.text);
 });
}

// Fine scroll moves the picture a pixel at a time and swaps two screens, so there is no picture per frame to compare.
// One row with a different character in every cell shows how many cells it has moved.
const SCROLLED_COLUMNS=20,SCROLLED_ROWS=10;
const SCROLLED={...example('bonfire'),columns:SCROLLED_COLUMNS,rows:SCROLLED_ROWS,animation:undefined,drawingReplay:undefined,animationAreas:undefined,
 grid:Array.from({length:SCROLLED_COLUMNS*SCROLLED_ROWS},(_,i)=>1+(i*7)%120),cellColors:Array(SCROLLED_COLUMNS*SCROLLED_ROWS).fill(1)};
for(const machine of ['c64','c128'])for(const model of HOSTS[machine].models){
 const host=HOSTS[machine];
 test(`${machine} (${model}) fine scroll: the picture moves one cell at a time through the whole loop`,{timeout:600000},async t=>{
  const {result:program}=await nativeProgram({...SCROLLED,machine},{mode:'animation',repetitions:0,settings:{effect:'scroll-x',seconds:4,motionCycles:1}});
  assert.equal(program.diagnostics.renderer,'fine-scroll');
  const {monitor:m}=await launch(t,host.machine,model,createD64Disk(program.bytes,'ANIMATION'));
  const before=await start(m,program.debugSymbols,host.origin,program.bytes);
  const top=Math.floor((25-SCROLLED_ROWS)/2)*40+(40-SCROLLED_COLUMNS)/2,row=SCROLLED.grid.slice(0,SCROLLED_COLUMNS);
  const moves=[];
  for(let step=0;step<400&&moves.length<=SCROLLED_COLUMNS;step++){
   await at(m,program.debugSymbols.fineStore,60000);
   const vicBank=[0xc000,0x8000,0x4000,0][await ioRead(m,0xdd00)&3],shownAt=vicBank+0x400+top;
   const shown=[...await m.memory(shownAt,shownAt+SCROLLED_COLUMNS-1,m.bank('ram'))];
   const moved=row.findIndex((_,cells)=>shown.every((code,x)=>code===row[(x+cells)%SCROLLED_COLUMNS]));
   assert.notEqual(moved,-1,`step ${step}: the row on screen is the drawing's, moved: ${shown}`);
   if(moved!==moves.at(-1))moves.push(moved);
  }
  assert.deepEqual(moves,Array.from({length:SCROLLED_COLUMNS+1},(_,i)=>(moves[0]+i)%SCROLLED_COLUMNS));
  await at(m,0xffe1);
  await stopAndReturn(m,program.debugSymbols,before,[]);
  await ready(m,...host.text);
 });
}
