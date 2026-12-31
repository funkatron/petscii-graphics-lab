import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inkHex, inkName, isDisplayPaletteId, paletteColors} from '../c64-colors.js';
import {
  MACHINE,
  INDEX_SPACE,
  CELL_ASPECT,
  applyMachineChrome,
  cellAspectUnits,
  contrastingInk,
  convertInk,
  getMachine,
  isCellAspectId,
  isVdcMachine,
  isValidInkForMachine,
  machineSummary,
  maxColumnsForMachine,
  readWorkspacePrefs,
  writeWorkspacePrefs,
  tedInkToC64,
} from '../machine-modes.js';
import {TED_PALETTES, c64InkToTed, plus4Hex, tedIndex} from '../plus4-colors.js';
import {validateProject} from '../project-validation.js';
import {VDC_PALETTES, vdcHex, vicInkToVdc, vdcInkToVic} from '../vdc-colors.js';

const base = {
  format: 'petscii-stencil-lab',
  version: 3,
  columns: 2,
  rows: 1,
  grid: [160, ''],
  cellColors: [14, 6],
  colors: {ink: 14, background: 6},
};

test('display palettes expose sixteen named colors', () => {
  for (const id of ['pepto', 'colodore', 'vice', 'rgb', 'mono']) {
    assert.equal(isDisplayPaletteId(id), true);
    assert.equal(paletteColors(id).length, 16);
  }
  assert.notEqual(inkHex(6, 'pepto'), inkHex(6, 'rgb'));
});

