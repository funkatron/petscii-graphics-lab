import {AREA_KEYS, areaHasCells, validateArea} from './animation-areas.js';
import {isDisplayPaletteId} from './c64-colors.js';
import {MACHINE, isMachineId, isValidInkForMachine, maxColumnsForMachine} from './machine-modes.js';
import {sanitizeProjectStem} from './project-naming.js';
import {SOLID_EFFECTS} from './solid-motion.js';
import {MELT_DIRECTIONS, MELT_PATTERNS, SCREEN_MELT_EFFECT} from './screen-melt.js';
import {REASSEMBLE_EFFECT, REASSEMBLE_STYLES} from './reassemble.js';
import {LIFE_EFFECT, LIFE_RULES} from './life.js';
import {FLIP_AXES, FLIP_BACKS, PAGE_FLIP_EFFECT} from './page-flip.js';
import {KALEIDO_LAYOUTS, KALEIDOSCOPE_EFFECT} from './kaleidoscope.js';
import {SCREEN_LOOKS} from './screen-look.js';
import {reason} from './i18n/catalog.js';

export const ANIMATION_CYCLES = [1, 2, 3, 4, 5, 6, 8, 10, 12, 14, 16];
export const DEPTH_EFFECTS = ['space-warp', 'perspective-floor', 'curved-road', 'tunnel-flight'];
/** Perspective floor: fraction of picture height that stays as drawn. 0 is the top edge. */
export const FLOOR_HORIZONS = [0, 0.125, 0.25, 0.375, 0.5];
export const INTRO_MOTIONS = ['logo-bounce', 'logo-stretch', 'starfield', 'wipe'];
export const WIPE_PATTERNS = ['diagonal', 'checkerboard', 'blinds'];
/** Backdrop walks the shared background along these ramps (`cycle`/`glow` are legacy ids). */
export const FIELD_RAMPS = [
  'cycle', 'glow', 'color-wave', 'raster-bars', 'plasma', 'bonfire',
];
export const FIELD_RAMP_LABELS = {
  cycle: 'Color cycle',
  glow: 'Warm glow',
  'color-wave': 'Rainbow wave',
  'raster-bars': 'Raster-style bars',
  plasma: 'Plasma field',
  bonfire: 'Bonfire colors',
};
export const FIELD_DIRECTIONS = ['forward', 'reverse'];
export const FIELD_LEADS = [0, 1, 2, 4];
export const PARALLAX_GROUPS = ['ink', 'glyph'];
export const PARALLAX_SPREADS = [0, 1, 2, 4];
export const PARALLAX_TRAVELS = ['same', 'opposite'];
export const WAVE_AMPLITUDES = [10, 25, 50, 75, 100];
export const WAVE_LENGTHS = [10, 25, 50, 75, 100];
export const WAVE_SHAPES = ['sine', 'triangle', 'square', 'sawtooth', 'reverse-sawtooth'];
export const WAVE_DIRECTIONS = ['left', 'right', 'up', 'down'];
export const DIAGONAL_DIRECTIONS = ['up-left', 'up-right', 'down-left', 'down-right'];
export const COLOR_WAVE_DIRECTIONS = [
  ...WAVE_DIRECTIONS,
  'up-left', 'up-right', 'down-left', 'down-right',
];
export const SOLID_CAMERA_VALUES = {
  cameraDistance: [4, 5, 3.25, 2.5],
  cameraOrbit: [0, 45, 90, 135, 180, 225, 270, 315],
  cameraElevation: [0, -60, -30, 30, 60],
  cameraMotion: [0, 1, 2, 3],
};
/** Movements 2 to 4 are saved in `animation.motionExtras` (docs/area-effects-plan.md). */
export const MAX_EXTRA_EFFECTS = 3;
/** The settings that belong to one movement. Each `motionExtras` entry holds these and its `area`. */
export const MOVEMENT_FIELDS = Object.freeze([
  'effect', 'motionCycles', 'waveLength', 'waveAmplitude', 'waveShape', 'waveDirection', 'scrollDirection',
  'wipePattern', 'meltPattern', 'kaleidoLayout', 'reassembleStyle', 'lifeRule', 'flipAxis', 'flipBack',
  'parallaxGroup', 'parallaxSpread', 'parallaxTravel', 'depthTravel', 'depthWaveShape', 'floorHorizon',
  ...Object.keys(SOLID_CAMERA_VALUES),
]);
/** Effects a further movement cannot use: nothing to play, or strokes that belong to the whole picture. */
const NOT_AN_EXTRA_MOVEMENT = ['none', 'replay', 'inverse'];
/** The settings that belong to one color effect. Each `colorExtras` entry holds these and its `area`. */
export const COLOR_FIELDS = Object.freeze([
  'colorEffect', 'colorCycles', 'colorWaveLength', 'colorWaveAmplitude', 'colorWaveShape', 'colorWaveDirection',
]);

