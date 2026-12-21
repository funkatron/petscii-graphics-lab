#!/usr/bin/env node
// Design inventory (docs/design-inventory.md). For every key in each workspace region, in each interface
// theme and at three sizes, record its gap to the nearest neighbour, whether it shows a picture, and
// whether a toggle exposes its state. Screenshots go to artifacts/design-inventory/ (not committed).
// Usage: start `python3 -m http.server 8765 --bind 127.0.0.1`, then `node scripts/design-inventory.cjs`.
const {chromium}=require('playwright');
const fs=require('fs');
const path=require('path');

const BASE=process.env.INVENTORY_URL||'http://127.0.0.1:8765/';
const OUT_DIR=path.join(__dirname,'..','artifacts','design-inventory');
const SIZES=[[1180,820],[820,1180],[390,844]];
const THEMES=[{id:'c64c',machine:'c64'},{id:'c128',machine:'c128'},{id:'plus4',machine:'plus4'},{id:'dark',machine:'c64',interfaceTheme:'dark'}];
const SEPARATE_GAP=8;

// Each region names its container and how a person opens it.
const REGIONS=[
 {name:'Top strip',selector:'header'},
 {name:'Tool rail',selector:'#toolRail'},
 {name:'Brush dock',selector:'#brushDock'},
 {name:'Glyph tray',selector:'#glyphPicker',open:async page=>page.locator('#glyphToggle').click()},
 {name:'Animation tray',selector:'#motionTray',open:async page=>page.locator('#openAnimationSettings').click()},
 {name:'Motion monitor',selector:'#motionMonitor',open:async page=>page.locator('#quickPlay').click()},
 {name:'Selection bar',selector:'#selectionInfo',parent:true,open:async page=>{
  await page.locator('#tool-select').click();
  const box=await page.locator('#canvas').boundingBox();
  await page.mouse.move(box.x+box.width*.2,box.y+box.height*.2);await page.mouse.down();
  await page.mouse.move(box.x+box.width*.5,box.y+box.height*.5,{steps:4});await page.mouse.up();
 }},
 {name:'Commands sheet',selector:'#commandSheet',open:async page=>page.locator('#commandsButton').click()}
];

async function prepare(page,theme){
 // The welcome sheet would cover the editor.
 await page.addInitScript(()=>localStorage.setItem('petscii-welcome-at-start','off'));
 await page.goto(BASE);
 await page.locator('.app[data-ready=true]').waitFor();
 await page.evaluate(theme=>{
  localStorage.clear();
  localStorage.setItem('petscii-workspace-prefs',JSON.stringify({machine:theme.machine,interfaceTheme:theme.interfaceTheme||'machine'}));
  // One painted cell so Play and the selection have something to show.
  localStorage.setItem('petscii-graphics-project-v3',JSON.stringify({format:'petscii-stencil-lab',version:3,columns:4,rows:4,grid:[160,...Array(15).fill('')],selectedGlyph:160,symmetry:'none',animation:{effect:'replay',seconds:4,scale:2,background:'dark'}}));
 },theme);
 await page.reload();
 await page.locator('.app[data-ready=true]').waitFor();
}

// Measured in the page: visible buttons in the region, each with its nearest-neighbour gap.
function measure({selector,parent}){
 let root=document.querySelector(selector);if(parent&&root)root=root.parentElement;
 if(!root)return null;
 const visible=e=>{const s=getComputedStyle(e),b=e.getBoundingClientRect();return s.display!=='none'&&s.visibility!=='hidden'&&b.width>0&&b.height>0&&!e.closest('[hidden]')};
 const keys=[...root.querySelectorAll('button,[role=tab],summary,label:has(input[type=checkbox])')].filter(visible).filter(e=>!e.closest('.color-grid,.glyph-grid,.glyph-list'));
 const boxes=keys.map(e=>e.getBoundingClientRect());
 const gapBetween=(a,b)=>{const dx=Math.max(b.left-a.right,a.left-b.right,0),dy=Math.max(b.top-a.bottom,a.top-b.bottom,0);return dx&&dy?Infinity:Math.max(dx,dy)};
 return keys.map((e,i)=>{
  let gap=Infinity;boxes.forEach((b,j)=>{if(j!==i)gap=Math.min(gap,gapBetween(boxes[i],b))});
  const name=(e.getAttribute('aria-label')||e.textContent||e.id).replace(/\s+/g,' ').trim().slice(0,40);
  const toggle=e.hasAttribute('aria-pressed')||e.getAttribute('role')==='tab'||e.hasAttribute('aria-expanded')||!!e.querySelector('input[type=checkbox]');
  return {name,picture:!!e.querySelector('svg,img,canvas'),toggle,state:toggle?(e.getAttribute('aria-pressed')??e.getAttribute('aria-selected')??e.getAttribute('aria-expanded')??String(e.querySelector('input')?.checked)):'',gap:Number.isFinite(gap)?Math.round(gap):null,width:Math.round(boxes[i].width),height:Math.round(boxes[i].height)};
 });
}

(async()=>{
 fs.mkdirSync(OUT_DIR,{recursive:true});
 const browser=await chromium.launch(process.env.CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.CHROMIUM_EXECUTABLE_PATH}:{});
 const report=[];
 for(const theme of THEMES)for(const [width,height] of SIZES)for(const region of REGIONS){
  const page=await browser.newPage({viewport:{width,height}});
  page.on('dialog',d=>d.accept());
  await prepare(page,theme);
  try{if(region.open)await region.open(page)}catch(error){report.push({theme:theme.id,size:width+'×'+height,region:region.name,error:String(error.message).split('\n')[0]});await page.close();continue}
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const keys=await page.evaluate(measure,{selector:region.selector,parent:region.parent});
  await page.screenshot({path:path.join(OUT_DIR,[theme.id,width+'x'+height,region.name.toLowerCase().replace(/\s+/g,'-')].join('_')+'.png')});
  report.push({theme:theme.id,size:width+'×'+height,region:region.name,keys});
  await page.close();
 }
 await browser.close();
 fs.writeFileSync(path.join(OUT_DIR,'inventory.json'),JSON.stringify(report,null,1));
 // Summary for the markdown page: per region and size, counts and the keys that break a rule.
 const lines=['| Theme | Size | Region | Keys | With a picture | Toggles | Closer than 8 px | Under 44 px |','| --- | --- | --- | --- | --- | --- | --- | --- |'];
 for(const row of report){
  if(!row.keys){lines.push(`| ${row.theme} | ${row.size} | ${row.region} | not measured: ${row.error||'region missing'} | | | | |`);continue}
  const close=row.keys.filter(k=>k.gap!==null&&k.gap<SEPARATE_GAP).map(k=>k.name+' ('+k.gap+')');
  const small=row.keys.filter(k=>Math.min(k.width,k.height)<44).map(k=>k.name+' ('+k.width+'×'+k.height+')');
  lines.push(`| ${row.theme} | ${row.size} | ${row.region} | ${row.keys.length} | ${row.keys.filter(k=>k.picture).length} | ${row.keys.filter(k=>k.toggle).length} | ${close.length?close.join(', '):'—'} | ${small.length?small.join(', '):'—'} |`);
 }
 fs.writeFileSync(path.join(OUT_DIR,'summary.md'),lines.join('\n')+'\n');
 console.log('Wrote',report.length,'region measurements to',OUT_DIR);
})().catch(error=>{console.error(error);process.exit(1)});
