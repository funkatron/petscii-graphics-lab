/**
 * Which player a standard C128 80-column download gets: one program, no extra RAM.
 *
 * The plain player comes first, so a download that already plays keeps its bytes. When an animation is too large or
 * too busy for it, the row-change player is tried: it stores each different change once and draws at 2 MHz.
 */
import {createC128VdcProgram} from './c128-vdc-export.js';
import {VdcSharedIneligible} from './c128-vdc-shared.js';
import {createC128VdcSharedPrg} from './c64-reu-export.js';

export {createD64Disk} from './c128-vdc-export.js';

const fits = ({diagnostics: {programBytes, memoryLimit, worstUpdateRatio}}) => programBytes <= memoryLimit && worstUpdateRatio <= 1;

function rowChangeProgram(input) {
  try {
    const program = createC128VdcSharedPrg({...input, glyphBits: input.glyphSheet, analyze: true});
    const {problem, copyTooSlow} = program.diagnostics;
    return !problem && !copyTooSlow && fits(program) ? program : null;
  } catch (error) {
    if (error instanceof VdcSharedIneligible) return null;
    throw error;
  }
}

/** `glyphSheet` is the 4096-byte glyph sheet; without it only the plain player is tried. */
export function createC128VdcAdaptiveProgram(input) {
  const plain = createC128VdcProgram({...input, analyze: true});
  if (fits(plain)) return plain;
  const rowChanges = input.glyphSheet && input.frames.length > 1 ? rowChangeProgram(input) : null;
  if (rowChanges) return rowChanges;
  return input.analyze ? plain : createC128VdcProgram(input);
}
