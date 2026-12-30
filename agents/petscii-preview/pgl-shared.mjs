/**
 * Editor-equivalent helpers for the MCP Node bridges.
 *
 * Each function mirrors a specific piece of index.html so MCP output matches the
 * editor: project load (drawingReplay), animationSource(), animationRaster() colour
 * tables, animationExportFrames() timing, loadGlyphSheet(), exportCellSize() and the
 * native PRG/D64 routing in the Download panel. Keep them in step with the editor.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const load = (name) => import(pathToFileURL(join(ROOT, name)).href);

const { validateProject, normalizeAnimation } = await load('project-validation.js');
const { animationCells, animationCount, animationPlan, animationDelay, firstFrameRateThatFits, NATIVE_FRAME_RATES, C128_80_FRAME_RATES } = await load('animation-frames.js');
const { movesWholePicture } = await load('animation-areas.js');
const { paletteColors, isDisplayPaletteId } = await load('c64-colors.js');
const { isPlus4ColorEffect, tedPaletteColors } = await load('plus4-colors.js');
const { vdcPaletteColors } = await load('vdc-colors.js');
const {
  MACHINE, CELL_ASPECT, getMachine, isTedMachine, isVdcMachine, cellAspectUnits, isCellAspectId,
} = await load('machine-modes.js');
const { backdropExportActive, prepareNativeBackdropFrames } = await load('native-backdrop-export.js');
const { buildMirrorTables } = await load('glyph-mirror.js');

export { animationPlan, animationCount, validateProject };

/** Read and validate a v3 project (throws the editor's validation message). */
export function loadProject(path) {
  const data = JSON.parse(readFileSync(path, 'utf8'));
  validateProject(data);
  return data;
}

export function projectMachine(data) {
  return getMachine(data.machine ?? MACHINE.C64).id;
}

export function projectPalette(data) {
  return isDisplayPaletteId(data.palette) ? data.palette : 'pepto';
}

/** Editor control defaults for fields a project's animation object may omit. */
export const ANIMATION_DEFAULTS = Object.freeze({
  effect: 'none', colorEffect: 'none', seconds: 2, scale: 2, background: 'dark',
  motionCycles: 1, colorCycles: 1,
  cameraDistance: 4, cameraOrbit: 0, cameraElevation: 0, cameraMotion: 0,
  scrollDirection: 'left', waveDirection: 'up', waveShape: 'sine', waveAmplitude: 100, waveLength: 50,
  colorWaveDirection: 'up-left', colorWaveShape: 'sawtooth', colorWaveAmplitude: 100, colorWaveLength: 50,
  fieldBrightness: 100, wipePattern: 'diagonal', meltPattern: 'drips', reassembleStyle: 'scatter', lifeRule: 'conway', flipAxis: 'rows', flipBack: 'inverse', kaleidoLayout: 'four', depthTravel: 'toward', depthWaveShape: 'sawtooth',
  floorHorizon: 0,
  fieldRamp: 'cycle', fieldDirection: 'forward', fieldLead: 1,
  parallaxGroup: 'ink', parallaxSpread: 1, parallaxTravel: 'same',
});

/** Settings overrides merged over project.animation, as the editor normalizes them. */
export function mergeAnimationSettings(data, settings = {}) {
  const anim = { ...(data.animation || {}), ...settings };
  if (settings.motionEffect !== undefined) anim.effect = settings.motionEffect;
  if (settings.motion !== undefined && settings.motionEffect === undefined) anim.effect = settings.motion;
  return { ...ANIMATION_DEFAULTS, ...normalizeAnimation(anim) };
}

/**
 * index.html load + resetReplay(): a project without drawingReplay replays every
 * painted cell in index order from an empty base.
 */
function replayFields(data, colors) {
  const cellCount = data.columns * data.rows;
  const grid = data.grid;
  const inks = data.cellColors || Array(cellCount).fill(colors.ink);
  const replay = data.drawingReplay;
  if (replay) {
    return {
      base: replay.base.slice(),
      events: replay.events.map((event) => event.slice()),
      baseColors: replay.baseColors?.slice() ?? Array(cellCount).fill(colors.ink),
      eventColors: replay.eventColors?.slice() ?? Array(replay.events.length).fill(colors.ink),
    };
  }
  const events = [];
  const eventColors = [];
  for (let i = 0; i < grid.length; i++) {
    if (grid[i] !== '') {
      events.push([i, grid[i]]);
      eventColors.push(inks[i]);
    }
  }
  return { base: Array(cellCount).fill(''), events, baseColors: inks.slice(), eventColors };
}

