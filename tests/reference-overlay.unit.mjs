import {test} from 'node:test';
import assert from 'node:assert/strict';
import {
  commonPaletteIndexes,
  convertImageToGrid,
  glyphPatternBits,
  imagePlacement,
  nearestPaletteIndex,
  removeWarmCast,
  raiseChroma,
  resampleToGlyphPixels,
  rgbToLab,
  settleWithNeighbors,
  stretchLightness,
  traceableGlyph,
  TRACE_FILL,
  TRACE_FIT,
} from '../reference-overlay.js';
import {PLUS4_COLORS} from '../plus4-colors.js';

const PAL = ['#000000', '#ffffff', '#ff0000', '#00ff00', '#808080'];

// A few real-shaped glyphs: nothing, solid, top half, left half.
const SHAPES = {
  32: Array(8).fill(0x00),
  160: Array(8).fill(0xff),
  99: [0xff, 0xff, 0xff, 0xff, 0, 0, 0, 0],
  98: Array(8).fill(0xf0),
};
const glyphRowsFor = (id) => SHAPES[id] ?? null;

function picture(width, height, colorAt) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b] = colorAt(x, y);
      data.set([r, g, b, 255], (y * width + x) * 4);
    }
  }
  return {data, width, height};
}

const convert = (image, extra = {}) => convertImageToGrid({
  ...image, columns: 4, rows: 4, paletteHex: PAL, candidateGlyphs: [32, 160, 99, 98], glyphRowsFor, ...extra,
});

test('nearestPaletteIndex picks the closest color', () => {
  assert.equal(nearestPaletteIndex(10, 10, 10, PAL), 0);
  assert.equal(nearestPaletteIndex(250, 250, 250, PAL), 1);
  assert.equal(nearestPaletteIndex(250, 20, 20, PAL), 2);
});

test('Lab keeps near-white closer to white than to grey', () => {
  const [l] = rgbToLab(255, 255, 255);
  assert.ok(Math.abs(l - 100) < 0.1);
  assert.equal(nearestPaletteIndex(216, 213, 204, PAL), 1);
});

test('glyphPatternBits reads a glyph row by row, left pixel first', () => {
  const bits = glyphPatternBits([0x80, 0, 0, 0, 0, 0, 0, 0x01]);
  assert.equal(bits.length, 64);
  assert.equal(bits[0], 1);
  assert.equal(bits[63], 1);
  assert.equal(bits.reduce((a, b) => a + b, 0), 2);
});

test('imagePlacement keeps the picture shape: Fit shows it all, Fill covers the canvas', () => {
  const wide = imagePlacement(200, 100, 100, 100, TRACE_FIT);
  assert.deepEqual([wide.x0, wide.x1], [0, 1]);
  assert.ok(Math.abs(wide.y1 - wide.y0 - 0.5) < 1e-9, 'half the height');
  assert.ok(Math.abs(wide.y0 - 0.25) < 1e-9, 'centered');
  const wideFill = imagePlacement(200, 100, 100, 100, TRACE_FILL);
  assert.deepEqual([wideFill.y0, wideFill.y1], [0, 1]);
  assert.ok(Math.abs(wideFill.x1 - wideFill.x0 - 2) < 1e-9, 'twice the width, cropped by the canvas');
  const tall = imagePlacement(100, 200, 100, 100, TRACE_FIT);
  assert.deepEqual([tall.y0, tall.y1], [0, 1]);
  assert.ok(Math.abs(tall.x1 - tall.x0 - 0.5) < 1e-9);
  const same = imagePlacement(300, 150, 200, 100, TRACE_FIT);
  assert.deepEqual(same, {x0: 0, y0: 0, x1: 1, y1: 1});
  // Pixel shape of the placed picture equals the picture's own shape in both modes.
  for (const mode of [TRACE_FIT, TRACE_FILL]) {
    const p = imagePlacement(640, 480, 1000, 625, mode);
    assert.ok(Math.abs(((p.x1 - p.x0) * 1000) / ((p.y1 - p.y0) * 625) - 640 / 480) < 1e-9);
  }
});

test('resampleToGlyphPixels averages area and marks what the picture does not reach', () => {
  const image = picture(8, 8, (x) => (x < 4 ? [0, 0, 0] : [255, 255, 255]));
  const {lab, covered} = resampleToGlyphPixels({
    ...image, columns: 1, rows: 1, placement: {x0: 0, y0: 0.5, x1: 1, y1: 1.5},
  });
  assert.equal(covered.slice(0, 32).reduce((a, b) => a + b, 0), 0, 'top half is outside the picture');
  assert.equal(covered.slice(32).reduce((a, b) => a + b, 0), 32);
  assert.ok(lab[32 * 3] < 1, 'left pixels are black');
  assert.ok(lab[(32 + 7) * 3] > 99, 'right pixels are white');
});

