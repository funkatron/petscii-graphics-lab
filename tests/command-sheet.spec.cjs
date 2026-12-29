const {test,expect,ui,loadProject,project,download,chooseInk,readProjectAutosave,openCommands,closeCommands}=require('./helpers.cjs');
// Redesign phase 5: one Commands sheet holds every occasional command, in words.
test.beforeEach(async({page})=>{await page.goto('/');await page.locator('.app[data-ready=true]').waitFor()});

const saved=async page=>JSON.parse(await download(page,'#saveProject'));

test('every command is visible at 1180 × 820 without scrolling, and has one place',async({page})=>{
 await page.setViewportSize({width:1180,height:820});
 await page.locator('#commandsButton').click();
 const rows=await page.locator('#commandSheet').evaluate(sheet=>{
  const columns=sheet.querySelector('.command-columns'),area=columns.getBoundingClientRect();
  const visible=[...sheet.querySelectorAll('[data-command]')].filter(r=>!r.closest('[hidden]'));
  return {
   count:visible.length,
   scrolls:columns.scrollHeight>columns.clientHeight+1,
   offscreen:visible.filter(r=>{const b=r.getBoundingClientRect();return b.height===0||b.top<area.top||b.bottom>area.bottom+1||b.right>area.right+1}).map(r=>r.id||r.textContent),
   columns:[...sheet.querySelectorAll('[data-column]')].map(c=>c.dataset.column),
  };
 });
 expect(rows.columns).toEqual(['project','picture','machine','download','settings']);
 expect(rows.count).toBeGreaterThan(35);
 expect(rows.scrolls).toBe(false);
 expect(rows.offscreen).toEqual([]);
 // Each command has exactly one place: none of the old menus remain, and no top-strip control repeats a row.
 for(const id of ['projectMenu','machineMenu','canvasTool','canvasPopover','sidebar','toggle','settingsDialog'])await expect(page.locator('#'+id)).toHaveCount(0);
 const labels=await page.locator('#commandSheet [data-command]').evaluateAll(rows=>rows.filter(r=>!r.hasAttribute('data-unavailable')).map(r=>(r.dataset.choiceFor||'')+'|'+(r.querySelector('.command-label')||r).textContent.trim()));
 expect(new Set(labels).size).toBe(labels.length);
});

test('iPad portrait shows every command in three packed columns without scrolling',async({page})=>{
 await page.setViewportSize({width:820,height:1180});
 await page.locator('#commandsButton').click();
 const layout=await page.locator('#commandSheet').evaluate(sheet=>{
  const scroller=sheet.querySelector('.command-columns'),box=name=>sheet.querySelector(`[data-column=${name}]`).getBoundingClientRect();
  const under=(upper,lower)=>({gap:Math.round(box(lower).top-box(upper).bottom),shift:Math.round(box(lower).left-box(upper).left)});
  return {scrolls:scroller.scrollHeight>scroller.clientHeight+1,machine:under('project','machine'),download:under('picture','download')};
 });
 expect(layout).toEqual({scrolls:false,machine:{gap:0,shift:0},download:{gap:0,shift:0}});
});

test('a machine choice applies at once, is marked On, and keeps the sheet open',async({page})=>{
 page.on('dialog',dialog=>dialog.accept());
 await page.locator('#commandsButton').click();
 const c128=page.locator('#workspaceMachine-choice-c128-80');
 await expect(c128).toHaveText(/Commodore 128 \(80-col\)/);
 await expect(page.locator('#workspaceMachine-choice-c64')).toHaveAttribute('aria-pressed','true');
 await c128.click();
 await expect(page.locator('html')).toHaveAttribute('data-machine','c128-80');
 await expect(page.locator('#commandSheet')).toBeVisible();
 await expect(c128).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('#workspaceMachine-choice-c64')).toHaveAttribute('aria-pressed','false');
 // Display palette does not apply to the VDC, so its choices are set aside.
 await expect(page.locator('#displayPaletteField')).toBeHidden();
 await page.locator('#workspaceMachine-choice-c64').click();
 await expect(page.locator('#displayPaletteField')).toBeVisible();
});

test('Canvas size opens inside the sheet and Apply is one Undo step',async({page})=>{
 await loadProject(page,project([160,102,160,102],2,2));
 const before=await saved(page);
 await page.locator('#commandsButton').click();
 await expect(page.locator('#canvasSizeValue')).toHaveText('2 × 2');
 await page.locator('#canvasSizeCommand').click();
 await expect(page.locator('#canvasSizeForm')).toBeVisible();
 await expect(page.locator('#canvasSizeCommand')).toHaveAttribute('aria-expanded','true');
 await page.locator('#columns').selectOption('4');
 await expect(page.locator('#resizeDraft')).toBeVisible();
 await page.locator('#applyResize').click();
 // Apply returns to drawing.
 await expect(page.locator('#commandSheet')).toBeHidden();
 await expect(page.locator('#dimensions')).toHaveText('4 × 2');
 expect((await saved(page)).columns).toBe(4);
 await ui(page,'#undo');
 expect(await saved(page)).toEqual(before);
});