/** Research spike only — not exposed in the Movement menu until native export is designed. */
export const COLUMN_WAVE_EFFECT = 'column-wave';
export const FLD_BLINDS_EFFECT = 'fld-blinds';
/**
 * Longitudinal diagonal wave (roadmap #1). Cells sample along the travel diagonal.
 * Distinct from `wave`, whose diagonal directions shift perpendicular to travel.
 * Native export uses the sampled-frame player (same frames as the GIF).
 */
export const DIAGONAL_WAVE_EFFECT = 'diagonal-wave';
export {MELT_PATTERNS, SCREEN_MELT_EFFECT, KALEIDO_LAYOUTS, KALEIDOSCOPE_EFFECT, REASSEMBLE_EFFECT, REASSEMBLE_STYLES, LIFE_EFFECT, LIFE_RULES, PAGE_FLIP_EFFECT, FLIP_AXES, FLIP_BACKS};

export const MOTION_EFFECTS = [
  'none', 'bonfire', 'replay', 'scroll-x', 'scroll-y', 'scroll-diagonal',
  'wave', DIAGONAL_WAVE_EFFECT, 'sine-scroll', COLUMN_WAVE_EFFECT, FLD_BLINDS_EFFECT, 'ripple', 'parallax',
  SCREEN_MELT_EFFECT, KALEIDOSCOPE_EFFECT, REASSEMBLE_EFFECT, LIFE_EFFECT, PAGE_FLIP_EFFECT,
  ...DEPTH_EFFECTS,
  ...SOLID_EFFECTS,
  ...INTRO_MOTIONS,
];
export const BACKGROUND_EFFECTS = ['none', 'field', 'plus4-field'];
export const COLOR_EFFECTS = [
  'none', 'bonfire', 'raster-bars', 'plasma', 'color-cycle', 'color-wave', 'color-glow',
  'inverse', 'field',
  'plus4-cycle', 'plus4-wave', 'plus4-glow', 'plus4-raster', 'plus4-plasma', 'plus4-bonfire',
  'plus4-field',
];

/**
 * Move legacy motion `effect:'inverse'` into Color (`colorEffect:'inverse'`).
 * When a color ramp was already set, keep that ramp and drop motion inverse.
 */
export function normalizeAnimation(animation) {
  if (!animation || typeof animation !== 'object') {
    return animation;
  }
  let next = {...animation};
  if (next.effect === 'inverse') {
    next = {...next, effect: 'none'};
    if (next.colorEffect === undefined || next.colorEffect === 'none') {
      next.colorEffect = 'inverse';
      if (next.motionCycles !== undefined) {
        next.colorCycles = next.motionCycles;
      }
      next.motionCycles = 1;
    }
  }
  if (next.backgroundEffect === undefined) {
    if (next.colorEffect === 'field' || next.colorEffect === 'plus4-field') {
      next.backgroundEffect = next.colorEffect;
      next.colorEffect = 'none';
      if (next.backgroundCycles === undefined) {
        next.backgroundCycles = next.colorCycles ?? 1;
      }
    } else {
      next.backgroundEffect = 'none';
    }
  }
  if (next.backgroundCycles === undefined) {
    next.backgroundCycles = 1;
  }
  const fieldWaveDefaults = [
    ['fieldWaveDirection', 'colorWaveDirection'],
    ['fieldWaveShape', 'colorWaveShape'],
    ['fieldWaveLength', 'colorWaveLength'],
    ['fieldWaveAmplitude', 'colorWaveAmplitude'],
  ];
  for (const [field, legacy] of fieldWaveDefaults) {
    if (next[field] === undefined && next[legacy] !== undefined) {
      next[field] = next[legacy];
    }
  }
  return next;
}

