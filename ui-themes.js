// Interface look only. Never encode artwork, glyphs, palettes, or export formats here.
import {MACHINE} from './machine-modes.js';
export const UI_THEME_STORAGE_KEY='petscii-ui-theme';
export const DEFAULT_UI_THEME='c64c';
export const UI_THEMES={
 c64c:{id:'c64c',label:'Commodore 64C',summary:'C64C'},
 c128:{id:'c128',label:'Commodore 128',summary:'C128'},
 plus4:{id:'plus4',label:'Commodore Plus/4',summary:'Plus/4'},
 // Owner decision D5: a fourth, neutral look chosen in Commands → Interface theme.
 dark:{id:'dark',label:'Dark neutral',summary:'Dark'}
};

// Machine modes own appearance: each machine selects the matching interface look.
export const MACHINE_UI_THEMES=Object.freeze({
 [MACHINE.C64]:'c64c',
 [MACHINE.C128]:'c128',
 [MACHINE.C128_80]:'c128',
 [MACHINE.PLUS4]:'plus4',
});

export function uiThemeForMachine(machineId){
 return Object.prototype.hasOwnProperty.call(MACHINE_UI_THEMES,machineId)?MACHINE_UI_THEMES[machineId]:DEFAULT_UI_THEME;
}

// Interface theme preference 'machine' follows the machine; any theme ID ('c64c', 'c128', 'plus4', 'dark')
// is used as chosen, whatever the machine. Anything else follows the machine.
export function uiThemeFor(machineId,interfaceTheme){
 return isUiThemeId(interfaceTheme)?interfaceTheme:uiThemeForMachine(machineId);
}

export function isUiThemeId(id){
 return typeof id==='string'&&Object.prototype.hasOwnProperty.call(UI_THEMES,id);
}

export function readStoredUiTheme(){
 try{
  const id=localStorage.getItem(UI_THEME_STORAGE_KEY);
  if(isUiThemeId(id))return id;
 }catch{}
 return DEFAULT_UI_THEME;
}

export function applyUiTheme(id,{persist=true}={}){
 const themeId=isUiThemeId(id)?id:DEFAULT_UI_THEME;
 document.documentElement.dataset.uiTheme=themeId;
 const root=document.documentElement;
 const themeColor=getComputedStyle(root).getPropertyValue('--theme-color').trim()
  ||getComputedStyle(root).getPropertyValue('--ui-case-bg').trim();
 const meta=document.querySelector('meta[name="theme-color"]');
 if(meta&&themeColor)meta.content=themeColor;
 if(persist){
  try{localStorage.setItem(UI_THEME_STORAGE_KEY,themeId)}catch{}
 }
 return themeId;
}
