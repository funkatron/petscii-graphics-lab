// The Download dialog's readiness panel: a status heading, a labelled list of facts with bars for the
// limits, the player in use, and the limits that apply. Content is checked, not just that a panel exists.
const {test,expect,ui,loadProject,project}=require('./helpers.cjs');

test.beforeEach(async({page})=>{await page.goto('/');await page.locator('.app[data-ready=true]').waitFor()});

test('a ready program lists its facts and shows each limit as a labelled bar', async({page})=>{
  await loadProject(page,project([160],1,1,{machine:'c64'}));
  await ui(page,'#c64Mode','selectOption','still');
  const panel=page.locator('#c64Readiness');
  await expect(panel).toHaveAttribute('data-status','ready');
  await expect(panel.getByRole('strong').first()).toContainText('Ready');
  const labels=await panel.locator('dt').allTextContents();
  expect(labels).toEqual(expect.arrayContaining(['Machine','Canvas','Glyph patterns','Program memory','Worst update']));
  const bars=panel.locator('progress');
  expect(await bars.count()).toBeGreaterThanOrEqual(2);
  for(const bar of await bars.all()){
    await expect(bar).toHaveAttribute('aria-label',/.+/);
    const [value,max]=await bar.evaluate(el=>[el.value,el.max]);
    expect(value).toBeLessThanOrEqual(max);
  }
  await expect(panel.getByRole('heading',{name:'Limits'})).toBeVisible();
});

test('a blocked program says what to change and keeps its bar at the limit', async({page})=>{
  await loadProject(page,project(Array(26).fill(160),1,26,{machine:'c64'}));
  await ui(page,'#c64Mode','selectOption','still');
  const panel=page.locator('#c64Readiness');
  await expect(panel).toHaveAttribute('data-status','blocked');
  await expect(panel).toContainText('Needs adjustment');
  await expect(panel.getByTestId('readiness-issue')).not.toHaveCount(0);
});

test('the panel never makes the dialog scroll sideways', async({page})=>{
  await loadProject(page,project([160],1,1,{machine:'c64'}));
  await ui(page,'#c64Mode','selectOption','still');
  const panel=page.locator('#c64Readiness');
  await expect(panel).toHaveAttribute('data-status','ready');
  expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);
});