test('palette colors are ranked by how much of the picture they cover', () => {
  const image = picture(16, 16, (x, y) => (x < 3 && y < 3 ? [0, 0, 0] : [255, 255, 255]));
  const placement = {x0: 0, y0: 0, x1: 1, y1: 1};
  const {lab, covered} = resampleToGlyphPixels({...image, columns: 2, rows: 2, placement});
  const palette = new Float32Array(PAL.length * 3);
  PAL.forEach((hex, i) => palette.set(rgbToLab(...[1, 3, 5].map((o) => parseInt(hex.slice(o, o + 2), 16))), i * 3));
  assert.deepEqual(commonPaletteIndexes(lab, covered, palette).slice(0, 2), [1, 0]);
});

test('flat paper stays empty and the picture sets the background', () => {
  const image = picture(32, 32, () => [216, 213, 204]);
  const {cells, background} = convert(image);
  assert.ok(cells.every((cell) => cell === ''), 'no solid blocks over plain paper');
  assert.equal(background, 1);
});

test('dark marks on light paper get the dark ink, even where anti-aliasing greys them', () => {
  // White paper with a black bar through the top half of the left two columns, edge softened.
  const image = picture(32, 32, (x, y) => {
    if (x >= 16 || y >= 16) return [255, 255, 255];
    return y === 15 ? [90, 90, 90] : [0, 0, 0];
  });
  const {cells, inks, background} = convert(image);
  assert.equal(background, 1);
  const marked = [0, 1, 4, 5];
  for (const i of marked) {
    assert.notEqual(cells[i], '', `cell ${i} has a glyph`);
    assert.equal(inks[i], 0, `cell ${i} uses black, not grey`);
  }
  for (const i of [2, 3, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]) assert.equal(cells[i], '', `cell ${i} stays paper`);
});

test('a half-filled cell picks the half block that matches its side', () => {
  const image = picture(8, 8, (x) => (x < 4 ? [0, 0, 0] : [255, 255, 255]));
  const result = convertImageToGrid({
    ...image, columns: 1, rows: 1, paletteHex: PAL, candidateGlyphs: [32, 160, 99, 98], glyphRowsFor, background: 1,
  });
  assert.equal(result.cells[0], 98);
  assert.equal(result.inks[0], 0);
});

test('Fit leaves the cells outside the picture empty; Fill reaches every row', () => {
  // A 2:1 picture on a square canvas: white paper with black bands at its top and bottom edges.
  const image = picture(64, 32, (x, y) => (y < 6 || y >= 26 ? [0, 0, 0] : [255, 255, 255]));
  const fit = convert(image, {placement: imagePlacement(64, 32, 100, 100, TRACE_FIT)});
  // This tiny glyph list matches black on white and white on black equally well, so name the background.
  const fill = convert(image, {placement: imagePlacement(64, 32, 100, 100, TRACE_FILL), background: 1});
  const rowCells = (result, row) => result.cells.slice(row * 4, row * 4 + 4);
  assert.ok(rowCells(fit, 0).every((c) => c === ''), 'row above the picture is empty');
  assert.ok(rowCells(fit, 3).every((c) => c === ''), 'row below the picture is empty');
  assert.ok(rowCells(fit, 1).some((c) => c !== ''), 'the top band shows in the first covered row');
  assert.ok(rowCells(fill, 0).some((c) => c !== ''), 'Fill puts the picture edge in the first row');
});

test('a 121-color palette still gives a black half cell black ink', () => {
  const big = Array.from({length: 121}, (_, i) => `#${(i * 2).toString(16).padStart(2, '0').repeat(3)}`);
  const image = picture(8, 8, (x) => (x < 4 ? [0, 0, 0] : [255, 255, 255]));
  const result = convertImageToGrid({
    ...image, columns: 1, rows: 1, paletteHex: big, candidateGlyphs: [32, 160, 98], glyphRowsFor, background: 120,
  });
  assert.equal(result.cells[0], 98);
  assert.equal(result.inks[0], 0);
});

