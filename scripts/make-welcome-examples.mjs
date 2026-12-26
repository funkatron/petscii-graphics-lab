#!/usr/bin/env node
/**
 * Build the example projects the welcome sheet and Commands → Open an example offer.
 *
 *   node scripts/make-welcome-examples.mjs
 *
 * Writes the two drawn C64 examples, assets/examples/game-title-screen.json and bonfire.json, after
 * checking each with validateProject. The other three, demo-screen.json (C64), gentle-fern.json (C128)
 * and chipmaker.json (Plus/4), are Edward's own projects, kept as saved; this script leaves them alone.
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

const EXAMPLES = {
  'game-title-screen': titleScreen(),
  bonfire: bonfire(),
};

for (const [file, data] of Object.entries(EXAMPLES)) {
  validateProject(data);
  writeFileSync(join(outDir, file + '.json'), JSON.stringify(data) + '\n');
  console.log('wrote assets/examples/' + file + '.json');
}
