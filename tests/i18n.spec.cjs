// Interface languages (i18n/): the markup's text is keyed, English is unchanged, and ?lang=de
// shows the German draft and remembers it.
const {loadProject,project,ui,test,expect,gotoApp,openCommands,expectStatus,openTextGrid}=require('./helpers.cjs');

const ready=page=>page.locator('.app[data-ready=true]').waitFor();
const language=page=>page.evaluate(()=>document.documentElement.lang);

test('every piece of text in the page markup has a message, and English is what the markup says',async({page})=>{
 await gotoApp(page);
 const problems=await page.evaluate(async()=>{
  const {catalogFor}=await import('./i18n/catalog.js');
  const messages=catalogFor('en').page;
  const doc=new DOMParser().parseFromString(await (await fetch('index.html')).text(),'text/html');
  // The tagging rule: text with two letters in a row is language; symbols and numbers are not.
  const isLanguage=text=>/[A-Za-z]{2}/.test(text);
  const squash=text=>text.replace(/\s+/g,' ').trim();
  const attributes=['aria-label','title','placeholder','data-keywords','alt'];
  const found=[];
  const used=new Set();
  const expectMessage=(key,text,where)=>{
   used.add(key);
   if(messages[key]!==text)found.push(`${where}: "${key}" is ${JSON.stringify(messages[key])}, markup says ${JSON.stringify(text)}`);
  };
  for(const element of doc.body.querySelectorAll('*')){
   if(element.closest('script,style,svg'))continue;
   const where=element.id?'#'+element.id:element.tagName.toLowerCase();
   const keyed=Object.fromEntries((element.getAttribute('data-i18n-attr')??'').split(';').filter(Boolean).map(pair=>pair.split(':')));
   for(const attribute of attributes){
    const value=element.getAttribute(attribute);
    if(!value||!isLanguage(value))continue;
    if(!keyed[attribute])found.push(`${where}: ${attribute} "${value}" has no message`);
    else expectMessage(keyed[attribute],value,where);
   }
   const own=[...element.childNodes].filter(node=>node.nodeType===3&&isLanguage(node.data));
   if(element.hasAttribute('data-i18n-rich')){
    const children=[...element.children];
    const text=squash([...element.childNodes].map(node=>node.nodeType===3?node.data:'{'+children.indexOf(node)+'}').join(''));
    expectMessage(element.getAttribute('data-i18n-rich'),text,where);
   }else if(own.length>1)found.push(`${where}: text is split around elements; mark it data-i18n-rich`);
   else if(own.length===1){
    if(!element.hasAttribute('data-i18n'))found.push(`${where}: "${squash(own[0].data)}" has no message`);
    else expectMessage(element.getAttribute('data-i18n'),squash(own[0].data),where);
   }
  }
  for(const key of Object.keys(messages))if(!used.has(key))found.push(`"${key}" is in the catalog but not in the markup`);
  return found;
 });
 expect(problems).toEqual([]);
 expect(await language(page)).toBe('en');
});

