// How the devices people use describe themselves to a page, for tests that need one of them on any browser.
const IPAD_AS_MAC='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const DEVICES={
 ipad:{platform:'iPad',userAgent:'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',maxTouchPoints:5},
 // iPad Safari identifies itself as a Mac unless it asks for the mobile site; only the touch points tell them apart.
 ipadAsMac:{platform:'MacIntel',userAgent:IPAD_AS_MAC+' Version/18.0 Safari/605.1.15',maxTouchPoints:5},
 // The iPad app's web view leaves out Safari's own name.
 ipadApp:{platform:'MacIntel',userAgent:IPAD_AS_MAC,maxTouchPoints:5},
 iphone:{platform:'iPhone',userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1',maxTouchPoints:5},
 mac:{platform:'MacIntel',userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/159.0.0.0 Safari/537.36',maxTouchPoints:0},
 macApp:{platform:'MacIntel',userAgent:'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/150.0.0.0 Electron/43.0.0 Safari/537.36',maxTouchPoints:0},
 windows:{platform:'Win32',userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/159.0.0.0 Safari/537.36',maxTouchPoints:0},
 windowsTouch:{platform:'Win32',userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/159.0.0.0 Safari/537.36',maxTouchPoints:10},
 windowsApp:{platform:'Win32',userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/150.0.0.0 Electron/43.0.0 Safari/537.36',maxTouchPoints:0},
 linux:{platform:'Linux x86_64',userAgent:'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/159.0.0.0 Safari/537.36',maxTouchPoints:0},
};
/** Make every page of this test describe itself as `device`. Call it before the page opens. */
async function describeAs(page,device){
 await page.addInitScript(device=>{for(const [key,value] of Object.entries(device))Object.defineProperty(navigator,key,{value,configurable:true})},device);
}
module.exports={DEVICES,describeAs};