const ALLOWED_SECONDS = [0.5, 1, 2, 4, 8, 12];
const ALLOWED_SCALE = [1, 2, 4, 8];
const ALLOWED_BACKGROUNDS = ['dark', 'white', 'transparent'];

function projectMachine(data, fallbackMachine = MACHINE.C64) {
  if (data?.machine === undefined) {
    return isMachineId(fallbackMachine) ? fallbackMachine : MACHINE.C64;
  }
  return data.machine;
}

function isValidProjectColor(value, machineId) {
  return isValidInkForMachine(value, machineId);
}

function isValidGlyphId(value) {
  return value === '' || (Number.isInteger(value) && value >= 0 && value <= 511);
}

function validateMachineFields(data) {
  if (data.machine !== undefined && !isMachineId(data.machine)) {
    throw Error(reason('invalidMachine'));
  }
  if (data.palette !== undefined && !isDisplayPaletteId(data.palette)) {
    throw Error(reason('invalidPalette'));
  }
}

function validateColorsField(data) {
  if (data.colors === undefined) {
    return;
  }
  const colors = data.colors;
  if (!colors) {
    throw Error(reason('invalidColors'));
  }
  const machine = projectMachine(data);
  for (const key of ['ink', 'background']) {
    if (!isValidProjectColor(colors[key], machine)) {
      throw Error(reason('invalidColors'));
    }
  }
}

function validateGrid(data) {
  if (!Number.isInteger(data.columns) || !Number.isInteger(data.rows)) {
    throw Error(reason('invalidDimensions'));
  }
  const machine = projectMachine(data);
  const maxColumns = maxColumnsForMachine(machine);
  if (data.columns < 1 || data.columns > maxColumns || data.rows < 1 || data.rows > 40) {
    throw Error(reason('invalidDimensions'));
  }
  const cellCount = data.columns * data.rows;
  if (!Array.isArray(data.grid) || data.grid.length !== cellCount) {
    throw Error(reason('invalidGrid'));
  }
  if (data.grid.some((g) => g !== '' && !isValidGlyphId(g))) {
    throw Error(reason('invalidGrid'));
  }
  if (data.cellColors !== undefined) {
    if (!Array.isArray(data.cellColors) || data.cellColors.length !== cellCount) {
      throw Error(reason('invalidCellColors'));
    }
    const machine = projectMachine(data);
    if (!data.cellColors.every((ink) => isValidProjectColor(ink, machine))) {
      throw Error(reason('invalidCellColors'));
    }
  }
}

function validateDrawingReplay(data) {
  if (data.drawingReplay === undefined) {
    return;
  }
  const replay = data.drawingReplay;
  const cellCount = data.grid.length;
  if (!replay || !Array.isArray(replay.base) || replay.base.length !== cellCount) {
    throw Error(reason('invalidReplay'));
  }
  if (replay.base.some((g) => !isValidGlyphId(g))) {
    throw Error(reason('invalidReplay'));
  }
  if (!Array.isArray(replay.events) || replay.events.length > 20000) {
    throw Error(reason('invalidReplay'));
  }
  for (const event of replay.events) {
    if (!Array.isArray(event) || event.length !== 2) {
      throw Error(reason('invalidReplay'));
    }
    const [index, glyph] = event;
    if (!Number.isInteger(index) || index < 0 || index >= cellCount || !isValidGlyphId(glyph)) {
      throw Error(reason('invalidReplay'));
    }
  }
  const reconstructed = replay.base.slice();
  for (const [index, glyph] of replay.events) {
    reconstructed[index] = glyph;
  }
  if (reconstructed.some((g, i) => g !== data.grid[i])) {
    throw Error(reason('replayMismatch'));
  }

  const machine = projectMachine(data);
  const defaultInk = data.colors?.ink ?? 14;
  if (replay.baseColors !== undefined) {
    if (!Array.isArray(replay.baseColors) || replay.baseColors.length !== cellCount) {
      throw Error(reason('invalidReplayColors'));
    }
    if (!replay.baseColors.every((ink) => isValidProjectColor(ink, machine))) {
      throw Error(reason('invalidReplayColors'));
    }
  }
  if (replay.eventColors !== undefined) {
    if (!Array.isArray(replay.eventColors) || replay.eventColors.length !== replay.events.length) {
      throw Error(reason('invalidReplayColors'));
    }
    if (!replay.eventColors.every((ink) => isValidProjectColor(ink, machine))) {
      throw Error(reason('invalidReplayColors'));
    }
  }
  const inkTrail = replay.baseColors?.slice() ?? Array(cellCount).fill(defaultInk);
  replay.events.forEach(([index], eventIndex) => {
    inkTrail[index] = replay.eventColors?.[eventIndex] ?? defaultInk;
  });
  if (inkTrail.some((ink, i) => ink !== (data.cellColors?.[i] ?? defaultInk))) {
    throw Error(reason('replayColorsMismatch'));
  }
}

