const {test,expect}=require('@playwright/test');
// This spec uses Playwright's own fixture, so it turns the welcome sheet off itself (see tests/helpers.cjs).
test.beforeEach(async({page})=>{await page.addInitScript(()=>localStorage.setItem('petscii-welcome-at-start','off'))});
const {THEMES,openTheme}=require('./theme-helpers.cjs');

// Spacing rule (styles/README.md): separate targets in the strip and rail sit at least 8 px apart;
// deliberately joined groups, such as Undo and Redo, sit 2 px apart.
const SEPARATE_GAP=8,JOINED_GAP=2,TOLERANCE=.5;

// Gaps between neighbouring visible children of one container, along the row or column they form.
async function gaps(page,selector){
 return page.locator(selector).evaluate(container=>{
  const boxes=[...container.children].filter(e=>{const s=getComputedStyle(e),b=e.getBoundingClientRect();return s.display!=='none'&&s.visibility!=='hidden'&&b.width>0&&b.height>0}).map(e=>({name:e.id||e.className,box:e.getBoundingClientRect()}));
  return boxes.slice(1).map((next,i)=>{const prev=boxes[i].box,b=next.box;const sameRow=b.top<prev.bottom&&prev.top<b.bottom;return {between:boxes[i].name+' | '+next.name,gap:sameRow?b.left-prev.right:b.top-prev.bottom}});
 });
}

for(const id of Object.keys(THEMES))test.describe(id+' theme',()=>{
 test('separate strip and rail targets are 8 px apart; Undo and Redo stay joined',async({page})=>{
  await openTheme(page,id);
  for(const selector of ['#toolRail .tool-keys','#stageCanvasView','header .header-project']){
   const found=await gaps(page,selector);
   expect(found.length,selector).toBeGreaterThan(0);
   for(const {between,gap} of found)expect(gap,selector+': '+between).toBeGreaterThanOrEqual(SEPARATE_GAP-TOLERANCE);
  }
  const undo=await page.locator('#undo').boundingBox(),redo=await page.locator('#redo').boundingBox();
  const joined=Math.abs(redo.y-undo.y)<1?redo.x-(undo.x+undo.width):redo.y-(undo.y+undo.height);
  expect(joined).toBeLessThanOrEqual(JOINED_GAP+TOLERANCE);
  // The wider gaps must not push any tool, Undo or Redo out of the rail.
  const rail=await page.locator('#toolRail').evaluate(e=>({tall:e.scrollHeight-e.clientHeight,wide:e.scrollWidth-e.clientWidth}));
  expect(rail.tall).toBeLessThanOrEqual(1);expect(rail.wide).toBeLessThanOrEqual(1);
  for(const key of ['#paint','#tool-text','#redo'])await expect(page.locator(key)).toBeInViewport({ratio:1});
 });
});