test('the background is the one that lets the whole picture match best, not just the most common color', () => {
  // Red is the biggest single area, but every red cell is solid; only white shares cells with two other inks.
  const image = picture(32, 32, (x, y) => {
    if (y < 16) return [255, 0, 0];
    return x % 8 >= 4 ? [255, 255, 255] : (x < 16 ? [0, 0, 0] : [0, 255, 0]);
  });
  assert.equal(convert(image).background, 1);
});

test('a muted blue keeps its hue instead of turning grey', () => {
  const palette = ['#000000', '#ffffff', '#6c6c6c', '#444444', '#70a4b2', '#352879'];
  // White fills the picture's other half, so the stretch leaves lightness alone.
  const image = picture(16, 8, (x) => (x < 8 ? [75, 95, 140] : (x < 12 ? [255, 255, 255] : [0, 0, 0])));
  const result = convertImageToGrid({
    ...image, columns: 2, rows: 1, paletteHex: palette, candidateGlyphs: [32, 160, 98], glyphRowsFor, background: 1,
  });
  assert.equal(result.cells[0], 160);
  assert.ok([4, 5].includes(result.inks[0]), `ink ${result.inks[0]} is a blue`);
});

test('stretchLightness widens a flat picture but limits the gain', () => {
  const lab = new Float32Array(200 * 3);
  for (let i = 0; i < 200; i++) lab[i * 3] = i < 100 ? 30 : 60;
  stretchLightness(lab, new Uint8Array(200).fill(1));
  const spread = lab[199 * 3] - lab[0];
  assert.ok(spread > 40 && spread < 60, `spread ${spread}`);
  assert.ok(lab[0] >= 0 && lab[199 * 3] <= 100);
});

test('tracing never uses punctuation, card suits or the check mark, in either set or inverse', () => {
  for (const id of [0, 33, 35, 38, 42, 63, 83, 65]) {
    assert.equal(traceableGlyph(id), false, `glyph ${id}`);
    assert.equal(traceableGlyph(id + 128), false, `inverse of ${id}`);
  }
  assert.equal(traceableGlyph(378), false);
  assert.equal(traceableGlyph(506), false);
  for (const id of [32, 160, 98, 105, 122, 233]) assert.equal(traceableGlyph(id), true, `glyph ${id}`);
});

test('stretchLightness keeps pale highlights below white', () => {
  const lab = new Float32Array(200 * 3);
  for (let i = 0; i < 200; i++) lab[i * 3] = i < 100 ? 5 : 78;
  stretchLightness(lab, new Uint8Array(200).fill(1));
  assert.ok(lab[199 * 3] > 78 && lab[199 * 3] < 90, `highlight ${lab[199 * 3]}`);
  assert.ok(lab[0] < 5, 'shadows still deepen');
});

test('removeWarmCast reduces lamp light but leaves a pale blue sky alone', () => {
  const covered = new Uint8Array(1).fill(1);
  const lamp = Float32Array.from([80, 5, 15]);
  removeWarmCast(lamp, covered);
  assert.ok(lamp[2] > 0 && lamp[2] < 10 && lamp[1] < 5);
  const sky = Float32Array.from([80, -4, -18]);
  removeWarmCast(sky, covered);
  assert.deepEqual([...sky], [80, -4, -18]);
});

test('a tone halfway between ink and background becomes a checkerboard', () => {
  const checker = [0xcc, 0xcc, 0x33, 0x33, 0xcc, 0xcc, 0x33, 0x33];
  // A strip of white and one of black keep the contrast stretch from moving the middle tone.
  const image = picture(24, 8, (x) => (x < 8 ? [225, 225, 225] : (x < 16 ? [255, 255, 255] : [0, 0, 0])));
  const result = convertImageToGrid({
    ...image, columns: 3, rows: 1, paletteHex: ['#000000', '#ffffff', '#b8b8b8'], candidateGlyphs: [32, 160, 98, 102],
    glyphRowsFor: (id) => (id === 102 ? checker : glyphRowsFor(id)), background: 1,
  });
  assert.deepEqual(result.cells, [102, '', 160]);
  assert.deepEqual(result.inks.filter((_, i) => i !== 1), [2, 0]);
});

