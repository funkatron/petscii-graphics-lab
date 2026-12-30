#!/usr/bin/env node
/**
 * Build the Bonfire example the welcome sheet and Commands → Open an example offer.
 *
 *   node scripts/make-welcome-examples.mjs
 *
 * Writes assets/examples/bonfire.json after checking it with validateProject. The other examples,
 * demo-screen.json (C64), gentle-fern.json (C128, 80 columns) and chipmaker.json (Plus/4), are Edward's own
 * projects, kept as saved; this script leaves them alone.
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

function blankCanvas() {
  return {grid: Array(WIDTH * HEIGHT).fill(''), cellColors: Array(WIDTH * HEIGHT).fill(1)};
}

function put(canvas, x, y, glyph, ink) {
  if (x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT) return;
  canvas.grid[y * WIDTH + x] = glyph;
  canvas.cellColors[y * WIDTH + x] = ink;
}

function project(name, machine, canvas, colors, animation) {
  return {
    format: 'petscii-stencil-lab', version: 3, machine, palette: 'pepto', columns: WIDTH, rows: HEIGHT,
    grid: canvas.grid, cellColors: canvas.cellColors, selectedGlyph: SOLID, symmetry: 'none',
    glyphSource: 'builtin', colors, projectName: name,
    animation: {effect: 'none', colorEffect: 'none', seconds: 4, scale: 2, background: 'dark', videoRepeats: 1, ...animation},
  };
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
  bonfire: bonfire(),
};

for (const [file, data] of Object.entries(EXAMPLES)) {
  validateProject(data);
  writeFileSync(join(outDir, file + '.json'), JSON.stringify(data) + '\n');
  console.log('wrote assets/examples/' + file + '.json');
}
