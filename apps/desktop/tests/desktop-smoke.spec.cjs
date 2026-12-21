const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {PNG}=require('pngjs');
const {_electron:electron}=require('@playwright/test');
const {test,expect,ui,loadProject,project,readProjectAutosave,PROJECT_EVENTS}=require('../../../tests/helpers.cjs');
// Packaging plan, Phase 2: the desktop shell runs the staged editor, saves where it should,
// keeps the drawing between launches, and never serves or navigates outside the app.
// By default the tests run the shell from source. PGL_DESKTOP_EXECUTABLE runs a packaged build
// instead, such as apps/desktop/dist/linux-unpacked/petscii-graphics-lab.
const PACKAGED=process.env.PGL_DESKTOP_EXECUTABLE;
const EXECUTABLE=PACKAGED||require(path.join(__dirname,'..','node_modules','electron'));
const MAIN_ARGS=PACKAGED?[]:[path.join(__dirname,'..','main.cjs')];
const APP_URL='pgl://app/';
// The CI container runs as root, where Chromium's sandbox cannot start.
const SANDBOX_ARGS=process.getuid?.()===0?['--no-sandbox']:[];
const UNDO_KEY=process.platform==='darwin'?'Meta+Z':'Control+Z';

function tempFolder(){
 return fs.mkdtempSync(path.join(os.tmpdir(),'pgl-desktop-'));
}
async function launch(dir){
 const app=await electron.launch({executablePath:EXECUTABLE,args:[...MAIN_ARGS,'--user-data-dir='+path.join(dir,'user-data'),...SANDBOX_ARGS],env:{...process.env,PGL_TEST_SAVE_DIR:path.join(dir,'saved')}});
 const page=await app.firstWindow();
 const problems=[];
 page.on('pageerror',error=>problems.push('page error '+error.message));
 page.on('console',message=>{if(message.type()==='error')problems.push('console '+message.text())});
 page.on('requestfailed',request=>problems.push('failed '+request.url()));
 page.on('response',response=>{if(response.status()>=400)problems.push(response.status()+' '+response.url())});
 await page.locator('.app[data-ready=true]').waitFor();
 // The welcome sheet opens at every launch until it is turned off; close it as a person would.
 const welcome=page.getByRole('dialog',{name:'Welcome to PETSCII Graphics Lab'});
 await expect(welcome).toBeVisible();
 await page.keyboard.press('Escape');
 await expect(welcome).toBeHidden();
 return {app,page,problems};
}
// Waits for a download the shell saved into the test folder and returns its bytes.
async function saved(dir,extension){
 const folder=path.join(dir,'saved');let name;
 await expect.poll(()=>{name=fs.existsSync(folder)&&fs.readdirSync(folder).find(file=>file.endsWith(extension));return name||''}).not.toBe('');
 const file=path.join(folder,name);
 await expect.poll(()=>{try{return fs.statSync(file).size}catch{return 0}}).toBeGreaterThan(0);
 return fs.readFileSync(file);
}
const canvasImage=page=>page.locator('#canvas').evaluate(canvas=>canvas.toDataURL());

let dir,session;
test.beforeEach(async()=>{dir=tempFolder();fs.mkdirSync(path.join(dir,'saved'));session=await launch(dir)});
test.afterEach(async()=>{await session?.app.close();fs.rmSync(dir,{recursive:true,force:true})});

test('loads the staged editor from its own address with no errors or missing files',async()=>{
 const {page,problems}=session;
 expect(page.url().startsWith(APP_URL)).toBe(true);
 await expect(page.locator('#buildStamp')).toHaveText(/ · Desktop$/);
 expect(problems).toEqual([]);
});

test('a stroke paints cells and Ctrl+Z (Command+Z on Mac) reaches the editor and undoes it',async()=>{
 const {page,problems}=session;
 const blank=await canvasImage(page);
 const box=await page.locator('#canvas').boundingBox();
 await page.mouse.move(box.x+box.width*.2,box.y+box.height*.5);await page.mouse.down();
 await page.mouse.move(box.x+box.width*.8,box.y+box.height*.5,{steps:8});await page.mouse.up();
 await expect.poll(()=>canvasImage(page)).not.toBe(blank);
 await page.keyboard.press(UNDO_KEY);
 await expect.poll(()=>canvasImage(page)).toBe(blank);
 await expect(page.locator('#redo')).toBeEnabled();
 expect(problems).toEqual([]);
});

test('PNG download is written where the shell saves it, at the size the editor reports',async()=>{
 const {page,problems}=session;
 expect(await loadProject(page,project([160,''],2,1,{cellColors:[2,3]}))).toBe(PROJECT_EVENTS.loaded);
 await ui(page,'#pngScale','selectOption','2');await ui(page,'#png');
 const png=PNG.sync.read(await saved(dir,'.png'));
 expect([png.width,png.height]).toEqual([64,32]);
 expect(problems).toEqual([]);
});

test('Save a copy writes a project file the editor accepts',async()=>{
 const {page,problems}=session;
 const drawing=project([160,81,''],3,1,{cellColors:[2,3,14]});
 expect(await loadProject(page,drawing)).toBe(PROJECT_EVENTS.loaded);
 await ui(page,'#saveProject');
 const file=JSON.parse((await saved(dir,'.json')).toString('utf8'));
 const {validateProject}=await import('../../../project-validation.js');
 expect(()=>validateProject(file)).not.toThrow();
 expect(file.grid).toEqual(drawing.grid);
 expect(problems).toEqual([]);
});

test('the autosaved drawing is back after quitting and reopening',async()=>{
 const drawing=project([160,81],2,1,{cellColors:[2,3]});
 expect(await loadProject(session.page,drawing)).toBe(PROJECT_EVENTS.loaded);
 // Autosave is the feature under test, so read its draft directly.
 await expect.poll(async()=>(await readProjectAutosave(session.page))?.grid).toEqual(drawing.grid);
 await session.app.close();
 session=await launch(dir);
 await ui(session.page,'#saveProject');
 expect(JSON.parse((await saved(dir,'.json')).toString('utf8')).grid).toEqual(drawing.grid);
 expect(session.problems).toEqual([]);
});

test('the app address serves only the staged files',async()=>{
 const status=url=>session.page.evaluate(url=>fetch(url).then(response=>response.status),url);
 expect(await status(APP_URL+'index.html')).toBe(200);
 // An encoded slash survives URL parsing, so this asks for apps/desktop/main.cjs, one folder up.
 expect(await status(APP_URL+'..%2fmain.cjs')).toBe(404);
 expect(await status(APP_URL+'%2e%2e%2fmain.cjs')).toBe(404);
});

test('a web link opens outside the app and the editor window stays put',async()=>{
 const {app,page}=session;
 await app.evaluate(({shell})=>{globalThis.openedLinks=[];shell.openExternal=async url=>{globalThis.openedLinks.push(url)}});
 const url=page.url();
 await page.evaluate(()=>window.open('https://example.com/'));
 await expect.poll(()=>app.evaluate(()=>globalThis.openedLinks)).toEqual(['https://example.com/']);
 expect(app.windows()).toHaveLength(1);
 expect(page.url()).toBe(url);
});