function waveDirectionChoices(effect) {
  if (effect === 'wave') {
    return COLOR_WAVE_DIRECTIONS;
  }
  if (effect === DIAGONAL_WAVE_EFFECT) {
    return DIAGONAL_DIRECTIONS;
  }
  // Other movements ignore this setting, and the editor saves whatever Wave last used.
  return COLOR_WAVE_DIRECTIONS;
}

function scrollDirectionChoices(effect) {
  if (effect === COLUMN_WAVE_EFFECT) {
    return ['left', 'right'];
  }
  if (effect === SCREEN_MELT_EFFECT) {
    return MELT_DIRECTIONS;
  }
  if (effect === 'scroll-diagonal') {
    return DIAGONAL_DIRECTIONS;
  }
  if (effect === 'starfield' || effect === 'sine-scroll' || effect === 'parallax' || effect === 'wipe' || effect === KALEIDOSCOPE_EFFECT) {
    return COLOR_WAVE_DIRECTIONS;
  }
  return WAVE_DIRECTIONS;
}

function validateAnimationField(data) {
  if (data.animation === undefined) {
    return;
  }
  if (!data.animation) {
    throw Error(reason('invalidAnimation'));
  }
  const animation = normalizeAnimation(data.animation);
  validateAnimationValues(animation, data);
  validateExtras(animation, data, {
    extras: animation.motionExtras, first: animation.effect, effectKey: 'effect', fieldNames: MOVEMENT_FIELDS,
    notAllowed: NOT_AN_EXTRA_MOVEMENT, shared: withoutMovement(animation),
  });
  validateExtras(animation, data, {
    extras: animation.colorExtras, first: animation.colorEffect ?? 'none', effectKey: 'colorEffect', fieldNames: COLOR_FIELDS,
    notAllowed: ['none'], shared: withoutColor(animation),
  });
}

/** A project's further movements or color effects: each is checked as if it were the only one. */
function validateExtras(animation, data, {extras, first, effectKey, fieldNames, notAllowed, shared}) {
  if (extras === undefined) {
    return;
  }
  if (!Array.isArray(extras) || extras.length > MAX_EXTRA_EFFECTS || first === 'none') {
    throw Error(reason('invalidAnimation'));
  }
  for (const entry of extras) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw Error(reason('invalidAnimation'));
    }
    const {area, ...fields} = entry;
    const known = Object.keys(fields).every((key) => fieldNames.includes(key));
    if (!known || typeof fields[effectKey] !== 'string' || notAllowed.includes(fields[effectKey])) {
      throw Error(reason('invalidAnimation'));
    }
    validateArea(area, data.columns, data.rows);
    if (!area?.on || !areaHasCells(area)) {
      throw Error(reason('invalidArea'));
    }
    validateAnimationValues({...shared, ...fields}, data);
  }
}

