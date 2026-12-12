const {test,expect}=require('./helpers.cjs');
// Help buttons have an enlarged invisible ::after hit area. It must never cover other menu controls.
test.beforeEach(async({page})=>{await page.goto('/');await page.locator('.app[data-ready=true]').waitFor()});

// Commands sheet (redesign phase 5): every row, with each inline form open in turn.
for(const form of [null,'renameForm','canvasSizeForm','replaceInkForm','replaceGlyphForm','helpTopicsForm','aboutForm']){
 test(`every control in the Commands sheet receives its own taps${form?' with '+form+' open':''}`,async({page})=>{
  await page.locator('#commandsButton').click();
  if(form)await page.locator('[data-form="'+form+'"]').click();
  const blocked=await page.locator('#commandSheet').evaluate(root=>{
   const out=[];
   for(const el of root.querySelectorAll('select,input:not([type=hidden]),button,label,textarea')){
    if(!el.getClientRects().length||el.closest('[hidden]'))continue;
    el.scrollIntoView({block:'nearest'});const r=el.getBoundingClientRect();if(!r.width||!r.height)continue;
    const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
    if(hit&&hit!==el&&!el.contains(hit)&&!(el.tagName==='LABEL'&&el.control===hit))out.push((el.id||el.tagName)+' covered by '+(hit.id||hit.className||hit.tagName));
   }
   return out;
  });
  expect(blocked).toEqual([]);
 });
}

test('every help button anchors its enlarged hit area to itself',async({page})=>{
 // position:static would anchor the ::after (inset:-6px) to the nearest positioned ancestor instead.
 const unanchored=await page.evaluate(()=>[...document.querySelectorAll('.help-trigger')].filter(b=>getComputedStyle(b).position==='static').map(b=>b.getAttribute('aria-label')||b.closest('[id]')?.id||'help-trigger'));
 expect(unanchored).toEqual([]);
});
