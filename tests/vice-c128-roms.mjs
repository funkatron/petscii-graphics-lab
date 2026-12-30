// The ROM options every x128 test starts with. ROMs stay outside this repo (docs/vice-validation.md).
import {join} from 'node:path';

const NATIONAL_KERNALS=['de','fi','fr','it','no','se','ch'];
const NATIONAL_CHARACTERS=['de','fr','se','ch','no'];

export function c128RomOptions(data){
 const rom=name=>join(data,'C128',name),kernal=rom('kernal-318020-05.bin'),characters=rom('chargen-390059-01.bin');
 return ['-kernal',kernal,'-basiclo',rom('basiclo-318018-04.bin'),'-basichi',rom('basichi-318019-04.bin'),
  '-chargen',characters,'-kernal64',rom('kernal64-901227-03.bin'),'-basic64',rom('basic64-901226-01.bin'),
  // x128 loads every national ROM at start-up and exits if one is missing; point them at the international images
  // (only those run here).
  ...NATIONAL_KERNALS.flatMap(country=>['-kernal'+country,kernal]),
  ...NATIONAL_CHARACTERS.flatMap(country=>['-charg'+country,characters])];
}