test('a soft shadow on a mid-tone surface is drawn, not flattened away', () => {
  // A band a little darker than the skin around it, like a closed mouth or a brow. The white and
  // black top row holds the contrast stretch still, so only local contrast can bring the band out.
  const image = picture(48, 48, (x, y) => {
    if (y < 8) return x < 24 ? [255, 255, 255] : [0, 0, 0];
    return y >= 24 && y < 28 && x >= 16 && x < 32 ? [127, 76, 64] : [176, 112, 96];
  });
  const result = convertImageToGrid({
    ...image, columns: 6, rows: 6, paletteHex: ['#000000', '#ffffff', '#9a6759', '#68372b'], candidateGlyphs: [32, 160, 99, 98],
    glyphRowsFor, background: 2,
  });
  assert.deepEqual(result.cells.slice(18, 24), ['', '', 99, 99, '', '']);
  assert.deepEqual(result.inks.slice(20, 22), [3, 3]);
});

test('a pale beige object keeps a grey tone instead of washing out to white', () => {
  // A beige case on a lighter table under lamp light, with a dark screen beside it.
  const image = picture(64, 48, (x, y) => {
    if (x >= 48) return [30, 28, 26];
    return x >= 16 && x < 40 && y >= 16 && y < 40 ? [196, 176, 148] : [236, 222, 204];
  });
  const result = convertImageToGrid({
    ...image, columns: 8, rows: 6, paletteHex: ['#000000', '#ffffff', '#959595', '#444444'], candidateGlyphs: [32, 160, 99, 98],
    glyphRowsFor, background: 1,
  });
  const middleOfCase = 3 * 8 + 3;
  assert.deepEqual([result.cells[middleOfCase], result.inks[middleOfCase]], [160, 2]);
  assert.equal(result.cells[5 * 8 + 1], '', 'the table stays plain');
});

test('neighbors settle a near-tie, but never override a clear match', () => {
  const palette = Float32Array.from([...rgbToLab(0, 0, 255), ...rgbToLab(128, 128, 128)]);
  const [blue, grey] = [0, 1];
  const surelyBlue = [{glyph: 160, ink: blue, error: 0}];
  const middleInk = (blueError) => settleWithNeighbors([
    surelyBlue,
    [{glyph: 160, ink: grey, error: 0}, {glyph: 160, ink: blue, error: blueError}],
    surelyBlue,
  ], 3, 1, palette)[1].ink;
  assert.equal(middleInk(1), blue, 'a hair behind: joins its neighbors');
  assert.equal(middleInk(10000), grey, 'far behind: keeps its own ink');
});

test('empty neighbors have no say in a cell\'s ink', () => {
  const palette = Float32Array.from([...rgbToLab(0, 0, 255), ...rgbToLab(128, 128, 128)]);
  const empty = [{glyph: null, ink: -1, error: 0}];
  const picks = settleWithNeighbors([
    empty, [{glyph: 160, ink: 1, error: 0}, {glyph: 160, ink: 0, error: 1}], empty,
  ], 3, 1, palette);
  assert.equal(picks[1].ink, 1);
});

test('removeWarmCast turns warm light neutral without tinting blues or blacks', () => {
  // Lamp-lit wall, black, and a slate blue screen, as Lab.
  const lab = Float32Array.from([80, 4, 12, 80, 4, 12, 80, 4, 12, 10, 0, 1, 45, 0, -23]);
  removeWarmCast(lab, new Uint8Array(5).fill(1));
  assert.ok(lab[2] < 6, 'the wall loses most of its yellow');
  assert.equal(lab[11], 0, 'black stops at neutral instead of turning blue');
  assert.equal(lab[14], -23, 'the blue is left alone');
});

test('raiseChroma leaves beige alone and strengthens colors with a hue of their own', () => {
  const lab = Float32Array.from([60, 1, 9, 45, 0, -23, 60, 30, 20]);
  raiseChroma(lab);
  assert.deepEqual([...lab.slice(0, 3)], [60, 1, 9]);
  assert.ok(lab[5] < -30, 'a muted blue gets bluer');
  assert.ok(lab[7] > 40, 'a real red gets redder');
});

test('off-white paper becomes white, not a pale tint or grey, with the 121 Plus/4 colors', () => {
  const image = picture(64, 48, (x, y) => (x >= 8 && x < 40 && y >= 16 && y < 24 ? [10, 10, 10] : [214, 211, 202]));
  const paletteHex = PLUS4_COLORS.map(([, hex]) => hex);
  const result = convertImageToGrid({...image, columns: 8, rows: 6, paletteHex, candidateGlyphs: [32, 160, 99, 98], glyphRowsFor});
  assert.equal(paletteHex[result.background].toLowerCase(), '#ffffff');
  assert.equal(result.cells.filter((cell) => cell !== '').length, 4, 'only the dark bar is drawn');
});