test('Black and white shows every ink as a grey at its VIC-II brightness', () => {
  const greys = paletteColors('mono').map(([, hex]) => hex);
  for (const hex of greys) assert.match(hex, /^#([0-9a-f]{2})\1\1$/);
  // Inks that share a luminance level look the same on a black-and-white screen.
  assert.equal(inkHex(2, 'mono'), inkHex(11, 'mono'));
  assert.equal(inkHex(6, 'mono'), inkHex(9, 'mono'));
  assert.equal(inkHex(7, 'mono'), inkHex(13, 'mono'));
  // Brightness order follows the inks: black, blue, red, purple, gray, green, light gray, yellow, white.
  const level = (ink) => parseInt(inkHex(ink, 'mono').slice(1, 3), 16);
  const order = [0, 6, 2, 4, 12, 5, 15, 7, 1].map(level);
  assert.deepEqual([...order].sort((a, b) => a - b), order);
  assert.equal(inkName(2, 'mono'), 'Red');
  assert.match(machineSummary('c64', 'mono'), /B&W/);
});

test('C128 defaults use light green on dark gray', () => {
  const machine = getMachine('c128');
  assert.equal(machine.defaultInk, 13);
  assert.equal(machine.defaultBackground, 11);
  assert.equal(machine.borderIndex, 13);
});

test('C128 80-col is VDC RGBI with an 80-column cap', () => {
  const machine = getMachine(MACHINE.C128_80);
  assert.equal(machine.id, MACHINE.C128_80);
  assert.equal(machine.indexSpace, INDEX_SPACE.VDC);
  assert.equal(machine.maxColumns, 80);
  assert.equal(maxColumnsForMachine(MACHINE.C128_80), 80);
  assert.equal(maxColumnsForMachine(MACHINE.C64), 40);
  assert.equal(isVdcMachine(MACHINE.C128_80), true);
  assert.equal(isVdcMachine(MACHINE.C128), false);
  assert.match(machineSummary(MACHINE.C128_80, 'pepto'), /RGBI/);
  assert.equal(convertInk(14, MACHINE.C64, MACHINE.C128_80), vicInkToVdc(14));
  assert.equal(convertInk(vicInkToVdc(14), MACHINE.C128_80, MACHINE.C64), vdcInkToVic(vicInkToVdc(14)));
  validateProject({
    ...base,
    machine: MACHINE.C128_80,
    columns: 80,
    rows: 1,
    grid: Array(80).fill(''),
    cellColors: Array(80).fill(10),
    colors: {ink: 10, background: 8},
  });
  assert.throws(
    () => validateProject({
      ...base,
      machine: MACHINE.C64,
      columns: 80,
      rows: 1,
      grid: Array(80).fill(''),
      cellColors: Array(80).fill(1),
    }),
    /dimensions/,
  );
});

test('Plus/4 defaults use TED paper indices', () => {
  const machine = getMachine('plus4');
  assert.equal(machine.defaultInk, 0);
  assert.equal(machine.defaultBackground, tedIndex(1, 5));
  assert.equal(isValidInkForMachine(80, 'plus4'), true);
  assert.equal(isValidInkForMachine(80, 'c64'), false);
});

test('VIC↔TED conversion round-trips chroma cousins', () => {
  assert.equal(c64InkToTed(14), tedIndex(14, 4));
  assert.equal(tedInkToC64(tedIndex(14, 7)), 14);
  assert.equal(convertInk(6, 'c64', 'plus4'), tedIndex(6, 4));
  assert.equal(convertInk(tedIndex(6, 2), 'plus4', 'c128'), 6);
});

test('Plus/4 case cue is charcoal; contrastingInk still picks readable ink', () => {
  assert.equal(getMachine('plus4').chrome.caseHex, '#2f2f2f');
  assert.equal(contrastingInk('#ecece4'), '#101010');
  assert.equal(contrastingInk('#2f2f2f'), '#eef5fa');
  assert.match(machineSummary('plus4', 'pepto'), /TED/);
  assert.match(machineSummary('c64', 'colodore'), /Colodore/);
  assert.match(machineSummary('c64', 'pepto', CELL_ASPECT.CRT), /CRT/);
});

test('cell aspect units are square by default and CRT by index space', () => {
  assert.equal(isCellAspectId('square'), true);
  assert.equal(isCellAspectId('crt'), true);
  assert.equal(isCellAspectId('wide'), false);
  assert.deepEqual(cellAspectUnits(MACHINE.C64, CELL_ASPECT.SQUARE), {aw: 1, ah: 1});
  assert.deepEqual(cellAspectUnits(MACHINE.C64, CELL_ASPECT.CRT), {aw: 5, ah: 6});
  assert.deepEqual(cellAspectUnits(MACHINE.PLUS4, CELL_ASPECT.CRT), {aw: 5, ah: 6});
  assert.deepEqual(cellAspectUnits(MACHINE.C128_80, CELL_ASPECT.CRT), {aw: 5, ah: 12});
});

test('workspace prefs round-trip cellAspect with square default', () => {
  const memory = globalThis.localStorage;
  const store = new Map();
  globalThis.localStorage = {
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
  };
  try {
    assert.equal(readWorkspacePrefs().cellAspect, CELL_ASPECT.SQUARE);
    writeWorkspacePrefs({machine: MACHINE.C64, palette: 'pepto', cellAspect: CELL_ASPECT.CRT});
    assert.equal(readWorkspacePrefs().cellAspect, CELL_ASPECT.CRT);
    writeWorkspacePrefs({machine: MACHINE.C64, palette: 'pepto', cellAspect: 'nope'});
    assert.equal(readWorkspacePrefs().cellAspect, CELL_ASPECT.SQUARE);
    writeWorkspacePrefs({machine: MACHINE.C64, palette: 'pepto', cellAspect: CELL_ASPECT.SQUARE, canvasZoom: 2, centerGuides: true});
    // Brush keys default to on when they were never saved.
    assert.deepEqual(readWorkspacePrefs(), {machine: MACHINE.C64, palette: 'pepto', vdcPalette: 'brown', tedPalette: 'colodore', cellAspect: CELL_ASPECT.SQUARE, canvasZoom: 2, centerGuides: true, cellLines: true, brushGlyph: true, brushInk: true, rectFilled: false, leftHanded: false, motionPinned: false, tapEndpoints: false, interfaceTheme: 'machine', commandSearchFocus: null});
    writeWorkspacePrefs({machine: MACHINE.C64, palette: 'pepto', cellAspect: CELL_ASPECT.SQUARE, brushGlyph: false, brushInk: true});
    assert.equal(readWorkspacePrefs().brushGlyph, false);
    assert.equal(readWorkspacePrefs().brushInk, true);
    writeWorkspacePrefs({machine: MACHINE.C64, palette: 'pepto', cellAspect: CELL_ASPECT.SQUARE, rectFilled: true});
    assert.equal(readWorkspacePrefs().rectFilled, true);
    assert.equal(readWorkspacePrefs().leftHanded, false);
    writeWorkspacePrefs({machine: MACHINE.C64, palette: 'pepto', cellAspect: CELL_ASPECT.SQUARE, leftHanded: true});
    assert.equal(readWorkspacePrefs().leftHanded, true);
    // Motion tray Pin (redesign phase 6b) defaults to unpinned; only an explicit true is kept.
    assert.equal(readWorkspacePrefs().motionPinned, false);
    writeWorkspacePrefs({machine: MACHINE.C64, palette: 'pepto', cellAspect: CELL_ASPECT.SQUARE, motionPinned: true});
    assert.equal(readWorkspacePrefs().motionPinned, true);
    writeWorkspacePrefs({machine: MACHINE.C64, palette: 'pepto', cellAspect: CELL_ASPECT.SQUARE, motionPinned: 'yes'});
    assert.equal(readWorkspacePrefs().motionPinned, false);
    // Cell lines default to on; only an explicit false hides them.
    assert.equal(readWorkspacePrefs().cellLines, true);
    writeWorkspacePrefs({machine: MACHINE.C64, palette: 'pepto', cellAspect: CELL_ASPECT.SQUARE, cellLines: false});
    assert.equal(readWorkspacePrefs().cellLines, false);
    writeWorkspacePrefs({machine: MACHINE.C64, palette: 'pepto', cellAspect: CELL_ASPECT.SQUARE, cellLines: 'no'});
    assert.equal(readWorkspacePrefs().cellLines, true);
    // Start typing to search stays unchosen (null) until the person picks; only a true or false is kept.
    assert.equal(readWorkspacePrefs().commandSearchFocus, null);
    writeWorkspacePrefs({machine: MACHINE.C64, palette: 'pepto', cellAspect: CELL_ASPECT.SQUARE, commandSearchFocus: false});
    assert.equal(readWorkspacePrefs().commandSearchFocus, false);
    writeWorkspacePrefs({machine: MACHINE.C64, palette: 'pepto', cellAspect: CELL_ASPECT.SQUARE, commandSearchFocus: true});
    assert.equal(readWorkspacePrefs().commandSearchFocus, true);
    writeWorkspacePrefs({machine: MACHINE.C64, palette: 'pepto', cellAspect: CELL_ASPECT.SQUARE, commandSearchFocus: 'no'});
    assert.equal(readWorkspacePrefs().commandSearchFocus, null);
    // Commands → Settings: Mark endpoints and Interface theme (redesign phase 5).
    writeWorkspacePrefs({machine: MACHINE.C64, palette: 'pepto', cellAspect: CELL_ASPECT.SQUARE, tapEndpoints: true, interfaceTheme: 'dark'});
    assert.equal(readWorkspacePrefs().tapEndpoints, true);
    assert.equal(readWorkspacePrefs().interfaceTheme, 'dark');
    for (const theme of ['c64c', 'c128', 'plus4']) {
      writeWorkspacePrefs({machine: MACHINE.C64, palette: 'pepto', cellAspect: CELL_ASPECT.SQUARE, interfaceTheme: theme});
      assert.equal(readWorkspacePrefs().interfaceTheme, theme);
    }
    writeWorkspacePrefs({machine: MACHINE.C64, palette: 'pepto', cellAspect: CELL_ASPECT.SQUARE, interfaceTheme: 'neon'});
    assert.equal(readWorkspacePrefs().interfaceTheme, 'machine');
    assert.equal(readWorkspacePrefs().tapEndpoints, false);
    writeWorkspacePrefs({machine: MACHINE.C64, palette: 'pepto', cellAspect: CELL_ASPECT.SQUARE, canvasZoom: 9, centerGuides: 'yes'});
    assert.equal(readWorkspacePrefs().canvasZoom, 1);
    assert.equal(readWorkspacePrefs().centerGuides, false);
  } finally {
    globalThis.localStorage = memory;
  }
});

test('applyMachineChrome sets data-machine and clears legacy chrome paints', () => {
  const removed = [];
  const root = {
    dataset: {},
    style: {
      props: {'--chrome-fg': '#101010'},
      setProperty(name, value) {
        this.props[name] = value;
      },
      removeProperty(name) {
        removed.push(name);
        delete this.props[name];
      },
    },
  };
  const result = applyMachineChrome('c128', 'vice', root);
  assert.equal(root.dataset.machine, 'c128');
  assert.equal(root.dataset.palette, 'vice');
  assert.deepEqual(result, {machine: 'c128', palette: 'vice'});
  assert.ok(removed.includes('--chrome-fg'));
  assert.equal(root.style.props['--chrome-fg'], undefined);
});

test('validation accepts Plus/4 TED inks and rejects them on C64', () => {
  validateProject({
    ...base,
    machine: 'plus4',
    palette: 'pepto',
    cellColors: [0, tedIndex(2, 3)],
    colors: {ink: 0, background: tedIndex(1, 5)},
  });
  assert.throws(
    () => validateProject({...base, machine: 'c64', cellColors: [0, 80]}),
    /cell colors/,
  );
  assert.throws(() => validateProject({...base, machine: 'vic20'}), /machine/);
  assert.throws(() => validateProject({...base, palette: 'neon'}), /palette/);
});

test('C128 80-column display palettes follow the ones VICE offers, plus a green monitor', () => {
  assert.deepEqual(Object.keys(VDC_PALETTES), ['brown', 'yellow', 'mono', 'green']);
  assert.equal(vdcHex(6), '#aa5500');
  assert.equal(vdcHex(6, 'yellow'), '#aaaa00');
  for (let ink = 0; ink < 16; ink++) if (ink !== 6) assert.equal(vdcHex(ink, 'yellow'), vdcHex(ink));
  // VICE data/C128/vdc_comp.vpl: black and dark gray are black, the other dark colors grey, the bright ones white.
  assert.deepEqual([0, 8, 1, 7, 9, 15].map((ink) => vdcHex(ink, 'mono')), ['#000000', '#000000', '#a0a0a0', '#a0a0a0', '#ffffff', '#ffffff']);
  assert.equal(vdcHex(0, 'green'), '#000000');
  assert.equal(vdcHex(15, 'green'), '#78ff5a');
  assert.equal(vdcHex(3, 'no such palette'), vdcHex(3));
});

test('Plus/4 display palettes: YAPE PAL and NTSC match VICE within 1, and black and white has one grey per brightness', () => {
  assert.deepEqual(Object.keys(TED_PALETTES), ['colodore', 'yape-pal', 'yape-ntsc', 'mono']);
  const near = (hex, expected) => [1, 3, 5].forEach((at) => assert.ok(
    Math.abs(parseInt(hex.slice(at, at + 2), 16) - parseInt(expected.slice(at, at + 2), 16)) <= 1, `${hex} is not ${expected}`));
  // A few colors from VICE data/PLUS4/yape-pal.vpl and yape-ntsc.vpl.
  for (const [chroma, luma, pal, ntsc] of [
    [1, 0, '#272727', '#272727'], [2, 0, '#600f10', '#600f10'], [6, 0, '#1a1a8c', '#1a1a8c'], [8, 0, '#531e00', '#581a00'],
    [9, 1, '#563800', '#563800'], [14, 0, '#28138f', '#3e0987'], [15, 1, '#175800', '#175800'], [2, 2, '#7c2b2c', '#7c2b2c'],
  ]) {
    near(plus4Hex(tedIndex(chroma, luma), 'yape-pal'), pal);
    near(plus4Hex(tedIndex(chroma, luma), 'yape-ntsc'), ntsc);
  }
  for (let luma = 0; luma < 8; luma++) {
    const greys = new Set(Array.from({length: 15}, (_, i) => plus4Hex(tedIndex(i + 1, luma), 'mono')));
    assert.deepEqual([...greys], [plus4Hex(tedIndex(1, luma))]);
  }
  for (const id of Object.keys(TED_PALETTES)) assert.equal(plus4Hex(0, id), '#000000');
});

test('the summary names a palette other than the usual one', () => {
  assert.equal(machineSummary('c128-80', 'brown'), 'C128-80 · RGBI');
  assert.equal(machineSummary('c128-80', 'mono'), 'C128-80 · B&W');
  assert.equal(machineSummary('plus4', 'colodore'), 'Plus/4 · TED');
  assert.equal(machineSummary('plus4', 'yape-ntsc'), 'Plus/4 · YAPE NTSC');
});