const mirrorTableCache = new Map();
/** index.html activeMirrorTables(): glyph-mirror.js tables for one glyph sheet, built once. */
function mirrorTablesFor(sheet) {
  if (!mirrorTableCache.has(sheet)) mirrorTableCache.set(sheet, buildMirrorTables(glyphBits(sheet)));
  return mirrorTableCache.get(sheet);
}

/** index.html animationSource(): project fields + machine + display palette + animation. */
export function animationSource(data, settings = {}) {
  const machine = getMachine(data.machine ?? MACHINE.C64);
  const colors = {
    ink: data.colors?.ink ?? machine.defaultInk,
    background: data.colors?.background ?? machine.defaultBackground,
  };
  const anim = mergeAnimationSettings(data, settings);
  if (Object.keys(settings).length) {
    // Overrides get the same check as a saved project's animation object.
    const { motionEffect, motion, ...stored } = anim;
    try {
      validateProject({ ...data, animation: stored });
    } catch (error) {
      throw Error(`${error.message}: check the animation settings against petscii://effects`);
    }
  }
  const cellCount = data.columns * data.rows;
  return {
    W: data.columns,
    H: data.rows,
    grid: data.grid.slice(),
    inks: (data.cellColors || Array(cellCount).fill(colors.ink)).slice(),
    ...replayFields(data, colors),
    colors,
    machine: machine.id,
    palette: projectPalette(data),
    vdcPalette: data.vdcPalette,
    tedPalette: data.tedPalette,
    ...anim,
    // index.html animationSource(): mirrored partners for the machine's glyph sheet (Kaleidoscope).
    mirrorTables: mirrorTablesFor(glyphSheet(machine.id)),
  };
}

/** index.html animationRaster(): the colour table every ink index is looked up in. */
export function colorTable(machineId, paletteId, colorEffect = 'none', { vdcPalette, tedPalette } = {}) {
  if (isTedMachine(machineId) || isPlus4ColorEffect(colorEffect)) {
    return { id: 'ted', colors: tedPaletteColors(tedPalette) };
  }
  if (isVdcMachine(machineId)) {
    return { id: 'vdc', colors: vdcPaletteColors(vdcPalette) };
  }
  const palette = isDisplayPaletteId(paletteId) ? paletteId : 'pepto';
  return { id: palette, colors: paletteColors(palette) };
}

/** Glyph sheet the editor's selectActiveRom() uses for this machine. */
export function glyphSheet(machineId) {
  return isTedMachine(machineId) ? 'ted' : 'c64';
}

/** index.html exportCellSize() in glyph-pixel units: square 8×8, CRT 5×6 (VIC/TED) or 5×12 (VDC). */
export function cellShape(machineId, aspect) {
  const shape = isCellAspectId(aspect) ? aspect : CELL_ASPECT.SQUARE;
  if (shape === CELL_ASPECT.SQUARE) return { id: shape, unitW: 8, unitH: 8 };
  const units = cellAspectUnits(machineId, shape);
  return { id: shape, unitW: units.aw, unitH: units.ah };
}

/** index.html animationExportFrames(): start times and durations rounded to 10 ms. */
export function exportFrameTimes(source) {
  let elapsed = 0;
  return Array.from({ length: animationCount(source) }, (_, index) => {
    const startMs = Math.round(elapsed / 10) * 10;
    elapsed += animationDelay(index, source);
    return { index, startMs, durationMs: Math.round(elapsed / 10) * 10 - startMs };
  });
}

/** index.html loadGlyphSheet(): 4096 bytes (2 banks × 256 glyphs × 8 rows) from the SVG atlas. */
export function glyphBits(sheet) {
  const text = readFileSync(join(ROOT, 'assets', `${sheet}-glyphs.svg`), 'utf8');
  const bytes = new Uint8Array(4096);
  const symbols = [...text.matchAll(/<symbol id="(\w+)-(\d)-(\d+)"[^>]*>([\s\S]*?)<\/symbol>/g)];
  if (symbols.length !== 512) throw Error(`Invalid ${sheet} glyph sheet`);
  for (const [, prefix, bank, code, body] of symbols) {
    if (prefix !== sheet) throw Error(`Unexpected glyph id prefix ${prefix}`);
    for (const rect of body.matchAll(/<rect\s+x="(\d+)"\s+y="(\d+)"\s+width="(\d+)"\s+height="(\d+)"\s*\/>/g)) {
      const [x, y, w, h] = rect.slice(1).map(Number);
      if (x + w > 8 || y + h > 8) throw Error('Invalid glyph geometry');
      for (let yy = y; yy < y + h; yy++) {
        for (let xx = x; xx < x + w; xx++) bytes[Number(bank) * 2048 + Number(code) * 8 + yy] |= 128 >> xx;
      }
    }
  }
  return bytes;
}