/** Animation settings with the first movement's own settings and the further movements taken out. */
export function withoutMovement(animation) {
  const shared = {...animation};
  for (const key of [...MOVEMENT_FIELDS, 'motionArea', 'motionExtras']) {
    delete shared[key];
  }
  return shared;
}

/** Animation settings with the first color effect's own settings and the further color effects taken out. */
export function withoutColor(animation) {
  const shared = {...animation};
  for (const key of [...COLOR_FIELDS, 'colorArea', 'colorExtras']) {
    delete shared[key];
  }
  return shared;
}

function validateAnimationValues(animation, data) {
  for (const [key, allowed] of Object.entries(SOLID_CAMERA_VALUES)) {
    if (animation[key] !== undefined && !allowed.includes(animation[key])) {
      throw Error(reason('invalidAnimation'));
    }
  }
  if (animation.depthWaveShape !== undefined && !WAVE_SHAPES.includes(animation.depthWaveShape)) {
    throw Error(reason('invalidAnimation'));
  }
  if (animation.depthTravel !== undefined && !['toward', 'away'].includes(animation.depthTravel)) {
    throw Error(reason('invalidAnimation'));
  }
  if (animation.floorHorizon !== undefined && !FLOOR_HORIZONS.includes(animation.floorHorizon)) {
    throw Error(reason('invalidAnimation'));
  }
  for (const key of ['waveLength', 'colorWaveLength', 'fieldWaveLength']) {
    if (animation[key] !== undefined && !WAVE_LENGTHS.includes(animation[key])) {
      throw Error(reason('invalidAnimation'));
    }
  }
  if (animation.wipePattern !== undefined && !WIPE_PATTERNS.includes(animation.wipePattern)) {
    throw Error(reason('invalidAnimation'));
  }
  if (animation.meltPattern !== undefined && !MELT_PATTERNS.includes(animation.meltPattern)) {
    throw Error(reason('invalidAnimation'));
  }
  if (animation.reassembleStyle !== undefined && !REASSEMBLE_STYLES.includes(animation.reassembleStyle)) {
    throw Error(reason('invalidAnimation'));
  }
  if (animation.lifeRule !== undefined && !LIFE_RULES.includes(animation.lifeRule)) {
    throw Error(reason('invalidAnimation'));
  }
  if (animation.flipAxis !== undefined && !FLIP_AXES.includes(animation.flipAxis)) {
    throw Error(reason('invalidAnimation'));
  }
  if (animation.flipBack !== undefined && !FLIP_BACKS.includes(animation.flipBack)) {
    throw Error(reason('invalidAnimation'));
  }
  if (animation.kaleidoLayout !== undefined && !KALEIDO_LAYOUTS.includes(animation.kaleidoLayout)) {
    throw Error(reason('invalidAnimation'));
  }
  if (animation.fieldRamp !== undefined && !FIELD_RAMPS.includes(animation.fieldRamp)) {
    throw Error(reason('invalidAnimation'));
  }
  if (animation.fieldDirection !== undefined && !FIELD_DIRECTIONS.includes(animation.fieldDirection)) {
    throw Error(reason('invalidAnimation'));
  }
  if (animation.fieldLead !== undefined && !FIELD_LEADS.includes(animation.fieldLead)) {
    throw Error(reason('invalidAnimation'));
  }
  if (animation.parallaxGroup !== undefined && !PARALLAX_GROUPS.includes(animation.parallaxGroup)) {
    throw Error(reason('invalidAnimation'));
  }
  if (animation.parallaxSpread !== undefined && !PARALLAX_SPREADS.includes(animation.parallaxSpread)) {
    throw Error(reason('invalidAnimation'));
  }
  if (animation.parallaxTravel !== undefined && !PARALLAX_TRAVELS.includes(animation.parallaxTravel)) {
    throw Error(reason('invalidAnimation'));
  }
  for (const key of ['waveAmplitude', 'colorWaveAmplitude', 'fieldWaveAmplitude', 'fieldBrightness']) {
    if (animation[key] !== undefined && !WAVE_AMPLITUDES.includes(animation[key])) {
      throw Error(reason('invalidAnimation'));
    }
  }
  for (const key of ['motionCycles', 'colorCycles', 'backgroundCycles']) {
    if (animation[key] !== undefined && !ANIMATION_CYCLES.includes(animation[key])) {
      throw Error(reason('invalidAnimation'));
    }
  }

  const directionFields = {
    scrollDirection: scrollDirectionChoices(animation.effect),
    waveDirection: waveDirectionChoices(animation.effect),
    waveShape: WAVE_SHAPES,
    colorWaveDirection: COLOR_WAVE_DIRECTIONS,
    colorWaveShape: WAVE_SHAPES,
    fieldWaveDirection: COLOR_WAVE_DIRECTIONS,
    fieldWaveShape: WAVE_SHAPES,
  };
  for (const [key, allowed] of Object.entries(directionFields)) {
    if (animation[key] !== undefined && !allowed.includes(animation[key])) {
      throw Error(reason('invalidAnimation'));
    }
  }

  if (!MOTION_EFFECTS.includes(animation.effect)) {
    throw Error(reason('invalidAnimation'));
  }
  if (animation.backgroundEffect !== undefined && !BACKGROUND_EFFECTS.includes(animation.backgroundEffect)) {
    throw Error(reason('invalidAnimation'));
  }
  if (animation.colorEffect !== undefined && !COLOR_EFFECTS.includes(animation.colorEffect)) {
    throw Error(reason('invalidAnimation'));
  }
  if (animation.colorEffect === 'field' || animation.colorEffect === 'plus4-field') {
    throw Error(reason('invalidAnimation'));
  }
  if (!ALLOWED_SECONDS.includes(animation.seconds)) {
    throw Error(reason('invalidAnimation'));
  }
  if (!ALLOWED_SCALE.includes(animation.scale)) {
    throw Error(reason('invalidAnimation'));
  }
  if (!ALLOWED_BACKGROUNDS.includes(animation.background)) {
    throw Error(reason('invalidAnimation'));
  }
  for (const key of Object.values(AREA_KEYS)) {
    validateArea(animation[key], data.columns, data.rows);
  }
  if (animation.videoRepeats !== undefined) {
    const repeats = animation.videoRepeats;
    if (!Number.isInteger(repeats) || repeats < 1 || repeats > 100) {
      throw Error(reason('invalidAnimation'));
    }
  }
}