test('?lang=de shows the German draft, remembers it, and ?lang=en goes back',async({page})=>{
 await page.goto('/?lang=de');await ready(page);
 expect(await language(page)).toBe('de');
 await expect(page.getByRole('button',{name:'Befehle',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Commands',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Befehle',exact:true}).click();
 const sheet=page.getByRole('dialog',{name:'Befehle'});
 await expect(sheet.getByRole('button',{name:'Neues Projekt'})).toBeVisible();
 await expect(sheet.getByPlaceholder('Befehl suchen')).toBeVisible();
 // A sentence with a control name inside it keeps that element.
 const note=sheet.locator('[data-i18n-rich="projectOpenNote"]');
 await expect(note).toContainText('Textraster ersetzen die Zeichnung');
 await expect(note.locator('strong,b,em,span,button').first()).toHaveText('Bild herunterladen → Rohdaten & Text');

 await page.goto('/');await ready(page);
 expect(await language(page)).toBe('de');
 await expect(page.getByRole('button',{name:'Befehle',exact:true})).toBeVisible();

 await page.goto('/?lang=en');await ready(page);
 expect(await language(page)).toBe('en');
 await expect(page.getByRole('button',{name:'Commands',exact:true})).toBeVisible();
 await page.goto('/');await ready(page);
 expect(await language(page)).toBe('en');
});

test('in German, the rail, the canvas hint and the status line are German',async({page})=>{
 await page.goto('/?lang=de');await ready(page);
 const rail=page.getByRole('navigation',{name:'Werkzeuge'});
 await expect(rail.getByRole('button',{name:'Zeichnen',exact:true})).toBeVisible();
 await expect(rail.getByRole('button',{name:'Rückgängig',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Zoom der Zeichenfläche: Passend'})).toBeVisible();
 // The shortcut beside the search field names the key as a German keyboard does.
 expect(['⌘K','Strg+K']).toContain(await page.locator('#commandShortcutHint').textContent());
 await rail.getByRole('button',{name:'Füllen',exact:true}).click();
 await expect(page.locator('#stageHint')).toHaveText('Füllen · Zeichen + Farbe · Hellblau · Wähle eine zusammenhängende Fläche');
 // Keys that scripts name: the ink keys in the dock, and the glyph tray's families.
 await expect(page.getByRole('button',{name:'Farbe: Hellblau',exact:true}).first()).toBeVisible();
 await expect(page.getByRole('button',{name:'Hintergrundfarbe wählen: Blau'})).toBeVisible();
 await page.getByRole('button',{name:'Alle Zeichen'}).click();
 await expect(page.getByRole('tab',{name:'Blöcke'}).or(page.getByRole('button',{name:'Blöcke'})).first()).toBeVisible();
 await page.keyboard.press('Escape');
 // The status line keeps its key in every language; its German words are checked in tests/i18n.unit.mjs.
 await page.getByRole('button',{name:'Befehle',exact:true}).click();
 await page.getByRole('dialog',{name:'Befehle'}).getByRole('checkbox',{name:'Layout für Linkshänder'}).check();
 await expectStatus(page,'toolsOnRight');
});

test('in German, the animation list and its choices name every backdrop in German',async({page})=>{
 await page.goto('/?lang=de');await ready(page);
 await page.locator('#openAnimationSettings').click();
 const row=page.locator('#effectList').getByRole('button',{name:/^Kulisse/});
 await row.click();
 await page.getByRole('group',{name:'Kulissen-Animation'}).getByRole('button',{name:'Rasterbalken',exact:true}).click();
 await expect(row).toContainText('Rasterbalken');
});

test('Commands → Language changes the interface and comes back to Commands',async({page})=>{
 await page.goto('/');await ready(page);
 await page.getByRole('button',{name:'Commands',exact:true}).click();
 const sheet=page.getByRole('dialog',{name:'Commands'});
 await sheet.getByRole('searchbox').fill('deutsch');
 await expect(sheet.getByRole('button',{name:'English'})).toHaveAttribute('aria-pressed','true');
 await sheet.getByRole('button',{name:'Deutsch'}).click();
 // The page loads again in German with Commands open on the language just chosen.
 const german=page.getByRole('dialog',{name:'Befehle'});
 await expect(german.getByRole('button',{name:'Deutsch'})).toBeFocused();
 await expect(german.getByRole('button',{name:'Deutsch'})).toHaveAttribute('aria-pressed','true');
 await expect(page.locator('html')).toHaveAttribute('lang','de');
 await expectStatus(page,'languageChanged');
 expect(new URL(page.url()).searchParams.has('lang')).toBe(false);
 // The choice is remembered, and English is one tap away.
 await german.getByRole('button',{name:'English'}).click();
 await expect(page.getByRole('dialog',{name:'Commands'}).getByRole('button',{name:'English'})).toBeFocused();
 await expect(page.locator('html')).toHaveAttribute('lang','en');
});
test('a language asked for in the address does not undo a choice made in Commands',async({page})=>{
 await page.goto('/?lang=de');await ready(page);
 await page.getByRole('button',{name:'Befehle',exact:true}).click();
 await page.getByRole('dialog',{name:'Befehle'}).getByRole('button',{name:'English'}).click();
 await expect(page.getByRole('dialog',{name:'Commands'})).toBeVisible();
 await expect(page.locator('html')).toHaveAttribute('lang','en');
});
test('in German, help topics name the controls as the screen does',async({page})=>{
 await page.goto('/?lang=de');await ready(page);
 await page.getByRole('button',{name:'Hilfe zu Zeichnen und Speichern'}).click();
 const help=page.getByRole('dialog',{name:'Zeichnen und Speichern'});
 await expect(help).toBeVisible();
 await expect(help).toContainText('Alle Zeichen');
 await expect(help).not.toContainText('{');
});
test('in German, the readiness panel checks a program in German',async({page})=>{
 await page.goto('/?lang=de');await ready(page);
 await page.getByRole('button',{name:'Bild herunterladen',exact:true}).first().click();
 await page.getByRole('tab',{name:'Natives Programm (PRG)'}).click();
 const panel=page.getByRole('region',{name:'Bereitschaft für den C64-Export'});
 await expect(panel).toContainText('Bereit – Export-Prüfung bestanden');
 await expect(panel).toContainText('Programmspeicher');
});
test('in German, a rejected text grid says why in German',async({page})=>{
 await page.goto('/?lang=de');await ready(page);
 await openTextGrid(page,'# PETSCII-GLYPHS 1 1 2\n0A0:F');
 await expectStatus(page,'textImportFailed',{reason:'Falsche Anzahl an Zeilen'});
});
test('in German, text that cannot be placed says why in German',async({page})=>{
 await page.goto('/?lang=de');await ready(page);
 await loadProject(page,project(['','','',''],2,2));
 await ui(page,'#tool-text');
 const canvas=page.locator('#canvas'),cell=await canvas.boundingBox();
 await canvas.click({position:{x:cell.width/4,y:cell.height/4}});
 const entry=page.locator('#typedText'),hint=page.locator('#textEntryHint');
 await entry.fill('é');
 await expect(hint).toHaveText('Nicht unterstütztes Zeichen: é. Verwende A–Z, a–z, 0–9 oder C64-Satzzeichen.');
 await entry.fill('ABCDE');
 await expect(hint).toHaveText('Der Text passt nicht. Kürze ihn oder wähle eine frühere Startzelle.');
 // Text that fits clears the error.
 await entry.fill('ABCD');
 await expect(entry).toHaveAttribute('aria-invalid','false');
});
test('in German, the words on the strip, rail and dock keys fit inside their keys',async({page})=>{
 await page.goto('/?lang=de');await ready(page);
 const tooWide=await page.evaluate(()=>{
  const wide=[];
  for(const key of document.querySelectorAll('header button, #toolRail button, #brushDock button')){
   if(!key.checkVisibility({visibilityProperty:true})||!key.textContent.trim())continue;
   const box=key.getBoundingClientRect(),nodes=document.createTreeWalker(key,NodeFilter.SHOW_TEXT);
   while(nodes.nextNode()){
    if(!nodes.currentNode.data.trim()||!nodes.currentNode.parentElement.checkVisibility())continue;
    const text=document.createRange();text.selectNodeContents(nodes.currentNode);
    const words=text.getBoundingClientRect();
    // Two pixels to spare at each side: the same font is drawn slightly wider on some systems.
    if(words.left<box.left+2||words.right>box.right-2)wide.push(nodes.currentNode.data.trim());
   }
  }
  return wide;
 });
 expect(tooWide).toEqual([]);
});
test('German search words find a command',async({page})=>{
 await page.goto('/?lang=de');await ready(page);
 await page.getByRole('button',{name:'Befehle',exact:true}).click();
 const sheet=page.getByRole('dialog',{name:'Befehle'});
 await sheet.getByPlaceholder('Befehl suchen').fill('diskette');
 await expect(sheet.getByRole('button',{name:'Disk-Image'})).toBeVisible();
 await expect(sheet.getByRole('button',{name:'Neues Projekt'})).toBeHidden();
});

test('an unknown language in the address leaves the editor in English',async({page})=>{
 await page.goto('/?lang=xx');await ready(page);
 expect(await language(page)).toBe('en');
 await openCommands(page);
});

test.describe('a browser set to German',()=>{
 test.use({locale:'de-DE'});
 test('still starts in English while German is a draft',async({page})=>{
  await gotoApp(page);
  expect(await language(page)).toBe('en');
  await expect(page.getByRole('button',{name:'Commands',exact:true})).toBeVisible();
 });
});