/**
 * Frames for rasterizing. Each frame lists glyph ids, ink indices, a background index and an
 * optional per-cell backdrop matte, all indices into `table`.
 */
export function renderPlan(data, { mode = 'still', settings = {}, cellAspect = 'square' } = {}) {
  const source = animationSource(data, settings);
  const moving = mode === 'animation';
  const plan = moving ? animationPlan(source) : { count: 1, warning: '' };
  const table = colorTable(source.machine, source.palette, moving ? source.colorEffect : 'none', source);
  let frames;
  if (moving) {
    frames = exportFrameTimes(source).map(({ index, startMs, durationMs }) => {
      const picture = animationCells(index, source);
      const matte = picture.backgroundMatte;
      return {
        index,
        startMs,
        durationMs,
        cells: picture.cells,
        inks: picture.inks,
        background: picture.background ?? source.colors.background,
        matte: matte && matte.length === source.W * source.H ? Array.from(matte) : null,
      };
    });
  } else {
    frames = [{
      index: 0, startMs: 0, durationMs: 0, cells: source.grid, inks: source.inks,
      background: source.colors.background, matte: null,
    }];
  }
  return {
    machine: source.machine,
    palette: source.palette,
    table: table.id,
    colors: table.colors.map(([, hex]) => hex),
    glyphSheet: glyphSheet(source.machine),
    cell: cellShape(source.machine, cellAspect),
    columns: source.W,
    rows: source.H,
    backgroundMode: moving ? source.background : 'dark',
    projectBackground: source.colors.background,
    seconds: source.seconds,
    warning: plan.warning || '',
    motionEffect: source.effect,
    colorEffect: source.colorEffect,
    backgroundEffect: source.backgroundEffect,
    frameCount: frames.length,
    frames,
  };
}