/**
 * @param {object} data
 * @param {{fallbackMachine?: string}} [options] When `data.machine` is missing, validate
 *   inks/dimensions against this host (workspace machine on open). Defaults to c64.
 */
export function validateProject(data, {fallbackMachine = MACHINE.C64} = {}) {
  if (!data || data.format !== 'petscii-stencil-lab' || data.version !== 3) {
    throw Error(reason('onlyVersion3'));
  }
  validateMachineFields(data);
  const effectiveMachine = projectMachine(data, fallbackMachine);
  const view = data.machine !== undefined ? data : {...data, machine: effectiveMachine};
  validateColorsField(view);
  if (data.glyphSource !== undefined && data.glyphSource !== 'builtin') {
    throw Error(reason('onlyBuiltIn'));
  }
  if (data.selectedGlyph !== undefined) {
    const id = data.selectedGlyph;
    if (!Number.isInteger(id) || id < 0 || id > 511) {
      throw Error(reason('invalidSelectedGlyph'));
    }
  }
  if (data.mirrorGlyphs !== undefined && typeof data.mirrorGlyphs !== 'boolean') {
    throw Error(reason('invalidMirror'));
  }
  if (data.charset !== undefined) {
    throw Error(reason('noCharsets'));
  }
  validateGrid(view);
  validateDrawingReplay(view);
  validateAnimationField(data);
  if (data.screen !== undefined && !SCREEN_LOOKS.includes(data.screen)) {
    throw Error(reason('invalidScreenLook'));
  }
  validateProjectNameField(data);
}

function validateProjectNameField(data) {
  if (data.projectName === undefined) {
    return;
  }
  if (typeof data.projectName !== 'string') {
    throw Error(reason('invalidProjectName'));
  }
  const stem = sanitizeProjectStem(data.projectName);
  if (!stem || stem.length > 100) {
    throw Error(reason('invalidProjectName'));
  }
}