test('the filter finds commands by words, and Enter runs the first match',async({page})=>{
 await page.locator('#commandsButton').click();
 await page.locator('#commandFilter').fill('disk');
 const visible=page.locator('#commandSheet [data-command]:visible');
 await expect(visible).toHaveCount(1);
 await expect(visible.first()).toHaveText('Disk image');
 await page.locator('#commandFilter').fill('zzzz');
 await expect(visible).toHaveCount(0);
 await expect(page.locator('#commandFilterEmpty')).toBeVisible();
 await page.locator('#commandFilter').fill('dark');
 await expect(visible).toHaveCount(1);
 await page.locator('#commandFilter').press('Enter');
 await expect(page.locator('html')).toHaveAttribute('data-ui-theme','dark');
 // Closing clears the filter, so the next visit shows every command.
 await page.locator('#commandSheetClose').click();
 await page.locator('#commandsButton').click();
 await expect(page.locator('#commandFilter')).toHaveValue('');
 await expect(page.locator('#newProject')).toBeVisible();
});

test('Tap endpoints is a saved setting that applies to Line, Rect and Select only',async({page})=>{
 await loadProject(page,project(Array(16).fill(''),4,4,{selectedGlyph:160}));
 await ui(page,'#tapPoints','check');
 await expect(page.locator('#commandSheet')).toBeHidden();
 const canvas=page.locator('#canvas');
 const tap=async(x,y)=>canvas.evaluate((c,p)=>{
  const r=c.getBoundingClientRect(),cx=r.left+(p.x+.5)*r.width/4,cy=r.top+(p.y+.5)*r.height/4;
  for(const type of ['pointerdown','pointerup'])c.dispatchEvent(new PointerEvent(type,{pointerId:91,pointerType:'touch',isPrimary:true,bubbles:true,cancelable:true,clientX:cx,clientY:cy}));
 },{x,y});
 // Draw ignores it: two taps paint two cells.
 await tap(0,0);await tap(3,3);
 expect((await saved(page)).grid.filter(g=>g===160)).toHaveLength(2);
 // Switching tools keeps the setting; Rect then takes two corners.
 await ui(page,'#tool-rectangle');
 await tap(0,0);await tap(3,3);
 expect((await saved(page)).grid.filter(g=>g===160).length).toBeGreaterThanOrEqual(12);
 await page.reload();await page.locator('.app[data-ready=true]').waitFor();
 await expect(page.locator('#tapPoints')).toBeChecked();
});

// Edward could not find Animation settings inside Commands, so they have their own key beside Play.
test('the Animation key beside Play opens and closes the settings panel',async({page})=>{
 const key=page.locator('header .header-actions #openAnimationSettings');
 await expect(key).toBeVisible();await expect(key).toHaveAccessibleName(/Animation/);
 await expect(page.locator('#commandSheet #openAnimationSettings')).toHaveCount(0);
 await key.click();
 await expect(page.locator('#motionTray')).toBeVisible();await expect(key).toHaveAttribute('aria-expanded','true');
 await expect(page.locator('#effectList').getByRole('button',{pressed:true})).toBeFocused();
 await key.click();
 await expect(page.locator('#motionTray')).toBeHidden();await expect(key).toHaveAttribute('aria-expanded','false');
 await key.click();await page.locator('#motionTrayClose').click();
 await expect(page.locator('#motionTray')).toBeHidden();
 await expect(key).toBeFocused();
});

test('Help topics lists every help topic in words',async({page})=>{
 await page.locator('#commandsButton').click();
 await page.locator('#helpTopicsCommand').click();
 const topics=page.locator('#helpTopicList .help-topic');
 await expect(topics).toHaveText(['Drawing and saving','Picture commands','Colors','Projects','Machine and display','Animation timing','Device save','Download artwork']);
 await topics.filter({hasText:'Colors'}).click();
 await expect(page.locator('#commandSheet #contextHelp')).toBeVisible();
 await expect(page.locator('#contextHelpTitle')).toHaveText('Colors');
 // The extra notes for a topic come along when it opens from the list.
 await expect(page.locator('#contextHelpBody')).toContainText('Each cell keeps its own ink');
 await page.locator('#closeHelp').click();
 await expect(topics.filter({hasText:'Colors'})).toBeFocused();
});

// Commands sheet from the welcome-sheet mock (20 December 2026).
const findCommand=page=>page.getByRole('searchbox',{name:'Find a command'});
const searchFocusPref=page=>page.getByRole('checkbox',{name:'Start typing to search'});

