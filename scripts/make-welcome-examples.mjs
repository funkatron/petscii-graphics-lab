#!/usr/bin/env node
/**
 * Build the example projects the welcome sheet and Commands → Open an example offer.
 *
 *   node scripts/make-welcome-examples.mjs
 *
 * Writes the three drawn C64 examples, assets/examples/game-title-screen.json, bonfire.json and
 * demo-screen.json, after
 * checking each with validateProject. The other two examples, gentle-fern.json (C128) and
 * chipmaker.json (Plus/4), are Edward's own projects, kept as he saved them; this script leaves them alone.
 * Thumbnails (assets/examples/*.png) are frames of each example playing in the editor, 400 px wide.
 */
import {writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {validateProject} from '../project-validation.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'assets', 'examples');

const SOLID = 0xa0;
const WIDTH = 40;
const HEIGHT = 25;

// A 3 × 5 block font: '#' is a solid cell.
const FONT = {
  C: ['###', '#..', '#..', '#..', '###'],
  E: ['###', '#..', '###', '#..', '###'],
  G: ['###', '#..', '#.#', '#.#', '###'],
  H: ['#.#', '#.#', '###', '#.#', '#.#'],
  I: ['###', '.#.', '.#.', '.#.', '###'],
  L: ['#..', '#..', '#..', '#..', '###'],
  N: ['##.', '#.#', '#.#', '#.#', '#.#'],
  P: ['###', '#.#', '###', '#..', '#..'],
  Q: ['###', '#.#', '#.#', '###', '..#'],
  R: ['###', '#.#', '##.', '#.#', '#.#'],
  S: ['###', '#..', '###', '..#', '###'],
  T: ['###', '.#.', '.#.', '.#.', '.#.'],
  U: ['#.#', '#.#', '#.#', '#.#', '###'],
  Y: ['#.#', '#.#', '.#.', '.#.', '.#.'],
  Z: ['###', '..#', '.#.', '#..', '###'],
};

/** Screen code of an uppercase letter, digit or punctuation mark (glyph ID in bank 0). */
function screenCode(ch) {
  if (ch >= 'A' && ch <= 'Z') return ch.charCodeAt(0) - 64;
  if (ch === '@') return 0;
  return ch.charCodeAt(0); // space, digits and most punctuation share their ASCII value
}

function blankCanvas() {
  return {grid: Array(WIDTH * HEIGHT).fill(''), cellColors: Array(WIDTH * HEIGHT).fill(1)};
}

function put(canvas, x, y, glyph, ink) {
  if (x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT) return;
  canvas.grid[y * WIDTH + x] = glyph;
  canvas.cellColors[y * WIDTH + x] = ink;
}

/** Block letters, centered; rowInks colors each of the five rows, and `gap` is the space between letters. */
function blockWord(canvas, word, top, rowInks, gap = 1) {
  const pitch = 3 + gap;
  const width = word.length * pitch - gap;
  const left = Math.floor((WIDTH - width) / 2);
  [...word].forEach((letter, i) => FONT[letter].forEach((line, row) => [...line].forEach((mark, col) => {
    if (mark === '#') put(canvas, left + i * pitch + col, top + row, SOLID, rowInks[row]);
  })));
}

function textLine(canvas, text, y, ink) {
  const left = Math.floor((WIDTH - text.length) / 2);
  [...text].forEach((ch, i) => {
    if (ch !== ' ') put(canvas, left + i, y, screenCode(ch), ink);
  });
}

function band(canvas, y, ink) {
  for (let x = 0; x < WIDTH; x++) put(canvas, x, y, SOLID, ink);
}

function project(name, machine, canvas, colors, animation) {
  return {
    format: 'petscii-stencil-lab', version: 3, machine, palette: 'pepto', columns: WIDTH, rows: HEIGHT,
    grid: canvas.grid, cellColors: canvas.cellColors, selectedGlyph: SOLID, symmetry: 'none',
    glyphSource: 'builtin', colors, projectName: name,
    animation: {effect: 'none', colorEffect: 'none', seconds: 4, scale: 2, background: 'dark', videoRepeats: 1, ...animation},
  };
}

function titleScreen() {
  const canvas = blankCanvas();
  [2, 10, 7].forEach((ink, i) => band(canvas, 1 + i, ink));
  blockWord(canvas, 'GLYPH', 5, [1, 7, 7, 10, 10]);
  blockWord(canvas, 'QUEST', 11, [1, 13, 13, 3, 3]);
  textLine(canvas, 'PRESS FIRE TO PLAY', 18, 1);
  textLine(canvas, 'JOYSTICK IN PORT 2', 20, 14);
  [5, 13, 3].forEach((ink, i) => band(canvas, 22 + i, ink));
  return project('game-title-screen', 'c64', canvas, {ink: 1, background: 6},
    {effect: 'wave', waveShape: 'sine', waveDirection: 'up', waveAmplitude: 25, waveLength: 50, motionCycles: 1});
}

function bonfire() {
  // Bonfire movement shapes the flames itself; the drawing only supplies their texture.
  const canvas = blankCanvas();
  const texture = [0xa0, 0x66, 0xa0, 0x5f, 0xe9, 0xa0, 0x62, 0x66, 0xa0, 0x7f, 0xff];
  for (let y = 0; y < HEIGHT; y++)
    for (let x = 0; x < WIDTH; x++)
      put(canvas, x, y, texture[(x * 7 + y * 3) % texture.length], [2, 8, 10, 7][(x + y) % 4]);
  return project('bonfire', 'c64', canvas, {ink: 7, background: 0},
    {effect: 'bonfire', colorEffect: 'bonfire', motionCycles: 2, colorCycles: 4});
}

/** Marks several runs of rows as one animation area. */
function rowRuns(...runs) {
  const marked = (y) => runs.some(([from, to]) => y >= from && y <= to);
  return {on: true, rows: Array.from({length: HEIGHT}, (_, y) => (marked(y) ? '#' : '.').repeat(WIDTH))};
}

/** Marks the cells that pass `test(x, y)` as an animation area. */
function cellsArea(test) {
  return {on: true, rows: Array.from({length: HEIGHT}, (_, y) => Array.from({length: WIDTH}, (_, x) => (test(x, y) ? '#' : '.')).join(''))};
}

/** A box drawn with the rounded-corner line glyphs. */
function frame(canvas, left, top, width, height, ink) {
  const right = left + width - 1;
  const bottom = top + height - 1;
  for (let x = left + 1; x < right; x++) {
    put(canvas, x, top, 0x40, ink);
    put(canvas, x, bottom, 0x40, ink);
  }
  for (let y = top + 1; y < bottom; y++) {
    put(canvas, left, y, 0x5d, ink);
    put(canvas, right, y, 0x5d, ink);
  }
  put(canvas, left, top, 0x55, ink);
  put(canvas, right, top, 0x49, ink);
  put(canvas, left, bottom, 0x4a, ink);
  put(canvas, right, bottom, 0x4b, ink);
}

function demoScreen() {
  // An intro screen in the style of the old demo groups: three movements and three color effects,
  // each in its own rows (docs/area-effects-plan.md).
  const canvas = blankCanvas();
  [6, 14].forEach((ink, y) => band(canvas, y, ink));
  blockWord(canvas, 'PETSCII', 3, [1, 7, 8, 2, 9]);
  textLine(canvas, 'PROUDLY PRESENTS', 9, 15);
  frame(canvas, 9, 10, 22, 3, 14);
  textLine(canvas, 'GLYPH QUEST +3', 11, 1);
  // A checkerboard of 4 x 2 tiles: Sine scroll bends it into a rolling floor.
  for (let y = 13; y <= 17; y++)
    for (let x = 0; x < WIDTH; x++)
      put(canvas, x, y, SOLID, (Math.floor(x / 4) + Math.floor((y - 13) / 2)) % 2 ? 6 : 14);
  band(canvas, 18, 6);
  // Big letters with room around them for Ripple to move.
  blockWord(canvas, 'GREETZ', 19, [1, 3, 3, 14, 14], 2);
  band(canvas, 24, 6);
  // Only the title's frame changes color; its words stay white and readable.
  const onFrame = (x, y) => x >= 9 && x <= 30 && (y === 10 || y === 12 || (y === 11 && (x === 9 || x === 30)));
  // Edward tuned these settings by eye in the editor.
  return project('demo-screen', 'c64', canvas, {ink: 1, background: 0}, {
    seconds: 4,
    effect: 'wave', waveShape: 'sine', waveDirection: 'down', waveAmplitude: 75, waveLength: 100, motionCycles: 4, motionArea: rowRuns([2, 8]),
    motionExtras: [
      {effect: 'sine-scroll', scrollDirection: 'right', waveShape: 'sine', waveDirection: 'down-right', waveAmplitude: 100, waveLength: 25, motionCycles: 2, area: rowRuns([13, 17])},
      {effect: 'ripple', scrollDirection: 'left', waveShape: 'sawtooth', waveDirection: 'down-right', waveAmplitude: 50, waveLength: 100, motionCycles: 4, area: rowRuns([19, 23])},
    ],
    colorEffect: 'color-wave', colorWaveShape: 'reverse-sawtooth', colorWaveDirection: 'up', colorWaveAmplitude: 100, colorWaveLength: 100, colorCycles: 6, colorArea: rowRuns([2, 8]),
    colorExtras: [
      {colorEffect: 'raster-bars', colorWaveShape: 'sawtooth', colorWaveDirection: 'up', colorWaveAmplitude: 100, colorWaveLength: 100, colorCycles: 10, area: rowRuns([0, 1], [18, 18], [24, 24])},
      {colorEffect: 'color-wave', colorWaveShape: 'sawtooth', colorWaveDirection: 'up-left', colorWaveAmplitude: 100, colorWaveLength: 50, colorCycles: 4, area: cellsArea(onFrame)},
    ],
  });
}

const EXAMPLES = {
  'game-title-screen': titleScreen(),
  bonfire: bonfire(),
  'demo-screen': demoScreen(),
};

for (const [file, data] of Object.entries(EXAMPLES)) {
  validateProject(data);
  writeFileSync(join(outDir, file + '.json'), JSON.stringify(data) + '\n');
  console.log('wrote assets/examples/' + file + '.json');
}
