import {test} from 'node:test';
import assert from 'node:assert/strict';
import {depthSurfaceFrame} from '../depth-surfaces.js';
for(const effect of ['perspective-floor','curved-road','tunnel-flight'])for(const [W,H]of [[1,1],[1,7],[7,1],[4,4],[7,5],[40,25]])test(`${effect} preserves texture pairs and closes on ${W}x${H}`,()=>{
 const s={effect,W,H,grid:Array.from({length:W*H},(_,i)=>i%4===0?'':i%512),inks:Array.from({length:W*H},(_,i)=>i%16)},original=JSON.stringify(s);
 for(const depthTravel of ['toward','away']){
  const input={...s,depthTravel};assert.deepEqual(depthSurfaceFrame(0,input),depthSurfaceFrame(1,input));
  for(let f=0;f<48;f++){const p=depthSurfaceFrame(f/48,input);assert.equal(p.cells.length,W*H);p.cells.forEach((g,i)=>{if(g!=='')assert.ok(s.grid.some((v,j)=>v===g&&s.inks[j]===p.inks[i]))})}
 }
 assert.equal(JSON.stringify(s),original);
 const empty={...s,grid:Array(W*H).fill('')};assert.ok(depthSurfaceFrame(.25,empty).cells.every(g=>g===''));
});
test('floor fills the top; road clips the sides; tunnel leaves its center empty',()=>{
 const s={W:9,H:9,grid:Array(81).fill(160),inks:Array(81).fill(3)};
 assert.ok(depthSurfaceFrame(0,{...s,effect:'perspective-floor'}).cells.slice(0,9).every(g=>g===160));
 const road=depthSurfaceFrame(0,{...s,effect:'curved-road'});assert.equal(road.cells[72],'');assert.equal(road.cells[80],'');assert.equal(road.cells[76],160);
 assert.equal(depthSurfaceFrame(.5,{...s,effect:'tunnel-flight'}).cells[40],'');
});
test('floor uses the specified repeating texture coordinates at phase zero',()=>{
 const s={effect:'perspective-floor',W:4,H:4,grid:Array.from({length:16},(_,i)=>i),inks:Array.from({length:16},(_,i)=>i)};
 const p=depthSurfaceFrame(0,s);assert.deepEqual(p.cells,[14,15,12,13,11,9,10,8,12,13,14,15,8,9,10,11]);p.cells.forEach((g,i)=>{if(g!=='')assert.equal(p.inks[i],g)});
});

test('mirrored tunnel rays sample identical depth bands at texture-row boundaries',()=>{
 for(const [W,H]of [[5,3],[5,5],[9,7],[40,25]])for(const depthTravel of ['toward','away'])for(let f=0;f<48;f++){
  const s={effect:'tunnel-flight',depthTravel,W,H,grid:Array.from({length:W*H},(_,i)=>Math.floor(i/W)%2?'':160),inks:Array.from({length:W*H},(_,i)=>Math.floor(i/W)%16)},p=depthSurfaceFrame(f/48,s);
  for(let y=0;y<H;y++)for(let x=0;x<Math.floor(W/2);x++){const a=y*W+x,b=y*W+W-1-x;assert.equal(p.cells[a],p.cells[b]);if(p.cells[a]!=='')assert.equal(p.inks[a],p.inks[b])}
 }
});
test('a missing still horizon matches a top-edge floor',()=>{
 const s={effect:'perspective-floor',W:4,H:4,grid:Array.from({length:16},(_,i)=>i),inks:Array.from({length:16},(_,i)=>i)};
 for(let f=0;f<48;f++)assert.deepEqual(depthSurfaceFrame(f/48,s),depthSurfaceFrame(f/48,{...s,floorHorizon:0}));
});
test('still horizon keeps a fraction of the picture and textures the floor from below it',()=>{
 const W=4,H=8,grid=Array.from({length:W*H},(_,i)=>i),inks=grid.slice();
 const s={effect:'perspective-floor',floorHorizon:0.25,W,H,grid,inks};
 for(const phase of [0,0.25,0.5,0.9]){
  const p=depthSurfaceFrame(phase,s);
  for(let i=0;i<2*W;i++){assert.equal(p.cells[i],grid[i]);assert.equal(p.inks[i],inks[i])}
  for(let i=2*W;i<W*H;i++){assert.ok(p.cells[i]>=2*W);assert.equal(p.inks[i],p.cells[i])}
 }
 assert.deepEqual(depthSurfaceFrame(0,s),depthSurfaceFrame(1,s));
 assert.notDeepEqual(depthSurfaceFrame(0,s).cells,depthSurfaceFrame(0.5,s).cells);
});
test('still horizon row counts follow fractions of the picture height',()=>{
 const W=2,H=25,grid=Array.from({length:W*H},(_,i)=>100+i);
 for(const [floorHorizon,rows] of [[0.125,3],[0.25,6],[0.375,9],[0.5,12]]){
  const p=depthSurfaceFrame(0.3,{effect:'perspective-floor',floorHorizon,W,H,grid,inks:grid});
  for(let i=0;i<rows*W;i++)assert.equal(p.cells[i],grid[i]);
  assert.ok(p.cells[rows*W]>=100+rows*W);
 }
});
test('a one-row floor and the other depth effects ignore a still horizon',()=>{
 const one={effect:'perspective-floor',floorHorizon:0.5,W:3,H:1,grid:[1,2,3],inks:[4,5,6]};
 assert.deepEqual(depthSurfaceFrame(0.2,one),depthSurfaceFrame(0.2,{...one,floorHorizon:0}));
 for(const effect of ['curved-road','tunnel-flight']){
  const s={effect,W:9,H:9,grid:Array.from({length:81},(_,i)=>i%5===0?'':160),inks:Array(81).fill(3)};
  assert.deepEqual(depthSurfaceFrame(0.4,s),depthSurfaceFrame(0.4,{...s,floorHorizon:0.5}));
 }
});
test('floor and road reach the top with a solid texture throughout the loop',()=>{
 for(const effect of ['perspective-floor','curved-road'])for(const [W,H]of [[1,1],[2,3],[7,5],[40,25]])for(let f=0;f<48;f++){
  const p=depthSurfaceFrame(f/48,{effect,W,H,grid:Array(W*H).fill(160),inks:Array(W*H).fill(2)});assert.ok(p.cells.slice(0,W).some(g=>g===160));
 }
});
