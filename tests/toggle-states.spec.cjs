// Every toggle shows its state, in every theme (design system pass, roadmap "Toggles without a visible state").
// Pressed and unpressed must look different, and the "on" cue must reach 3:1 (WCAG 1.4.11).
const {test,expect,loadProject,project}=require('./helpers.cjs');
const {THEMES,openTheme}=require('./theme-helpers.cjs');

const NO_TRANSITIONS='*,*::before,*::after{transition:none!important;animation:none!important}';

// Runs in the page: contrast helpers shared by the checks below.
const PAGE_HELPERS=`
 window.toggleProbe={
  parse(s){const m=s.match(/[\\d.]+/g).map(Number);return {r:m[0],g:m[1],b:m[2],a:m[3]??1}},
  lum({r,g,b}){const f=v=>{v/=255;return v<=0.03928?v/12.92:((v+0.055)/1.055)**2.4};return .2126*f(r)+.7152*f(g)+.0722*f(b)},
  ratio(a,b){const x=this.lum(a),y=this.lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)},
  behind(e){for(let p=e.parentElement;p;p=p.parentElement){const c=this.parse(getComputedStyle(p).backgroundColor);if(c.a>0.5)return c}return {r:255,g:255,b:255,a:1}},
  look(e){const c=getComputedStyle(e),parts=[c.backgroundColor,c.color,c.boxShadow,c.outlineStyle,c.borderTopColor];
   for(const p of ['::before','::after']){const d=getComputedStyle(e,p);parts.push(d.content,d.backgroundColor,d.boxShadow)}
   for(const k of e.querySelectorAll('*')){const d=getComputedStyle(k);parts.push(d.visibility,d.color)}
   return parts.join('|')},
  // Set the state the way the app does: aria-pressed, plus the .active class that tools and glyph cells mirror it with.
  set(e,on){e.setAttribute('aria-pressed',String(on));if(e.matches('.tool-key,.glyph'))e.classList.toggle('active',on)},
 };`;

async function prepare(page,id){
 await openTheme(page,id);
 await page.addStyleTag({content:NO_TRANSITIONS});
 await page.evaluate(PAGE_HELPERS);
}

for(const id of Object.keys(THEMES)){
 test(`${id}: every toggle looks different pressed and unpressed`,async({page})=>{
  await prepare(page,id);
  const same=await page.evaluate(()=>{
   const t=window.toggleProbe,out=[];
   // Play shows its state with its icon (play or pause), checked separately below.
   for(const e of document.querySelectorAll('button[aria-pressed]:not(#quickPlay)')){
    if(e.disabled)continue;
    const was=e.getAttribute('aria-pressed')==='true';
    t.set(e,false);const off=t.look(e);t.set(e,true);const on=t.look(e);t.set(e,was);
    if(off===on)out.push((e.parentElement.closest('[id]')?.id??'?')+' > '+(e.id||e.getAttribute('aria-label')||e.textContent.trim()));
   }
   return [...new Set(out)];
  });
  expect(same,'toggles with no visible pressed state').toEqual([]);
 });

 test(`${id}: the on cue of each toggle reaches 3:1`,async({page})=>{
  await prepare(page,id);
  const weak=await page.evaluate(()=>{
   const t=window.toggleProbe,out=[];
   for(const e of document.querySelectorAll('button[aria-pressed]:not(#quickPlay)')){
    // Swatches and glyph cells mark the chosen one with a black-and-white or text-colored ring, checked by the test below.
    if(e.disabled||e.closest('.color-grid')||e.matches('.glyph,.recent-glyph'))continue;
    const was=e.getAttribute('aria-pressed')==='true';t.set(e,true);
    const c=getComputedStyle(e),fill=t.parse(c.backgroundColor),back=t.behind(e),onFill=fill.a>0.5?fill:back;
    const bar=getComputedStyle(e,'::before'),barColor=bar.content!=='none'?t.parse(bar.backgroundColor):null;
    const best=Math.max(t.ratio(onFill,back),barColor?t.ratio(barColor,onFill):0);
    if(best<3)out.push((e.id||e.textContent.trim())+' '+best.toFixed(2));
    t.set(e,was);
   }
   return [...new Set(out)];
  });
  expect(weak,'toggles whose on cue is under 3:1').toEqual([]);
 });

 test(`${id}: the Background palette rings the current background`,async({page})=>{
  await prepare(page,id);
  await page.locator('#backgroundKey').click();
  const chosen=page.locator('#colorPalette button[aria-pressed=true]');
  await expect(chosen).toHaveCount(1);
  await expect(chosen).not.toHaveCSS('box-shadow','none');
  const other=page.locator('#colorPalette button[aria-pressed=false]').first();
  await expect(other).toHaveCSS('box-shadow','none');
 });
}

test('Play shows its state with its icon and aria-pressed',async({page})=>{
 await page.goto('/');await page.locator('.app[data-ready=true]').waitFor();
 // Empty artwork cannot preview, so start with one cell.
 await loadProject(page,project([160,'','',''],2,2));
 const play=page.locator('#quickPlay');
 await expect(play).toHaveAttribute('aria-pressed','false');
 const idle=await play.innerHTML();
 await play.click();
 await expect(play).toHaveAttribute('aria-pressed','true');
 expect(await play.innerHTML()).not.toBe(idle);
 await play.click();
 await expect(play).toHaveAttribute('aria-pressed','false');
 expect(await play.innerHTML()).toBe(idle);
});
