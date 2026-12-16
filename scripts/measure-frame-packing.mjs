// Measures how many bytes each frame-storage scheme needs for every movement (docs/expanded-memory.md, phase 6).
// Run: node scripts/measure-frame-packing.mjs [color effect ...]   (default: none color-wave plasma)
const root=new URL('..',import.meta.url).pathname;
const sh=await import(root+'agents/petscii-preview/pgl-shared.mjs');
const {animationCells}=await import(root+'animation-frames.js');
const card=sh.loadProject(root+'agents/petscii-preview/examples/c64-ready-card.json');
// A dense full-screen picture: every cell inked, 16 inks, varied graphics glyphs (one charset).
const W=40,H=25,dense=JSON.parse(JSON.stringify(card));
let seed=7;const rnd=()=>(seed=(seed*1103515245+12345)&0x7fffffff)/0x7fffffff;
const G=[160,95,105,223,233,81,87,102,104,92,127,255];
dense.columns=W;dense.rows=H;dense.grid=[];dense.cellColors=[];
for(let y=0;y<H;y++)for(let x=0;x<W;x++){const band=Math.floor((x+y)/5);dense.grid.push(G[(band+Math.floor(rnd()*2))%G.length]);dense.cellColors.push((band*3+Math.floor(y/4))%15+1)}
const MOVES=['none','replay','scroll-x','parallax','wave','column-wave','fld-blinds','sine-scroll','ripple','kaleidoscope','reassemble','life','page-flip','wipe','logo-bounce','logo-stretch','starfield','space-warp','perspective-floor','curved-road','tunnel-flight','rotating-cube','spinning-globe','rolling-drum'];
const key=a=>a.join(',');
function measure(data,settings){
 const src=sh.animationSource(data,settings);const n=src.W*src.H;
 const frames=sh.exportFrameTimes(src).map(f=>animationCells(f.index,src));
 const pics=new Set,scr=new Set,col=new Set,srow=new Set,crow=new Set;
 for(const f of frames){const s=f.cells.map(g=>g===''?32:g&255),c=f.inks.map(i=>i&15);pics.add(key(s)+'|'+key(c));scr.add(key(s));col.add(key(c));
  for(let y=0;y<src.H;y++){srow.add(key(s.slice(y*src.W,(y+1)*src.W)));crow.add(key(c.slice(y*src.W,(y+1)*src.W)))}}
 return {frames:frames.length,pics:pics.size,scr:scr.size,col:col.size,
  now:pics.size*2*n, planes:(scr.size+col.size)*n, nib:pics.size*1.5*n, planesNib:scr.size*n+col.size*n/2,
  rows:(srow.size+crow.size)*src.W+frames.length*src.H*4};
}
const kb=b=>(b/1024).toFixed(0).padStart(5);
for(const [name,data] of [['dense 40x25',dense]])for(const colorEffect of (process.argv.length>2?process.argv.slice(2):['none','color-wave','plasma'])){
 console.log(`\n== ${name}, color ${colorEffect}  (KB)  frames/pics/screens/colors |   now  planes  nibble  planes+nib  rows`);
 let T={now:0,planes:0,nib:0,planesNib:0,rows:0};
 for(const effect of MOVES){if(effect==='none'&&colorEffect==='none')continue;
  try{const m=measure(data,{effect,colorEffect,seconds:4});for(const k in T)T[k]+=m[k];
   console.log(effect.padEnd(18),String(m.frames).padStart(4),String(m.pics).padStart(4),String(m.scr).padStart(4),String(m.col).padStart(4),'|',kb(m.now),kb(m.planes),kb(m.nib),kb(m.planesNib),kb(m.rows))}
  catch(e){console.log(effect.padEnd(18),'ERR',e.message.slice(0,70))}}
 console.log('TOTAL'.padEnd(18),' '.repeat(19),'|',kb(T.now),kb(T.planes),kb(T.nib),kb(T.planesNib),kb(T.rows));
}