test('the sheet opens ready to search, and Start typing to search can turn that off for this device',async({page})=>{
 await openCommands(page);
 // Unchosen, the default follows the pointer: on with a mouse or trackpad, off on a touch screen.
 const touch=await page.evaluate(()=>matchMedia('(pointer: coarse)').matches);
 await expect(searchFocusPref(page)).toBeChecked({checked:!touch});
 if(touch){await searchFocusPref(page).check();await closeCommands(page);await openCommands(page);}
 await expect(findCommand(page)).toBeFocused();
 await page.keyboard.type('svg');
 await expect(page.locator('#downloadSvg')).toBeVisible();
 await expect(page.locator('#downloadPng')).toBeHidden();
 await searchFocusPref(page).uncheck();
 await closeCommands(page);
 await openCommands(page);
 await expect(findCommand(page)).not.toBeFocused();
 // The choice is a device preference, so it survives a reload.
 await page.reload();await page.locator('.app[data-ready=true]').waitFor();
 await openCommands(page);
 await expect(searchFocusPref(page)).not.toBeChecked();
 await expect(findCommand(page)).not.toBeFocused();
 // ⌘K / Ctrl+K always starts in search.
 await closeCommands(page);
 await page.keyboard.press('ControlOrMeta+k');
 await expect(findCommand(page)).toBeFocused();
});

test('the shortcut that opens the sheet shows beside Find a command',async({page})=>{
 await openCommands(page);
 const hint=page.locator('#commandShortcutHint');
 await expect(hint).toBeVisible();
 const label=(await hint.textContent()).trim();
 expect(['⌘K','Ctrl+K']).toContain(label);
 // The key it names opens the sheet.
 await closeCommands(page);
 await page.keyboard.press(label==='⌘K'?'Meta+k':'Control+k');
 await expect(page.locator('#commandSheet')).toBeVisible();
});

test('a chosen row is the shared light card with bold words, and no bar or accent',async({page})=>{
 await openCommands(page);
 const chosen=page.getByRole('button',{name:'Commodore 64',pressed:true}).first();
 await expect(chosen).toBeVisible();
 const look=await chosen.evaluate(row=>{const css=getComputedStyle(row),probe=document.createElement('span');
  const color=name=>{probe.style.background='var('+name+')';return getComputedStyle(probe).backgroundColor};
  row.closest('dialog').append(probe);const card=color('--bg-control-on'),accent=color('--accent');probe.remove();
  return {fill:css.backgroundColor,card,accent,weight:Number(css.fontWeight),bar:getComputedStyle(row,'::before').content}});
 expect(look.fill).toBe(look.card);
 expect(look.fill).not.toBe(look.accent);
 expect(look.weight).toBeGreaterThanOrEqual(600);
 expect(look.bar).toBe('none');
});

test('Show a screen look starts off, the looks wait for it, and it brings back the last look',async({page})=>{
 await openCommands(page);
 const show=page.getByRole('checkbox',{name:'Show a screen look'});
 const looks=page.locator('#screenLookChoices');
 await expect(show).not.toBeChecked();
 for(const name of ['Monitor','Television','Green','Amber'])await expect(looks.getByRole('button',{name})).toBeDisabled();
 await expect(looks.getByRole('button',{name:'None'})).toBeHidden();
 await show.check();
 await expect(looks.getByRole('button',{name:'Monitor',pressed:true})).toBeEnabled();
 await expect.poll(async()=>(await readProjectAutosave(page)).screen).toBe('monitor');
 await looks.getByRole('button',{name:'Amber'}).click();
 await expect.poll(async()=>(await readProjectAutosave(page)).screen).toBe('amber');
 await show.uncheck();
 await expect.poll(async()=>(await readProjectAutosave(page)).screen).toBe('none');
 await expect(looks.getByRole('button',{name:'Amber'})).toBeDisabled();
 await show.check();
 await expect(looks.getByRole('button',{name:'Amber',pressed:true})).toBeEnabled();
});

test('every command row starts with an icon',async({page})=>{
 await openCommands(page);
 const rows=page.locator('#commandSheet [data-command]').locator('visible=true');
 expect(await rows.count()).toBeGreaterThan(30);
 const missing=await rows.evaluateAll(list=>list.filter(row=>!row.querySelector(':scope > svg.command-icon')).map(row=>row.textContent.trim()));
 expect(missing).toEqual([]);
});

test('Recolor shows the brush ink it will use',async({page})=>{
 await chooseInk(page,2);
 await openCommands(page);
 const recolor=page.getByRole('button',{name:'Recolor picture with brush ink'});
 await expect(recolor).toHaveAttribute('title','Brush ink: Red');
 const [swatch,chip]=await Promise.all([page.locator('#recolorInkSwatch').evaluate(e=>getComputedStyle(e).backgroundColor),page.locator('#inkChip').evaluate(e=>getComputedStyle(e).backgroundColor)]);
 expect(swatch).toBe(chip);
});

test('every command row is a full-size touch target',async({page})=>{
 await openCommands(page);
 const short=await page.locator('#commandSheet [data-command]').evaluateAll(rows=>rows.filter(row=>row.offsetHeight&&row.offsetHeight<44).map(row=>row.id||row.textContent));
 expect(short).toEqual([]);
});
