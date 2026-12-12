const {test,expect,ui,openMotionPanel,loadProject,project,waitForPreviewAdvance}=require('./helpers.cjs');
test.beforeEach(async({page})=>{
 await page.goto('/');
 await page.locator('.app[data-ready=true]').waitFor();
});
// Animation settings start closed on every screen; open them as a person would (Commands → Animation settings).
async function openAnimationGroup(page){
 await openMotionPanel(page);
 await page.locator('#animationDetails').evaluate(d=>{d.open=true});
}
test('animation glossary lives in the timing help panel',async({page})=>{
 await openAnimationGroup(page);
 await expect(page.locator('#animationGlossary')).toBeHidden();
 await page.getByRole('button',{name:'Help about animation timing'}).click();
 const body=page.locator('#contextHelp');
 await expect(body).toContainText('Generated frames');
 await expect(body).toContainText('Frame ZIP');
 await expect(body).toContainText('Animation glossary');
});
test('glossary readable during animation preview',async({page})=>{
 await loadProject(page,project([160,'','',''],4,1,{animation:{effect:'wave',colorEffect:'none',seconds:2,scale:1,background:'dark'}}));
 await ui(page,'#quickPlay');
 await waitForPreviewAdvance(page);
 await expect(page.locator('#stageHint')).toContainText('read-only');
 await openAnimationGroup(page);
 await page.getByRole('button',{name:'Help about animation timing'}).click();
 await expect(page.locator('#contextHelp dt').first()).toBeVisible();
 await page.locator('#closeHelp').click();
 await expect(page.locator('#contextHelp')).toBeHidden();
 await ui(page,'#returnDrawing');
});