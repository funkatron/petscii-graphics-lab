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

// ---- Full frame rate first: the exporter's own encoder (encodeLayouts in c64-reu-export.js).
// Each layout of each frame is stored as changes when preparing them fits the time available, otherwise whole.
// ahead=false: one screen refresh per frame. ahead=true: the time the frame before is on screen (the default budget).
const {encodeLayouts,LAYOUT_CYCLES}=await import(root+'c64-reu-export.js');
const ONE_REFRESH=Math.floor(985248/60)-LAYOUT_CYCLES.loopMargin;
function fullRate(data,settings,ahead){
 const src=sh.animationSource(data,settings);const n=src.W*src.H;
 const times=sh.exportFrameTimes(src);
 const frames=times.map(t=>{const f=animationCells(t.index,src);return {cells:f.cells,inks:f.inks,durationMs:t.durationMs}});
 let elapsed=0,previous=0,shortest=Infinity,oneRefresh=0;
 for(const t of times){elapsed+=t.durationMs;const end=Math.round(elapsed*60/1000);const ticks=end-previous;previous=end;shortest=Math.min(shortest,ticks);if(ticks===1)oneRefresh++}
 const pics=new Set(frames.map(f=>key(f.cells)+'|'+key(f.inks)));
 const e=encodeLayouts({columns:src.W,rows:src.H,frames,...(ahead?{}:{cycleBudget:()=>ONE_REFRESH})});
 const changeFrames=e.frames.filter(f=>f.glyphs.changes&&f.colors.changes).length;
 return {frames:frames.length,shortest,oneRefresh,now:pics.size*2*n,bytes:e.wholeBytes+e.changeBytes+frames.length*2,changeFrames};
}
for(const colorEffect of (process.argv.length>2?process.argv.slice(2):['none','color-wave','plasma'])){
 console.log(`\n== full frame rate, dense 40x25, color ${colorEffect}  frames  shortest(jiffies)  1-jiffy frames  change-only frames |  now KB  one-refresh KB  prepared-ahead KB`);
 let now=0,mixed=0,ahead=0;
 for(const effect of MOVES){if(effect==='none'&&colorEffect==='none')continue;
  const m=fullRate(dense,{effect,colorEffect,seconds:4},false),a=fullRate(dense,{effect,colorEffect,seconds:4},true);now+=m.now;mixed+=m.bytes;ahead+=a.bytes;
  console.log(effect.padEnd(18),String(m.frames).padStart(4),String(m.shortest).padStart(4),String(m.oneRefresh).padStart(5),String(m.changeFrames).padStart(5),'|',kb(m.now),kb(m.bytes),kb(a.bytes))}
 console.log('TOTAL'.padEnd(18),' '.repeat(21),'|',kb(now),kb(mixed),kb(ahead));
}