/** index.html $('exportC64').onclick: PRG bytes for the project's machine. */
export async function nativeProgram(data, { mode = 'still', settings = {}, repetitions = 1, allowTimingOverrun = false, expandedMemory = 'none' } = {}) {
  const source = animationSource(data, settings);
  const moving = mode === 'animation';
  if (moving && animationPlan(source).warning && !allowTimingOverrun) {
    throw Error(animationPlan(source).warning);
  }
  // index.html buildNativeExportFrames(s, moving)
  const framesFor = (from) => {
    const timed = () => exportFrameTimes(from).map((f) => ({ ...animationCells(f.index, from), durationMs: f.durationMs }));
    if (backdropExportActive(from)) {
      return prepareNativeBackdropFrames(moving ? timed() : [{ ...animationCells(0, from), durationMs: 1000 / 60 }]);
    }
    return moving ? timed() : [{ cells: from.grid, inks: from.inks, durationMs: 1000 / 60 }];
  };
  const frames = framesFor(source);
  const reps = moving ? repetitions : 1;
  if (expandedMemory === 'reu' || expandedMemory === 'c128-bank1') {
    // index.html expandedMemoryTarget(): REU runs in C64 mode; c128-bank1 is the C128 extra RAM player
    // (40-col VIC copy, or 80-col VDC copy on C128 80-col). All write a D64.
    const reu = expandedMemory === 'reu';
    if (reu && source.machine !== MACHINE.C64) throw Error('REU export needs Machine C64; the player runs in C64 mode.');
    if (!reu && source.machine !== MACHINE.C128 && source.machine !== MACHINE.C128_80) throw Error('C128 extra RAM export needs Machine C128 (40-col or 80-col).');
    const reuMod = await load('c64-reu-export.js');
    // Full frame rate first; 30 then 20 frames a second only if the animation cannot be built otherwise.
    // C128 80 columns also needs its frames drawn in time, and may drop to 15.
    const vdc = source.machine === MACHINE.C128_80;
    const build = (from) => {
      const input = { columns: source.W, rows: source.H, background: source.colors.background, frames: framesFor(from), repetitions: reps };
      const out = reu ? reuMod.createC64ReuDisk(input)
        : vdc ? reuMod.createC128VdcExtraDisk({ ...input, ink: source.colors.ink, glyphBits: glyphBits(glyphSheet(source.machine)) })
        : reuMod.createC128Bank1Disk(input);
      const late = vdc && out.diagnostics.copyTooSlow;
      return { ok: !late, late, out };
    };
    const rates = vdc ? C128_80_FRAME_RATES : NATIVE_FRAME_RATES;
    const { out, framesPerSecond } = moving ? firstFrameRateThatFits(source, build, rates) : { ...build(source), framesPerSecond: null };
    return { machine: source.machine, result: { bytes: out.bytes, frameCount: out.diagnostics.frames, diagnostics: out.diagnostics, framesPerSecond }, disk: out.disk, moving };
  }
  if (expandedMemory === 'plus4-hannes') {
    // index.html plus4ExtraInput(): the Plus/4 player for the Hannes 256 KB memory expansion. Writes a D64.
    if (source.machine !== MACHINE.PLUS4) throw Error('The Plus/4 256 KB expansion export needs Machine Plus/4.');
    const extraMod = await load('plus4-extra-export.js');
    const build = (from) => {
      const planned = framesFor(from);
      const mixed = planned.some((frame) => frame.cells.some((glyph) => glyph > 255));
      return {
        ok: true,
        out: extraMod.createPlus4ExtraDisk({
          columns: source.W, rows: source.H, background: source.colors.background, ink: source.colors.ink, frames: planned, repetitions: reps,
          ...(mixed ? { glyphBits: glyphBits(glyphSheet(source.machine)) } : {}),
        }),
      };
    };
    const { out, framesPerSecond } = moving ? firstFrameRateThatFits(source, build) : { ...build(source), framesPerSecond: null };
    return { machine: source.machine, result: { bytes: out.bytes, frameCount: out.diagnostics.frames, diagnostics: out.diagnostics, framesPerSecond }, disk: out.disk, moving };
  }
  if (expandedMemory !== 'none') throw Error(`Unsupported expanded memory: ${expandedMemory}`);
  // index.html $('exportC64').onclick: full frame rate first; 30 then 20 frames a second
  // (then 15 in C128 80 columns) only if it cannot be built otherwise.
  const modules = {
    [MACHINE.PLUS4]: await load('plus4-export.js'),
    [MACHINE.C128_80]: await load('c128-vdc-standard.js'),
  };
  const c64Mod = await load('c64-export.js');
  const playbackMod = await load('c64-playback.js');
  const build = (from) => {
    const planned = framesFor(from);
    const needsGlyphBits = planned.some((frame) => frame.cells.some((glyph) => glyph > 255));
    const bits = needsGlyphBits ? { glyphBits: glyphBits(glyphSheet(from.machine)) } : {};
    const common = {
      columns: from.W, rows: from.H, background: from.colors.background, ink: from.colors.ink,
      frames: planned, repetitions: reps, allowTimingOverrun: moving && allowTimingOverrun, ...bits,
    };
    let mod;
    let result;
    if (from.machine === MACHINE.PLUS4) {
      mod = modules[MACHINE.PLUS4];
      result = mod.createPlus4AdaptiveProgram(common);
    } else if (from.machine === MACHINE.C128_80) {
      mod = modules[MACHINE.C128_80];
      result = mod.createC128VdcAdaptiveProgram({ ...common, glyphSheet: glyphBits(glyphSheet(from.machine)) });
    } else {
      mod = c64Mod;
      const motionSource = needsGlyphBits ? null : motionSourceForExport(from);
      const playback = needsGlyphBits ? {} : playbackMod.c64PlaybackExtras(from, {moving});
      result = mod.createC64AdaptiveProgram({
        machine: from.machine, charset: 0, ...common, ...(motionSource ? { motionSource } : {}), ...playback,
      });
    }
    return { ok: true, result, createD64Disk: mod.createD64Disk };
  };
  const rates = source.machine === MACHINE.C128_80 ? C128_80_FRAME_RATES : NATIVE_FRAME_RATES;
  const { result, createD64Disk, framesPerSecond } = moving ? firstFrameRateThatFits(source, build, rates) : { ...build(source), framesPerSecond: null };
  return { machine: source.machine, result, createD64Disk, moving, framesPerSecond };
}

/** index.html motionSourceForExport(): procedural VIC playback for column-wave / FLD blinds. */
function motionSourceForExport(s) {
  const effect = s.effect;
  if ((effect !== 'column-wave' && effect !== 'fld-blinds') || s.colorEffect !== 'none' || (s.backgroundEffect ?? 'none') !== 'none' || !movesWholePicture(s)) {
    return null;
  }
  return {
    W: s.W, H: s.H, grid: s.grid, inks: s.inks, colors: s.colors, effect,
    scrollDirection: s.scrollDirection, waveShape: s.waveShape, waveAmplitude: s.waveAmplitude,
    waveLength: s.waveLength, seconds: s.seconds, motionCycles: s.motionCycles ?? 1,
    colorEffect: 'none', backgroundEffect: 'none',
  };
}
