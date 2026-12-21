// The iPad app build: saves go to the share sheet and autosave keeps a second copy in a file.
// The native Filesystem and Share plugins are the boundary, faked here with a Node-side store
// that outlives page reloads, the way the app's Library folder outlives a relaunch.
const {test,expect,ui,expectStatus,loadProject,project,readProjectAutosave,gotoApp}=require('./helpers.cjs');

const IPAD_BUILD_INFO="export const BUILD_INFO={published:false,sha:'',utc:'',channel:'ipad'};";
const DRAFT_FILE='LIBRARY/draft/petscii-graphics-project-v3.json';
const PNG_SIGNATURE=Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]);
const CLEAR_STORAGE_ONCE='test-clear-local-storage-once';

// Installs the fake plugins and the iPad build stamp; returns the store and the shared URIs.
async function ipadApp(page){
 const files=new Map(),shared=[];
 const key=({directory,path})=>directory+'/'+path;
 await page.exposeBinding('fakeCapacitor',(_source,method,options)=>{
  switch(method){
   case 'writeFile':files.set(key(options),options.encoding?Buffer.from(options.data,'utf8'):Buffer.from(options.data,'base64'));return {};
   case 'appendFile':files.set(key(options),Buffer.concat([files.get(key(options)),Buffer.from(options.data,'base64')]));return {};
   case 'getUri':return {uri:'file:///'+key(options)};
   case 'readFile':return files.has(key(options))?{data:files.get(key(options)).toString('utf8')}:{error:'File does not exist.'};
   case 'rmdir':for(const name of [...files.keys()])if(name.startsWith(key(options)+'/'))files.delete(name);return {};
   case 'share':shared.push(...options.files);return {};
  }
  return {error:'Unknown method '+method};
 });
 await page.addInitScript(clearKey=>{
  // A relaunch after iPadOS cleared the web view's storage.
  if(sessionStorage.getItem(clearKey)){sessionStorage.removeItem(clearKey);localStorage.clear();localStorage.setItem('petscii-welcome-at-start','off')}
  const call=method=>async options=>{const result=await window.fakeCapacitor(method,options);if(result.error)throw new Error(result.error);return result};
  window.Capacitor={Plugins:{
   Filesystem:Object.fromEntries(['writeFile','appendFile','getUri','readFile','rmdir'].map(m=>[m,call(m)])),
   Share:{share:call('share')},
  }};
 },CLEAR_STORAGE_ONCE);
 await page.route('**/build-info.js',route=>route.fulfill({contentType:'text/javascript',body:IPAD_BUILD_INFO}));
 return {files,shared};
}
const sharedFile=(files,uri)=>files.get(uri.replace('file:///',''));

test('Save a copy hands a valid project file to the share sheet',async({page})=>{
 const {files,shared}=await ipadApp(page);
 await gotoApp(page);
 await ui(page,'#shareProject');
 await expectStatus(page,'projectShared');
 expect(shared).toHaveLength(1);
 expect(shared[0]).toMatch(/^file:\/\/\/CACHE\/exports\/.+\.json$/);
 const saved=JSON.parse(sharedFile(files,shared[0]).toString('utf8'));
 expect(saved).toMatchObject({format:'petscii-stencil-lab',version:3});
});

test('a PNG download is written to the cache and shared',async({page})=>{
 const {files,shared}=await ipadApp(page);
 await gotoApp(page);
 await ui(page,'#png');
 await expect.poll(()=>shared.length).toBe(1);
 expect(shared[0]).toMatch(/^file:\/\/\/CACHE\/exports\/.+\.png$/);
 expect(sharedFile(files,shared[0]).subarray(0,8)).toEqual(PNG_SIGNATURE);
});

test('the draft file brings the drawing back when local storage was cleared',async({page})=>{
 const {files}=await ipadApp(page);
 await gotoApp(page);
 expect(await loadProject(page,project([1,2,3,4],2,2))).toBe('project-loaded');
 const drawing=[1,2,3,4];
 await expect.poll(async()=>(await readProjectAutosave(page))?.grid).toEqual(drawing);
 await expect.poll(()=>JSON.parse(files.get(DRAFT_FILE)?.toString('utf8')??'{}').grid).toEqual(drawing);
 await page.evaluate(key=>sessionStorage.setItem(key,'1'),CLEAR_STORAGE_ONCE);
 await page.reload();await page.locator('.app[data-ready=true]').waitFor();
 await expectStatus(page,'autosaveRestored');
 await expect.poll(async()=>(await readProjectAutosave(page))?.grid).toEqual(drawing);
});
