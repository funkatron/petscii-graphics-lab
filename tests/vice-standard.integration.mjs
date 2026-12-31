// The standard downloads (one PRG, no expanded memory) on every machine, small and large, compared picture by picture
// in screen memory. ROMs and VICE stay outside this repo; see docs/vice-validation.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import {CPU_HZ,cycles,launch,at,ioRead,start,startCycleTimer,play,expectPicture,expectVdcPicture,expectTedPicture,shapeCheck,vdcShapeCheck,stopAndReturn,ready} from './vice-session.mjs';
import {createC64Program,createC64RowProgram,createC128Program,createD64Disk} from '../c64-export.js';
import {createC128VdcProgram} from '../c128-vdc-export.js';
import {createPlus4Program} from '../plus4-export.js';
import {animationCells} from '../animation-frames.js';
import {backdropBandTable} from '../c64-backdrop-bands.js';
import {prepareNativeBackdropFrames} from '../native-backdrop-export.js';
import {animationSource,exportFrameTimes,glyphBits as readGlyphBits,loadProject,nativeProgram} from '../agents/petscii-preview/pgl-shared.mjs';

const COLUMNS=24,ROWS=8;
// Jiffies a picture may be ready after its time; the VDC's draws take up to three.
const JITTER=3;
// Raster lines after its first that a band may change color, when the clock interrupt runs just before it.
const MOST_LINES_LATE=5;
const glyphBits=readGlyphBits('c64');
const HOSTS={
 c64:{machine:'c64',create:createC64Program,origin:0x0801,models:['c64','ntsc'],screen:40,expect:expectPicture,own:shapeCheck(glyphBits,0xc400,0xc800),text:[0x400,'ram']},
 c128:{machine:'c128',create:createC128Program,origin:0x1c01,models:['c128','ntsc'],screen:40,expect:expectPicture,own:shapeCheck(glyphBits,0xc400,0xc800),text:[0x400,'ram']},
 'c128-80':{machine:'c128',create:createC128VdcProgram,origin:0x1c01,models:['c128','ntsc'],screen:80,player:'vdc',expect:expectVdcPicture,own:vdcShapeCheck(glyphBits),text:[0,'vdc']},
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
  assert.equal(program.diagnostics.renderer,host.player??'generic');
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

// Each machine draws a whole number of television frames per step. Fifteen cells in 12 seconds is 0.1 s a pixel:
// 5 frames of a PAL picture or 6 of an NTSC one, so a program that takes the wrong count plays a fifth too fast or slow.
const TIMED_COLUMNS=15,TIMED_SECONDS=12,PIXELS_PER_CELL=8,TIMED_STEPS=24;
const TIMED={...SCROLLED,columns:TIMED_COLUMNS,grid:Array.from({length:TIMED_COLUMNS*SCROLLED_ROWS},(_,i)=>1+(i*7)%120),cellColors:Array(TIMED_COLUMNS*SCROLLED_ROWS).fill(1)};
for(const machine of ['c64','c128'])for(const model of HOSTS[machine].models){
 const host=HOSTS[machine];
 test(`${machine} (${model}) fine scroll: a pixel takes as long as the loop asks for`,{timeout:600000},async t=>{
  const {result:program}=await nativeProgram({...TIMED,machine},{mode:'animation',repetitions:0,settings:{effect:'scroll-x',seconds:TIMED_SECONDS,motionCycles:1}});
  assert.equal(program.diagnostics.renderer,'fine-scroll');
  const {monitor:m}=await launch(t,host.machine,model,createD64Disk(program.bytes,'ANIMATION'));
  await start(m,program.debugSymbols,host.origin,program.bytes);
  await startCycleTimer(m);
  await at(m,program.debugSymbols.fineStore,60000);
  const begun=await cycles(m);
  for(let step=0;step<TIMED_STEPS;step++)await at(m,program.debugSymbols.fineStore,60000);
  const measuredMs=(await cycles(m)-begun)*1000/CPU_HZ[model]/TIMED_STEPS,wantedMs=TIMED_SECONDS*1000/(TIMED_COLUMNS*PIXELS_PER_CELL);
  t.diagnostic(`${measuredMs.toFixed(2)} ms a pixel, ${wantedMs} asked for`);
  assert.ok(Math.abs(measuredMs-wantedMs)<wantedMs*0.02,`${measuredMs} ms a pixel instead of ${wantedMs}`);
 });
}

// The backdrop field changes the border and background in eight bands down the screen, from a raster interrupt.
const BAND_LINES=[50,75,100,125,150,175,200,225];
const FIELD={effect:'kaleidoscope',backgroundEffect:'field',seconds:4,motionCycles:1};
const withBlanks=(columns,rows)=>({...example('bonfire'),columns,rows,animation:undefined,drawingReplay:undefined,animationAreas:undefined,
 grid:Array.from({length:columns*rows},(_,i)=>i%3?1+(i*7)%120:''),cellColors:Array.from({length:columns*rows},(_,i)=>1+i%7)});
for(const machine of ['c64','c128'])for(const model of HOSTS[machine].models)for(const [size,columns,rows] of [['small',12,8],['large',...(machine==='c64'?[24,20]:[34,20])]]){
 const host=HOSTS[machine];
 test(`${machine} (${model}) backdrop field, ${size}: every picture and all eight bands are right, on time, and RUN/STOP returns to BASIC`,{timeout:600000},async t=>{
  const project={...withBlanks(columns,rows),machine};
  const {result:program,framesPerSecond}=await nativeProgram(project,{mode:'animation',repetitions:0,settings:FIELD});
  assert.equal(program.diagnostics.renderer,'backdrop-bands');
  const source={...animationSource(project,FIELD),...(framesPerSecond?{minFrameMs:1000/framesPerSecond}:{})};
  const planned=prepareNativeBackdropFrames(exportFrameTimes(source).map(({index,durationMs})=>({...animationCells(index,source),durationMs})));
  const bands=backdropBandTable(source);
  const {monitor:m}=await launch(t,host.machine,model,createD64Disk(program.bytes,'ANIMATION'));
  const before=await start(m,program.debugSymbols,host.origin,program.bytes);
  const symbols={...program.debugSymbols,drawn:program.debugSymbols.frameReady};
  let frame=0;
  const checkBands=async(monitor,picture,W,H,label)=>{
   await expectPicture(monitor,picture,W,H,label);
   const {paper,border}=bands[frame++%bands.length];
   if(frame%4!==1)return; // Eight stops a picture; every fourth picture is enough.
   for(let seen=0;seen<BAND_LINES.length;seen++){
    await at(m,symbols.bandShown);
    const next=(await m.registers()).get('X'),band=(next+7)%8;
    assert.equal(await ioRead(m,0xd021)&15,paper[band],`${label}: background of band ${band}`);
    assert.equal(await ioRead(m,0xd020)&15,border[band],`${label}: border of band ${band}`);
    const line=await ioRead(m,0xd012);
    assert.ok(line>=BAND_LINES[band]&&line<=BAND_LINES[band]+MOST_LINES_LATE,`${label}: band ${band} starts at line ${line}`);
   }
  };
  const timing=await play(m,planned,columns,rows,symbols,planned.length+2,checkBands,JITTER);
  t.diagnostic(`${program.diagnostics.programBytes} bytes, ${planned.length} pictures; ready ${timing.lateMin}..${timing.lateMax} jiffies after their time`);
  await at(m,0xffe1);
  await stopAndReturn(m,symbols,before,[]);
  await ready(m,...host.text);
 });
}

// Movements the C64 has a player of its own for; a C128 plays their pictures.
for(const effect of ['column-wave','fld-blinds'])test(`c128: ${effect} downloads and shows every picture of the loop`,{timeout:600000},async t=>{
 const host=HOSTS.c128,project={...SCROLLED,machine:'c128'},settings={effect,seconds:4,motionCycles:1};
 const {result:program}=await nativeProgram(project,{mode:'animation',repetitions:0,settings});
 const source=animationSource(project,settings);
 const planned=exportFrameTimes(source).map(({index,durationMs})=>({...animationCells(index,source),durationMs}));
 const {monitor:m}=await launch(t,host.machine,'c128',createD64Disk(program.bytes,'ANIMATION'));
 const before=await start(m,program.debugSymbols,host.origin,program.bytes);
 const symbols={...program.debugSymbols,drawn:program.debugSymbols.frameReady};
 await play(m,planned,source.W,source.H,symbols,planned.length+2,expectPicture,JITTER);
 await at(m,0xffe1);
 await stopAndReturn(m,symbols,before,[]);
 await ready(m,...host.text);
});

// Row kernels: a busy full-screen wave with moving colors, the kind of animation this player exists for.
const WAVE_COLUMNS=40,WAVE_ROWS=24,WAVE_GLYPHS=[489,361,192,160,66].map(glyph=>glyph%256);
const WAVE={...example('bonfire'),columns:WAVE_COLUMNS,rows:WAVE_ROWS,animation:undefined,drawingReplay:undefined,animationAreas:undefined,
 grid:Array.from({length:WAVE_COLUMNS*WAVE_ROWS},(_,i)=>WAVE_GLYPHS[(Math.floor(i%40/4)+Math.floor(Math.floor(i/40)%8/3))%5]),cellColors:Array(WAVE_COLUMNS*WAVE_ROWS).fill(1)};
const WAVE_SETTINGS={effect:'wave',waveAmplitude:100,waveLength:50,colorWaveLength:50,colorWaveAmplitude:100,waveDirection:'up',waveShape:'sine',
 colorEffect:'color-wave',motionCycles:2,colorCycles:1,seconds:4,colorWaveDirection:'up-left',colorWaveShape:'reverse-sawtooth'};
for(const machine of ['c64','c128'])test(`${machine}: the native-row player shows every picture of a full-screen wave`,{timeout:600000},async t=>{
 const host=HOSTS[machine],source=animationSource({...WAVE,machine},WAVE_SETTINGS);
 const planned=exportFrameTimes(source).map(({index,durationMs})=>({...animationCells(index,source),durationMs}));
 const program=createC64RowProgram({machine,columns:WAVE_COLUMNS,rows:WAVE_ROWS,background:0,ink:1,charset:0,frames:planned,repetitions:0});
 assert.equal(program.diagnostics.renderer,'native-rows');
 const {monitor:m}=await launch(t,host.machine,machine,createD64Disk(program.bytes,'ANIMATION'));
 const before=await start(m,program.debugSymbols,host.origin,program.bytes);
 const symbols={...program.debugSymbols,drawn:program.debugSymbols.frameReady};
 const timing=await play(m,planned,WAVE_COLUMNS,WAVE_ROWS,symbols,planned.length+2,expectPicture,JITTER);
 t.diagnostic(`${program.diagnostics.programBytes} bytes, ${planned.length} pictures; ready ${timing.lateMin}..${timing.lateMax} jiffies after their time`);
 await at(m,0xffe1);
 await stopAndReturn(m,symbols,before,[]);
 await ready(m,...host.text);
});
